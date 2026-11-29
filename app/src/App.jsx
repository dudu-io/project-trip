// ═════════════════════════════════════════════════════════════
// App.jsx — 앱의 중심. 화면 전환 · 여행 조건 · 코스 생성과 편집을 잇는다
//
// 이 파일은 상태를 모아 들고 각 화면에 나눠 주는 일만 한다. 실제 로직은 훅으로 나눠 뒀다.
//
//   화면 전환        hooks/useScreenNavigation   screen 문자열 + History API(뒤로가기)
//   여행 조건        hooks/useTripPlan           여행지·테마·날짜·예산·교통편…
//   코스 생성        hooks/useCourseBuilder      조건 → 장소 풀 → buildCourse → 화면용 모양
//   타임라인 편집    hooks/useTimelineEditor     추가 · 순서 바꾸기 · 빼기
//   공유 · 저장      hooks/useCourseActions      클립보드 공유, "내 여행" 저장
//   새로고침 복원    hooks/useTripSessionSync    코스 화면 작업 상태를 로컬 스냅샷으로
//   로그인           hooks/useAuth
//
// 편집 결과(currentTimelineDays)는 추천 코스보다 우선한다. 손으로 순서를 고친 날은
// manualOrderDays 에 기록해 자동 거리 최적화에서 제외한다 — 사용자가 맞춰 놓은 순서를
// 앱이 되돌려 버리는 일을 막기 위해서다.
//
// 상태 흐름 요약
//     조건(useTripPlan) → 장소 풀(useCityPool) → buildCourse → course
//       → 편집(currentTimelineDays) → displayPlaces → 타임라인·지도에 표시
// ═════════════════════════════════════════════════════════════

import { useCallback, useMemo, useState } from 'react'
import SignupScreen from './SignupScreen.jsx'
import { budgets, journeyThemes } from './data/travelOptions.js'
import { allDestinations, destinationCatalog, destinationGroups } from './data/destinations.js'
import { buildCourse } from './lib/course.js'
import { durationLabelFromNights, nightsBetween, todayISO } from './lib/datetime.js'
import { loadTripSession } from './lib/tripSession.js'
import { useAuth } from './hooks/useAuth.js'
import { useCityHighlights } from './hooks/useCityHighlights.js'
import { useCityPool } from './hooks/useCityPool.js'
import { useCourseActions } from './hooks/useCourseActions.js'
import { useCourseBuilder } from './hooks/useCourseBuilder.js'
import { useScreenNavigation } from './hooks/useScreenNavigation.js'
import { useTimelineEditor } from './hooks/useTimelineEditor.js'
import { useTripPlan } from './hooks/useTripPlan.js'
import { useTripSessionSync } from './hooks/useTripSessionSync.js'
import CoursePoolNotice from './components/CoursePoolNotice.jsx'
import FootprintTrail from './components/FootprintTrail.jsx'
import LoginPanel from './components/LoginPanel.jsx'
import TopBar from './components/TopBar.jsx'
import TravelSketchHome from './components/TravelSketchHome.jsx'
import BudgetScreen from './screens/BudgetScreen.jsx'
import CommunityScreen from './screens/CommunityScreen.jsx'
import CourseScreen from './screens/CourseScreen.jsx'
import DatesScreen from './screens/DatesScreen.jsx'
import DestinationsScreen from './screens/DestinationsScreen.jsx'
import FootprintMapScreen from './screens/FootprintMapScreen.jsx'
import MustVisitScreen from './screens/MustVisitScreen.jsx'
import MyTripsScreen from './screens/MyTripsScreen.jsx'
import OriginScreen from './screens/OriginScreen.jsx'
import ThemeScreen from './screens/ThemeScreen.jsx'
import leftEdgeBg from './assets/left_bg.webp'
import rightEdgeBg from './assets/right_bg.webp'

