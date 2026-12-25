// ─────────────────────────────────────────────────────────────
// hooks/useTripAutosave.js — 저장한 여행을 고치면 서버에 자동으로 다시 저장
//
// activeTrip 은 "지금 코스 화면이 내 여행의 어느 것인지"다. 없으면(아직 저장 안 한 코스)
// 아무것도 보내지 않는다. 실제 저장 순서·충돌 처리는 lib/tripAutosave.js 가 맡는다.
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react'
import { createTripAutosaver } from '../lib/tripAutosave.js'
import { updateTrip } from '../lib/tripsApi.js'

// draft: { key, payload } | null (장소 풀을 아직 못 받았으면 null)
export function useTripAutosave({ user, screen, activeTrip, setActiveTrip, draft }) {
  const [saver] = useState(() => createTripAutosaver({ save: updateTrip }))
  const [sync, setSync] = useState({ id: null, state: 'saved' })

  useEffect(
    () =>
      saver.subscribe(({ id, state, updatedAt, syncedKey }) => {
        setSync({ id, state })
        // 새로고침해도 이어지도록 마지막 저장 시각과 내용을 activeTrip(로컬 스냅샷에 담긴다)에 남긴다.
        setActiveTrip((prev) => (prev?.id === id ? { ...prev, updatedAt, syncedKey } : prev))
      }),
    [saver, setActiveTrip],
  )

  const id = activeTrip?.id || null
  useEffect(() => {
    if (!id || !draft || !user) return
    // 새로고침으로 되살아난 여행은 여기서 처음 등록된다.
    if (!saver.has(id)) saver.track(id, activeTrip)
    saver.push(id, draft)
  }, [saver, id, activeTrip, draft, user])

  // 코스 화면을 떠나면 기다리지 않고 바로 저장한다.
  useEffect(() => {
    if (screen !== 'course') saver.flush()
  }, [saver, screen])

  useEffect(() => {
    const onOnline = () => saver.retryFailed()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [saver])

  return { saver, syncState: sync.id === id ? sync.state : 'saved' }
}
