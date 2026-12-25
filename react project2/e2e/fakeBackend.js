// ─────────────────────────────────────────────────────────────
// e2e/fakeBackend.js — 화면 검사용 가짜 서버
//
// 브라우저가 보내는 요청을 가로채 정해 둔 답을 준다. 여기서 다루지 않는 바깥 요청은
// 전부 막아서, 검사가 실제 서비스를 부르는 일이 없다.
//
// createServer() 하나를 두 브라우저에 함께 붙이면 "같은 계정으로 로그인한 두 기기"가 된다.
// ─────────────────────────────────────────────────────────────

const place = (name, slot, category, lat, lng) => ({
  name, category, slots: [slot], time: '', stay: '1시간', reason: `${name} 추천 이유`, caution: '', address: '경주시',
  source: 'tourapi', closedWeekdays: [], alwaysOpen: true, costTier: 'low', themes: ['mood'], budgetTiers: ['보통'],
  imageUrl: '', location: { lat, lng },
})

export const POOL = [
  place('불국사', '오전', 'A02010800', 35.79, 129.332),
  place('대릉원', '오전', 'A02010700', 35.838, 129.211),
  place('황리단길 밥집', '점심 맛집', '음식점 > 한식', 35.837, 129.209),
  place('첨성대 카페', '오후 카페', '음식점 > 카페', 35.834, 129.219),
  place('월정교 식당', '저녁', '음식점 > 한식', 35.829, 129.218),
  place('동궁과 월지', '저녁', 'A02010800', 35.834, 129.226),
]

export function createServer() {
  return { trips: new Map(), tick: Date.parse('2026-01-01T00:00:00Z'), failTrips: false }
}

const USER = { id: 'u1', name: '홍길동', nickname: '길동이', email: 'test@example.com' }

// 실제 서버(server/savedCourseStore.js)와 같은 규칙: 기준 시각이 다르면 409, 없으면 404.
function tripsApi(server, method, id, body) {
  const stamp = () => new Date((server.tick += 1000)).toISOString()
  if (server.failTrips) return [500, { message: '실패' }]
  if (method === 'GET') return [200, { trips: [...server.trips.values()].reverse() }]
  if (method === 'POST') {
    const trip = { id: `trip-${server.trips.size + 1}`, ...body, createdAt: stamp(), updatedAt: stamp() }
    server.trips.set(trip.id, trip)
    return [201, { trip }]
  }
  const trip = server.trips.get(id)
  if (!trip) return [404, { message: '없음' }]
  if (method === 'PUT') {
    if (body.baseUpdatedAt && body.baseUpdatedAt !== trip.updatedAt) return [409, { message: '충돌' }]
    trip.payload = body.payload
    trip.updatedAt = stamp()
    return [200, { trip: { id, updatedAt: trip.updatedAt } }]
  }
  return [405, {}]
}

export async function attach(page, server = createServer(), { loggedIn = true } = {}) {
  await page.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const json = (status, body) => route.fulfill({ status, json: body, headers: { 'Access-Control-Allow-Origin': '*' } })
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue()
    if (url.hostname === 'dapi.kakao.com') return route.fulfill({ contentType: 'text/javascript', body: `(${fakeKakaoSdk})()` })
    if (url.hostname !== '127.0.0.1') return route.abort()

    const path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path.startsWith('/api/trips')) {
      return json(...tripsApi(server, request.method(), path.split('/')[3], request.postDataJSON()))
    }
    if (path === '/api/course-pool') {
      return json(200, { title: '경주', subtitle: '', center: { lat: 35.835, lng: 129.22 }, pool: POOL })
    }
    if (path === '/api/geocode') return json(200, { label: url.searchParams.get('query'), lat: 35.84, lng: 129.2 })
    if (path === '/api/profile') return json(200, { profile: USER })
    if (path === '/api/city-thumbnails') return json(200, { thumbnails: {} })
    if (path === '/api/city-trends') return json(200, { trends: {} })
    if (path === '/api/weather/forecast') return json(200, { days: [] })
    if (path === '/api/community') return json(200, { posts: [], total: 0 })
    return json(503, { message: '검사에서는 쓰지 않는 기능이에요.' })
  })

  if (loggedIn) {
    await page.addInitScript((user) => {
      localStorage.setItem('sb-fake-auth-token', JSON.stringify({
        access_token: 'fake', refresh_token: 'fake', token_type: 'bearer', expires_in: 1e9,
        expires_at: Math.floor(Date.now() / 1000) + 1e9, user,
      }))
    }, { id: USER.id, email: USER.email, aud: 'authenticated' })
  }
  return server
}

// 카카오맵 대신 쓰는 최소한의 지도. 그려진 선을 window.__lines 에 적어 두어 검사가 들여다본다.
// (문자열로 바뀌어 브라우저에서 실행되므로 바깥 변수를 쓰면 안 된다.)
function fakeKakaoSdk() {
  window.__lines = []
  class LatLng {
    constructor(lat, lng) { Object.assign(this, { lat, lng }) }
    getLat() { return this.lat }
    getLng() { return this.lng }
  }
  class LatLngBounds { extend() {} }
  class Map { setCenter() {} setLevel() {} getLevel() { return 6 } setBounds() {} }
  class CustomOverlay { setMap() {} }
  class Polyline {
    constructor(options) {
      this.options = options
      this.path = options.path
      window.__lines.push(this)
    }
    getPath() { return this.path }
    setPath(path) { this.path = path }
    setZIndex() {}
    setMap(map) { if (!map) window.__lines = window.__lines.filter((line) => line !== this) }
  }
  window.kakao = { maps: { LatLng, LatLngBounds, Map, CustomOverlay, Polyline, load: (done) => done() } }
}
