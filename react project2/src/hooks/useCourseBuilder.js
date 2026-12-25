// ─────────────────────────────────────────────────────────────
// hooks/useCourseBuilder.js — 조건 → 장소 풀 → 코스 계산 파이프라인
//
// App.jsx 에 있던 "코스 생성" 블록을 그대로 옮긴 것이다. 여행 조건(useTripPlan)과
// 타임라인 편집 상태(currentTimelineDays/manualOrderDays)를 받아서, 도시 장소 풀을
// 불러오고 buildCourse 로 코스를 짠 뒤, 화면(타임라인·지도)이 바로 쓸 수 있는
// 모양(coursePlaces·courseRoutes 등)까지 만들어 돌려준다.
//
// 상태 흐름: 조건 → 장소 풀(useCityPool) → buildCourse → course
//           → 편집(currentTimelineDays) → displayPlaces → 타임라인·지도에 표시
//
// currentTimelineDays/manualOrderDays 는 호출부(App.jsx)가 들고 있는 state를
// 그대로 받는다 — 도시/테마/예산/일수가 바뀌면 이 훅이 그 편집 결과를 리셋하기
// 때문에 setter 도 함께 필요하다.
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

import { useMemo, useState } from 'react'
import { SLOT_LABELS } from '../data/travelOptions.js'
import { buildCourse, insertManualBySlot } from '../lib/course.js'
import { placeKindOf } from '../lib/placeKind.js'
import { formatClock, parseClock, scheduleDay } from '../lib/schedule.js'
import { formatStay } from '../lib/stayTime.js'
import { feeLabelOf } from '../lib/cost.js'
import { transitLabelOf } from '../lib/transit.js'
import { resolveImageUrl } from '../lib/api.js'
import { addDaysISO, parseDayCount } from '../lib/datetime.js'
import { optimizeRouteOrderBySlot } from '../lib/geo.js'
import { useCityPool } from './useCityPool.js'
import { useTripForecast } from './useTripForecast.js'

