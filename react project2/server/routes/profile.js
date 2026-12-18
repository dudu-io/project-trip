// ─────────────────────────────────────────────────────────────
// server/routes/profile.js — 프로필 (이름·생년월일·성별·휴대폰)
//
// 이메일 가입 직후(프로필 완성), 소셜 로그인 첫 진입(프로필 완성)에서 공통으로 쓴다.
// ─────────────────────────────────────────────────────────────

import express from 'express'
import { publicMessage, publicStatus } from '../httpError.js'
import { requireAuth } from '../authMiddleware.js'
import { deleteAuthUser, deleteUserRecords } from '../accountStore.js'
import { deleteUserPhotos } from '../communityStorage.js'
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

// 회원 탈퇴 — 프로필·저장한 여행·내 글/후기/추천·올린 사진·로그인 계정을 전부 지운다 (되돌릴 수 없다).
// 실수로 한 번 호출돼도 지워지지 않도록 본문에 { confirm: true } 를 명시해야 한다.
// 중간에 실패하면 계정이 남아 있으므로 같은 요청을 다시 보내면 이어서 지운다 (server/accountStore.js).
router.delete('/api/profile', requireAuth, async (req, res) => {
  if (req.body?.confirm !== true) {
    return res.status(400).json({ message: '탈퇴를 확인하는 값(confirm: true)이 필요해요.' })
  }
  try {
    await deleteUserRecords(req.userId)
    await deleteUserPhotos(req.userId)
    // 사진을 지우는 사이에도 로그인 토큰은 살아 있어서, 다른 탭에서 글·저장을 만들면 DB 기록이 되살아난다.
    // 계정을 지우기 직전에 한 번 더 지워 그 틈을 줄인다 (이미 지워졌으면 아무 일도 하지 않는다).
    await deleteUserRecords(req.userId)
    await deleteAuthUser(req.userId)
    return res.json({ ok: true })
  } catch (error) {
    // 내부 오류 문구(DB·Supabase)는 사용자에게 보내지 않는다.
    console.error('[account-delete]', error)
    return res.status(500).json({
      message: '탈퇴를 끝내지 못했어요. 잠시 후 같은 버튼을 다시 눌러 주세요. 이미 지워진 정보는 다시 지워지지 않고 남은 것만 이어서 처리돼요.',
    })
  }
})
