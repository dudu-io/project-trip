// ─────────────────────────────────────────────────────────────
// lib/odsayPath.js — ODsay 길찾기 응답을 지도에 그릴 모양으로 바꾸기
//
// ODsay 는 두 곳에서 부른다. 배포 환경은 브라우저가 직접(lib/odsayWeb.js), 웹 키가 없으면
// 서버가 대신(server/odsay.js). 어느 쪽이든 결과가 같도록 해석하는 코드는 여기 하나만 둔다.
// 그래서 이 파일은 브라우저 전용·Node 전용 기능을 쓰지 않는다.
// ─────────────────────────────────────────────────────────────

// ODsay subPath.trafficType: 1=지하철, 2=버스, 3=도보.
const TRAFFIC_TYPE = { SUBWAY: 1, BUS: 2, WALK: 3 }

// "수도권 2호선" -> "2호선". 지도 배지에 넣기엔 접두사가 길다.
function laneLabel(subPath) {
  const lane = subPath.lane?.[0]
  if (!lane) return null
  if (subPath.trafficType === TRAFFIC_TYPE.BUS) {
    // 지방 버스는 "610(안동터미널-교보생명-...-송사)"처럼 경유지가 붙어 와서 괄호 부분을 뗀다.
    const busNo = String(lane.busNo || '').replace(/\(.*\)\s*$/, '').trim()
    return busNo ? `${busNo}번` : '버스'
  }
  return String(lane.name || '지하철').replace(/^수도권\s+/, '')
}

// 도보 구간은 정류장 목록이 없어서, 앞뒤 구간 사이가 직선으로 이어진다 (지도에서 짧게 튀는 정도라 괜찮다).
function toPathCoords(subPaths, from, to) {
  const coords = [{ lat: from.lat, lng: from.lng }]
  for (const subPath of subPaths) {
    for (const station of subPath.passStopList?.stations || []) {
      const lat = Number(station.y)
      const lng = Number(station.x)
      if (Number.isFinite(lat) && Number.isFinite(lng)) coords.push({ lat, lng })
    }
  }
  coords.push({ lat: to.lat, lng: to.lng })
  return coords
}

function normalizePath(path, from, to) {
  // 도보만으로 된 구간은 "대중교통 경로"라 부를 게 없으니 폴백(직선+추정)에 맡긴다.
  const rideSubPaths = path.subPath.filter((subPath) => subPath.trafficType !== TRAFFIC_TYPE.WALK)
  if (rideSubPaths.length === 0) return null

  const legs = path.subPath
    .filter((subPath) => subPath.sectionTime > 0)
    .map((subPath) => ({
      mode: subPath.trafficType === TRAFFIC_TYPE.SUBWAY ? 'subway' : subPath.trafficType === TRAFFIC_TYPE.BUS ? 'bus' : 'walk',
      name: laneLabel(subPath) || '도보',
      minutes: subPath.sectionTime,
      from: subPath.startName || null,
      to: subPath.endName || null,
    }))

  return {
    totalMinutes: path.info.totalTime,
    transfers: (path.info.busTransitCount || 0) + (path.info.subwayTransitCount || 0) - 1,
    // 지도 배지용 짧은 요약. 예: "2호선 → 3호선"
    summary: rideSubPaths.map(laneLabel).filter(Boolean).join(' → '),
    legs,
    path: toPathCoords(path.subPath, from, to),
  }
}

// 요청 주소. 키에 + 나 / 가 들어 있어도 URLSearchParams 가 알아서 바꿔 준다.
export function odsayPathUrl(apiKey, from, to) {
  const params = new URLSearchParams({
    apiKey,
    SX: String(from.lng),
    SY: String(from.lat),
    EX: String(to.lng),
    EY: String(to.lat),
  })
  return `https://api.odsay.com/v1/api/searchPubTransPathT?${params}`
}

// 응답 하나를 경로로 바꾼다. 갈 방법이 없는 구간이면 null, 조회 자체가 실패했으면 오류를 던진다.
//
// ODsay 는 둘 다 error 로 준다. "너무 가까움"·"주변에 정류장 없음" 같은 경로 없음은 { code, msg } 객체로,
// 키 인증·한도·서버 오류는 [{ code: '500', ... }] 배열로 온다. 이 둘을 섞으면 키가 막혔는데도
// "대중교통이 없는 동네"처럼 보인다.
export function parseOdsayPath(ok, data, from, to) {
  const best = data?.result?.path?.[0]
  if (best) return normalizePath(best, from, to)
  if (!ok || !data || Array.isArray(data.error)) {
    throw new Error(data?.error?.[0]?.message || 'ODsay 응답을 받지 못했어요.')
  }
  return null
}

// 정류장 목록을 구간(i -> i+1)마다 조회한 결과를 합친다. settled 는 { route } 또는 { error } 의 배열.
// 일부만 실패하면 그 구간만 null(화면이 직선으로 그린다), 전부 실패하면 오류를 던진다.
export function mergeSections(settled) {
  if (settled.length && settled.every((item) => item.error)) throw settled[0].error
  const sections = settled.map((item) => item.route || null)
  return { sections, totalMinutes: sections.reduce((sum, section) => sum + (section?.totalMinutes || 0), 0) }
}
