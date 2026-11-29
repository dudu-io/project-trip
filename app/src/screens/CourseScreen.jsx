// ─────────────────────────────────────────────────────────────
// screens/CourseScreen.jsx — 완성된 코스 화면 (상단 조건 바 + 타임라인·지도)
//
// 위쪽: 목적지 · 테마 칩 · 저장 버튼, 그리고 코스를 짜면서 생긴 안내.
// 아래쪽: CourseDetail(표시 전용 화면)에 카카오맵을 mapSlot 으로 끼워 넘긴다.
//
// 지도 인스턴스를 다루는 일(확대·축소·전체 보기)은 이 화면에서만 필요해서 여기에 둔다.
// 코스 데이터와 편집 상태는 App.jsx 가 들고 있고 props 로 받는다.
// ─────────────────────────────────────────────────────────────

import { useRef } from 'react'
import { journeyThemes } from '../data/travelOptions.js'
import { fetchGeocode } from '../lib/api.js'
import { addDaysISO, formatShortDate } from '../lib/datetime.js'
import Icon from '../components/Icon.jsx'
import KakaoRouteMap from '../components/KakaoRouteMap.jsx'
import CourseDetail from './CourseDetail.jsx'

export default function CourseScreen({
  course,
  cityKey,
  cityData,
  destinationLabel,
  regionLabel,
  journeyTheme,
  onChangeTheme,
  transport,
  onChangeTransport,
  tripStartDate,
  selectedDay,
  onSelectDay,
  coursePlaces,
  courseRoutes,
  displayPlaces,
  selectedIndex,
  selectPulse,
  onSelectPlace,
  editor,
  usedPlaceNames,
  routeStartPoint,
  routeEndPoint,
  onRouteReady,
  onChangeDestination,
  actions,
}) {
  const mapRef = useRef(null)

  // KakaoRouteMap 이 onMapReady 로 넘겨준 지도 인스턴스를 조작한다.
  const zoomMap = (delta) => {
    const map = mapRef.current
    if (map) map.setLevel(map.getLevel() + delta)
  }
  // "전체 보기": 오늘 장소가 전부 들어오게 범위를 맞춘다. (좌표가 없으면 도시 중심으로)
  const recenterMap = () => {
    const map = mapRef.current
    if (!map || !window.kakao?.maps) return
    const located = displayPlaces.filter((place) => place.location)
    if (located.length > 1) {
      const bounds = new window.kakao.maps.LatLngBounds()
      located.forEach((place) => bounds.extend(new window.kakao.maps.LatLng(place.location.lat, place.location.lng)))
      map.setBounds(bounds, 60, 60, 60, 60)
      return
    }
    const center = located[0]?.location || cityData?.center
    if (center) {
      map.setCenter(new window.kakao.maps.LatLng(center.lat, center.lng))
      map.setLevel(5)
    }
  }

  const detail = displayPlaces[selectedIndex] || displayPlaces[0] || null
  const mapUrl = detail ? `https://map.kakao.com/link/search/${encodeURIComponent(`${cityKey} ${detail.name}`)}` : ''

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
            <button type="button" className="course-save-button" onClick={actions.saveCourse}>
              <span className="course-save-button-ic" aria-hidden="true"><Icon type="bookmark" /></span>
              {actions.saveLabel}
            </button>
          </div>
        </div>
      </div>

      {/* 코스를 짜면서 생긴 안내(휴무로 뺀 곳, 비 오는 날 실내 위주, 위치를 못 찾은 필수 방문 등).
          "왜 이렇게 나왔는지"를 알려 주지 않으면 앱이 빠뜨린 것으로 오해하게 된다. */}
      {(course.notices || []).length > 0 && (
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
        selectedIndex={selectedIndex}
        onPickPlace={(index) => onSelectPlace(index)}
        onMovePlace={editor.movePlace}
        onRemovePlace={editor.removePlace}
        pool={cityData?.pool || []}
        excludeNames={usedPlaceNames}
        onAddPlace={(candidate) => editor.addPlace(selectedDay, candidate)}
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
        moveLabel={transport}
        transport={transport}
        onChangeTransport={onChangeTransport}
        onZoomIn={() => zoomMap(-1)}
        onZoomOut={() => zoomMap(1)}
        onRecenter={recenterMap}
        actions={{
          onShare: actions.shareCourse,
          shareLabel: actions.shareLabel,
          onOpenMap: mapUrl ? () => window.open(mapUrl, '_blank', 'noopener') : undefined,
        }}
        mapSlot={
          <KakaoRouteMap
            course={course}
            places={displayPlaces}
            origin={routeStartPoint}
            endPoint={routeEndPoint}
            transport={transport}
            selectedPlace={selectedIndex}
            selectPulse={selectPulse}
            onSelectPlace={onSelectPlace}
            onRouteReady={onRouteReady}
            onMapReady={(map) => {
              mapRef.current = map
            }}
          />
        }
      />
    </section>
  )
}
