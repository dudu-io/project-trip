import { describe, expect, it } from 'vitest'
import { buildTripPayload, readTripEdits, tripPayloadKey } from './savedTrip.js'

const meta = { destination: '경주' }
const timelineDays = [[{ name: '불국사', assignedSlot: '오전' }, { name: '직접 추가', location: { lat: 35, lng: 129 }, manual: true }]]
const build = (extra) =>
  buildTripPayload({ meta, scheduledDays: timelineDays, timelineDays, manualOrderDays: new Set([1, 0]), ...extra })

describe('저장한 여행 다시 읽기', () => {
  it('저장했다가 읽으면 직접 추가한 장소의 좌표와 순서 고정까지 그대로다', () => {
    const saved = JSON.parse(JSON.stringify(build()))
    expect(readTripEdits(saved)).toEqual({ timelineDays, manualOrderDays: [0, 1] })
  })

  it('공유에 쓰는 days 에는 이름과 시간대만 담는다', () => {
    expect(build().days[0][1]).toEqual({ name: '직접 추가', assignedSlot: null })
  })

  it('edits 가 없는 예전 저장본은 days 순서를 고정해서 연다', () => {
    const days = [[{ name: 'A' }], [{ name: 'B' }]]
    expect(readTripEdits({ days })).toEqual({ timelineDays: days, manualOrderDays: [0, 1] })
  })

  it('깨진 저장본은 빈 편집으로 본다', () => {
    const empty = { timelineDays: [], manualOrderDays: [] }
    expect(readTripEdits(null)).toEqual(empty)
    expect(readTripEdits({ days: [1], edits: { timelineDays: [[null]] } })).toEqual(empty)
  })

  it('화면 순서(days)만 달라진 것은 바뀐 것으로 치지 않는다', () => {
    expect(tripPayloadKey(build({ scheduledDays: [[]] }))).toBe(tripPayloadKey(build()))
    expect(tripPayloadKey(build({ timelineDays: [[]] }))).not.toBe(tripPayloadKey(build()))
  })
})
