// ═════════════════════════════════════════════════════════════
// App.jsx — 앱의 중심. 화면 전환 · 여행 조건 · 코스 생성과 편집
//
// 이 파일이 하는 일은 크게 다섯 가지다.
//
//  1) 화면 전환
//     screen 이라는 문자열 하나로 홈·목적지·테마·예산·날짜·출발지·필수방문·
//     코스·내 여행·커뮤니티·회원가입 화면을 갈아 끼운다. 라우터 라이브러리를
//     쓰지 않는 대신 History API 와 직접 동기화해서 브라우저 뒤로가기도 동작한다.
//
//  2) 여행 조건 보관
//     useTripPlan 훅이 조건 전부(여행지·테마·날짜·예산·교통편…)를 들고 있고,
//     조건 선택 화면들은 그 값을 채우기만 한다.
//
//  3) 코스 생성
//     조건이 갖춰지면 buildCourse(lib/course.js)를 호출해 코스를 만든다.
//     useMemo 로 감싸 두어 조건이 바뀔 때만 다시 계산한다 — 코스 생성은
//     수백 개 장소를 정렬하는 작업이라 매 렌더마다 돌리면 안 된다.
//
//  4) 편집 결과 관리
//     사용자가 타임라인에서 순서를 바꾸면 그 결과(currentTimelineDays)가
//     추천 코스보다 우선한다. 손으로 고친 날은 manualOrderDays 에 기록해 두고
//     자동 거리 최적화에서 제외한다 — 사용자가 맞춰 놓은 순서를 앱이
//     되돌려 버리는 일을 막기 위해서다.
//
//  5) 저장·공유
//     완성된 코스를 "내 여행"에 저장하거나 커뮤니티에 공유한다.
//
// 상태 흐름 요약
//     조건(useTripPlan) → 장소 풀(useCityPool) → buildCourse → course
//       → 편집(currentTimelineDays) → displayPlaces → 타임라인·지도에 표시
// ═════════════════════════════════════════════════════════════

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { budgets, fixedTransportOf, journeyThemes } from './data/travelOptions.js'
import { allDestinations, destinationCatalog, destinationGroups } from './data/destinations.js'
import { buildCourse } from './lib/course.js'
import { formatClock } from './lib/schedule.js'
import { durationLabelFromNights, nightsBetween, todayISO } from './lib/datetime.js'
import { nextStepForIntent, planDates } from './lib/tripIntent.js'
import { useAuth } from './hooks/useAuth.js'
import { useScreenNavigation } from './hooks/useScreenNavigation.js'
import { useTimelineEdits } from './hooks/useTimelineEdits.js'
import { useCityHighlights } from './hooks/useCityHighlights.js'
import { useCityPool } from './hooks/useCityPool.js'
import { useCourseBuilder } from './hooks/useCourseBuilder.js'
import { useTripAutosave } from './hooks/useTripAutosave.js'
import { useTripPlan } from './hooks/useTripPlan.js'
import { clearTripSession, loadTripSession, saveTripSession } from './lib/tripSession.js'
import AuthPanel from './components/AuthPanel.jsx'
import CoursePoolNotice from './components/CoursePoolNotice.jsx'
import FootprintTrail from './components/FootprintTrail.jsx'
import TravelSketchHome from './components/TravelSketchHome.jsx'
import balgilLogoMark from './assets/balgil-logo-mark.webp'
import BudgetScreen from './screens/BudgetScreen.jsx'
import DatesScreen from './screens/DatesScreen.jsx'
import DestinationsScreen from './screens/DestinationsScreen.jsx'
import OriginScreen from './screens/OriginScreen.jsx'
import MustVisitScreen from './screens/MustVisitScreen.jsx'
import ThemeScreen from './screens/ThemeScreen.jsx'
import { listTrips, saveTrip } from './lib/tripsApi.js'
import { buildTripPayload, readTripEdits, tripPayloadKey } from './lib/savedTrip.js'
import leftEdgeBg from './assets/left_bg.webp'
import rightEdgeBg from './assets/right_bg.webp'

