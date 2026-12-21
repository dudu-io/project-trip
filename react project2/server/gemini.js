// ─────────────────────────────────────────────────────────────
// server/gemini.js — Gemini 호출 공통 코드
//
// 장소 설명 생성(placeEnrich.js)과 문장으로 여행 조건 뽑기(tripIntent.js)가 같이 쓴다.
// 클라이언트는 한 번만 만들고, 잠깐 넘치는 오류(429·5xx)는 간격을 늘려 가며 다시 시도한다.
// ─────────────────────────────────────────────────────────────

import { GoogleGenAI } from '@google/genai'

export const GEMINI_MODEL = 'gemini-3.6-flash'

// 키가 없으면 이 기능만 꺼진다는 걸 라우트가 알 수 있게 따로 확인할 수 있게 둔다.
export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY)
}

let client
export function getClient() {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY가 설정되지 않았어요.')
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  return client
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// 다시 시도할 가치가 있는 실패인지 판단한다.
// 429(호출 한도)·5xx(서버 과부하)는 잠시 뒤 성공할 수 있지만,
// 400(잘못된 요청) 같은 것은 몇 번을 보내도 똑같이 실패한다.
export function isRetryableError(error) {
  return error?.status === 429 || error?.status >= 500 || /rate limit|overloaded|resource_exhausted|fetch failed/i.test(error?.message || '')
}

// 지수 백오프 재시도 — 2초, 4초로 간격을 늘려 가며 최대 3번 시도한다.
// 곧바로 다시 보내면 과부하 상태를 더 악화시키기만 한다.
export async function generateWithRetry(params, maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await getClient().models.generateContent(params)
    } catch (error) {
      if (!isRetryableError(error) || attempt === maxAttempts) throw error
      await sleep(attempt * 2000)
    }
  }
  throw new Error('Gemini 요청을 완료하지 못했어요.')
}
