import { describe, expect, it, vi } from 'vitest'
import { buildPrompt, extractCourseEdits, normalizeCourseEdits, sanitizeCourse } from './courseEdit.js'

const course = sanitizeCourse({
  activeDay: 1,
  days: [
    [{ name: '박물관', slot: '오전', info: '실내', time: '09:30~11:00' }, { name: '국밥집', slot: '점심 맛집' }],
    [{ name: '첨성대', slot: '오전', mustVisit: true }],
  ],
  candidates: [{ name: '횟집' }, { name: '미술관' }],
})

describe('sanitizeCourse', () => {
  it('코스가 없거나 날이 너무 많으면 null', () => {
    expect(sanitizeCourse({})).toBeNull()
    expect(sanitizeCourse({ days: [[], []] })).toBeNull()
    expect(sanitizeCourse({ days: Array(5).fill([{ name: 'a' }]) })).toBeNull()
  })

  it('줄바꿈을 없애고 길이·개수를 자르며 이상한 값은 버린다', () => {
    const result = sanitizeCourse({
      days: [[{ name: `가\n나${'x'.repeat(200)}`, slot: '새벽' }, null, { name: 3 }]],
      candidates: Array(500).fill({ name: 'c' }),
      activeDay: 9,
    })
    expect(result.days[0]).toHaveLength(1)
    expect(result.days[0][0].name).toMatch(/^가 나x/)
    expect(result.days[0][0].name).toHaveLength(80)
    expect(result.days[0][0].slot).toBe('')
    expect(result.candidates).toHaveLength(160)
    expect(result.activeDay).toBe(0)
  })
})

describe('normalizeCourseEdits', () => {
  it('번호를 이름으로, 일차를 0부터로 바꾼다', () => {
    expect(normalizeCourseEdits({ edits: [
      { type: 'replace', target: 'p2', options: ['c1', 'c2', 'c1'] },
      { type: 'move', target: 'p3', day: 1, slot: '저녁', options: [] },
    ] }, course)).toEqual([
      { type: 'replace', target: '국밥집', day: null, slot: null, options: ['횟집', '미술관'] },
      { type: 'move', target: '첨성대', day: 0, slot: '저녁', options: [] },
    ])
  })

  it('없는 번호·모르는 동작·갈 곳 없는 옮기기·같은 장소에 겹친 명령은 버린다', () => {
    expect(normalizeCourseEdits({ edits: [
      { type: 'remove', target: 'p9' },
      { type: 'explode', target: 'p1' },
      { type: 'move', target: 'p1', day: 7, slot: '새벽' },
      { type: 'remove', target: 'p2' },
      { type: 'replace', target: 'p2', options: ['c1'] },
      null,
    ] }, course)).toEqual([{ type: 'remove', target: '국밥집', day: null, slot: null, options: [] }])
    expect(normalizeCourseEdits({ edits: '전부' }, course)).toEqual([])
  })

  it('지어낸 이름은 후보로 받지 않고, 날을 말하지 않은 추가는 보고 있는 날에 한다', () => {
    expect(normalizeCourseEdits({ edits: [{ type: 'add', day: null, slot: null, options: ['없는 가게', 'c99', 'c2'] }] }, course))
      .toEqual([{ type: 'add', target: null, day: 1, slot: null, options: ['미술관'] }])
  })
})

describe('extractCourseEdits', () => {
  it('프롬프트의 번호는 날짜를 이어서 센다', () => {
    const prompt = buildPrompt('하나 빼 줘', course)
    expect(prompt).toMatch(/\[2일차\]\np3 \| .*첨성대.*꼭 갈 곳/)
    expect(prompt).toContain('c2 | 미술관')
  })

  it('모델 답을 걸러 돌려주고, 읽을 수 없으면 오류', async () => {
    const generate = vi.fn().mockResolvedValue({ text: '{"edits":[{"type":"remove","target":"p1"}]}' })
    expect(await extractCourseEdits('박물관 빼 줘', course, { generate })).toMatchObject([{ type: 'remove', target: '박물관' }])
    await expect(extractCourseEdits('x', course, { generate: async () => ({ text: '{잘림' }) })).rejects.toThrow()
  })
})
