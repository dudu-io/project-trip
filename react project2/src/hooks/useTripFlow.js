// ─────────────────────────────────────────────────────────────
// hooks/useTripFlow.js — 여행 조건을 고르는 단계 흐름
//
// 홈(목적지 입력·한 문장 입력·오늘의 추천) → 목적지 → 테마 → 예산 → 날짜 → 출발지 → 꼭 갈 곳 → 코스.
// 각 화면의 "다음" 버튼이 부르는 함수들을 모았다. 하는 일은 모두 같은 모양이다:
// 고른 값을 useTripPlan 에 넣고, 다음 화면으로 넘긴다(slideTo).
// "내 여행"에서 저장한 조건으로 다시 짜기(replanFromSaved)도 조건을 한꺼번에 채우는 일이라 여기 둔다.
// (원래 App.jsx 안에 있던 코드를 그대로 옮겨 왔다.)
// ─────────────────────────────────────────────────────────────

import { useState } from 'react'
import { journeyThemes } from '../data/travelOptions.js'
import { allDestinations } from '../data/destinations.js'
import { durationLabelFromNights, nightsBetween, todayISO } from '../lib/datetime.js'
import { nextStepForIntent, planDates } from '../lib/tripIntent.js'

export function useTripFlow({
  plan,
  slideTo,
  setScreen,
  setDayStartTime,
  todayCity,
  todayThemeId,
  setSelectedPlace,
  setSelectedDay,
  setCurrentTimelineDays,
  setSavedName,
}) {
  const {
    destination,
    setDestination,
    pickedDestination,
    setPickedDestination,
    journeyTheme,
    setJourneyTheme,
    tripStartDate,
    setTripStartDate,
    tripEndDate,
    setTripEndDate,
    setTripOrigin,
    setTripLodging,
    setDuration,
    setBudget,
    setTransport,
    setMustVisit,
    setMustVisitInput,
  } = plan
  // 홈 화면 목적지 입력이 지원하는 40개 여행지 중 어디에도 해당하지 않을 때 보여줄 안내.
  const [destinationError, setDestinationError] = useState('')

  // 새 여행을 시작할 때(목적지를 새로 고를 때) 이전 여행에서 남은 값을 지운다.
  // 안 지우면 예전에 적어 둔 "꼭 가고 싶은 곳"·출발지·숙소가 전혀 다른 여행지에도
  // 그대로 자동 입력된 채 나온다 — 사용자는 이걸 "계속 자동으로 입력돼 있다"고 느낀다.
  const resetTripDraft = () => {
    setMustVisit([])
    setMustVisitInput('')
    setTripOrigin(null)
    setTripLodging(null)
  }

  // 목적지 입력창을 고칠 때마다 이전 입력에 달려 있던 "지원 안 함" 에러부터 지운다.
  const changeDestinationInput = (value) => {
    setDestinationError('')
    setDestination(value)
  }

  // 홈 화면 '여행 시작하기': 입력한 목적지로 바로 코스로 가지 않고
  // 테마 -> 예산 -> 날짜(날씨) -> 코스 순서의 단계 흐름으로 들어간다.
  //
  // 코스 데이터(TourAPI 풀)는 지원하는 40개 여행지에만 있다. 예전엔 아무 텍스트나
  // 넘어갔는데, 그러면 cityKey 매칭에 실패해 fallbackCity(경주)로 조용히 바뀌면서
  // "이름은 내가 적은 곳, 코스는 전혀 다른 곳"이 됐다. 여기서 정확히 일치하는
  // 이름인지 먼저 확인한다.
  const startCourse = () => {
    const typed = destination.trim()
    if (!typed) return
    const matched = allDestinations.find((item) => item.name === typed)
    if (!matched) {
      setDestinationError(`'${typed}'은(는) 아직 지원하지 않는 여행지예요. 목록에서 골라주세요.`)
      return
    }
    setDestinationError('')
    resetTripDraft()
    setPickedDestination(matched.name)
    setJourneyTheme('')
    setTripStartDate(todayISO())
    setTripEndDate(todayISO())
    setDayStartTime('09:30')
    slideTo('themes')
  }

  // 목차(여행지 카드 / 상단 '목적지') -> 국내 여행지 카탈로그
  const goToDestinations = () => slideTo('destinations')

  // 여행지 카탈로그에서 한 곳을 고르면 -> 테마 선택 화면
  const pickDestination = (name) => {
    resetTripDraft()
    setPickedDestination(name)
    setJourneyTheme('')
    setTripStartDate(todayISO())
    setTripEndDate(todayISO())
    setDayStartTime('09:30')
    slideTo('themes')
  }

  // 홈의 "한 문장으로 말해 보세요"에서 알아들은 조건을 한꺼번에 넣고, 아직 비어 있는
  // 첫 단계(테마 → 예산 → 날짜 → 출발지)로 보낸다. 여행지는 TripIntentBox 가 정해서 넘긴다.
  const applyTripIntent = (intent) => {
    const dates = planDates(intent, todayISO())
    resetTripDraft()
    setDestinationError('')
    setDestination(intent.destination)
    setPickedDestination(intent.destination)
    setJourneyTheme(intent.theme || '')
    if (intent.budget) setBudget(intent.budget)
    if (intent.transport) setTransport(intent.transport)
    setTripStartDate(dates.startDate)
    setTripEndDate(dates.endDate)
    setDuration(dates.durationLabel)
    setMustVisit(intent.mustVisit || [])
    setDayStartTime('09:30')
    slideTo(nextStepForIntent(intent))
  }

  // "오늘의 추천 AI 코스" 시작 -> 오늘의 도시·테마를 미리 넣고 예산 선택부터.
  const startTodayCourse = () => {
    resetTripDraft()
    setPickedDestination(todayCity)
    setDestination(todayCity)
    setJourneyTheme(todayThemeId)
    setTripStartDate(todayISO())
    setTripEndDate(todayISO())
    setDayStartTime('09:30')
    slideTo('budget')
  }

  // 테마를 고르면 -> 예산 선택 화면
  const pickTheme = (themeId) => {
    setJourneyTheme(themeId)
    slideTo('budget')
  }

  // 예산을 고르면 -> 날짜(+날씨) 선택 화면
  const pickBudget = (budgetValue) => {
    setBudget(budgetValue)
    slideTo('dates')
  }

  // 출발일/귀가일을 고르면 -> 기간을 duration 라벨로 반영하고 출발지/숙소 화면으로.
  const pickDates = () => {
    const nights = nightsBetween(tripStartDate, tripEndDate)
    setDuration(durationLabelFromNights(nights))
    slideTo('origin')
  }

  // 출발지(필수) + 숙소(선택)를 확정하면 -> "꼭 들르고 싶은 곳" 화면으로 슬라이드한다.
  const confirmOrigin = (origin, lodging) => {
    const themeObj = journeyThemes.find((item) => item.id === journeyTheme)
    const dest = pickedDestination || destination
    setTripOrigin(origin)
    setTripLodging(lodging)
    setDestination(dest)
    setSelectedPlace(0)
    setSelectedDay(0)
    setCurrentTimelineDays([])
    setSavedName(`${dest} ${themeObj ? themeObj.label : ''} 여행`.replace(/\s+/g, ' ').trim())
    slideTo('mustvisit')
  }

  // "꼭 들르고 싶은 곳"까지 정리하면 -> 코스 화면으로 슬라이드한다.
  const confirmMustVisit = () => {
    slideTo('course')
  }


  // "내 여행"에서 저장된 여행을 골라 같은 조건으로 코스를 다시 계획한다.
  const replanFromSaved = (payload, title) => {
    const meta = payload?.meta || {}
    const dest = meta.destination || ''
    setDestination(dest)
    setPickedDestination(dest)
    setJourneyTheme(meta.journeyTheme || '')
    setBudget(meta.budget || '보통')
    setTransport(meta.transport || '대중교통')
    setTripStartDate(meta.tripStartDate || todayISO())
    setTripEndDate(meta.tripEndDate || meta.tripStartDate || todayISO())
    setDuration(meta.duration || '당일')
    setDayStartTime(meta.dayStartTime || '09:30')
    setMustVisit(Array.isArray(meta.mustVisit) ? meta.mustVisit : [])
    // 저장할 때 함께 담아 둔 출발지·숙소를 되살린다. 예전에 저장한 코스에는 이 값이 없어서
    // (그때는 저장하지 않았다) null 로 떨어지고, 그러면 앵커 없이 코스를 다시 짠다.
    setTripOrigin(meta.tripOrigin || null)
    setTripLodging(meta.tripLodging || null)
    setSelectedPlace(0)
    setSelectedDay(0)
    setCurrentTimelineDays([])
    setSavedName(title || `${dest} 여행`.trim())
    setScreen('course')
  }


  return {
    destinationError,
    changeDestinationInput,
    startCourse,
    goToDestinations,
    pickDestination,
    applyTripIntent,
    startTodayCourse,
    pickTheme,
    pickBudget,
    pickDates,
    confirmOrigin,
    confirmMustVisit,
    replanFromSaved,
  }
}
