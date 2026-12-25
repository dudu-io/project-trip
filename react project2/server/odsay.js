// ─────────────────────────────────────────────────────────────
// server/odsay.js — ODsay 대중교통 길찾기
//
// 대중교통 모드에서 지도에 그릴 "실제 지하철·버스 노선"을 받아 온다.
// 직선으로 이은 선과 달리 몇 호선을 타는지까지 나오므로 배지에 노선명을 표시할 수 있다.
//
// 하루 1,000회 무료 한도가 있어서 메모리 캐시를 둔다. 새로고침하거나 교통편을
// 바꿨다 되돌릴 때 같은 구간을 다시 부르지 않게 하려는 것이다.
// 좌표를 소수점 4자리(약 11m)로 끊어 캐시 키를 만들어, 미세하게 다른 좌표도 같은 구간으로 본다.
//
// 경로를 못 찾는 구간(시골 등)은 null 로 돌려주고, 화면 쪽이 그 구간만 직선으로 그린다.
//
// 서버용 키는 등록한 IP 에서만 동작해서 IP 가 바뀌는 배포 환경(Vercel)에서는 막힌다.
// 그래서 웹 키가 있으면 브라우저가 직접 부르고(src/lib/odsayWeb.js), 이 파일은 웹 키가 없을 때 쓴다.
// ─────────────────────────────────────────────────────────────

import { odsayPathUrl, parseOdsayPath } from '../src/lib/odsayPath.js'
import { timeoutSignal } from './concurrency.js'

const odsayApiKey = process.env.ODSAY_API_KEY

// 하루 1,000회 무료 한도라 같은 구간을 다시 그릴 때(새로고침, 교통편 토글 왕복 등) 재호출하지 않는다.
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const CACHE_MAX_ENTRIES = 500
const routeCache = new Map() // cacheKey -> { route, cachedAt }

// 좌표를 소수점 4자리(약 11m)로 끊어 캐시 키를 만든다. 지도에서 미세하게 흔들린 좌표를 같은 구간으로 본다.
function cacheKey(from, to) {
  const round = (value) => Number(value).toFixed(4)
  return `${round(from.lat)},${round(from.lng)}->${round(to.lat)},${round(to.lng)}`
}

// 두 좌표 사이의 대중교통 경로 하나. 경로가 없으면 null, 조회에 실패하면(키·한도·서버 오류) 오류를 던진다.
export async function searchTransitPath(from, to) {
  if (!odsayApiKey) throw new Error('ODSAY_API_KEY가 설정되지 않았어요.')

  const key = cacheKey(from, to)
  const cached = routeCache.get(key)
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) return cached.route

  const response = await fetch(odsayPathUrl(odsayApiKey, from, to), { signal: timeoutSignal(8000) })
  const data = await response.json().catch(() => null)
  // 조회 실패는 여기서 오류로 빠져나가 캐시되지 않는다. 캐시하면 복구된 뒤에도 24시간 동안 직선으로 남는다.
  const route = parseOdsayPath(response.ok, data, from, to)

  if (routeCache.size >= CACHE_MAX_ENTRIES) routeCache.clear()
  routeCache.set(key, { route, cachedAt: Date.now() })
  return route
}
