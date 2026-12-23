import express from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ generateWithRetry: vi.fn(), geminiConfigured: vi.fn() }))
vi.mock('../gemini.js', () => ({ GEMINI_MODEL: 'test', ...m }))

const { router } = await import('./courseEdit.js')

async function post(body) {
  const app = express()
  app.use(express.json())
  app.use(router)
  const server = app.listen(0)
  try {
    const { port } = server.address()
    const res = await fetch(`http://127.0.0.1:${port}/api/course-edit`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    return { status: res.status, body: await res.json() }
  } finally {
    server.close()
  }
}

const days = [[{ name: '박물관', slot: '오전' }, { name: '국밥집', slot: '점심 맛집' }]]

describe('POST /api/course-edit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    m.geminiConfigured.mockReturnValue(true)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('말을 편집 명령으로 바꿔 돌려준다', async () => {
    m.generateWithRetry.mockResolvedValue({ text: '{"edits":[{"type":"remove","target":"p2"}]}' })
    const res = await post({ text: ' 점심 빼 줘 ', days })
    expect(res.status).toBe(200)
    expect(res.body.edits).toMatchObject([{ type: 'remove', target: '국밥집' }])
  })

  it('빈 말·너무 긴 말·코스 없음은 400 이고 Gemini 를 부르지 않는다', async () => {
    expect((await post({ text: ' ', days })).status).toBe(400)
    expect((await post({ text: 'a'.repeat(201), days })).status).toBe(400)
    expect((await post({ text: '빼 줘' })).status).toBe(400)
    expect(m.generateWithRetry).not.toHaveBeenCalled()
  })

  it('키가 없으면 503, 실패하면 내부 문구 없이 502', async () => {
    m.geminiConfigured.mockReturnValueOnce(false)
    expect((await post({ text: '빼 줘', days })).status).toBe(503)
    m.generateWithRetry.mockRejectedValue(new Error('quota exceeded: project 123'))
    const res = await post({ text: '빼 줘', days })
    expect(res.status).toBe(502)
    expect(res.body.message).not.toContain('quota')
  })
})
