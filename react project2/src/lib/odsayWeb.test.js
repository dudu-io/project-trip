import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const points = [{ lat: 37.5, lng: 127 }, { lat: 37.6, lng: 127.1 }, { lat: 37.7, lng: 127.2 }]
const places = points.map((location) => ({ location }))
const json = (body, ok = true) => ({ ok, json: async () => body })
const found = {
  result: {
    path: [{
      info: { totalTime: 25, busTransitCount: 0, subwayTransitCount: 1 },
      subPath: [
        { trafficType: 3, sectionTime: 5 },
        {
          trafficType: 1, sectionTime: 20, lane: [{ name: '수도권 2호선' }], startName: '강남', endName: '잠실',
          passStopList: { stations: [{ x: '127.05', y: '37.55' }] },
        },
      ],
    }],
  },
}
const noRoute = { error: { code: '-98', msg: '너무 가까워요' } }
const denied = { error: [{ code: '500', message: 'ApiKeyAuthFailed' }] }

let fetchMock
async function load(key = 'a+b/c') {
  vi.stubEnv('VITE_ODSAY_WEB_KEY', key)
  return import('./api.js')
}
beforeEach(() => {
  vi.resetModules()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('대중교통 길찾기', () => {
  it('웹 키가 있으면 ODsay 를 바로 부르고, 경로 없는 구간만 null 로 둔다', async () => {
    fetchMock.mockResolvedValueOnce(json(found)).mockResolvedValueOnce(json(noRoute))
    const { fetchTransitRoute } = await load()
    const result = await fetchTransitRoute(places)
    expect(result.totalMinutes).toBe(25)
    expect(result.sections[0]).toMatchObject({ summary: '2호선', transfers: 0 })
    expect(result.sections[0].path).toEqual([points[0], { lat: 37.55, lng: 127.05 }, points[1]])
    expect(result.sections[1]).toBeNull()
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('apiKey')).toBe('a+b/c')
  })

  it('같은 구간은 다시 부르지 않는다', async () => {
    fetchMock.mockResolvedValue(json(found))
    const { fetchTransitRoute } = await load()
    await fetchTransitRoute(places)
    await fetchTransitRoute(places)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('웹 키가 거절되면 서버로 다시 시도한다', async () => {
    const fromServer = { sections: [null, null], totalMinutes: 0 }
    fetchMock.mockImplementation(async (url) => json(url.startsWith('/api/') ? fromServer : denied))
    const { fetchTransitRoute } = await load()
    expect(await fetchTransitRoute(places)).toEqual(fromServer)
  })

  it('웹 키가 없으면 서버만 부른다', async () => {
    fetchMock.mockResolvedValue(json({ sections: [null], totalMinutes: 0 }))
    const { fetchTransitRoute } = await load('')
    await fetchTransitRoute(places)
    expect(fetchMock.mock.calls.map(([url]) => url.split('?')[0])).toEqual(['/api/directions/transit'])
  })
})
