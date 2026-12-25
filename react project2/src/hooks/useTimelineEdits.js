// ─────────────────────────────────────────────────────────────
// hooks/useTimelineEdits.js — 코스 화면에서 장소를 추가·이동·빼기
//
// 편집 결과는 currentTimelineDays(날짜별 방문 목록)에 담긴다. 아직 손댄 적이 없으면
// 추천 코스(course.days)를 편집할 수 있는 모양으로 복제해서 그 위에서 고친다.
// 순서를 직접 바꾼 날은 manualOrderDays 에 적어 두어 자동 거리 최적화에서 뺀다.
// (원래 App.jsx 안에 있던 코드를 그대로 옮겨 왔다.)
// ─────────────────────────────────────────────────────────────

import { useCallback } from 'react'

export function useTimelineEdits({
  course,
  displayPlaces,
  selectedDay,
  currentTimelineDays,
  setCurrentTimelineDays,
  setManualOrderDays,
}) {
  const handleTimelineDaysChange = useCallback((nextDays) => {
    setCurrentTimelineDays(nextDays)
  }, [setCurrentTimelineDays])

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

  // 코스 화면에서 "장소 추가"로 고른 장소(도시 풀에서 골랐거나, geocode 로 좌표만 확보한 곳)를
  // 그 날 일정 맨 뒤에 붙인다. candidate: { name, location?, assignedSlot? }
  const handleAddPlace = useCallback((dayIndex, candidate) => {
    const base = currentTimelineDays.length ? currentTimelineDays : editableDaysFromCourse()
    if (!base[dayIndex]) return
    const next = base.map((list) => list.slice())
    // manual: true 로 표시해 둔다 — 거리 최적화(optimizeRouteOrder)에는 안 넣고, 시간대 자리에
    // 따로 끼워 넣기 위해 추천 코스 장소와 구분해야 한다 (insertManualBySlot 참고).
    next[dayIndex] = [...next[dayIndex], { ...candidate, manual: true }]
    handleTimelineDaysChange(next)
  }, [currentTimelineDays, editableDaysFromCourse, handleTimelineDaysChange])

  // 지금 보고 있는 날(selectedDay)에서 카드를 위/아래로 옮긴다. fromIndex/toIndex 는 화면에 보이는
  // displayPlaces 기준 — 사용자가 실제로 보는 순서와 저장되는 순서가 항상 같아야 하므로 그대로 쓴다.
  const handleMovePlace = useCallback((fromIndex, toIndex) => {
    if (toIndex < 0 || toIndex >= displayPlaces.length || fromIndex === toIndex) return
    const next = displayPlaces.map((place) => ({
      name: place.name,
      location: place.location,
      assignedSlot: place.assignedSlot,
      manual: place.manual,
      mustVisit: place.mustVisit,
    }))
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)

    const baseDays = currentTimelineDays.length ? currentTimelineDays.map((list) => list.slice()) : editableDaysFromCourse()
    if (!baseDays[selectedDay]) return
    baseDays[selectedDay] = next
    setManualOrderDays((prev) => {
      const nextSet = new Set(prev)
      nextSet.add(selectedDay)
      return nextSet
    })
    handleTimelineDaysChange(baseDays)
  }, [displayPlaces, currentTimelineDays, editableDaysFromCourse, selectedDay, handleTimelineDaysChange, setManualOrderDays])

  // 지금 보고 있는 날에서 카드를 하나 뺀다. index 는 onMovePlace와 마찬가지로 displayPlaces 기준.
  const handleRemovePlace = useCallback((index) => {
    if (index < 0 || index >= displayPlaces.length) return
    const next = displayPlaces
      .filter((_, i) => i !== index)
      .map((place) => ({
        name: place.name,
        location: place.location,
        assignedSlot: place.assignedSlot,
        manual: place.manual,
        mustVisit: place.mustVisit,
      }))

    const baseDays = currentTimelineDays.length ? currentTimelineDays.map((list) => list.slice()) : editableDaysFromCourse()
    if (!baseDays[selectedDay]) return
    baseDays[selectedDay] = next
    setManualOrderDays((prev) => {
      const nextSet = new Set(prev)
      nextSet.add(selectedDay)
      return nextSet
    })
    handleTimelineDaysChange(baseDays)
  }, [displayPlaces, currentTimelineDays, editableDaysFromCourse, selectedDay, handleTimelineDaysChange, setManualOrderDays])

  return { editableDaysFromCourse, handleAddPlace, handleMovePlace, handleRemovePlace }
}
