import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearTripIntentCache, extractTripIntent, normalizeTripIntent, todayInKorea } from './tripIntent.js'

const TODAY = '2026-12-21'

describe('normalizeTripIntent', () => {
  it('앱에 있는 값은 그대로 둔다', () => {
    const intent = normalizeTripIntent({
      destination: '경주', destinationCandidates: [], startDate: '2026-12-26', nights: 1,
      theme: 'food', budget: '보통', transport: '대중교통', mustVisit: ['한정식 집'],
    }, TODAY)
    expect(intent).toEqual({
      destination: '경주', destinationCandidates: [], startDate: '2026-12-26', nights: 1,
      theme: 'food', budget: '보통', transport: '대중교통', mustVisit: ['한정식 집'],
    })
  })

  it('목록 밖 값은 빈칸으로 바꾼다', () => {
    const intent = normalizeTripIntent({
      destination: '해운대', theme: 'healing', budget: '아주 비쌈', transport: '비행기', nights: 7,
    }, TODAY)
    expect(intent).toMatchObject({ destination: null, theme: null, budget: null, transport: null, nights: null })
  })

  it('지난 날짜·없는 날짜·1년 넘게 뒤 날짜는 버린다', () => {
    expect(normalizeTripIntent({ startDate: '2026-12-20' }, TODAY).startDate).toBeNull()
    expect(normalizeTripIntent({ startDate: '2027-02-30' }, TODAY).startDate).toBeNull()
    expect(normalizeTripIntent({ startDate: '2028-01-05' }, TODAY).startDate).toBeNull()
    expect(normalizeTripIntent({ startDate: '12/26' }, TODAY).startDate).toBeNull()
    expect(normalizeTripIntent({ startDate: TODAY }, TODAY).startDate).toBe(TODAY)
  })

  it('박 수는 0~3 정수만 받는다', () => {
    expect(normalizeTripIntent({ nights: 0 }, TODAY).nights).toBe(0)
    expect(normalizeTripIntent({ nights: 3 }, TODAY).nights).toBe(3)
    expect(normalizeTripIntent({ nights: 1.5 }, TODAY).nights).toBeNull()
    expect(normalizeTripIntent({ nights: -1 }, TODAY).nights).toBeNull()
  })

  it('꼭 갈 곳은 다듬고 중복·긴 글을 빼고 5개까지만', () => {
    const intent = normalizeTripIntent({
      mustVisit: [' 불국사 ', '불국사', '', 3, 'x'.repeat(31), '첨성대', '대릉원', '황리단길', '보문호', '동궁과 월지'],
    }, TODAY)
    expect(intent.mustVisit).toEqual(['불국사', '첨성대', '대릉원', '황리단길', '보문호'])
  })

  it('여행지 후보는 여행지를 못 정했을 때만, 목록 안에서 3곳까지', () => {
    expect(normalizeTripIntent({ destination: '부산', destinationCandidates: ['여수'] }, TODAY).destinationCandidates).toEqual([])
    expect(normalizeTripIntent({ destinationCandidates: ['여수', '파리', '여수', '통영', '남해', '거제'] }, TODAY)
      .destinationCandidates).toEqual(['여수', '통영', '남해'])
  })

  it('이상한 답이 와도 빈 조건으로 돌려준다', () => {
    expect(normalizeTripIntent(null, TODAY)).toEqual({
      destination: null, destinationCandidates: [], startDate: null, nights: null,
      theme: null, budget: null, transport: null, mustVisit: [],
    })
  })
})

describe('todayInKorea', () => {
  it('UTC 로 전날 밤이어도 한국 날짜를 쓴다', () => {
    expect(todayInKorea(Date.parse('2026-12-20T16:30:00Z'))).toBe('2026-12-21')
  })
})

describe('extractTripIntent', () => {
  beforeEach(() => clearTripIntentCache())

  it('오늘 날짜를 프롬프트에 넣고, 같은 문장은 다시 묻지 않는다', async () => {
    const generate = vi.fn().mockResolvedValue({ text: JSON.stringify({ destination: '경주', nights: 1 }) })
    const first = await extractTripIntent('경주 1박', { today: TODAY, generate })
    const second = await extractTripIntent('경주 1박', { today: TODAY, generate })
    expect(first).toMatchObject({ destination: '경주', nights: 1 })
    expect(second).toBe(first)
    expect(generate).toHaveBeenCalledTimes(1)
    expect(generate.mock.calls[0][0].contents).toContain('오늘은 2026-12-21 (월요일)')
    expect(generate.mock.calls[0][1]).toBe(2)
  })

  it('JSON 이 아닌 답이면 오류를 던진다', async () => {
    const generate = vi.fn().mockResolvedValue({ text: 'not json' })
    await expect(extractTripIntent('아무 말', { today: TODAY, generate })).rejects.toThrow()
  })
})
