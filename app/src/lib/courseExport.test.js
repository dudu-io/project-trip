import { describe, expect, it } from 'vitest'
import { courseShareText, savedTripPayload } from './courseExport.js'

describe('courseShareText', () => {
  const placeByName = new Map([
    ['불국사', { name: '불국사', slots: ['오전'] }],
    ['교리김밥', { name: '교리김밥', slots: ['점심 맛집'], source: 'kakao', category: '음식점 > 한식' }],
  ])

  it('제목 다음 줄부터 날마다 "[Day n] 시각 장소 → …" 한 줄씩 쓴다', () => {
    const text = courseShareText({
      title: '경주 힐링 여행',
      days: [[{ name: '불국사' }, { name: '교리김밥' }], [{ name: '불국사' }]],
      placeByName,
      dayStartMin: 9 * 60 + 30,
      transport: '자차',
    })
    const [title, day1, day2] = text.split('\n')
    expect(title).toBe('경주 힐링 여행')
    expect(day1).toMatch(/^\[Day 1\] 09:30 불국사 → \d{2}:\d{2} 교리김밥$/)
    expect(day2).toBe('[Day 2] 09:30 불국사')
  })

  it('시간대가 없는 장소는 순서대로 기본 시간대를 받아, 점심 자리는 12시 이후로 밀린다', () => {
    const text = courseShareText({
      title: 't',
      days: [[{ name: '불국사' }, { name: '교리김밥' }]],
      placeByName,
      dayStartMin: 9 * 60,
      transport: '자차',
    })
    const lunch = text.match(/(\d{2}):\d{2} 교리김밥/)
    expect(Number(lunch[1])).toBeGreaterThanOrEqual(12)
  })
})

describe('savedTripPayload', () => {
  it('장소는 이름과 시간대만 남기고, 출발지·숙소가 담긴 meta 는 그대로 둔다', () => {
    const meta = { destination: '경주', tripOrigin: { label: '집' }, tripLodging: { label: '숙소' } }
    const payload = savedTripPayload({
      meta,
      days: [[{ name: '불국사', assignedSlot: '오전', location: { lat: 1, lng: 2 }, photo: 'x' }, { name: '직접 적은 곳' }]],
    })
    expect(payload.meta).toBe(meta)
    expect(payload.days).toEqual([[{ name: '불국사', assignedSlot: '오전' }, { name: '직접 적은 곳', assignedSlot: null }]])
  })
})
