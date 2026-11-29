// ─────────────────────────────────────────────────────────────
// hooks/useTimelineEditor.js — 코스 타임라인 편집(추가 · 순서 바꾸기 · 빼기)
//
// 편집 결과는 currentTimelineDays[일자] = 그 날의 방문 목록 으로 남는다.
// 비어 있으면 아직 손대지 않은 것이고, 그때는 추천 코스(course.days)를 그대로 보여 준다.
//
// 순서를 바꾸거나 뺀 날은 manualOrderDays 에 넣는다. 그 날은 거리 최적화를 건너뛰고
// 사용자가 정한 순서를 그대로 쓴다 — 안 그러면 옮긴 바로 다음 렌더에서 거리 계산이
// 원래 순서로 되돌려 버린다. (hooks/useCourseBuilder.js 의 displayPlaces 참고)
//
// 상태 자체는 App.jsx 가 들고 있다. useCourseBuilder 가 편집 결과를 입력으로 받고,
// 이 훅은 useCourseBuilder 가 만든 course·displayPlaces 를 입력으로 받기 때문이다.
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

import { useCallback } from 'react'

// 화면에 보이는 장소에서 편집 결과로 저장할 필드만 남긴다.
const editablePlace = (place) => ({
  name: place.name,
  location: place.location,
  assignedSlot: place.assignedSlot,
  manual: place.manual,
})

export function useTimelineEditor({
  course,
  displayPlaces,
  selectedDay,
  currentTimelineDays,
  setCurrentTimelineDays,
  setManualOrderDays,
}) {
  // 아직 한 번도 손으로 편집한 적 없으면, 지금 추천 코스(course.days)를 편집 가능한 형태로 복제해
  // 그 자리에서 시작한다. name/location/assignedSlot 만 남기는 이유는 나머지(영업시간·사진 등)는
  // placeByName 으로 다시 채워지기 때문 — course.days 의 스냅샷이 아니라 항상 최신 풀 데이터를 보여준다.
  const editableDaysFromCourse = useCallback(
    () =>
      (course?.days || []).map((day) =>
        // manual·mustVisit 플래그도 같이 넘긴다. 이게 빠지면 좌표 없는 장소(직접 적은 곳)가
        // 거리 최적화 대상으로 들어가 시간대와 무관하게 맨 뒤로 밀려난다.
        day.places.map((place) => ({
          name: place.name,
          location: place.location,
          assignedSlot: place.assignedSlot,
          manual: place.manual,
          mustVisit: place.mustVisit,
        })),
      ),
    [course],
  )

  // 지금 보고 있는 날을 nextPlaces 로 바꾸고, 그 날을 "손으로 정한 순서"로 표시한다.
  const replaceSelectedDay = useCallback(
    (nextPlaces) => {
      const baseDays = currentTimelineDays.length
        ? currentTimelineDays.map((list) => list.slice())
        : editableDaysFromCourse()
      if (!baseDays[selectedDay]) return
      baseDays[selectedDay] = nextPlaces
      setManualOrderDays((prev) => new Set(prev).add(selectedDay))
      setCurrentTimelineDays(baseDays)
    },
    [currentTimelineDays, editableDaysFromCourse, selectedDay, setCurrentTimelineDays, setManualOrderDays],
  )

  // "장소 추가"로 고른 장소(도시 풀에서 골랐거나, geocode 로 좌표만 확보한 곳)를
  // 그 날 일정 맨 뒤에 붙인다. candidate: { name, location?, assignedSlot? }
  const addPlace = useCallback(
    (dayIndex, candidate) => {
      const base = currentTimelineDays.length ? currentTimelineDays : editableDaysFromCourse()
      if (!base[dayIndex]) return
      const next = base.map((list) => list.slice())
      // manual: true 로 표시해 둔다 — 거리 최적화(optimizeRouteOrder)에는 안 넣고, 시간대 자리에
      // 따로 끼워 넣기 위해 추천 코스 장소와 구분해야 한다 (insertManualBySlot 참고).
      next[dayIndex] = [...next[dayIndex], { ...candidate, manual: true }]
      setCurrentTimelineDays(next)
    },
    [currentTimelineDays, editableDaysFromCourse, setCurrentTimelineDays],
  )

  // 카드를 위/아래로 옮긴다. fromIndex/toIndex 는 화면에 보이는 displayPlaces 기준 —
  // 사용자가 실제로 보는 순서와 저장되는 순서가 항상 같아야 하므로 그대로 쓴다.
  const movePlace = useCallback(
    (fromIndex, toIndex) => {
      if (toIndex < 0 || toIndex >= displayPlaces.length || fromIndex === toIndex) return
      const next = displayPlaces.map(editablePlace)
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      replaceSelectedDay(next)
    },
    [displayPlaces, replaceSelectedDay],
  )

  // 카드를 하나 뺀다. index 는 movePlace 와 마찬가지로 displayPlaces 기준.
  const removePlace = useCallback(
    (index) => {
      if (index < 0 || index >= displayPlaces.length) return
      replaceSelectedDay(displayPlaces.filter((_, i) => i !== index).map(editablePlace))
    },
    [displayPlaces, replaceSelectedDay],
  )

  return { addPlace, movePlace, removePlace }
}
