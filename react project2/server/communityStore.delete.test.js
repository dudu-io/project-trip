import { beforeEach, describe, expect, it, vi } from 'vitest'

// 진짜 DB 대신 호출 기록만 남기는 가짜 prisma
const calls = []
const fake = (name, result) => vi.fn((args) => {
  calls.push([name, args])
  return result
})
const prisma = {
  coursePost: { findFirst: vi.fn(), deleteMany: fake('post', { count: 1 }) },
  courseReview: { deleteMany: fake('review', { count: 2 }) },
  courseLike: { deleteMany: fake('like', { count: 3 }) },
  $transaction: vi.fn(async (ops) => ops),
}
vi.mock('./db.js', () => ({ prisma }))

const { deletePost } = await import('./communityStore.js')

describe('deletePost', () => {
  beforeEach(() => {
    calls.length = 0
    vi.clearAllMocks()
  })

  it('내 글이면 후기·추천·글을 한 트랜잭션으로 지운다', async () => {
    prisma.coursePost.findFirst.mockResolvedValue({ id: 'p1' })
    expect(await deletePost('u1', 'p1')).toBe(true)
    expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    expect(calls).toEqual([
      ['review', { where: { postId: 'p1' } }],
      ['like', { where: { postId: 'p1' } }],
      ['post', { where: { id: 'p1', userId: 'u1' } }],
    ])
  })

  it('남의 글이거나 없는 글이면 아무것도 지우지 않는다', async () => {
    prisma.coursePost.findFirst.mockResolvedValue(null)
    expect(await deletePost('u2', 'p1')).toBe(false)
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(calls).toEqual([])
  })
})
