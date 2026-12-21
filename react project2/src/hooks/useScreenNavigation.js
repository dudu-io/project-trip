// ─────────────────────────────────────────────────────────────
// hooks/useScreenNavigation.js — 화면 전환과 브라우저 뒤로가기
//
// 라우터 라이브러리 없이 screen 문자열 하나로 화면을 갈아 끼운다.
// 대신 History API 와 직접 맞춰 두어 브라우저 뒤로/앞으로 버튼도 동작한다.
// slideTo 는 지금 화면을 슬라이드로 내보낸 뒤(leaving) 다음 화면으로 바꾼다.
// (원래 App.jsx 안에 있던 코드를 그대로 옮겨 왔다.)
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react'

export function useScreenNavigation(restoredScreen) {
  const [screen, setScreen] = useState(restoredScreen)
  const [leaving, setLeaving] = useState(false)

  // 브라우저 뒤로/앞으로 버튼으로도 화면(screen)이 넘어가도록 History API 와 동기화한다.
  // popstate 로 들어온 화면 변경은 다시 pushState 하지 않도록 플래그로 걸러낸다.
  const skipHistoryPush = useRef(false)
  // 회원 탈퇴 처리 중에는 화면을 떠나면 결과(성공·실패)를 볼 수 없어서 화면 이동을 잠근다.
  const [accountBusy, setAccountBusy] = useState(false)
  const accountBusyRef = useRef(false)
  const handleAccountBusy = useCallback((busy) => {
    accountBusyRef.current = busy
    setAccountBusy(busy)
  }, [])
  useEffect(() => {
    window.history.replaceState({ screen: restoredScreen }, '')
    const onPopState = (event) => {
      if (accountBusyRef.current) {
        // 뒤로 가기를 눌러도 그 자리에 남도록, 방금 빠져나온 항목을 다시 쌓는다.
        window.history.pushState({ screen: 'account' }, '')
        return
      }
      skipHistoryPush.current = true
      setLeaving(false)
      setScreen(event.state?.screen || 'home')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [restoredScreen])
  useEffect(() => {
    if (skipHistoryPush.current) {
      skipHistoryPush.current = false
      return
    }
    if (window.history.state?.screen === screen) return
    window.history.pushState({ screen }, '')
  }, [screen])

  // 현재 화면을 슬라이드로 내보내고 다음 화면을 슬라이드로 들여온다. (홈 -> 여행지 목록 -> 테마 목록)
  const slideTo = (next) => {
    if (screen === next) return
    setLeaving(true)
    window.setTimeout(() => {
      setScreen(next)
      setLeaving(false)
    }, 380)
  }

  return { screen, setScreen, leaving, slideTo, accountBusy, handleAccountBusy }
}
