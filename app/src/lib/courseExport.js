// ─────────────────────────────────────────────────────────────
// lib/courseExport.js — 코스를 밖으로 내보내는 모양 만들기
//
// 코스 화면의 두 버튼이 쓰는 순수 함수다.
//   courseShareText(...)   "공유" — 클립보드에 넣을 한 줄 요약 텍스트
//   savedTripPayload(...)  "저장" — "내 여행"에 보낼 payload
//
// 화면 상태와 떨어뜨려 둔 이유: 무엇을 내보내는지가 테스트로 고정돼야 해서다.
// 예전에 출발지·숙소를 payload 에 빠뜨려, 다시 열면 동선의 시작점이 사라진 적이 있다.
//
// 쓰는 곳: hooks/useCourseActions.js
// ─────────────────────────────────────────────────────────────

import { SLOT_LABELS } from '../data/travelOptions.js'
import { formatClock, scheduleDay } from './schedule.js'

// days: 날마다 방문 목록. 편집 결과에는 이름·좌표·시간대만 있으므로 placeByName 에서
// 영업시간·종류 같은 나머지 정보를 다시 채워야 도착 시각이 화면과 같게 계산된다.
export function courseShareText({ title, days, placeByName, dayStartMin, transport }) {
  const body = days
    .map((dayPlaces, d) => {
      const timed = scheduleDay(
        dayPlaces.map((place, index) => ({
          ...placeByName.get(place.name),
          ...place,
          assignedSlot: place.assignedSlot || SLOT_LABELS[Math.min(index, SLOT_LABELS.length - 1)],
        })),
        { dayStartMin, transport },
      )
      const line = timed.map((place) => `${formatClock(place.arriveMin)} ${place.name}`).join(' → ')
      return `[Day ${d + 1}] ${line}`
    })
    .join('\n')
  return `${title}\n${body}`
}

// 저장할 때는 장소 이름과 시간대만 남긴다. 나머지는 다시 열 때 최신 장소 풀에서 채운다.
//
// meta 에는 출발지·숙소(tripOrigin·tripLodging)도 들어간다. days 에는 들르는 장소만 있어서,
// 이게 없으면 다시 열었을 때 동선의 시작점·끝점이 사라진다. "내 여행"은 본인만 보는 기록이라
// 주소를 담아도 된다 — 커뮤니티 공유 쪽은 집 주소가 공개될 수 있어 서버가 공유 글을
// 저장·응답할 때 뺀다(server/communityStore.js 의 withoutAddresses).
export function savedTripPayload({ meta, days }) {
  return {
    meta,
    days: days.map((dayPlaces) =>
      dayPlaces.map((place) => ({ name: place.name, assignedSlot: place.assignedSlot || null })),
    ),
  }
}
