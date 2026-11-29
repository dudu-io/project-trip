// 커뮤니티 라우트를 실제 Express 로 띄워 HTTP 로 두드린다.
// DB(communityStore)와 Supabase 토큰 검증만 가짜로 바꾸고, 라우터 · 인증 미들웨어 ·
// 쿼리 해석은 진짜 코드를 그대로 쓴다.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({
  listPosts: vi.fn(),
  getPost: vi.fn(),
  createPost: vi.fn(),
  deletePost: vi.fn(),
  upsertReview: vi.fn(),
  deleteReview: vi.fn(),
  toggleLike: vi.fn(),
}))
vi.mock('../communityStore.js', () => store)
vi.mock('../communityStorage.js', () => ({
  communityPhotoLimits: { maxFileBytes: 1024, maxFiles: 1 },
  uploadCommunityPhotos: vi.fn(),
}))
vi.mock('../profileStore.js', () => ({ getProfile: async () => ({ name: '여행자' }) }))
// 토큰 "good" 만 유효한 로그인으로 본다.
vi.mock('../supabaseAdmin.js', () => ({
  getSupabaseAdmin: () => ({
    auth: {
      getUser: async (token) =>
        token === 'good' ? { data: { user: { id: 'user-1' } }, error: null } : { data: null, error: new Error('bad') },
    },
  }),
}))

const express = (await import('express')).default
const { router } = await import('./community.js')

let server
let base
beforeAll(async () => {
  const app = express()
  app.use(express.json())
  app.use(router)
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  base = `http://127.0.0.1:${server.address().port}`
})
afterAll(() => new Promise((resolve) => server.close(resolve)))
beforeEach(() => Object.values(store).forEach((fn) => fn.mockReset()))

const LOGGED_IN = { Authorization: 'Bearer good' }

describe('GET /api/community', () => {
  it('쿼리를 해석해 목록 조회에 넘기고, 결과를 { posts, total } 로 돌려준다', async () => {
    store.listPosts.mockResolvedValue({ posts: [{ id: 'p1' }], total: 1 })
    const params = new URLSearchParams({ city: '제주', days: '2', photos: '1', budget: '보통', sort: 'likes' })
    const res = await fetch(`${base}/api/community?${params}`)

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ posts: [{ id: 'p1' }], total: 1 })
    expect(store.listPosts).toHaveBeenCalledWith(
      expect.objectContaining({ city: '제주', days: 2, photos: true, budget: '보통', sort: 'likes', viewerId: null }),
    )
  })

  it('로그인했으면 viewerId 로 내 추천 여부를 함께 조회한다', async () => {
    store.listPosts.mockResolvedValue({ posts: [], total: 0 })
    await fetch(`${base}/api/community`, { headers: LOGGED_IN })
    expect(store.listPosts).toHaveBeenCalledWith(expect.objectContaining({ viewerId: 'user-1' }))
  })

  it('잘못된 토큰이어도 읽기는 막지 않는다(비로그인으로 본다)', async () => {
    store.listPosts.mockResolvedValue({ posts: [], total: 0 })
    const res = await fetch(`${base}/api/community`, { headers: { Authorization: 'Bearer expired' } })
    expect(res.status).toBe(200)
    expect(store.listPosts).toHaveBeenCalledWith(expect.objectContaining({ viewerId: null }))
  })

  it('조회가 실패하면 500 과 메시지', async () => {
    store.listPosts.mockRejectedValue(new Error('DB 연결 실패'))
    const res = await fetch(`${base}/api/community`)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ message: 'DB 연결 실패' })
  })
})

describe('GET /api/community/:id', () => {
  it('없는 글이면 404', async () => {
    store.getPost.mockResolvedValue(null)
    const res = await fetch(`${base}/api/community/nope`)
    expect(res.status).toBe(404)
  })
})

describe('쓰기 요청은 로그인이 필요하다', () => {
  it('토큰 없이 추천하면 401 이고 저장소까지 가지 않는다', async () => {
    const res = await fetch(`${base}/api/community/p1/like`, { method: 'POST' })
    expect(res.status).toBe(401)
    expect(store.toggleLike).not.toHaveBeenCalled()
  })

  it('로그인했으면 토큰의 사용자로 추천한다', async () => {
    store.toggleLike.mockResolvedValue({ liked: true, likeCount: 3 })
    const res = await fetch(`${base}/api/community/p1/like`, { method: 'POST', headers: LOGGED_IN })
    expect(res.status).toBe(200)
    expect(store.toggleLike).toHaveBeenCalledWith('p1', 'user-1')
  })

  it('남의 글을 지우려 하면(삭제된 행 없음) 404', async () => {
    store.deletePost.mockResolvedValue(false)
    const res = await fetch(`${base}/api/community/p1`, { method: 'DELETE', headers: LOGGED_IN })
    expect(res.status).toBe(404)
    expect(store.deletePost).toHaveBeenCalledWith('user-1', 'p1')
  })

  it('빈 후기는 400 으로 막는다', async () => {
    const res = await fetch(`${base}/api/community/p1/reviews`, {
      method: 'POST',
      headers: { ...LOGGED_IN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 5, body: '   ' }),
    })
    expect(res.status).toBe(400)
    expect(store.upsertReview).not.toHaveBeenCalled()
  })

  it('공유할 일정이 화면이 읽을 수 없는 모양이면 400', async () => {
    const res = await fetch(`${base}/api/community`, {
      method: 'POST',
      headers: { ...LOGGED_IN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '제목', city: '제주', dayCount: 1, payload: { days: [] } }),
    })
    expect(res.status).toBe(400)
    expect(store.createPost).not.toHaveBeenCalled()
  })
})
