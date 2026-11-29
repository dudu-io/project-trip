// ─────────────────────────────────────────────────────────────
// hooks/useTripSessionSync.js — 코스 화면의 작업 상태를 로컬 스냅샷으로 남기기
//
// 코스 화면에 머무는 동안 조건·편집 결과·보던 날을 lib/tripSession.js 로 저장한다.
// 새로고침하거나 실수로 탭을 닫았다 다시 열어도 보던 코스와 손으로 바꿔 놓은 순서가
// 그대로 돌아온다.
//
// 홈·목적지 화면으로 나가는 건 '새 여행을 시작한다'는 뜻이라 스냅샷을 지운다 — 안 그러면
// 홈에서 새로고침했는데 지난 코스가 튀어나온다. 그 밖의 화면(내 여행·커뮤니티 등)에서는
// 손대지 않아, 다녀와서 새로고침해도 편집이 살아 있게 한다.
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

import { useEffect } from 'react'
import { clearTripSession, saveTripSession } from '../lib/tripSession.js'

// snapshot: { meta, edits, view } — JSON 으로 바로 내보낼 수 있는 값만 담는다(Set 은 배열로).
export function useTripSessionSync(screen, snapshot) {
  // 매 렌더 새로 만들어지는 객체라 내용으로 비교한다. 값이 같으면 다시 저장하지 않는다.
  const serialized = JSON.stringify(snapshot)

  useEffect(() => {
    if (screen === 'home' || screen === 'destinations') {
      clearTripSession()
      return
    }
    if (screen !== 'course') return
    saveTripSession({ screen, ...JSON.parse(serialized) })
  }, [screen, serialized])
}
