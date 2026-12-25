// ─────────────────────────────────────────────────────────────
// lib/tripsApi.js — "내 여행" 저장·조회·수정·이름변경·삭제
//
// 코스 하나를 payload(JSON) 통째로 저장한다. 장소 단위 레코드가 아니라
// 코스 전체가 한 덩어리다 — 이 선택의 장단점은 ROADMAP.md 에 적어 두었다.
//
// 쓰는 곳: MyTripsScreen · CourseDetail (저장 버튼)
// ─────────────────────────────────────────────────────────────

// "내 여행" — 로그인 사용자가 저장한 여행 동선 API. 모든 요청에 Supabase 액세스 토큰을 함께 보낸다.
import { authedRequest as request } from './apiClient.js'

export async function listTrips() {
  const data = await request('/api/trips')
  return data.trips || []
}

export async function saveTrip({ title, city, dayCount, payload }) {
  const data = await request('/api/trips', {
    method: 'POST',
    body: JSON.stringify({ title, city, dayCount, payload }),
  })
  return data.trip
}

// 저장한 여행의 내용을 바꾼다. baseUpdatedAt 은 내가 마지막으로 본 저장 시각 —
// 그 사이 다른 기기가 저장했으면 서버가 409 로 거절한다. null 이면 비교 없이 덮어쓴다.
export async function updateTrip(id, { payload, baseUpdatedAt }) {
  const data = await request(`/api/trips/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ payload, baseUpdatedAt }),
  })
  return data.trip
}

export async function renameTrip(id, title) {
  await request(`/api/trips/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) })
}

export async function deleteTrip(id) {
  await request(`/api/trips/${id}`, { method: 'DELETE' })
}
