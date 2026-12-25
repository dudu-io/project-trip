import { beforeEach, describe, expect, it, vi } from 'vitest'

const savedCourse = { updateMany: vi.fn(), count: vi.fn() }
vi.mock('./db.js', () => ({ prisma: { savedCourse } }))
const { updateSavedCourse } = await import('./savedCourseStore.js')

const base = '2026-12-25T00:00:00.000Z'
const payload = { days: [[{ name: '불국사' }]] }
beforeEach(() => vi.clearAllMocks())

describe('updateSavedCourse', () => {
  it('내 여행이고 저장 시각이 같을 때만 바꾸고, 새 저장 시각을 돌려준다', async () => {
    savedCourse.updateMany.mockResolvedValue({ count: 1 })
    const result = await updateSavedCourse('u', 't', { payload, baseUpdatedAt: base })
    const { where, data } = savedCourse.updateMany.mock.calls[0][0]
    expect(where).toEqual({ id: 't', userId: 'u', updatedAt: new Date(base) })
    expect(result).toEqual({ id: 't', updatedAt: data.updatedAt.toISOString() })
  })

  it('다른 기기가 먼저 저장했으면 409, 없는(남의) 여행이면 404', async () => {
    savedCourse.updateMany.mockResolvedValue({ count: 0 })
    savedCourse.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0)
    await expect(updateSavedCourse('u', 't', { payload, baseUpdatedAt: base })).rejects.toMatchObject({ status: 409 })
    await expect(updateSavedCourse('u', 't', { payload, baseUpdatedAt: base })).rejects.toMatchObject({ status: 404 })
  })

  it('덮어쓰기(null)면 저장 시각은 비교하지 않지만 주인은 확인한다', async () => {
    savedCourse.updateMany.mockResolvedValue({ count: 1 })
    await updateSavedCourse('u', 't', { payload, baseUpdatedAt: null })
    expect(savedCourse.updateMany.mock.calls[0][0].where).toEqual({ id: 't', userId: 'u' })
  })
})
