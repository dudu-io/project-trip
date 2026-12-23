// ─────────────────────────────────────────────────────────────
// lib/dayPlan.js — 하루치 방문 목록을 화면에 보이는 순서와 시각으로 정리하기
//
// 편집 결과(currentTimelineDays)에는 이름·시간대 정도만 있다. 여기서 장소 풀 정보와 합치고,
// 동선 순서를 정하고, 도착 시각을 매긴다. 화면(useCourseBuilder)과 말로 고치기(courseEdit)가
// 같은 함수를 써야 "미리 본 결과"와 "바뀐 뒤 화면"이 어긋나지 않는다.
// ─────────────────────────────────────────────────────────────

import { SLOT_LABELS } from '../data/travelOptions.js'
import { insertManualBySlot } from './course.js'
import { optimizeRouteOrderBySlot } from './geo.js'
import { scheduleDay } from './schedule.js'

export function arrangeDay(places, { placeByName, anchors = {}, manualOrder = false, dayStartMin, transport }) {
  const merged = places.map((place, index) => ({
    ...placeByName.get(place.name),
    ...place,
    assignedSlot: place.assignedSlot || SLOT_LABELS[Math.min(index, SLOT_LABELS.length - 1)],
  }))
  // 사용자가 이 날의 순서를 위/아래 버튼으로 직접 바꿨으면, 거리 최적화를 건너뛰고
  // 저장된 순서를 그대로 쓴다 — 안 그러면 바로 다음 렌더에서 최적화가 되돌려버린다.
  if (manualOrder) return scheduleDay(merged, { dayStartMin, transport })

  // 거리 최적화(optimizeRouteOrderBySlot)는 추천 코스 장소만 대상으로 한다. 직접 추가한 장소를
  // 같이 넣으면 좌표가 가깝다는 이유만으로 시간대 라벨과 무관하게 아무 자리에나 꽂힌다.
  const recommended = merged.filter((place) => !place.manual)
  const manual = merged.filter((place) => place.manual)
  return scheduleDay(insertManualBySlot(optimizeRouteOrderBySlot(recommended, anchors), manual), { dayStartMin, transport })
}
