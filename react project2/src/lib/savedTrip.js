// ─────────────────────────────────────────────────────────────
// lib/savedTrip.js — "내 여행"에 저장하는 모양 만들기 · 다시 읽기
//
// payload 는 세 부분이다.
//   meta   여행 조건 (여행지·테마·날짜·교통편 …)
//   days   화면에 보이던 순서의 장소 이름과 시간대 — 목록 미리보기·커뮤니티 공유용
//   edits  손으로 고친 편집 상태 그대로 — 다른 기기에서 "이어서 편집하기"용
//
// days 만으로는 편집을 되살릴 수 없어서 edits 를 따로 둔다. 직접 추가한 장소의 좌표와
// "이 날은 순서를 손으로 바꿨다"는 표시가 days 에는 없기 때문이다.
// edits 는 본인만 보는 정보라, 커뮤니티에 공유할 때 서버가 뺀다(communityStore.withoutPrivate).
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

export function buildTripPayload({ meta, scheduledDays, timelineDays, manualOrderDays }) {
  return {
    meta,
    days: scheduledDays.map((places) =>
      places.map((place) => ({ name: place.name, assignedSlot: place.assignedSlot || null })),
    ),
    edits: { timelineDays, manualOrderDays: [...manualOrderDays].sort((a, b) => a - b) },
  }
}

// 자동 저장이 "바뀐 게 있는지" 비교하는 값. days 는 장소 풀이 갱신되면 사용자가 손대지 않아도
// 순서가 달라질 수 있어서 빼고, 사용자가 직접 정한 조건과 편집만 본다.
export function tripPayloadKey(payload) {
  return JSON.stringify([payload.meta, payload.edits])
}

const isPlaceList = (list) => Array.isArray(list) && list.every((place) => place && typeof place.name === 'string')

// 저장된 payload 에서 편집 상태를 꺼낸다.
// edits 가 생기기 전에 저장한 여행(과 커뮤니티에서 담아 온 코스)은 days 순서를 그대로 쓴다.
// 이때 모든 날을 "순서를 직접 정한 날"로 표시해야 자동 거리 최적화가 저장된 순서를 바꾸지 않는다.
export function readTripEdits(payload) {
  const saved = payload?.edits
  if (Array.isArray(saved?.timelineDays) && saved.timelineDays.length && saved.timelineDays.every(isPlaceList)) {
    return {
      timelineDays: saved.timelineDays,
      manualOrderDays: Array.isArray(saved.manualOrderDays) ? saved.manualOrderDays.filter(Number.isInteger) : [],
    }
  }
  const days = Array.isArray(payload?.days) && payload.days.every(isPlaceList) ? payload.days : []
  return { timelineDays: days, manualOrderDays: days.map((_, index) => index) }
}
