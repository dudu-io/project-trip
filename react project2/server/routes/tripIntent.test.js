import express from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ extractTripIntent: vi.fn(), geminiConfigured: vi.fn() }))
vi.mock('../tripIntent.js', () => ({ MAX_TEXT_LENGTH: 200, extractTripIntent: m.extractTripIntent }))
vi.mock('../gemini.js', () => ({ geminiConfigured: m.geminiConfigured }))

const { router } = await import('./tripIntent.js')

async function post(body) {
  const app = express()
  app.use(express.json())
  app.use(router)
  const server = app.listen(0)
  try {
    const { port } = server.address()
    const res = await fetch(`http://127.0.0.1:${port}/api/trip-intent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    return { status: res.status, body: await res.json() }
  } finally {
    server.close()
  }
}

describe('POST /api/trip-intent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    m.geminiConfigured.mockReturnValue(true)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('문장을 조건으로 바꿔 돌려준다', async () => {
    m.extractTripIntent.mockResolvedValue({ destination: '경주' })
    const res = await post({ text: '  경주 당일치기  ' })
    expect(res).toEqual({ status: 200, body: { intent: { destination: '경주' } } })
    expect(m.extractTripIntent).toHaveBeenCalledWith('경주 당일치기')
  })

  it('빈 문장·너무 긴 문장은 400', async () => {
    expect((await post({ text: '   ' })).status).toBe(400)
    expect((await post({ text: 'a'.repeat(201) })).status).toBe(400)
    expect(m.extractTripIntent).not.toHaveBeenCalled()
  })

  it('Gemini 키가 없으면 503', async () => {
    m.geminiConfigured.mockReturnValue(false)
    expect((await post({ text: '부산' })).status).toBe(503)
  })

  it('Gemini 가 실패하면 내부 문구 대신 안내 문구로 502', async () => {
    m.extractTripIntent.mockRejectedValue(new Error('quota exceeded: project 123'))
    const res = await post({ text: '부산' })
    expect(res.status).toBe(502)
    expect(res.body.message).not.toContain('quota')
  })
})
