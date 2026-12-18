import { describe, expect, it, vi } from 'vitest'

vi.mock('./db.js', () => ({ prisma: {} }))
const { validateProfile } = await import('./profileStore.js')

describe('validateProfile 닉네임', () => {
  const base = { name: '홍길동', birthdate: '1999-01-01' }
  it('닉네임이 없거나 2~12자를 벗어나면 막는다', () => {
    expect(validateProfile({ ...base })).toMatch('닉네임')
    expect(validateProfile({ ...base, nickname: '가' })).toMatch('닉네임')
    expect(validateProfile({ ...base, nickname: '가'.repeat(13) })).toMatch('닉네임')
  })
  it('올바른 닉네임은 통과한다', () => {
    expect(validateProfile({ ...base, nickname: '여행하는곰' })).toBeNull()
  })
})
