// ─────────────────────────────────────────────────────────────
// server/routes/tripIntent.js — 문장 하나로 여행 조건 채우기
//
// POST /api/trip-intent  { text: "다음 주 토요일 경주 1박 2일" }
//   → { intent: { destination, destinationCandidates, startDate, nights, theme, budget, transport, mustVisit } }
//
// 실제 일은 server/tripIntent.js 가 한다. 이 파일은 입력을 검사하고 오류를 사람이 읽을 말로 바꾼다.
// ─────────────────────────────────────────────────────────────

import express from 'express'
import { publicMessage } from '../httpError.js'
import { geminiConfigured } from '../gemini.js'
import { MAX_TEXT_LENGTH, extractTripIntent } from '../tripIntent.js'

export const router = express.Router()

router.post('/api/trip-intent', async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!text) return res.status(400).json({ message: '어떤 여행을 원하는지 한 문장으로 적어 주세요.' })
  if (text.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({ message: `${MAX_TEXT_LENGTH}자 안으로 적어 주세요.` })
  }
  if (!geminiConfigured()) {
    return res.status(503).json({ message: '지금은 문장으로 입력하기를 쓸 수 없어요. 아래에서 직접 골라 주세요.' })
  }
  try {
    const intent = await extractTripIntent(text)
    return res.json({ intent })
  } catch (error) {
    return res.status(502).json({ message: publicMessage(error, '문장을 알아듣지 못했어요. 잠시 후 다시 해 보거나 직접 골라 주세요.') })
  }
})
