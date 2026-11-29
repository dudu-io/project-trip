// ─────────────────────────────────────────────────────────────
// hooks/useCourseActions.js — 코스 화면의 "공유" · "저장" 버튼
//
// 버튼 문구가 잠깐 결과를 보여 줬다가(복사됨 / 저장됨 ✓ / 로그인 필요 …) 원래대로
// 돌아오는 상태까지 여기서 맡는다. 내보낼 모양 자체는 lib/courseExport.js 가 만든다.
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react'
import { courseShareText, savedTripPayload } from '../lib/courseExport.js'
import { saveTrip } from '../lib/tripsApi.js'

// 저장 버튼의 평상시 문구.
export const SAVE_LABEL = '현재 여행 코스 저장'
const SHARE_LABEL = '공유'

// 결과 문구를 잠깐 보여 준 뒤 기본 문구로 되돌리는 상태 하나.
function useFlashLabel(initial, holdMs) {
  const [label, setLabel] = useState(initial)
  const timer = useRef(null)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const flash = (text) => {
    window.clearTimeout(timer.current)
    setLabel(text)
    timer.current = window.setTimeout(() => setLabel(initial), holdMs)
  }
  return [label, setLabel, flash]
}

export function useCourseActions({
  user,
  onRequireLogin,
  title,
  cityKey,
  dayCount,
  meta,
  shareDays,
  saveDays,
  placeByName,
  dayStartMin,
  transport,
}) {
  const [shareLabel, , flashShare] = useFlashLabel(SHARE_LABEL, 1400)
  const [saveLabel, setSaveLabel, flashSave] = useFlashLabel(SAVE_LABEL, 1800)

  const shareCourse = async () => {
    const text = courseShareText({ title, days: shareDays, placeByName, dayStartMin, transport })
    try {
      await navigator.clipboard.writeText(text)
      flashShare('복사됨')
    } catch {
      flashShare('복사 실패')
    }
  }

  // 지금 보고 있는 코스를 "내 여행"에 저장한다. 로그인 안 했으면 로그인 패널을 연다.
  const saveCourse = async () => {
    if (!user) {
      onRequireLogin()
      flashSave('로그인 필요')
      return
    }
    setSaveLabel('저장 중…')
    try {
      await saveTrip({
        title: title.trim() || `${cityKey} 여행`,
        city: cityKey,
        dayCount,
        payload: savedTripPayload({ meta, days: saveDays }),
      })
      flashSave('저장됨 ✓')
    } catch (error) {
      if (error.status === 401) {
        onRequireLogin()
        flashSave('로그인 필요')
      } else {
        flashSave('저장 실패')
      }
    }
  }

  return { shareCourse, shareLabel, saveCourse, saveLabel }
}
