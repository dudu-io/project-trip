// ─────────────────────────────────────────────────────────────
// server/routes/courseEdit.js — 말로 코스 고치기
//
// POST /api/course-edit
//   { text: "점심을 해산물로 바꿔 줘", activeDay: 0, days: [[{ name, slot, info, time, mustVisit }]], candidates: [{ name, info }] }
//   → { edits: [{ type, target, day, slot, options }] }   (알아듣지 못했거나 할 수 없는 일이면 빈 목록)
//
// 코스를 직접 바꾸지는 않는다. 명령만 돌려주고, 검사와 적용은 브라우저(src/lib/courseEdit.js)가 한다.
// ─────────────────────────────────────────────────────────────

import express from 'express'
import { MAX_TEXT_LENGTH, extractCourseEdits, sanitizeCourse } from '../courseEdit.js'
import { geminiConfigured } from '../gemini.js'
import { publicMessage } from '../httpError.js'

export const router = express.Router()

router.post('/api/course-edit', async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!text) return res.status(400).json({ message: '어떻게 바꾸고 싶은지 적어 주세요.' })
  if (text.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({ message: `${MAX_TEXT_LENGTH}자 안으로 적어 주세요.` })
  }
  const course = sanitizeCourse(req.body)
  if (!course) return res.status(400).json({ message: '고칠 코스가 없어요.' })
  if (!geminiConfigured()) {
    return res.status(503).json({ message: '지금은 말로 고치기를 쓸 수 없어요. 아래에서 직접 바꿔 주세요.' })
  }
  try {
    return res.json({ edits: await extractCourseEdits(text, course) })
  } catch (error) {
    return res.status(502).json({ message: publicMessage(error, '말을 알아듣지 못했어요. 잠시 후 다시 해 보거나 직접 바꿔 주세요.') })
  }
})