// ─── 나중에 불러오는 화면 ─────────────────────────────────────
// 홈 화면을 여는 데는 필요 없는 화면들. 처음 열 때 함께 받지 않고 그 화면에 들어갈 때
// 받는다(React.lazy). 대신 첫 화면이 뜬 뒤 브라우저가 한가할 때 미리 받아 두어서
// (prefetchLaterScreens) 실제로 넘어갈 때는 기다리지 않게 한다.
// 같은 import() 는 한 번만 받으므로, 미리 받아 둔 것을 lazy 가 그대로 쓴다.
const laterScreens = {
  course: () => import('./screens/CourseScreen.jsx'),
  community: () => import('./screens/CommunityScreen.jsx'),
  mytrips: () => import('./screens/MyTripsScreen.jsx'),
  footprint: () => import('./screens/FootprintMapScreen.jsx'),
  account: () => import('./screens/AccountScreen.jsx'),
  signup: () => import('./SignupScreen.jsx'),
}
const CourseScreen = lazy(laterScreens.course)
const CommunityScreen = lazy(laterScreens.community)
const MyTripsScreen = lazy(laterScreens.mytrips)
const FootprintMapScreen = lazy(laterScreens.footprint)
const AccountScreen = lazy(laterScreens.account)
const SignupScreen = lazy(laterScreens.signup)

function prefetchLaterScreens() {
  // 받다가 실패해도(오프라인 등) 여기서는 조용히 넘긴다 — 실제로 그 화면에 들어갈 때 다시 받는다.
  Object.values(laterScreens).forEach((load) => load().catch(() => {}))
}

// 나중에 불러오는 화면을 받는 동안 잠깐 보이는 자리.
function ScreenLoading() {
  return (
    <p className="screen-loading" role="status">
      불러오는 중…
    </p>
  )
}

// "오늘의 추천"용 날짜 시드 — 모듈 로드 시 한 번만 계산(렌더 중 Date.now() 호출 방지).
const DAY_SEED = Math.floor(Date.now() / 86400000)
const TODAY_CITY = destinationCatalog[DAY_SEED % destinationCatalog.length].name
const TODAY_THEME_ID = journeyThemes[DAY_SEED % journeyThemes.length].id

// 코스 화면 저장 버튼의 평상시 레이블 (누른 뒤엔 "저장 중…" → "저장됨 ✓" 등으로 잠깐 바뀐다).
const SAVE_LABEL = '현재 여행 코스 저장'
// 이미 저장한 여행을 고치는 중일 때의 레이블 (상태 이름은 lib/tripAutosave.js).
const SYNC_LABELS = {
  pending: '저장 중…',
  saving: '저장 중…',
  saved: '자동 저장됨 ✓',
  failed: '저장 실패 · 다시 시도',
  login: '로그인하고 저장',
  conflict: '저장 멈춤',
  gone: '새 여행으로 저장',
}









// 발자국 애니메이션(FootprintTrail)을 배경으로 까는 화면들.
// 목적지 고르기부터 "꼭 가고 싶은 곳"까지(코스가 나오기 전 조건 선택 화면)와
// 내 여행·커뮤니티 — 코스 결과 화면(course)에는 넣지 않는다.
const FOOTPRINT_TRAIL_SCREENS = new Set([
  'destinations', 'themes', 'budget', 'dates', 'origin', 'mustvisit',
  'mytrips', 'community',
])

