import express from 'express'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const searchTransitPath = vi.fn()
vi.mock('../odsay.js', () => ({ searchTransitPath }))
vi.stubEnv('ODSAY_API_KEY', 'k')
const { router } = await import('./directions.js')

let server
let url
beforeAll(async () => {
  await new Promise((resolve) => { server = express().use(router).listen(0, resolve) })
  url = `http://127.0.0.1:${server.address().port}/api/directions/transit?origin=127,37&waypoints=127.1,37.1&destination=127.2,37.2`
})
afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})
beforeEach(() => {
  searchTransitPath.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

it('한 구간만 실패하면 그 구간만 비워서 준다', async () => {
  searchTransitPath.mockResolvedValueOnce({ totalMinutes: 10 }).mockRejectedValueOnce(new Error('timeout'))
  const response = await fetch(url)
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ sections: [{ totalMinutes: 10 }, null], totalMinutes: 10 })
})

it('모든 구간이 실패하면(키가 막힘 등) 성공인 척하지 않고 502 를 준다', async () => {
  searchTransitPath.mockRejectedValue(new Error('ApiKeyAuthFailed'))
  expect((await fetch(url)).status).toBe(502)
})
