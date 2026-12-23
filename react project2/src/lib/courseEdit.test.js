import { describe, expect, it } from 'vitest'
import { applyCourseEdits, buildEditRequest, describeChange, pickEditCandidates } from './courseEdit.js'
import { arrangeDay } from './dayPlan.js'

const at = (km) => ({ lat: 35 + km / 111, lng: 127 }) // 기준점에서 북쪽으로 km
const food = (name, km, extra = {}) => ({
  name, source: 'kakao', category: '음식점 > 한식 > 해물,생선', slots: ['점심 맛집'], location: at(km), closedWeekdays: [], ...extra,
})
const spot = (name, km, extra = {}) => ({ name, category: 'A02060100', slots: ['오전'], location: at(km), closedWeekdays: [], ...extra })

const pool = [
  spot('박물관', 0), food('국밥집', 1), spot('미술관', 2, { slots: ['저녁'] }),
  spot('전시관', 0), food('칼국수', 1),
  food('가까운횟집', 1), food('먼횟집', 30),
  food('월요휴무횟집', 1, { closedWeekdays: [1] }),
  food('저녁횟집', 1, { opensAt: 17 * 60, closesAt: 22 * 60 }),
  { name: '중앙공원', category: 'A01010100', slots: ['오전'], location: at(1), closedWeekdays: [] },
]
const placeByName = new Map(pool.map((place) => [place.name, place]))
const base = { placeByName, anchors: {}, dayStartMin: 570, transport: '자차' }
const pick = (name, assignedSlot, extra) => ({ name, assignedSlot, location: placeByName.get(name)?.location, ...extra })

function setup({ manualOrderDays = new Set(), days, transport = '자차' } = {}) {
  const raw = days || [
    [pick('박물관', '오전'), pick('국밥집', '점심 맛집'), pick('미술관', '저녁')],
    [pick('전시관', '오전'), pick('칼국수', '점심 맛집')],
  ]
  const options = { ...base, transport, manualOrderDays, dayDates: ['2026-12-28', '2026-12-29'] } // 월·화
  return { ...options, days: raw.map((day, d) => arrangeDay(day, { ...options, manualOrder: manualOrderDays.has(d) })) }
}
const names = (result) => result.days.map((day) => day.map((place) => place.name))
const replace = (target, ...options) => ({ type: 'replace', target, day: null, slot: null, options })

