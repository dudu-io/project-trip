// ─────────────────────────────────────────────────────────────
// lib/tripAutosave.js — 저장한 여행의 자동 저장기 (React 없이 도는 순수 로직)
//
// 편집할 때마다 바로 보내지 않고, 손을 멈추면 마지막 상태 한 번만 보낸다.
// 한 번에 하나씩만 보내서 늦게 도착한 옛 저장이 새 저장을 덮는 일이 없다.
//
// 서버에는 "내가 마지막으로 본 저장 시각(updatedAt)"을 함께 보낸다. 그 사이 다른 기기가
// 저장했으면 서버가 409 로 거절하고, 여기서는 'conflict' 로 멈춰 사용자에게 물어본다.
// 마지막에 저장한 쪽이 조용히 이기면 다른 기기에서 고친 내용이 말없이 사라지기 때문이다.
//
// 상태: pending(곧 저장) · saving · saved · failed · login(401) · conflict(409) · gone(404)
//
// 쓰는 곳: hooks/useTripAutosave.js
// ─────────────────────────────────────────────────────────────

const STATE_BY_STATUS = { 401: 'login', 404: 'gone', 409: 'conflict' }
// 사용자가 고르기 전에는 다시 보내면 안 되는 상태.
const NEEDS_CHOICE = new Set(['conflict', 'gone'])

export function createTripAutosaver({ save, delayMs = 1200 }) {
  // 여행 id -> { updatedAt, syncedKey, latestKey, pending, blocked }
  const trips = new Map()
  const listeners = new Set()
  let timer = null
  let running = null

  const emit = (id, trip, state) => {
    // 저장하는 동안 같은 여행을 새로 열었으면(track) 옛 저장의 결과는 알리지 않는다.
    if (trips.get(id) !== trip) return
    listeners.forEach((listener) => listener({ id, state, updatedAt: trip.updatedAt, syncedKey: trip.syncedKey }))
  }

  async function drain() {
    for (;;) {
      const next = [...trips].find(([, trip]) => trip.pending && !trip.blocked)
      if (!next) return
      const [id, trip] = next
      const job = trip.pending
      trip.pending = null
      emit(id, trip, 'saving')
      try {
        const saved = await save(id, { payload: job.payload, baseUpdatedAt: trip.updatedAt })
        trip.updatedAt = saved.updatedAt
        trip.syncedKey = job.key
        emit(id, trip, trip.pending ? 'pending' : 'saved')
      } catch (error) {
        // 보내지 못한 내용을 버리지 않는다. 그 사이 더 고쳤으면 새 내용이 이미 들어 있다.
        trip.pending ||= job
        trip.blocked = STATE_BY_STATUS[error?.status] || 'failed'
        emit(id, trip, trip.blocked)
      }
    }
  }

  // 기다리지 않고 지금 보낸다. 보낼 것이 다 끝나면 끝나는 Promise 를 돌려준다.
  function flush() {
    clearTimeout(timer)
    timer = null
    running ||= drain().finally(() => {
      running = null
    })
    return running
  }

  function retry(id) {
    const trip = trips.get(id)
    if (!trip) return Promise.resolve()
    trip.blocked = null
    return flush()
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    has: (id) => trips.has(id),
    // 이 여행을 자동 저장 대상으로 삼는다. syncedKey 가 null 이면 처음 들어오는 내용을 "저장된 상태"로 본다.
    track(id, { updatedAt, syncedKey = null }) {
      trips.set(id, { updatedAt, syncedKey, latestKey: syncedKey, pending: null, blocked: null })
    },
    push(id, { key, payload }) {
      const trip = trips.get(id)
      if (!trip) return
      if (trip.latestKey === null) {
        trip.latestKey = key
        trip.syncedKey = key
        emit(id, trip, 'saved')
        return
      }
      if (trip.latestKey === key) {
        // 바뀐 건 없지만 로그인이 풀려 못 보낸 내용이 남아 있으면 다시 보낸다.
        if (trip.blocked === 'login') retry(id)
        return
      }
      trip.latestKey = key
      trip.pending = { key, payload }
      if (NEEDS_CHOICE.has(trip.blocked)) return
      trip.blocked = null
      emit(id, trip, 'pending')
      clearTimeout(timer)
      timer = setTimeout(flush, delayMs)
    },
    flush,
    retry,
    // 연결이 돌아왔을 때 부른다. 사용자의 선택이 필요한 상태는 건드리지 않는다.
    retryFailed() {
      trips.forEach((trip) => {
        if (trip.blocked === 'failed') trip.blocked = null
      })
      return flush()
    },
    // 충돌했을 때 "지금 내용으로 덮어쓰기". 기준 시각 없이 보내면 서버가 비교하지 않는다.
    overwrite(id) {
      const trip = trips.get(id)
      if (trip) trip.updatedAt = null
      return retry(id)
    },
  }
}