// "오늘의 추천"용 날짜 시드 — 모듈 로드 시 한 번만 계산(렌더 중 Date.now() 호출 방지).
// 조건을 하나도 고르지 않은 사람에게 결과부터 보여 주기 위해, 날짜로 도시·테마를 돌린다.
const DAY_SEED = Math.floor(Date.now() / 86400000)
const TODAY_CITY = destinationCatalog[DAY_SEED % destinationCatalog.length].name
const TODAY_THEME_ID = journeyThemes[DAY_SEED % journeyThemes.length].id

const DEFAULT_DAY_START = '09:30'

// 발자국 애니메이션(FootprintTrail)을 배경으로 까는 화면들.
// 목적지 고르기부터 "꼭 가고 싶은 곳"까지(코스가 나오기 전 조건 선택 화면)와
// 내 여행·커뮤니티 — 코스 결과 화면(course)에는 넣지 않는다.
const FOOTPRINT_TRAIL_SCREENS = new Set([
  'destinations', 'themes', 'budget', 'dates', 'origin', 'mustvisit',
  'mytrips', 'community',
])

function App() {
  // 새로고침 복원 — 첫 렌더에서 한 번만 읽는다. null 이면 평소대로 홈에서 시작.
  const [restored] = useState(loadTripSession)
  const { screen, setScreen, leaving, slideTo } = useScreenNavigation(restored?.screen || 'home')

  // '내 여행'에서 "커뮤니티에 공유"를 누른 코스 id. community 화면으로 넘어가는 동안만
  // 들고 있다가 CommunityScreen이 글쓰기 화면을 그 코스로 열자마자 비운다(재방문 시 자동으로
  // 다시 열리지 않게).
  const [shareTripId, setShareTripId] = useState(null)

  // ── 화면 표시 상태 ──────────────────────────────────────────
  // 코스 자체가 아니라 "어떻게 보고 있는지"에 해당하는 값들.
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
  const [dayStartTime, setDayStartTime] = useState(restored?.meta?.dayStartTime || DEFAULT_DAY_START)
  const [savedName, setSavedName] = useState(restored?.view?.savedName || '')
  // 타임라인에서 사용자가 편집한 결과. currentTimelineDays[일자] = 그 날의 방문 목록.
  const [currentTimelineDays, setCurrentTimelineDays] = useState(() => restored?.edits?.currentTimelineDays || [])
  // 사용자가 순서를 직접 바꾼 날(day index)의 집합. 이 날은 거리 최적화를 건너뛴다.
  const [manualOrderDays, setManualOrderDays] = useState(() => new Set(restored?.edits?.manualOrderDays || []))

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

  // 저장·복원에 같이 쓰는 여행 조건 묶음.
  const tripMeta = {
    destination,
    pickedDestination,
    journeyTheme,
    budget,
    transport,
    style,
    tripStartDate,
    tripEndDate,
    duration,
    dayStartTime,
    mustVisit,
    tripOrigin,
    tripLodging,
  }

  useTripSessionSync(screen, {
    meta: tripMeta,
    // Set 은 JSON 으로 못 내보내므로 배열로 펼쳐 저장한다.
    edits: { currentTimelineDays, manualOrderDays: [...manualOrderDays] },
    view: { selectedDay, savedName },
  })

  const auth = useAuth()
  const { user, needsProfile, refreshProfile, authOpen, setAuthOpen, signOut, closeAuthPanel } = auth
  const openLogin = useCallback(() => setAuthOpen(true), [setAuthOpen])

  // 목적지를 아직 하나도 고르지 않았으면(destination·pickedDestination 둘 다 빈 값) cityKey 를
  // null 로 둔다 — 예전엔 fallbackCity(경주)로 조용히 넘어가서, 아무것도 안 고른 채 상단 '여행
  // 코스' 탭만 눌러도 경주 코스가 튀어나왔다.
  const cityKey = allDestinations.find((item) => (pickedDestination || destination).includes(item.name))?.name || null
  const { photos: cityPhotos, trends: cityTrends } = useCityHighlights()

  // ── 오늘의 추천 코스 ────────────────────────────────────────
  const { data: todayPool, status: todayStatus, retry: retryTodayPool } = useCityPool(TODAY_CITY)
  const todayCourse = useMemo(
    () =>
      (todayPool
        ? buildCourse(todayPool, TODAY_THEME_ID, '보통', [], {}, '대중교통', { dayCount: 1, dayStartMin: 10 * 60 })
        : null),
    [todayPool],
  )

  // ── 코스 생성 ───────────────────────────────────────────────
  // 지도가 길찾기로 받은 구간(실제 시간·노선명)은 어떤 이동수단으로 그린 건지 함께 들고 있어야,
  // 이동수단을 바꾼 직후 새 경로가 오기 전까지 이전 수단의 값이 배지에 섞이지 않는다.
  const [routeLegs, setRouteLegs] = useState({ transport: null, legs: [] })
  const handleRouteReady = useCallback((legs) => setRouteLegs({ transport, legs }), [transport])
  const {
    cityData,
    cityPoolStatus,
    retryCityPool,
    dayCount,
    dayStartMin,
    course,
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
    routeLegs,
  })
  const journeyThemeLabel = (journeyThemes.find((item) => item.id === journeyTheme) || {}).label || ''

  const editor = useTimelineEditor({
    course,
    displayPlaces,
    selectedDay,
    currentTimelineDays,
    setCurrentTimelineDays,
    setManualOrderDays,
  })

  // "내 여행"에 저장하는 조건. 고른 여행지 하나만 destination 으로 남긴다.
  const { pickedDestination: _picked, ...savedTripMeta } = { ...tripMeta, destination: pickedDestination || destination }
  const recommendedDays = (course?.days || []).map((day) => day.places)
  const courseActions = useCourseActions({
    user,
    onRequireLogin: openLogin,
    title: savedName,
    cityKey,
    dayCount,
    meta: savedTripMeta,
    shareDays: currentTimelineDays.length ? currentTimelineDays : recommendedDays,
    saveDays: allDaysScheduled.length ? allDaysScheduled : recommendedDays,
    placeByName,
    dayStartMin,
    transport,
  })

  // selectedPlace 는 그대로 두고, 읽을 때만 현재 날의 장소 수에 맞춰 눌러 쓴다 (날 전환·타임라인 편집으로 범위가 줄어도 안전).
  const safeSelectedPlace = Math.min(selectedPlace, Math.max(displayPlaces.length - 1, 0))

  // ── 화면 사이 흐름 ──────────────────────────────────────────
  // 홈 → 테마 → 예산 → 날짜(날씨) → 출발지·숙소 → 꼭 가고 싶은 곳 → 코스

  const goToSignup = () => {
    closeAuthPanel()
    setScreen('signup')
  }

  // 상단바 메뉴. 홈·목적지는 슬라이드로 넘어가고, 나머지는 바로 바꾼다.
  const navigate = (next) => {
    if (next === 'home' || next === 'destinations') slideTo(next)
    else setScreen(next)
  }

  // 새 여행을 시작한다. 이전 여행에서 남은 값을 지운다 — 안 지우면 예전에 적어 둔
  // "꼭 가고 싶은 곳"·출발지·숙소가 전혀 다른 여행지에도 그대로 자동 입력된 채 나온다.
  const startNewTrip = (cityName, themeId = '') => {
    setMustVisit([])
    setMustVisitInput('')
    setTripOrigin(null)
    setTripLodging(null)
    setPickedDestination(cityName)
    setJourneyTheme(themeId)
    setTripStartDate(todayISO())
    setTripEndDate(todayISO())
    setDayStartTime(DEFAULT_DAY_START)
  }

  // 목적지 입력창을 고칠 때마다 이전 입력에 달려 있던 "지원 안 함" 에러부터 지운다.
  const changeDestinationInput = (value) => {
    setDestinationError('')
    setDestination(value)
  }

  // 홈 화면 '여행 시작하기'.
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
    startNewTrip(matched.name)
    slideTo('themes')
  }

  // 여행지 카탈로그에서 한 곳을 고르면 -> 테마 선택 화면
  const pickDestination = (name) => {
    startNewTrip(name)
    slideTo('themes')
  }

  // "오늘의 추천 AI 코스" 시작 -> 오늘의 도시·테마를 미리 넣고 예산 선택부터.
  const startTodayCourse = () => {
    startNewTrip(TODAY_CITY, TODAY_THEME_ID)
    setDestination(TODAY_CITY)
    slideTo('budget')
  }

  const pickTheme = (themeId) => {
    setJourneyTheme(themeId)
    slideTo('budget')
  }

  const pickBudget = (budgetValue) => {
    setBudget(budgetValue)
    slideTo('dates')
  }

  // 출발일/귀가일을 고르면 -> 기간을 duration 라벨로 반영하고 출발지/숙소 화면으로.
  const pickDates = () => {
    setDuration(durationLabelFromNights(nightsBetween(tripStartDate, tripEndDate)))
    slideTo('origin')
  }

  // 출발지(필수) + 숙소(선택)를 확정하면 -> "꼭 들르고 싶은 곳" 화면으로.
  const confirmOrigin = (origin, lodging) => {
    const dest = pickedDestination || destination
    setTripOrigin(origin)
    setTripLodging(lodging)
    setDestination(dest)
    setSelectedPlace(0)
    setSelectedDay(0)
    setCurrentTimelineDays([])
    setSavedName(`${dest} ${journeyThemeLabel} 여행`.replace(/\s+/g, ' ').trim())
    slideTo('mustvisit')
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
    setDayStartTime(meta.dayStartTime || DEFAULT_DAY_START)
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

  // ── 화면 그리기 ─────────────────────────────────────────────
  const renderScreen = () => {
    if (needsProfile) {
      return <SignupScreen mode="complete" onBack={signOut} onSuccess={() => refreshProfile()} />
    }
    switch (screen) {
      case 'signup':
        return (
          <SignupScreen
            onBack={() => setScreen('home')}
            onSuccess={() => {
              refreshProfile()
              setScreen('home')
            }}
          />
        )
      case 'home':
        return (
          <TravelSketchHome
            cityPhotos={cityPhotos}
            destination={destination}
            destinationError={destinationError}
            leaving={leaving}
            todayCity={TODAY_CITY}
            todayCourse={todayCourse}
            todayStatus={todayStatus}
            onChangeDestination={changeDestinationInput}
            onPickCity={pickDestination}
            onRetryToday={retryTodayPool}
            onStartCourse={startCourse}
            onStartToday={startTodayCourse}
          />
        )
      case 'destinations':
        return (
          <DestinationsScreen
            items={destinationCatalog}
            groups={destinationGroups}
            photos={cityPhotos}
            trends={cityTrends}
            onPick={pickDestination}
            onBack={() => setScreen('home')}
            leaving={leaving}
          />
        )
      case 'themes':
        return (
          <ThemeScreen
            items={journeyThemes}
            destination={pickedDestination}
            selected={journeyTheme}
            onSelect={pickTheme}
            onBack={() => slideTo('destinations')}
            leaving={leaving}
          />
        )
      case 'budget':
        return (
          <BudgetScreen
            options={budgets}
            destination={pickedDestination}
            theme={journeyThemeLabel}
            selected={budget}
            onSelect={pickBudget}
            onBack={() => slideTo('themes')}
            leaving={leaving}
          />
        )
      case 'dates':
        return (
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
        )
      case 'origin':
        return (
          <OriginScreen
            destination={pickedDestination}
            nights={nightsBetween(tripStartDate, tripEndDate)}
            initialOrigin={tripOrigin}
            initialLodging={tripLodging}
            onConfirm={confirmOrigin}
            onBack={() => slideTo('dates')}
            leaving={leaving}
          />
        )
      case 'mustvisit':
        return (
          <MustVisitScreen
            destination={pickedDestination}
            mustVisit={mustVisit}
            mustVisitInput={mustVisitInput}
            onAddMustVisit={addMustVisit}
            onChangeMustVisitInput={setMustVisitInput}
            onRemoveMustVisit={removeMustVisit}
            onNext={() => slideTo('course')}
            onBack={() => slideTo('origin')}
            leaving={leaving}
          />
        )
      case 'community':
        return (
          <CommunityScreen
            user={user}
            leaving={leaving}
            onRequireLogin={openLogin}
            onBack={() => setScreen('home')}
            initialTripId={shareTripId}
            onConsumedInitialTrip={() => setShareTripId(null)}
          />
        )
      case 'mytrips':
        return (
          <MyTripsScreen
            user={user}
            leaving={leaving}
            onRequireLogin={openLogin}
            onReplan={replanFromSaved}
            onShareTrip={(tripId) => {
              setShareTripId(tripId)
              setScreen('community')
            }}
            onBack={() => setScreen('home')}
            onViewFootprintMap={() => setScreen('footprint')}
          />
        )
      case 'footprint':
        return (
          <FootprintMapScreen
            user={user}
            leaving={leaving}
            onRequireLogin={openLogin}
            onBack={() => setScreen('mytrips')}
          />
        )
      default:
        break
    }

    // 'course' — 장소 풀이 아직 없으면(불러오는 중·실패·목적지 미선택) 안내부터.
    if (!course) {
      return (
        <CoursePoolNotice
          cityKey={cityKey}
          status={cityPoolStatus}
          onRetry={retryCityPool}
          onBack={() => setScreen('home')}
          onPickDestination={() => slideTo('destinations')}
        />
      )
    }
    return (
      <CourseScreen
        course={course}
        cityKey={cityKey}
        cityData={cityData}
        destinationLabel={pickedDestination || destination || cityKey}
        regionLabel={pickedDestination || cityKey}
        journeyTheme={journeyTheme}
        onChangeTheme={setJourneyTheme}
        transport={transport}
        onChangeTransport={setTransport}
        tripStartDate={tripStartDate}
        selectedDay={selectedDay}
        onSelectDay={(d) => {
          setSelectedDay(d)
          setSelectedPlace(0)
        }}
        coursePlaces={coursePlaces}
        courseRoutes={courseRoutes}
        displayPlaces={displayPlaces}
        selectedIndex={safeSelectedPlace}
        selectPulse={selectPulse}
        onSelectPlace={selectPlace}
        editor={editor}
        usedPlaceNames={usedPlaceNames}
        routeStartPoint={routeStartPoint}
        routeEndPoint={routeEndPoint}
        onRouteReady={handleRouteReady}
        onChangeDestination={() => setScreen('destinations')}
        actions={courseActions}
      />
    )
  }

  return (
    <main className="app">
      {/* 양옆 소품 사진은 홈 화면(표지)에만 있다. 목적지를 골라 다음 화면으로 넘어가면
          leaving 이 켜지는 동안(=아직 화면은 home) 각자 바깥쪽으로 슬라이드되며 사라지고,
          화면이 실제로 바뀌는 순간 screen !== 'home' 이 되어 아예 그려지지 않는다.
          홈으로 돌아와 다시 마운트될 때는 CSS 애니메이션(edgeSlideInLeft/Right)이
          바깥에서 슬라이드로 들어오게 한다. */}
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
        <TopBar
          screen={screen}
          user={user}
          onNavigate={navigate}
          onToggleLogin={() => setAuthOpen((value) => !value)}
          onSignOut={signOut}
        />
        {authOpen && !user && <LoginPanel auth={auth} onGoToSignup={goToSignup} />}
        {renderScreen()}
      </div>
    </main>
  )
}

export default App
