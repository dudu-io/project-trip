// ─────────────────────────────────────────────────────────────
// hooks/useSaveAndShare.js — 코스 화면의 "저장"과 "공유" 버튼
//
// 공유: 지금 보이는 코스(손으로 고친 순서 포함)를 "[Day 1] 09:30 불국사 → …" 글로 만들어 클립보드에 복사한다.
// 저장: 조건(meta)과 날짜별 장소(days)를 "내 여행"에 저장한다. 로그인 안 했으면 로그인 창을 연다.
// 두 버튼 모두 누른 뒤 글자가 잠깐 바뀌었다가(복사됨·저장됨 ✓·로그인 필요…) 원래대로 돌아온다.
// (원래 App.jsx 안에 있던 코드를 그대로 옮겨 왔다.)
// ─────────────────────────────────────────────────────────────

import { useState } from 'react'
import { SLOT_LABELS } from '../data/travelOptions.js'
import { formatClock, scheduleDay } from '../lib/schedule.js'
import { saveTrip } from '../lib/tripsApi.js'

// 코스 화면 저장 버튼의 평상시 레이블 (누른 뒤엔 "저장 중…" → "저장됨 ✓" 등으로 잠깐 바뀐다).
const SAVE_LABEL = '현재 여행 코스 저장'

export function useSaveAndShare({
  plan,
  dayStartTime,
  savedName,
  user,
  setAuthOpen,
  cityKey,
  course,
  placeByName,
  allDaysScheduled,
  currentTimelineDays,
  dayCount,
  dayStartMin,
}) {
  const {
    destination,
    pickedDestination,
    journeyTheme,
    budget,
    transport,
    style,
    tripStartDate,
    tripEndDate,
    duration,
    mustVisit,
    tripOrigin,
    tripLodging,
  } = plan
  const [copyState, setCopyState] = useState('공유')
  const [saveState, setSaveState] = useState(SAVE_LABEL) // 평상시 SAVE_LABEL, 누르면 저장 중… → 저장됨 ✓ / 로그인 필요 / 저장 실패

  const shareCourse = async () => {
    const daysForShare = currentTimelineDays.length
      ? currentTimelineDays
      : (course?.days || []).map((day) => day.places)
    const body = daysForShare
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
    const text = `${savedName}\n${body}`
    try {
      await navigator.clipboard.writeText(text)
      setCopyState('복사됨')
      setTimeout(() => setCopyState('공유'), 1400)
    } catch {
      setCopyState('복사 실패')
      setTimeout(() => setCopyState('공유'), 1400)
    }
  }

  // 지금 보고 있는 코스를 "내 여행"에 저장한다. 로그인 안 했으면 로그인 패널을 연다.
  const saveCourse = async () => {
    if (!user) {
      setAuthOpen(true)
      setSaveState('로그인 필요')
      setTimeout(() => setSaveState(SAVE_LABEL), 1800)
      return
    }
    const days = (allDaysScheduled.length ? allDaysScheduled : (course?.days || []).map((day) => day.places)).map(
      (dayPlaces) => dayPlaces.map((place) => ({ name: place.name, assignedSlot: place.assignedSlot || null })),
    )
    const payload = {
      meta: {
        destination: pickedDestination || destination,
        journeyTheme,
        budget,
        transport,
        style,
        tripStartDate,
        tripEndDate,
        duration,
        dayStartTime,
        mustVisit,
        // 출발지·숙소도 함께 저장한다. days 에는 들르는 장소만 들어 있어서, 이게 없으면
        // 다시 열었을 때 동선의 시작점·끝점이 사라진다(숙소를 적은 것이 없던 일이 된다).
        // "내 여행"은 본인만 보는 기록이라 주소를 담아도 된다 — 커뮤니티 공유 쪽은
        // 집 주소가 공개될 수 있어 서버가 공유 글을 저장·응답할 때 뺀다(communityStore.withoutAddresses).
        tripOrigin,
        tripLodging,
      },
      days,
    }
    setSaveState('저장 중…')
    try {
      await saveTrip({ title: savedName.trim() || `${cityKey} 여행`, city: cityKey, dayCount, payload })
      setSaveState('저장됨 ✓')
      setTimeout(() => setSaveState(SAVE_LABEL), 1800)
    } catch (error) {
      if (error.status === 401) {
        setAuthOpen(true)
        setSaveState('로그인 필요')
      } else {
        setSaveState('저장 실패')
      }
      setTimeout(() => setSaveState(SAVE_LABEL), 1800)
    }
  }

  return { copyState, shareCourse, saveState, saveCourse }
}
