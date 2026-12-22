// ─────────────────────────────────────────────────────────────
// hooks/useTripIntent.js — 문장 하나를 서버에 보내 여행 조건으로 받아 오기
//
// status: idle(아직 안 보냄) → loading(읽는 중) → done(조건 받음) / error(실패)
// 새 문장을 보내면 이전 요청은 취소하고, 화면을 떠나도 취소한다.
// 그래서 늦게 도착한 옛 답이 새 답을 덮어쓰지 않는다.
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchTripIntent } from '../lib/api.js'

const IDLE = { status: 'idle', intent: null, message: '' }

export function useTripIntent() {
  const [state, setState] = useState(IDLE)
  const controllerRef = useRef(null)

  useEffect(() => () => controllerRef.current?.abort(), [])

  const submit = useCallback(async (text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setState({ status: 'loading', intent: null, message: '' })
    try {
      const intent = await fetchTripIntent(trimmed, { signal: controller.signal })
      if (!controller.signal.aborted) setState({ status: 'done', intent, message: '' })
    } catch (error) {
      if (controller.signal.aborted) return
      // 서버가 꺼져 있으면 fetch 가 "Failed to fetch" 같은 영어 문구를 던진다. 그건 보여 주지 않는다.
      const message = error instanceof TypeError ? '서버에 연결하지 못했어요. 위에서 직접 골라 주세요.' : error.message
      setState({ status: 'error', intent: null, message })
    }
  }, [])

  const reset = useCallback(() => {
    controllerRef.current?.abort()
    setState(IDLE)
  }, [])

  return { ...state, submit, reset }
}
