import { describe, expect, it } from 'vitest'
import { describeIntent, nextStepForIntent, planDates } from './tripIntent.js'

const TODAY = '2026-12-21'

describe('nextStepForIntent', () => {
  it('처음으로 비어 있는 단계로 보낸다', () => {
    expect(nextStepForIntent({})).toBe('themes')
    expect(nextStepForIntent({ theme: 'food' })).toBe('budget')
    expect(nextStepForIntent({ theme: 'food', budget: '보통' })).toBe('dates')
    expect(nextStepForIntent({ theme: 'food', budget: '보통', startDate: TODAY })).toBe('origin')
  })

  it('예산을 알아도 테마가 없으면 테마부터', () => {
    expect(nextStepForIntent({ budget: '보통', startDate: TODAY })).toBe('themes')
  })
})

describe('planDates', () => {
  it('출발일과 박 수로 귀가일·기간을 정한다', () => {
    expect(planDates({ startDate: '2026-12-26', nights: 1 }, TODAY))
      .toEqual({ startDate: '2026-12-26', endDate: '2026-12-27', durationLabel: '1박 2일' })
  })

  it('출발일을 모르면 오늘부터, 박 수를 모르면 당일', () => {
    expect(planDates({ nights: 2 }, TODAY)).toEqual({ startDate: TODAY, endDate: '2026-12-23', durationLabel: '2박 3일' })
    expect(planDates({}, TODAY)).toEqual({ startDate: TODAY, endDate: TODAY, durationLabel: '당일' })
  })

  it('지난 날짜가 오면 오늘로 당긴다', () => {
    expect(planDates({ startDate: '2026-12-20', nights: 0 }, TODAY).startDate).toBe(TODAY)
  })
})

describe('describeIntent', () => {
  it('알아낸 조건만 칩으로 만든다', () => {
    const chips = describeIntent({
      destination: '경주', startDate: '2026-12-26', nights: 1, theme: 'food',
      budget: null, transport: '대중교통', mustVisit: ['한정식 집'],
    })
    expect(chips.map((chip) => `${chip.label}:${chip.value}`)).toEqual([
      '여행지:경주', '출발:12/26 (토)', '기간:1박 2일', '테마:맛집따라', '이동:대중교통', '꼭 갈 곳:한정식 집',
    ])
  })

  it('당일(0박)도 칩으로 보인다', () => {
    expect(describeIntent({ nights: 0 })).toEqual([{ key: 'nights', label: '기간', value: '당일' }])
  })
})
