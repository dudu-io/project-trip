// 대중교통 노선이 지도에 실제 노선으로 그려지는지, 못 받아 왔을 때 솔직하게 알리는지 본다.
import { expect, test } from '@playwright/test'
import { attach } from './fakeBackend.js'
import { makeCourse } from './helpers.js'

// 흰 테두리 선은 빼고 색 있는 구간 선의 모양(solid·shortdash)만 모은다.
const lineStyles = (page) =>
  page.evaluate(() => window.__lines.map((line) => line.options).filter((o) => o.strokeColor !== '#ffffff').map((o) => o.strokeStyle))

const useOdsay = (page, body) =>
  page.route('https://api.odsay.com/**', (route) =>
    route.fulfill({ json: body, headers: { 'Access-Control-Allow-Origin': '*' } }))

test('노선을 받으면 실선으로 그리고 버스 번호를 보여 준다', async ({ page }) => {
  await attach(page)
  await useOdsay(page, {
    result: {
      path: [{
        info: { totalTime: 17, busTransitCount: 1, subwayTransitCount: 0 },
        subPath: [{
          trafficType: 2, sectionTime: 17, lane: [{ busNo: '700' }],
          passStopList: { stations: [{ x: '129.21', y: '35.83' }] },
        }],
      }],
    },
  })
  await makeCourse(page)
  await expect(page.getByText('ODsay 대중교통 길찾기')).toBeVisible()
  await expect(page.getByText('700번').first()).toBeVisible()
  expect(new Set(await lineStyles(page))).toEqual(new Set(['solid']))
})

test('키가 거절되고 서버도 안 되면 점선으로 그리고 예상값이라고 알린다', async ({ page }) => {
  await attach(page)
  await useOdsay(page, { error: [{ code: '500', message: 'ApiKeyAuthFailed' }] })
  await makeCourse(page)
  await expect(page.getByText('대중교통 노선을 불러오지 못해 장소를 직선으로 이었어요')).toBeVisible()
  expect(new Set(await lineStyles(page))).toEqual(new Set(['shortdash']))
})
