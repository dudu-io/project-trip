// ─────────────────────────────────────────────────────────────
// screens/CourseScreen.jsx — 코스 결과 화면 (조건 바 · 안내 · 타임라인 · 지도)
//
// 코스 계산과 편집 상태는 App 이 들고 있고, 이 화면은 그 결과를 그리기만 한다.
// 지도 확대·축소·전체 보기 버튼은 지도 인스턴스만 다루므로 여기서 직접 처리한다.
// 홈 화면에는 필요 없는 무거운 코드(지도·타임라인)라 App 이 처음 열 때 받지 않고
// 따로 불러온다(React.lazy).
// (원래 App.jsx 안에 있던 JSX 를 그대로 옮겨 왔다.)
// ─────────────────────────────────────────────────────────────

import { useMemo, useRef } from 'react'
import { journeyThemes } from '../data/travelOptions.js'
import { fetchGeocode } from '../lib/api.js'
import { addDaysISO, formatShortDate } from '../lib/datetime.js'
import Icon from '../components/Icon.jsx'
import KakaoRouteMap from '../components/KakaoRouteMap.jsx'
import { useCourseEdit } from '../hooks/useCourseEdit.js'
import CourseDetail from './CourseDetail.jsx'
import { CourseEditBox } from './course-detail/CourseEditBox.jsx'
import TripSyncNotice from './course-detail/TripSyncNotice.jsx'

