// ─────────────────────────────────────────────────────────────
// server/savedCourseStore.js — "내 여행" 저장소
//
// 코스 하나를 payload(JSON 문자열) 통째로 저장한다. 장소마다 행을 만들지 않는 이유는
// 저장·복원이 단순해지기 때문이다 — 대신 여러 명이 같은 코스를 동시에 편집할 수는 없다
// (그 판단의 근거와 다음 계획은 ROADMAP.md 에 적어 두었다).
//
// 사용자당 50개 상한을 둔다.
// ─────────────────────────────────────────────────────────────

import { prisma } from './db.js'

// "내 여행"에 저장된 여행 동선 스냅샷 CRUD. payload 는 JSON 문자열로 저장한다.

const MAX_PER_USER = 50

export async function listSavedCourses(userId) {
  const rows = await prisma.savedCourse.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
  })
  return rows.map(toPublic)
}

export async function createSavedCourse(userId, { title, city, dayCount, payload }) {
  const count = await prisma.savedCourse.count({ where: { userId } })
  if (count >= MAX_PER_USER) {
    const error = new Error(`저장은 최대 ${MAX_PER_USER}개까지 가능해요. 오래된 여행을 지우고 다시 시도해주세요.`)
    error.status = 409
    throw error
  }
  const row = await prisma.savedCourse.create({
    data: {
      userId,
      title: title.slice(0, 80),
      city: city.slice(0, 40),
      dayCount: Number.isFinite(dayCount) ? Math.max(1, Math.min(30, Math.floor(dayCount))) : 1,
      payload: JSON.stringify(payload),
    },
  })
  return toPublic(row)
}

// 저장한 여행의 내용을 바꾼다. 비교와 쓰기를 updateMany 한 번으로 묶어야 두 기기가 동시에
// 저장해도 한쪽만 통과한다. baseUpdatedAt 이 null 이면 사용자가 덮어쓰기를 고른 것이다.
export async function updateSavedCourse(userId, id, { payload, baseUpdatedAt }) {
  const updatedAt = new Date()
  const result = await prisma.savedCourse.updateMany({
    where: { id, userId, ...(baseUpdatedAt ? { updatedAt: new Date(baseUpdatedAt) } : {}) },
    data: { payload: JSON.stringify(payload), updatedAt },
  })
  if (result.count > 0) return { id, updatedAt: updatedAt.toISOString() }

  const exists = await prisma.savedCourse.count({ where: { id, userId } })
  const error = new Error(exists ? '다른 기기에서 먼저 고친 내용이 있어요.' : '해당 여행을 찾지 못했어요.')
  error.status = exists ? 409 : 404
  throw error
}

// 이름만 바꿀 때는 updatedAt 을 그대로 둔다. updatedAt 은 "내용이 바뀌었는지"를 비교하는 값이라,
// 이름을 바꿨다고 올라가면 열어 둔 코스가 다른 기기와 충돌한 것으로 잘못 판단된다.
// Prisma 의 @updatedAt 은 update 때마다 자동으로 올라가서 SQL 을 직접 쓴다(값은 매개변수로 넘어간다).
export async function renameSavedCourse(userId, id, title) {
  const count = await prisma.$executeRaw`
    UPDATE "SavedCourse" SET "title" = ${title.slice(0, 80)} WHERE "id" = ${id} AND "userId" = ${userId}`
  return count > 0
}

export async function deleteSavedCourse(userId, id) {
  const result = await prisma.savedCourse.deleteMany({ where: { id, userId } })
  return result.count > 0
}

function toPublic(row) {
  let payload = null
  try {
    payload = JSON.parse(row.payload)
  } catch {
    /* 저장된 JSON 이 깨졌으면 payload 는 null 로 둔다 */
  }
  return {
    id: row.id,
    title: row.title,
    city: row.city,
    dayCount: row.dayCount,
    payload,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  }
}
