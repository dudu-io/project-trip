import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTripAutosaver } from './tripAutosave.js'

const draft = (key) => ({ key, payload: { key } })
const fail = (status) => Object.assign(new Error('x'), { status })

let save
let saver
let states
beforeEach(() => {
  vi.useFakeTimers()
  let version = 1
  save = vi.fn(async () => ({ updatedAt: `v${(version += 1)}` }))
  saver = createTripAutosaver({ save, delayMs: 1000 })
  states = []
  saver.subscribe((event) => states.push(event.state))
  saver.track('t', { updatedAt: 'v1', syncedKey: 'a' })
})
afterEach(() => vi.useRealTimers())

describe('자동 저장기', () => {
  it('연달아 고치면 마지막 내용만 한 번 보낸다', async () => {
    saver.push('t', draft('b'))
    await vi.advanceTimersByTimeAsync(500)
    saver.push('t', draft('c'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(save.mock.calls).toEqual([['t', { payload: { key: 'c' }, baseUpdatedAt: 'v1' }]])
    expect(states.at(-1)).toBe('saved')
  })

  it('바뀐 것이 없으면 보내지 않는다', async () => {
    saver.push('t', draft('a'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(save).not.toHaveBeenCalled()
  })

  it('막 연 여행의 첫 내용은 이미 저장된 것으로 본다', async () => {
    saver.track('new', { updatedAt: 'v1' })
    saver.push('new', draft('x'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(save).not.toHaveBeenCalled()
  })

  it('저장하는 중에 되돌리면 되돌린 내용도 새 저장 시각을 기준으로 다시 보낸다', async () => {
    let finish
    save.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    saver.push('t', draft('b'))
    saver.flush()
    saver.push('t', draft('a'))
    finish({ updatedAt: 'v9' })
    await vi.advanceTimersByTimeAsync(2000)
    expect(save).toHaveBeenLastCalledWith('t', { payload: { key: 'a' }, baseUpdatedAt: 'v9' })
  })

  it('409 면 멈추고, 덮어쓰기를 골라야 마지막 내용을 기준 시각 없이 보낸다', async () => {
    save.mockRejectedValueOnce(fail(409))
    saver.push('t', draft('b'))
    await saver.flush()
    expect(states.at(-1)).toBe('conflict')
    saver.push('t', draft('c'))
    saver.retryFailed()
    await vi.advanceTimersByTimeAsync(5000)
    expect(save).toHaveBeenCalledTimes(1)
    await saver.overwrite('t')
    expect(save).toHaveBeenLastCalledWith('t', { payload: { key: 'c' }, baseUpdatedAt: null })
    expect(states.at(-1)).toBe('saved')
  })

  it('인터넷이 끊겨 실패한 내용은 버리지 않고 연결되면 보낸다', async () => {
    save.mockRejectedValueOnce(new Error('offline'))
    saver.push('t', draft('b'))
    await saver.flush()
    expect(states.at(-1)).toBe('failed')
    await saver.retryFailed()
    expect(save).toHaveBeenLastCalledWith('t', { payload: { key: 'b' }, baseUpdatedAt: 'v1' })
    expect(states.at(-1)).toBe('saved')
  })

  it('지워진 여행(404)과 로그인 만료(401)를 구분한다', async () => {
    save.mockRejectedValueOnce(fail(401))
    saver.push('t', draft('b'))
    await saver.flush()
    expect(states.at(-1)).toBe('login')
    save.mockRejectedValueOnce(fail(404))
    await saver.retry('t')
    expect(states.at(-1)).toBe('gone')
  })
})