export default function CourseScreen({
  destinationLabel,
  onChangeDestination,
  journeyTheme,
  onChangeTheme,
  saveState,
  syncState,
  onSave,
  onLoadLatest,
  onOverwrite,
  course,
  selectedDay,
  tripStartDate,
  regionLabel,
  onSelectDay,
  coursePlaces,
  courseRoutes,
  displayPlaces,
  selectedPlace,
  selectPulse,
  onSelectPlace,
  onMovePlace,
  onRemovePlace,
  onAddPlace,
  pool,
  cityCenter,
  usedPlaceNames,
  routeStartPoint,
  routeEndPoint,
  transport,
  onChangeTransport,
  transportLocked,
  onShare,
  shareLabel,
  mapUrl,
  onRouteReady,
  editContext,
}) {
  const dayDates = useMemo(() => course.days.map((_, d) => addDaysISO(tripStartDate, d)), [course, tripStartDate])
  const courseEdit = useCourseEdit({ ...editContext, selectedDay, pool, dayDates, transport })
  const mapInstRef = useRef(null)
  // 코스 화면 지도 카드의 확대/축소·처음 위치 버튼 (KakaoRouteMap 이 onMapReady 로 넘겨준 지도 인스턴스를 조작).
  const zoomMap = (delta) => {
    const map = mapInstRef.current
    if (map) map.setLevel(map.getLevel() + delta)
  }
  // "전체 보기": 오늘 장소가 전부 들어오게 범위를 맞춘다. (좌표가 없으면 도시 중심으로)
  const recenterMap = () => {
    const map = mapInstRef.current
    if (!map || !window.kakao?.maps) return
    const located = displayPlaces.filter((place) => place.location)
    if (located.length > 1) {
      const bounds = new window.kakao.maps.LatLngBounds()
      located.forEach((place) => bounds.extend(new window.kakao.maps.LatLng(place.location.lat, place.location.lng)))
      map.setBounds(bounds, 60, 60, 60, 60)
      return
    }
    const center = located[0]?.location || cityCenter
    if (center) {
      map.setCenter(new window.kakao.maps.LatLng(center.lat, center.lng))
      map.setLevel(5)
    }
  }

  return (
    <section className="course-screen">
      <div className="course-controls">
        <div className="course-ctl course-ctl-dest">
          <span className="course-ctl-label">목적지</span>
          <span className="course-dest-input">
            <span className="course-dest-pin" aria-hidden="true"><Icon type="pin" /></span>
            <input value={destinationLabel} readOnly aria-label="목적지" />
            <button type="button" onClick={onChangeDestination} aria-label="목적지 변경">×</button>
          </span>
        </div>
        <div className="course-ctl course-ctl-theme">
          <span className="course-ctl-label">여행 테마</span>
          <div className="course-theme-row">
            <div className="course-theme-chips" role="group" aria-label="여행 테마">
              {journeyThemes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={journeyTheme === item.id ? 'course-theme-chip is-active' : 'course-theme-chip'}
                  onClick={() => onChangeTheme(item.id)}
                >
                  <span className="course-theme-chip-ic" aria-hidden="true"><Icon type={item.icon} /></span>
                  {item.label}
                </button>
              ))}
            </div>
            <button type="button" className="course-save-button" onClick={onSave}>
              <span className="course-save-button-ic" aria-hidden="true"><Icon type="bookmark" /></span>
              {saveState}
            </button>
          </div>
        </div>
      </div>

      <TripSyncNotice state={syncState} onLoadLatest={onLoadLatest} onOverwrite={onOverwrite} />

      {/* 코스를 짜면서 생긴 안내(휴무로 뺀 곳, 비 오는 날 실내 위주, 위치를 못 찾은 필수 방문 등).
          buildCourse 가 만들어 두기만 하고 화면에 나오지 않던 것을 여기서 보여 준다 —
          "왜 이렇게 나왔는지"를 알려 주지 않으면 앱이 빠뜨린 것으로 오해하게 된다. */}
      {(course?.notices || []).length > 0 && (
        <div className="course-notices">
          <ul className="course-notice">
            {course.notices.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 출발지·숙소(startAnchor·endAnchor)는 들르는 장소가 아니라 하루의 시작점·끝점이라
          타임라인 위아래에 고정 카드로만 보여 준다. 코스 장소 목록(displayPlaces)에는
          넣지 않는다 — 넣으면 지도에 같은 지점이 번호 마커로 한 번 더 찍히고,
          거리 최적화 대상이 돼 앵커로 고정해 둔 의미가 사라진다. */}
      <CourseDetail
        day={{
          no: selectedDay + 1,
          date: formatShortDate(addDaysISO(tripStartDate, selectedDay)),
          region: regionLabel,
        }}
        days={course.days.map((_, d) => ({ label: formatShortDate(addDaysISO(tripStartDate, d)) }))}
        activeDay={selectedDay}
        onSelectDay={onSelectDay}
        places={coursePlaces}
        routes={courseRoutes}
        selectedIndex={selectedPlace}
        onPickPlace={(index) => onSelectPlace(index)}
        onMovePlace={onMovePlace}
        onRemovePlace={onRemovePlace}
        pool={pool}
        excludeNames={usedPlaceNames}
        onAddPlace={onAddPlace}
        onGeocode={fetchGeocode}
        startAnchor={
          routeStartPoint
            ? { name: routeStartPoint.label, address: routeStartPoint.address, kind: 'origin' }
            : null
        }
        endAnchor={
          routeEndPoint
            ? {
                name: routeEndPoint.label,
                address: routeEndPoint.address,
                kind: routeEndPoint.isLodging ? 'lodging' : 'return',
              }
            : null
        }
        editSlot={<CourseEditBox edit={courseEdit} />}
        moveLabel={transport}
        transport={transport}
        onChangeTransport={onChangeTransport}
        transportLocked={transportLocked}
        onZoomIn={() => zoomMap(-1)}
        onZoomOut={() => zoomMap(1)}
        onRecenter={recenterMap}
        actions={{
          onShare,
          shareLabel,
          onOpenMap: mapUrl ? () => window.open(mapUrl, '_blank', 'noopener') : undefined,
        }}
        mapSlot={
          <KakaoRouteMap
            course={course}
            places={displayPlaces}
            origin={routeStartPoint}
            endPoint={routeEndPoint}
            transport={transport}
            selectedPlace={selectedPlace}
            selectPulse={selectPulse}
            onSelectPlace={onSelectPlace}
            onRouteReady={onRouteReady}
            onMapReady={(map) => {
              mapInstRef.current = map
            }}
          />
        }
      />

    </section>
  )
}
