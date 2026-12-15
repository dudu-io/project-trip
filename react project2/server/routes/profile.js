// ─────────────────────────────────────────────────────────────
// server/routes/profile.js — 프로필 (이름·생년월일·성별·휴대폰)
//
// 이메일 가입 직후(프로필 완성), 소셜 로그인 첫 진입(프로필 완성)에서 공통으로 쓴다.
// ─────────────────────────────────────────────────────────────

import express from 'express'
import { publicMessage, publicStatus } from '../httpError.js'
import { requireAuth } from '../authMiddleware.js'
import { getProfile, isNicknameTaken, publicProfile, upsertProfile, validateProfile } from '../profileStore.js'

export const router = express.Router()

router.get('/api/profile', requireAuth, async (req, res) => {
  try {
    const profile = await getProfile(req.userId)
    return res.json({ profile: publicProfile(req.authUser, profile) })
  } catch (error) {
    return res.status(publicStatus(error)).json({ message: publicMessage(error, '프로필을 불러오지 못했어요.') })
  }
})

// 회원가입 버튼을 누르기 전에 닉네임 중복을 먼저 확인한다 (계정만 생기고 프로필 저장이 실패하는 일을 막으려고).
router.get('/api/profile/nickname-available', async (req, res) => {
  const nickname = String(req.query.nickname || '').trim()
  if (!nickname) return res.status(400).json({ message: '닉네임을 입력해주세요.' })
  try {
    return res.json({ available: !(await isNicknameTaken(nickname)) })
  } catch (error) {
    return res.status(publicStatus(error)).json({ message: publicMessage(error, '닉네임을 확인하지 못했어요.') })
  }
})

router.put('/api/profile', requireAuth, async (req, res) => {
  const body = req.body || {}
  const name = String(body.name || '').trim()
  const nickname = String(body.nickname || '').trim()
  const birthdate = String(body.birthdate || '').trim()
  const gender = String(body.gender || '').trim()
  const phone = String(body.phone || '').trim()

  const validationError = validateProfile({ name, nickname, birthdate, gender, phone })
  if (validationError) return res.status(400).json({ message: validationError })

  const taken = { message: '이미 쓰고 있는 닉네임이에요. 다른 닉네임을 골라주세요.' }
  try {
    if (await isNicknameTaken(nickname, req.userId)) return res.status(409).json(taken)
    const profile = await upsertProfile(req.userId, {
      name,
      nickname,
      birthdate: birthdate || null,
      gender: gender || null,
      phone: phone || null,
    })
    return res.json({ profile: publicProfile(req.authUser, profile) })
  } catch (error) {
    // 확인과 저장 사이에 다른 사람이 먼저 가져간 경우 (DB unique 제약)
    if (error?.code === 'P2002') return res.status(409).json(taken)
    return res.status(publicStatus(error)).json({ message: publicMessage(error, '프로필을 저장하지 못했어요.') })
  }
})