// ─── 앱 본체 ─────────────────────────────────────────────────
function App() {
  // 새로고침 복원 — 첫 렌더에서 한 번만 읽는다. null 이면 평소대로 홈에서 시작.
  const [restored] = useState(loadTripSession)
  const restoredScreen = restored?.screen || 'home'

  const { screen, setScreen, leaving, slideTo, accountBusy, handleAccountBusy } = useScreenNavigation(restoredScreen)
  // '내 여행'에서 "커뮤니티에 공유"를 누른 코스 id. community 화면으로 넘어가는 동안만
  // 들고 있다가 CommunityScreen이 글쓰기 화면을 그 코스로 열자마자 비운다(재방문 시 자동으로
  // 다시 열리지 않게).
  const [shareTripId, setShareTripId] = useState(null)

  // ── 화면 표시 상태 ──────────────────────────────────────────
  // 코스 자체가 아니라 "어떻게 보고 있는지"에 해당하는 값들.
  // 선택한 장소·날짜, 저장·공유 버튼의 문구 등.
  // 홈 화면 목적지 입력이 지원하는 40개 여행지 중 어디에도 해당하지 않을 때 보여줄 안내.
  const [destinationError, setDestinationError] = useState('')
  const [selectedPlace, setSelectedPlace] = useState(0)
  // 지도 구간 트레이싱을 "누를 때마다" 다시 트리거하려고, 같은 번호를 눌러도 값이 바뀌는 카운터.
  const [selectPulse, setSelectPulse] = useState(0)
  const selectPlace = useCallback((index) => {
    setSelectedPlace(index)
    setSelectPulse((n) => n + 1)
  }, [])
  const [selectedDay, setSelectedDay] = useState(restored?.view?.selectedDay || 0)
  const [dayStartTime, setDayStartTime] = useState(restored?.meta?.dayStartTime || '09:30')
  const [savedName, setSavedName] = useState(restored?.view?.savedName || '')
  const [copyState, setCopyState] = useState('공유')
  const [saveState, setSaveState] = useState(SAVE_LABEL) // 평상시 SAVE_LABEL, 누르면 저장 중… → 저장됨 ✓ / 로그인 필요 / 저장 실패
  // 타임라인에서 사용자가 편집한 결과. currentTimelineDays[일자] = 그 날의 방문 목록.
  const [currentTimelineDays, setCurrentTimelineDays] = useState(() => restored?.edits?.currentTimelineDays || [])
  // 사용자가 순서를 직접 바꾼 날(day index)의 집합. 이 날은 displayPlaces 가 거리 최적화
  // (optimizeRouteOrder)를 건너뛰고 사용자가 정한 순서를 그대로 쓴다 — 안 그러면 위/아래로
  // 옮긴 바로 다음 렌더에서 거리 계산이 다시 원래 순서로 되돌려버린다.
  const [manualOrderDays, setManualOrderDays] = useState(() => new Set(restored?.edits?.manualOrderDays || []))
  // 지금 보는 코스가 "내 여행"의 어느 것인지. { id, updatedAt, syncedKey } | null(아직 저장 안 함).
  // 처음 저장하는 요청이 끝나기 전에는 { creating } 만 들어 있다.
  const [activeTrip, setActiveTrip] = useState(restored?.activeTrip || null)
  // 저장한 여행을 열 때마다 1씩 오른다 (useCourseBuilder 가 편집 결과를 버리지 않게 하는 신호).
  const [openedTripSeq, setOpenedTripSeq] = useState(0)
  const detachTrip = useCallback(() => setActiveTrip(null), [])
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
    tripOrigin,
    setTripOrigin,
    tripLodging,
    setTripLodging,
    duration,
    setDuration,
    budget,
    setBudget,
    transport,
    pickedTransport,
    setTransport,
    style,
    mustVisit,
    setMustVisit,
    mustVisitInput,
    setMustVisitInput,
    addMustVisit,
    removeMustVisit,
    routeStartPoint,
    routeEndPoint,
    courseAnchors,
  } = useTripPlan(restored?.meta)

  // 코스 화면에 머무는 동안 작업 상태를 로컬 스냅샷으로 남긴다. 새로고침하거나 실수로
  // 탭을 닫았다 다시 열어도 보던 코스와 손으로 바꿔 놓은 순서가 그대로 돌아온다.
  //
  // 홈·목적지 화면으로 나가는 건 '새 여행을 시작한다'는 뜻이라 스냅샷을 지운다 — 안 그러면
  // 홈에서 새로고침했는데 지난 코스가 튀어나온다. 그 밖의 화면(내 여행·커뮤니티 등)에서는
  // 손대지 않아, 다녀와서 새로고침해도 편집이 살아 있게 한다.
  useEffect(() => {
    if (screen === 'home' || screen === 'destinations') {
      clearTripSession()
      return
    }
    if (screen !== 'course') return

    saveTripSession({
      screen,
      meta: {
        destination,
        pickedDestination,
        journeyTheme,
        budget,
        // 새로고침 복원용이라 테마가 덮어쓴 값이 아니라 사용자가 고른 값을 남긴다.
        transport: pickedTransport,
        style,
        tripStartDate,
        tripEndDate,
        duration,
        dayStartTime,
        mustVisit,
        tripOrigin,
        tripLodging,
      },
      edits: {
        currentTimelineDays,
        // Set 은 JSON 으로 못 내보내므로 배열로 펼쳐 저장한다.
        manualOrderDays: [...manualOrderDays],
      },
      view: { selectedDay, savedName },
      activeTrip: activeTrip?.id ? activeTrip : null,
    })
  }, [
    screen,
    destination,
    pickedDestination,
    journeyTheme,
    budget,
    pickedTransport,
    style,
    tripStartDate,
    tripEndDate,
    duration,
    dayStartTime,
    mustVisit,
    tripOrigin,
    tripLodging,
    currentTimelineDays,
    manualOrderDays,
    selectedDay,
    savedName,
    activeTrip,
  ])

  const {
    user,
    needsProfile,
    refreshProfile,
    authOpen,
    setAuthOpen,
    authEmail,
    setAuthEmail,
    authPassword,
    setAuthPassword,
    authMessage,
    authLoading,
    socialLoading,
    submitLogin,
    signOut,
    signInWithGoogle,
    signInWithKakao,
    closeAuthPanel,
  } = useAuth()

  // 목적지를 아직 하나도 고르지 않았으면(destination·pickedDestination 둘 다 빈 값) cityKey 를
  // null 로 둔다 — 예전엔 fallbackCity(경주)로 조용히 넘어가서, 아무것도 안 고른 채 상단 '여행
  // 코스' 탭만 눌러도 경주 코스가 튀어나왔다.
  const cityKey = allDestinations.find((item) => (pickedDestination || destination).includes(item.name))?.name || null
  const { photos: cityPhotos, trends: cityTrends } = useCityHighlights()

  // 첫 화면을 다 그린 뒤 브라우저가 한가할 때 나머지 화면 코드를 미리 받아 둔다.
  useEffect(() => {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(prefetchLaterScreens, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(prefetchLaterScreens, 1500) // Safari 는 requestIdleCallback 이 없다
    return () => window.clearTimeout(id)
  }, [])

  // "오늘의 추천 AI 코스" — 날짜로 도시·테마를 회전시켜 매일 다른 1일 코스를 보여준다.
  // ── 오늘의 추천 코스 ────────────────────────────────────────
  // 조건을 하나도 고르지 않은 사람에게 결과부터 보여 주기 위한 코스.
  const todayCity = TODAY_CITY
  const todayThemeId = TODAY_THEME_ID
  const { data: todayPool, status: todayStatus, retry: retryTodayPool } = useCityPool(todayCity)
  const todayCourse = useMemo(
    () =>
      (todayPool
        ? buildCourse(todayPool, todayThemeId, '보통', [], {}, '대중교통', { dayCount: 1, dayStartMin: 10 * 60 })
        : null),
    [todayPool, todayThemeId],
  )

  // ── 코스 생성 ───────────────────────────────────────────────
  // 조건 → 장소 풀 → 날씨 → buildCourse → 화면용 모양(coursePlaces 등) 순의 계산 파이프라인.
  // hooks/useCourseBuilder.js 로 옮겨 뒀다 (App.jsx 가 너무 길어져서).
  // 지도가 길찾기로 받은 구간(실제 시간·노선명)은 어떤 이동수단으로 그린 건지 함께 들고 있어야,
  // 이동수단을 바꾼 직후 새 경로가 오기 전까지 이전 수단의 값이 배지에 섞이지 않는다.
  const [routeLegs, setRouteLegs] = useState({ transport: null, legs: [] })
  const handleRouteReady = useCallback((legs) => setRouteLegs({ transport, legs }), [transport])
  const {
    cityData,
    cityPoolStatus,
    retryCityPool,
    dayCount,
    course,
    dayStartMin,
    placeByName,
    displayPlaces,
    allDaysScheduled,
    usedPlaceNames,
    coursePlaces,
    courseRoutes,
  } = useCourseBuilder({
    cityKey,
    journeyTheme,
    budget,
    transport,
    mustVisit,
    courseAnchors,
    tripStartDate,
    tripEndDate,
    duration,
    dayStartTime,
    selectedDay,
    currentTimelineDays,
    setCurrentTimelineDays,
    manualOrderDays,
    setManualOrderDays,
    openedTripSeq,
    // 조건이 바뀌어 새 코스가 나왔다. 저장해 둔 여행을 덮어쓰지 않도록 연결을 끊는다.
    onTimelineReset: detachTrip,
    routeLegs,
  })
  const journeyThemeLabel = (journeyThemes.find((item) => item.id === journeyTheme) || {}).label || ''

  // selectedPlace 는 그대로 두고, 읽을 때만 현재 날의 장소 수에 맞춰 눌러 쓴다 (날 전환·타임라인 편집으로 범위가 줄어도 안전).
  const safeSelectedPlace = Math.min(selectedPlace, Math.max(displayPlaces.length - 1, 0))
  const detail = displayPlaces[safeSelectedPlace] || displayPlaces[0] || null


  const goToSignup = () => {
    closeAuthPanel()
    setScreen('signup')
  }

  // 새 여행을 시작할 때(목적지를 새로 고를 때) 이전 여행에서 남은 값을 지운다.
  // 안 지우면 예전에 적어 둔 "꼭 가고 싶은 곳"·출발지·숙소가 전혀 다른 여행지에도
  // 그대로 자동 입력된 채 나온다 — 사용자는 이걸 "계속 자동으로 입력돼 있다"고 느낀다.
  const resetTripDraft = () => {
    detachTrip()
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
    setManualOrderDays(new Set())
    detachTrip()
    setSavedName(`${dest} ${themeObj ? themeObj.label : ''} 여행`.replace(/\s+/g, ' ').trim())
    slideTo('mustvisit')
  }

  // "꼭 들르고 싶은 곳"까지 정리하면 -> 코스 화면으로 슬라이드한다.
  const confirmMustVisit = () => {
    slideTo('course')
  }

  const shareCourse = async () => {
    const body = allDaysScheduled
      .map((dayPlaces, d) => {
        const line = dayPlaces.map((place) => `${formatClock(place.arriveMin)} ${place.name}`).join(' → ')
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

  const { editableDaysFromCourse, handleAddPlace, handleMovePlace, handleRemovePlace } = useTimelineEdits({
    course,
    displayPlaces,
    selectedDay,
    currentTimelineDays,
    setCurrentTimelineDays,
    setManualOrderDays,
  })

  // ── 내 여행에 저장 · 이어서 편집 ─────────────────────────────
  // 지금 코스를 저장할 모양으로. 장소 풀이 아직 없으면(다시 열고 불러오는 중) null.
  const draft = useMemo(() => {
    if (!course) return null
    const payload = buildTripPayload({
      meta: {
        destination: pickedDestination || destination,
        journeyTheme,
        budget,
        transport,
        // 테마가 교통편을 정해 둔 경우에도, 다른 테마로 바꿀 때 돌아갈 "사용자가 고른 값"을 남긴다.
        pickedTransport,
        style,
        tripStartDate,
        tripEndDate,
        duration,
        dayStartTime,
        mustVisit,
        // 출발지·숙소도 함께 저장한다. days 에는 들르는 장소만 들어 있어서, 이게 없으면
        // 다시 열었을 때 동선의 시작점·끝점이 사라진다(숙소를 적은 것이 없던 일이 된다).
        // "내 여행"은 본인만 보는 기록이라 주소를 담아도 된다 — 커뮤니티 공유 쪽은
        // 집 주소가 공개될 수 있어 서버가 공유 글을 저장·응답할 때 뺀다(communityStore.withoutPrivate).
        tripOrigin,
        tripLodging,
      },
      scheduledDays: allDaysScheduled,
      timelineDays: currentTimelineDays.length ? currentTimelineDays : editableDaysFromCourse(),
      manualOrderDays,
    })
    return { payload, key: tripPayloadKey(payload) }
  }, [
    course, pickedDestination, destination, journeyTheme, budget, transport, pickedTransport, style, tripStartDate,
    tripEndDate, duration, dayStartTime, mustVisit, tripOrigin, tripLodging, allDaysScheduled, currentTimelineDays,
    editableDaysFromCourse, manualOrderDays,
  ])
  const { saver, syncState } = useTripAutosave({ user, screen, activeTrip, setActiveTrip, draft })

  const flashSaveState = (text) => {
    setSaveState(text)
    setTimeout(() => setSaveState(SAVE_LABEL), 1800)
  }

  // 지금 보고 있는 코스를 "내 여행"에 새로 저장한다. 저장하고 나면 그 뒤로 고치는 것은 자동 저장된다.
  const createTrip = async () => {
    if (!draft) return
    const { payload, key } = draft
    // 저장한 순간의 일정으로 굳힌다. 안 그러면 날씨 예보나 장소 정보가 바뀔 때
    // 추천이 다시 계산되면서 저장해 둔 여행까지 따라 바뀐다.
    setCurrentTimelineDays(payload.edits.timelineDays)
    // 응답을 기다리는 동안 다른 여행으로 넘어갔으면(표시가 사라졌으면) 결과를 연결하지 않는다.
    const creating = Symbol('creating')
    setActiveTrip({ creating })
    setSaveState('저장 중…')
    try {
      const trip = await saveTrip({ title: savedName.trim() || `${cityKey} 여행`, city: cityKey, dayCount, payload })
      saver.track(trip.id, { updatedAt: trip.updatedAt, syncedKey: key })
      setActiveTrip((prev) =>
        (prev?.creating === creating ? { id: trip.id, updatedAt: trip.updatedAt, syncedKey: key } : prev))
      setSaveState(SAVE_LABEL)
    } catch (error) {
      setActiveTrip((prev) => (prev?.creating === creating ? null : prev))
      if (error.status === 401) setAuthOpen(true)
      flashSaveState(error.status === 401 ? '로그인 필요' : '저장 실패')
    }
  }

  // 저장 버튼. 이미 저장한 여행이면 밀린 자동 저장을 바로 보낸다.
  const saveCourse = () => {
    if (!user) {
      setAuthOpen(true)
      flashSaveState('로그인 필요')
      return
    }
    if (activeTrip?.creating) return
    if (!activeTrip || syncState === 'gone') createTrip()
    else if (syncState !== 'conflict') saver.retry(activeTrip.id)
  }

  // 저장된 여행의 조건과 편집 결과를 코스 화면에 올린다. 다시 계획할 때는 편집 결과가 빈 배열이다.
  const applySavedTrip = (payload, title, { timelineDays, manualOrderDays: manualDays }) => {
    const meta = payload?.meta || {}
    const dest = meta.destination || ''
    setDestination(dest)
    setPickedDestination(dest)
    setJourneyTheme(meta.journeyTheme || '')
    setBudget(meta.budget || '보통')
    setTransport(meta.pickedTransport || meta.transport || '대중교통')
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
    setCurrentTimelineDays(timelineDays)
    setManualOrderDays(new Set(manualDays))
    setOpenedTripSeq((seq) => seq + 1)
    setSavedName(title || `${dest} 여행`.trim())
    setScreen('course')
  }

  // "내 여행"에서 저장된 여행을 골라 같은 조건으로 코스를 다시 계획한다. 저장본은 그대로 남는다.
  const replanFromSaved = (payload, title) => {
    applySavedTrip(payload, title, { timelineDays: [], manualOrderDays: [] })
    detachTrip()
  }

  // "내 여행"의 여행을 저장된 그대로 열어 이어서 고친다. 고친 내용은 같은 여행에 자동 저장된다.
  const continueTrip = (trip) => {
    applySavedTrip(trip.payload, trip.title, readTripEdits(trip.payload))
    saver.track(trip.id, { updatedAt: trip.updatedAt })
    setActiveTrip({ id: trip.id, updatedAt: trip.updatedAt, syncedKey: null })
  }

  // 다른 기기에서 먼저 고쳤을 때 "최신 내용 불러오기".
  const loadLatestTrip = async () => {
    const id = activeTrip?.id
    try {
      const latest = (await listTrips()).find((trip) => trip.id === id)
      if (latest) continueTrip(latest)
      else saver.overwrite(id) // 그 사이 지워졌다. 서버가 404 를 주면 '지워진 여행' 안내로 바뀐다.
      return true
    } catch {
      return false
    }
  }


  // ── 화면 그리기 ─────────────────────────────────────────────
  // 아래부터는 JSX. screen 값에 따라 해당 화면 컴포넌트를 하나씩 보여 준다.
  const mapUrl = detail ? `https://map.kakao.com/link/search/${encodeURIComponent(`${cityKey} ${detail.name}`)}` : ''

  return (
    <main className="app">
      {/* 양옆 소품 사진은 홈 화면(표지)에만 있다. 목적지를 골라 다음 화면으로 넘어가면
          leaving 이 켜지는 동안(=아직 화면은 home) 각자 바깥쪽으로 슬라이드되며 사라지고,
          화면이 실제로 바뀌는 순간 screen !== 'home' 이 되어 아예 그려지지 않는다 —
          그래서 목적지 화면 등 다음 화면 배경에는 다시 나타나지 않고 그대로 사라진 채로 남는다.
          반대로 홈으로 돌아와 이 블록이 다시 마운트될 때는 CSS 쪽 애니메이션
          (edgeSlideInLeft/Right, index.css)이 알아서 바깥에서 슬라이드로 들어오게 한다. */}
      {screen === 'home' && (
        <>
          <div
            className={`edge-bg edge-bg-left${leaving ? ' is-leaving' : ''}`}
            style={{ backgroundImage: `url(${leftEdgeBg})` }}
            aria-hidden="true"
          />
          <div
            className={`edge-bg edge-bg-right${leaving ? ' is-leaving' : ''}`}
            style={{ backgroundImage: `url(${rightEdgeBg})` }}
            aria-hidden="true"
          />
        </>
      )}

      <div className={screen === 'course' && course ? 'app-stage stage-course' : 'app-stage'}>
      {FOOTPRINT_TRAIL_SCREENS.has(screen) && <FootprintTrail themeId={journeyTheme} />}
      <nav className="topbar" inert={accountBusy}>
        <button className="brand" type="button" onClick={() => slideTo('home')} aria-label="홈으로 이동">
          <img src={balgilLogoMark} alt="" aria-hidden="true" className="brand-logo" />
          <span>발길따라</span>
        </button>
        <div className="nav-links">
          <button className={screen === 'home' ? 'active' : ''} type="button" onClick={() => slideTo('home')}>홈</button>
          <button className={screen === 'destinations' ? 'active' : ''} type="button" onClick={goToDestinations}>목적지</button>
          <button className={screen === 'course' ? 'active' : ''} type="button" onClick={() => setScreen('course')}>여행 코스</button>
          <button className={screen === 'mytrips' ? 'active' : ''} type="button" onClick={() => setScreen('mytrips')}>내 여행</button>
          <button className={screen === 'community' ? 'active' : ''} type="button" onClick={() => setScreen('community')}>커뮤니티</button>
        </div>
        <div className="top-actions">
          {user && (
            <button
              className="account-link"
              type="button"
              onClick={() => setScreen('account')}
              aria-label={`내 계정 (${user.nickname || user.email})`}
              aria-current={screen === 'account' ? 'page' : undefined}
            >
              <span className="account-link-name">{user.nickname || user.email}</span>
              <span className="account-link-short" aria-hidden="true">내 계정</span>
            </button>
          )}
          {user ? (
            <button className="auth-button" type="button" onClick={signOut}>로그아웃</button>
          ) : (
            <button className="auth-button" type="button" onClick={() => setAuthOpen((value) => !value)}>
              로그인
            </button>
          )}
        </div>
      </nav>

      {authOpen && !user && (
        <AuthPanel
          email={authEmail}
          onChangeEmail={setAuthEmail}
          password={authPassword}
          onChangePassword={setAuthPassword}
          message={authMessage}
          loading={authLoading}
          socialLoading={socialLoading}
          onSubmit={submitLogin}
          onGoogle={signInWithGoogle}
          onKakao={signInWithKakao}
          onClose={closeAuthPanel}
          onGoSignup={goToSignup}
        />
      )}

      <Suspense fallback={<ScreenLoading />}>
      {needsProfile ? (
        <SignupScreen
          mode="complete"
          onBack={signOut}
          onSuccess={() => refreshProfile()}
        />
      ) : screen === 'signup' ? (
        <SignupScreen
          onBack={() => setScreen('home')}
          onSuccess={() => {
            refreshProfile()
            setScreen('home')
          }}
        />
      ) : screen === 'themes' ? (
        <ThemeScreen
          items={journeyThemes}
          destination={pickedDestination}
          selected={journeyTheme}
          onSelect={pickTheme}
          onBack={() => slideTo('destinations')}
          leaving={leaving}
        />
      ) : screen === 'dates' ? (
        <DatesScreen
          destination={pickedDestination}
          startDate={tripStartDate}
          endDate={tripEndDate}
          startTime={dayStartTime}
          onChangeStart={setTripStartDate}
          onChangeEnd={setTripEndDate}
          onChangeStartTime={setDayStartTime}
          onNext={pickDates}
          onBack={() => slideTo('budget')}
          leaving={leaving}
        />
      ) : screen === 'origin' ? (
        <OriginScreen
          destination={pickedDestination}
          nights={nightsBetween(tripStartDate, tripEndDate)}
          initialOrigin={tripOrigin}
          initialLodging={tripLodging}
          onConfirm={confirmOrigin}
          onBack={() => slideTo('dates')}
          leaving={leaving}
        />
      ) : screen === 'mustvisit' ? (
        <MustVisitScreen
          destination={pickedDestination}
          mustVisit={mustVisit}
          mustVisitInput={mustVisitInput}
          onAddMustVisit={addMustVisit}
          onChangeMustVisitInput={setMustVisitInput}
          onRemoveMustVisit={removeMustVisit}
          onNext={confirmMustVisit}
          onBack={() => slideTo('origin')}
          leaving={leaving}
        />
      ) : screen === 'budget' ? (
        <BudgetScreen
          options={budgets}
          destination={pickedDestination}
          theme={journeyThemeLabel}
          selected={budget}
          onSelect={pickBudget}
          onBack={() => slideTo('themes')}
          leaving={leaving}
        />
      ) : screen === 'destinations' ? (
        <DestinationsScreen
          items={destinationCatalog}
          groups={destinationGroups}
          photos={cityPhotos}
          trends={cityTrends}
          onPick={pickDestination}
          onBack={() => setScreen('home')}
          leaving={leaving}
        />
      ) : screen === 'home' ? (
        <TravelSketchHome
          cityPhotos={cityPhotos}
          destination={destination}
          destinationError={destinationError}
          leaving={leaving}
          todayCity={todayCity}
          todayCourse={todayCourse}
          todayStatus={todayStatus}
          onApplyIntent={applyTripIntent}
          onChangeDestination={changeDestinationInput}
          onPickCity={pickDestination}
          onRetryToday={retryTodayPool}
          onStartCourse={startCourse}
          onStartToday={startTodayCourse}
        />
      ) : screen === 'community' ? (
        <CommunityScreen
          user={user}
          leaving={leaving}
          onRequireLogin={() => setAuthOpen(true)}
          onBack={() => setScreen('home')}
          initialTripId={shareTripId}
          onConsumedInitialTrip={() => setShareTripId(null)}
        />
      ) : screen === 'account' ? (
        <AccountScreen
          user={user}
          leaving={leaving}
          onBack={() => setScreen('home')}
          onRequireLogin={() => setAuthOpen(true)}
          onSignOut={signOut}
          onBusyChange={handleAccountBusy}
          onDeleted={clearTripSession}
        />
      ) : screen === 'mytrips' ? (
        <MyTripsScreen
          user={user}
          leaving={leaving}
          onRequireLogin={() => setAuthOpen(true)}
          onReplan={replanFromSaved}
          onContinue={continueTrip}
          onBeforeLoad={saver.flush}
          onShareTrip={(tripId) => { setShareTripId(tripId); setScreen('community') }}
          onBack={() => setScreen('home')}
          onViewFootprintMap={() => setScreen('footprint')}
        />
      ) : screen === 'footprint' ? (
        <FootprintMapScreen
          user={user}
          leaving={leaving}
          onRequireLogin={() => setAuthOpen(true)}
          onBack={() => setScreen('mytrips')}
        />
      ) : !course ? (
        <CoursePoolNotice
          cityKey={cityKey}
          status={cityPoolStatus}
          onRetry={retryCityPool}
          onBack={() => setScreen('home')}
          onPickDestination={goToDestinations}
        />
      ) : (
        <CourseScreen
          destinationLabel={pickedDestination || destination || cityKey}
          onChangeDestination={() => setScreen('destinations')}
          journeyTheme={journeyTheme}
          onChangeTheme={setJourneyTheme}
          saveState={activeTrip?.id ? SYNC_LABELS[user ? syncState : 'login'] : saveState}
          syncState={activeTrip?.id ? syncState : null}
          onLoadLatest={loadLatestTrip}
          onOverwrite={() => saver.overwrite(activeTrip.id)}
          onSave={saveCourse}
          course={course}
          selectedDay={selectedDay}
          tripStartDate={tripStartDate}
          regionLabel={pickedDestination || cityKey}
          onSelectDay={(d) => {
            setSelectedDay(d)
            setSelectedPlace(0)
          }}
          coursePlaces={coursePlaces}
          courseRoutes={courseRoutes}
          displayPlaces={displayPlaces}
          selectedPlace={safeSelectedPlace}
          selectPulse={selectPulse}
          onSelectPlace={selectPlace}
          onMovePlace={handleMovePlace}
          onRemovePlace={handleRemovePlace}
          onAddPlace={(candidate) => handleAddPlace(selectedDay, candidate)}
          pool={cityData?.pool || []}
          cityCenter={cityData?.center}
          usedPlaceNames={usedPlaceNames}
          routeStartPoint={routeStartPoint}
          routeEndPoint={routeEndPoint}
          transport={transport}
          onChangeTransport={setTransport}
          transportLocked={Boolean(fixedTransportOf(journeyTheme))}
          onShare={shareCourse}
          shareLabel={copyState}
          mapUrl={mapUrl}
          onRouteReady={handleRouteReady}
          editContext={{
            arrangedDays: allDaysScheduled,
            placeByName,
            anchors: courseAnchors,
            manualOrderDays,
            dayStartMin,
            currentTimelineDays,
            // 말로 고친 결과를 통째로 넣고, 바뀐 날을 바로 보여 준다.
            onApplyDays: (days, day) => {
              setCurrentTimelineDays(days)
              setSelectedDay(day)
              setSelectedPlace(0)
            },
          }}
        />
      )}
      </Suspense>
      </div>
    </main>
  )
}

// 최근 3일 평균 검색량이 그 이전 기간 평균보다 이 배수 이상이면 "지금 뜨는 중" 배지를 붙인다.

export default App
