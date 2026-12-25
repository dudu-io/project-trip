// ─────────────────────────────────────────────────────────────
// lib/odsayWeb.js — 브라우저에서 ODsay 를 바로 부르기
//
// 다른 외부 API 는 전부 서버를 거치는데 이것만 예외인 이유:
// ODsay 서버 키는 등록한 IP 에서만 동작하는데, 배포 서버(Vercel 함수)는 IP 가 계속 바뀐다.
// ODsay 웹 키는 IP 대신 "어느 사이트에서 불렀는지"를 확인하므로 브라우저에서 부르면 된다.
// 카카오맵 JavaScript 키처럼 브라우저에 보이는 것을 전제로 한 키다.
//
// 쓰는 곳: lib/api.js (fetchTransitRoute)
// ─────────────────────────────────────────────────────────────

import { mergeSections, odsayPathUrl, parseOdsayPath } from './odsayPath.js'

export const odsayWebKey = import.meta.env.VITE_ODSAY_WEB_KEY || ''

const TIMEOUT_MS = 8000
// 하루 무료 한도가 있어서, 교통편을 바꿨다 되돌리거나 순서만 바꿀 때 같은 구간을 다시 부르지 않는다.
const cache = new Map() // 요청 주소 -> 경로 | null

async function searchSegment(from, to) {
  const url = odsayPathUrl(odsayWebKey, from, to)
  if (cache.has(url)) return cache.get(url)
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  const data = await response.json().catch(() => null)
  const route = parseOdsayPath(response.ok, data, from, to)
  cache.set(url, route)
  return route
}

// points: [{ lat, lng }]. 서버의 /api/directions/transit 과 같은 모양으로 돌려준다.
export async function fetchTransitRouteDirect(points) {
  const settled = await Promise.all(
    points.slice(0, -1).map((from, index) =>
      searchSegment(from, points[index + 1]).then((route) => ({ route }), (error) => ({ error })),
    ),
  )
  return mergeSections(settled)
}
