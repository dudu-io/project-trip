// ─────────────────────────────────────────────────────────────
// hooks/useScreenNavigation.js — 화면 전환 + 브라우저 뒤로가기
//
// 라우터 라이브러리 없이 screen 문자열 하나로 화면을 갈아 끼운다. 대신 History API 와
// 직접 동기화해서 브라우저 뒤로/앞으로 버튼으로도 화면이 넘어가게 한다.
//
//   setScreen(next)  바로 바꾼다
//   slideTo(next)    지금 화면을 슬라이드로 내보낸 뒤(leaving) 다음 화면으로 바꾼다
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react'

// 화면이 빠져나가는 CSS 애니메이션 길이와 맞춘 값.
const SLIDE_OUT_MS = 380

export function useScreenNavigation(initialScreen) {
  const [screen, setScreen] = useState(initialScreen)
  const [leaving, setLeaving] = useState(false)

  // popstate 로 들어온 화면 변경은 다시 pushState 하지 않도록 플래그로 걸러낸다.
  const skipHistoryPush = useRef(false)
  useEffect(() => {
    window.history.replaceState({ screen: initialScreen }, '')
    const onPopState = (event) => {
      skipHistoryPush.current = true
      setLeaving(false)
      setScreen(event.state?.screen || 'home')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [initialScreen])
  useEffect(() => {
    if (skipHistoryPush.current) {
      skipHistoryPush.current = false
      return
    }
    if (window.history.state?.screen === screen) return
    window.history.pushState({ screen }, '')
  }, [screen])

  const slideTo = (next) => {
    if (screen === next) return
    setLeaving(true)
    window.setTimeout(() => {
      setScreen(next)
      setLeaving(false)
    }, SLIDE_OUT_MS)
  }

  return { screen, setScreen, leaving, slideTo }
}