describe('applyCourseEdits', () => {
  it('바꿀 때 후보 중 이동시간이 가장 짧은 곳을 같은 시간대에 넣는다', () => {
    const result = applyCourseEdits([replace('국밥집', '먼횟집', '가까운횟집')], setup())
    expect(names(result)[0]).toEqual(['박물관', '가까운횟집', '미술관'])
    expect(result.days[0][1].assignedSlot).toBe('점심 맛집')
    expect(result.changes).toMatchObject([{ type: 'replace', from: '국밥집', to: '가까운횟집' }])
  })

  it('먼 곳밖에 없으면 바꾸되 이동시간을 알려 준다', () => {
    expect(applyCourseEdits([replace('국밥집', '먼횟집')], setup()).changes[0].note).toMatch(/이동에 약 1시간/)
    expect(applyCourseEdits([replace('국밥집', '가까운횟집')], setup()).changes[0].note).toBe('')
  })

  it('쉬는 날·아직 안 연 곳·점심에 공원·목록에 없는 곳은 쓰지 않고 이유를 알린다', () => {
    const input = setup()
    const result = applyCourseEdits([replace('국밥집', '월요휴무횟집', '저녁횟집', '중앙공원', '지어낸가게')], input)
    expect(names(result)).toEqual(input.days.map((day) => day.map((place) => place.name)))
    expect(result.changes).toEqual([])
    expect(result.skipped[0]).toContain('국밥집')
  })

  it('쉬는 요일은 그날 날짜로 본다 (월요일 휴무인 곳도 화요일에는 쓴다)', () => {
    expect(names(applyCourseEdits([replace('칼국수', '월요휴무횟집')], setup()))[1]).toContain('월요휴무횟집')
  })

  it('도보 여행이면 걸어갈 수 없는 곳은 쓰지 않는다', () => {
    expect(applyCourseEdits([replace('국밥집', '먼횟집')], setup({ transport: '도보' })).changes).toEqual([])
  })

  it('이미 코스에 있거나 방금 뺀 곳은 다시 넣지 않는다', () => {
    const edits = [
      { type: 'remove', target: '국밥집', options: [] },
      { type: 'add', target: null, day: 0, slot: '점심 맛집', options: ['국밥집', '칼국수'] },
    ]
    const result = applyCourseEdits(edits, setup())
    expect(names(result)[0]).toEqual(['박물관', '미술관'])
    expect(result.skipped).toHaveLength(1)
  })

  it('하루에 마지막 한 곳은 남겨 둔다', () => {
    const edits = ['전시관', '칼국수'].map((target) => ({ type: 'remove', target, options: [] }))
    const result = applyCourseEdits(edits, setup())
    expect(names(result)[1]).toEqual(['칼국수'])
    expect(result.skipped).toHaveLength(1)
  })

  it('다른 날로 옮기고, 옮긴 날이 쉬는 날이면 알려 준다', () => {
    const input = setup({ days: [[pick('박물관', '오전')], [pick('전시관', '오전'), pick('월요휴무횟집', '점심 맛집')]] })
    const result = applyCourseEdits([{ type: 'move', target: '월요휴무횟집', day: 0, slot: null, options: [] }], input)
    expect(names(result)).toEqual([['박물관', '월요휴무횟집'], ['전시관']])
    expect(result.changes[0]).toMatchObject({ day: 0, fromDay: 1, note: '그날은 쉬는 날일 수 있어요.' })
  })

  it('순서를 직접 정한 날은 나머지 순서를 건드리지 않는다', () => {
    const input = setup({
      manualOrderDays: new Set([0]),
      days: [[pick('미술관', '저녁'), pick('국밥집', '점심 맛집'), pick('박물관', '오전')]],
    })
    expect(names(applyCourseEdits([replace('국밥집', '가까운횟집')], input))[0]).toEqual(['미술관', '가까운횟집', '박물관'])
  })

  it('꼭 갈 곳을 빼면 미리보기에 표시하고, 남은 곳의 꼭 갈 곳 표시는 지키며, 원본은 바꾸지 않는다', () => {
    const input = setup({
      days: [[pick('박물관', '오전', { mustVisit: true }), pick('국밥집', '점심 맛집', { mustVisit: true })]],
    })
    const result = applyCourseEdits([{ type: 'remove', target: '박물관', options: [] }], input)
    expect(result.changes[0].note).toContain('꼭 가고 싶다고')
    expect(result.days[0][0].mustVisit).toBe(true)
    expect(input.days[0]).toHaveLength(2)
  })
})

describe('pickEditCandidates', () => {
  it('이름이 나온 곳을 먼저, 나머지는 종류별로 번갈아 담고 코스에 있는 곳은 뺀다', () => {
    const picked = pickEditCandidates(pool, ['박물관'], '저녁횟집 넣어 줘', 4).map((place) => place.name)
    expect(picked[0]).toBe('저녁횟집')
    expect(picked).toContain('중앙공원')
    expect(picked).not.toContain('박물관')
    expect(picked).toHaveLength(4)
  })
})

describe('buildEditRequest', () => {
  it('사람이 읽는 분류만 보내고 코드 분류는 빼며 시각을 붙인다', () => {
    const request = buildEditRequest({ text: '점심 바꿔 줘', days: setup().days, activeDay: 0, pool })
    expect(request.days[0][0]).toMatchObject({ name: '박물관', slot: '오전', info: '박물관·전시(실내)' })
    expect(request.days[0][0].time).toMatch(/^09:30~/)
    expect(request.days[0][1].info).toBe('음식점, 한식 해물,생선')
  })
})

describe('describeChange', () => {
  it('옮기기는 같은 날이면 시간대만, 다른 날이면 날짜도 적는다', () => {
    expect(describeChange({ type: 'move', day: 0, fromDay: 0, from: 'A', slot: '저녁' })).toMatchObject({ dayLabel: 'Day 1', after: '저녁' })
    expect(describeChange({ type: 'move', day: 1, fromDay: 0, from: 'A', slot: '저녁' }).after).toBe('Day 2 저녁')
  })
})
