// 화면이 오류 없이 뜨고, 조건을 고르면 코스까지 이어지는지 본다.
import { expect, test } from '@playwright/test'
import { attach } from './fakeBackend.js'
import { makeCourse, placeNames } from './helpers.js'

for (const [device, viewport] of [['컴퓨터', { width: 1280, height: 900 }], ['휴대폰', { width: 390, height: 844 }]]) {
  test.describe(device, () => {
    test.use({ viewport })

    test('상단 메뉴의 화면이 모두 오류 없이 뜬다', async ({ page }) => {
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await attach(page, undefined, { loggedIn: false })
      await page.goto('/')
      await expect(page.getByRole('button', { name: '여행 시작하기' })).toBeVisible()
      for (const [menu, text] of [
        ['목적지', '가 볼 만한 국내 여행지'],
        ['여행 코스', '아직 고른 목적지가 없어요'],
        ['내 여행', '로그인이 필요해요'],
      ]) {
        await page.locator('.nav-links').getByRole('button', { name: menu, exact: true }).click()
        await expect(page.getByText(text)).toBeVisible()
      }
      await page.locator('.nav-links').getByRole('button', { name: '커뮤니티', exact: true }).click()
      await expect(page.getByRole('textbox', { name: '코스 검색' }).or(page.getByPlaceholder(/제목·소개·후기/))).toBeVisible()
      expect(errors).toEqual([])
    })

    test('조건을 고르면 시간표가 붙은 코스가 나오고 옆으로 넘치지 않는다', async ({ page }) => {
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await attach(page)
      await makeCourse(page)
      await expect(placeNames(page)).toHaveCount(4)
      await expect(page.getByText(/^\d{2}:\d{2} 도착$/)).toHaveCount(4)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      // 넘친 부분이 잘려서 가려지면 위 검사로는 안 잡히므로, 목적지 칸은 화면 안에 다 들어오는지 직접 잰다.
      // 코스 화면은 옆에서 미끄러져 들어오므로 자리를 잡을 때까지 기다린다.
      await expect.poll(async () => {
        const box = await page.locator('.course-dest-input').boundingBox()
        return box.x + box.width
      }).toBeLessThanOrEqual(viewport.width - 10)
      expect(errors).toEqual([])
    })
  })
}
