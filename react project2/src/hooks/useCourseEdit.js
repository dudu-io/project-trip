// ─────────────────────────────────────────────────────────────
// hooks/useCourseEdit.js — 말로 코스 고치기의 흐름 (보내기 → 미리보기 → 적용 → 되돌리기)
//
// status: idle → loading(서버에 묻는 중) → preview(바꿀 내용 확인 중) → applied(바꿨음)
//         / empty(할 수 있는 일이 없음) / error(실패)
//
// 미리보기는 "물어본 순간의 코스"를 기준으로 계산한 것이다. 그 사이에 사용자가 장소를 직접
// 옮기거나 교통편을 바꿨으면(arrangedDays 가 달라짐) 옛 미리보기를 버린다 — 그대로 적용하면
// 방금 손으로 고친 것이 조용히 사라진다. 되돌리기도 적용한 뒤 다른 편집을 했으면 같은 이유로 감춘다.
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchCourseEdits } from '../lib/api.js'
import { applyCourseEdits, buildEditRequest } from '../lib/courseEdit.js'

const IDLE = { status: 'idle' }

export function useCourseEdit({
  arrangedDays,
  selectedDay,
  pool,
  dayDates,
  placeByName,
  anchors,
  manualOrderDays,
  dayStartMin,
  transport,
  currentTimelineDays,
  onApplyDays,
}) {
  const [state, setState] = useState(IDLE)
  const controllerRef = useRef(null)

  useEffect(() => () => controllerRef.current?.abort(), [])

  const submit = async (text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setState({ status: 'loading', base: arrangedDays })
    try {
      const edits = await fetchCourseEdits(
        buildEditRequest({ text: trimmed, days: arrangedDays, activeDay: selectedDay, pool }),
        { signal: controller.signal },
      )
      if (controller.signal.aborted) return
      const result = applyCourseEdits(edits, {
        days: arrangedDays, dayDates, placeByName, anchors, manualOrderDays, dayStartMin, transport,
      })
      setState({ status: result.changes.length ? 'preview' : 'empty', base: arrangedDays, ...result })
    } catch (error) {
      if (controller.signal.aborted) return
      // 서버가 꺼져 있으면 fetch 가 "Failed to fetch" 같은 영어 문구를 던진다. 그건 보여 주지 않는다.
      const message = error instanceof TypeError ? '서버에 연결하지 못했어요. 아래에서 직접 바꿔 주세요.' : error.message
      setState({ status: 'error', message })
    }
  }

  const reset = useCallback(() => {
    controllerRef.current?.abort()
    setState(IDLE)
  }, [])

  const apply = () => {
    onApplyDays(state.days, state.changes[0].day)
    setState({ status: 'applied', days: state.days, previous: currentTimelineDays, previousDay: selectedDay })
  }

  const undo = () => {
    onApplyDays(state.previous, state.previousDay)
    setState(IDLE)
  }

  // 코스가 그 사이 바뀌었는지는 렌더할 때 비교만 한다.
  const outdated =
    (state.status === 'preview' || state.status === 'empty') ? state.base !== arrangedDays
      : state.status === 'applied' ? state.days !== currentTimelineDays
        : false
  const status = !outdated ? state.status : state.status === 'preview' ? 'outdated' : 'idle'

  return { ...state, status, submit, reset, apply, undo }
}