export function useCourseBuilder({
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
  onTimelineReset,
  routeLegs,
}) {
  const { data: cityData, status: cityPoolStatus, retry: retryCityPool } = useCityPool(cityKey)

  const dayCount = parseDayCount(duration)
  const dayStartMin = parseClock(dayStartTime)

  // 여행 날짜 구간의 일자별 예보 → 비/눈 오는 날은 buildCourse 가 실내 위주로 코스를 짠다.
  const tripForecast = useTripForecast(cityKey, cityData?.center, tripStartDate, tripEndDate)
  const wetDays = useMemo(() => {
    const WET_MAIN = new Set(['Rain', 'Drizzle', 'Thunderstorm', 'Snow'])
    return Array.from({ length: dayCount }, (_, d) => {
      const forecastDay = tripForecast.find((item) => item.date === addDaysISO(tripStartDate, d))
      return Boolean(forecastDay?.available && WET_MAIN.has(forecastDay.main))
    })
  }, [tripForecast, tripStartDate, dayCount])

  const course = useMemo(
    () =>
      (cityData
        ? buildCourse(cityData, journeyTheme, budget, mustVisit, courseAnchors, transport, {
            tripDate: tripStartDate,
            dayCount,
            dayStartMin,
            wetDays,
          })
        : null),
    [cityData, journeyTheme, budget, mustVisit, courseAnchors, transport, tripStartDate, dayCount, dayStartMin, wetDays],
  )
  // 도시/테마/예산/일수가 바뀌면 추천 코스 자체가 달라지므로, 타임라인에서 손으로 편집한 결과는
  // 버리고 새 추천으로 되돌아간다. (예전 ScheduleTimeline 은 이 조합을 key 로 묶어 컴포넌트를
  // 통째로 재마운트하는 방식으로 같은 일을 했다. 여기선 렌더 중에 비교해서 같은 일을 한다 —
  // effect 안에서 setState 하면 렌더가 한 번 더 도는데, 렌더 중에 판단하면 그럴 필요가 없다.)
  const timelineResetKey = `${cityKey}:${journeyTheme || '-'}:${budget || '-'}:${dayCount}`
  // 저장한 여행을 열 때도 조건이 바뀌지만, 그때는 편집 결과까지 함께 들어온 것이라 버리면 안 된다.
  // openedTripSeq 는 저장한 여행을 열 때마다 1씩 오르는 숫자로, 그 경우를 구분한다.
  const [lastReset, setLastReset] = useState({ key: timelineResetKey, seq: openedTripSeq })
  if (timelineResetKey !== lastReset.key || openedTripSeq !== lastReset.seq) {
    setLastReset({ key: timelineResetKey, seq: openedTripSeq })
    if (openedTripSeq === lastReset.seq) {
      setCurrentTimelineDays([])
      setManualOrderDays(new Set())
      onTimelineReset()
    }
  }
  const placeByName = useMemo(
    () => new Map((cityData?.pool || []).map((place) => [place.name, place])),
    [cityData],
  )
  // 모든 날짜의 일정. 타임라인을 편집했으면 그 결과를, 아니면 추천 코스를 쓴다.
  // 풀 정보(카테고리·영업시간)와 합치고 순서를 정한 뒤, 하루 시작 시각 기준으로 도착 시각을 매긴다.
  // 화면·저장·공유가 모두 이 값을 쓰므로 어디서 봐도 순서와 시각이 같다.
  const allDaysScheduled = useMemo(() => {
    const daysSource = currentTimelineDays.length
      ? currentTimelineDays
      : (course?.days || []).map((day) => day.places)
    return daysSource.map((dayPlaces, dayIndex) => {
      const merged = dayPlaces.map((place, index) => ({
        ...placeByName.get(place.name),
        ...place,
        assignedSlot: place.assignedSlot || SLOT_LABELS[Math.min(index, SLOT_LABELS.length - 1)],
      }))
      let ordered
      if (manualOrderDays.has(dayIndex)) {
        // 사용자가 이 날의 순서를 위/아래 버튼으로 직접 바꿨으면, 거리 최적화를 건너뛰고
        // 저장된 순서를 그대로 쓴다 — 안 그러면 바로 다음 렌더에서 optimizeRouteOrder 가 되돌려버린다.
        ordered = merged
      } else {
        // 거리 최적화(optimizeRouteOrderBySlot)는 추천 코스 장소만 대상으로 한다. 직접 추가한 장소를
        // 같이 넣으면 좌표가 가깝다는 이유만으로 시간대 라벨과 무관하게 아무 자리에나 꽂힌다.
        const recommended = merged.filter((place) => !place.manual)
        const manual = merged.filter((place) => place.manual)
        ordered = insertManualBySlot(optimizeRouteOrderBySlot(recommended, courseAnchors), manual)
      }
      return scheduleDay(ordered, { dayStartMin, transport })
    })
  }, [currentTimelineDays, course, placeByName, dayStartMin, transport, courseAnchors, manualOrderDays])
  // 지금 보고 있는 날(selectedDay)의 장소들.
  const displayPlaces = useMemo(() => allDaysScheduled[selectedDay] || [], [allDaysScheduled, selectedDay])
  // 지금까지 어느 날에든 들어간 장소 이름(추천 코스 + 편집 결과) 전체.
  // "장소 추가" 검색에서 이미 일정에 있는 곳은 후보로 다시 띄우지 않으려고 쓴다.
  const usedPlaceNames = useMemo(
    () => new Set(allDaysScheduled.flatMap((dayPlaces) => dayPlaces.map((place) => place.name))),
    [allDaysScheduled],
  )

  // 새 코스 상세 화면(CourseDetail)이 쓰는 모양으로 변환한다.
  // 장소: 타임라인 카드에 필요한 필드만 골라서.
  // 사진은 서버가 풀에 실어 준 대표 사진(관광지=TourAPI, 맛집·카페=Google Places 프록시).
  // 없는 곳은 빈 문자열이고, 카드가 알아서 자리표시 타일로 대체한다.
  const coursePlaces = useMemo(
    () =>
      displayPlaces.map((place, index) => ({
        id: place.name,
        order: index + 1,
        name: place.name,
        kind: placeKindOf(place),
        bestTime: place.assignedSlot,
        // 사용자가 직접 적은 "꼭 가고 싶은 곳"인지 — 타임라인 카드에 배지로 표시된다.
        mustVisit: Boolean(place.mustVisit),
        // 타임라인 세로 선 옆에 찍는 도착·떠나는 시각 ("10:00" / "~11:30").
        arrive: Number.isFinite(place.arriveMin) ? formatClock(place.arriveMin) : '',
        depart: Number.isFinite(place.departMin) ? formatClock(place.departMin) : '',
        image: resolveImageUrl(place.imageUrl),
        // 딥데이터(별점·리뷰수·한줄요약·홈페이지)는 지금은 맛집·카페(Google 소스)만 값이 있다.
        rating: place.rating ?? null,
        reviewCount: place.userRatingCount ?? null,
        editorialSummary: place.editorialSummary || '',
        websiteUrl: place.websiteUrl || '',
        desc: place.reason,
        tip: place.caution,
        note: place.hoursNote,
        address: place.address,
        parking: place.parking,
        location: place.location,
        fee: feeLabelOf(place),
        stay: formatStay(place.stayMin ?? 60),
        openHoursText: place.openHoursText,
        closedDayText: place.closedDayText,
        transit: transitLabelOf(place),
      })),
    [displayPlaces],
  )
  // 이동 구간: 기본은 scheduleDay 가 붙여 준 travelToNextMin(직선거리 추정)이다.
  // 지도가 길찾기로 같은 두 장소 사이를 실제로 계산했으면 그 시간과 노선명(2호선 → 402번)으로 바꾼다.
  // 장소 이름 쌍으로 맞추므로, 순서를 바꿔 아직 다시 그리지 않은 구간은 자연히 추정치로 남는다.
  const courseRoutes = useMemo(() => {
    const mode = transport === '도보' ? 'walk' : transport === '자차' ? 'car' : 'bus'
    const measured = routeLegs?.transport === transport ? routeLegs.legs.filter((leg) => leg.measured) : []
    return displayPlaces.slice(0, -1).map((place, index) => {
      const to = displayPlaces[index + 1].name
      const leg = measured.find((item) => item.from === place.name && item.to === to)
      return {
        from: place.name,
        to,
        mode,
        line: leg?.summary || transport,
        duration: leg?.duration || (Number.isFinite(place.travelToNextMin) ? `${place.travelToNextMin}분` : null),
      }
    })
  }, [displayPlaces, transport, routeLegs])

  return {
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
  }
}
