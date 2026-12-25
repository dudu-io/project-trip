// 저장한 여행을 다른 기기에서 이어서 고칠 수 있는지, 두 기기가 부딪혔을 때 내용이 사라지지 않는지 본다.
import { expect, test } from '@playwright/test'
import { attach, createServer } from './fakeBackend.js'
import { makeCourse, moveFirstPlaceDown, openMyTrips, placeNames, saveButton } from './helpers.js'

async function openDevice(browser, server) {
  const page = await (await browser.newContext()).newPage()
  page.on('dialog', (dialog) => dialog.accept()) // "코스에서 뺄까요?" 확인창
  await attach(page, server)
  return page
}

async function continueTrip(page) {
  await page.goto('/')
  await openMyTrips(page)
  await page.getByRole('button', { name: '이어서 편집하기' }).click()
  await expect(placeNames(page).first()).toBeVisible()
}

async function saveTrip(page) {
  await saveButton(page).click()
  await expect(saveButton(page)).toContainText('자동 저장됨')
}

test('컴퓨터에서 고친 코스가 휴대폰에서 같은 순서로 열리고, 직접 추가한 장소도 남는다', async ({ browser }) => {
  const server = createServer()
  const computer = await openDevice(browser, server)
  await makeCourse(computer)
  await saveTrip(computer)
  await moveFirstPlaceDown(computer)
  await computer.getByRole('button', { name: '장소 추가' }).click()
  await computer.getByPlaceholder('가고 싶은 곳 이름을 입력하세요').fill('할머니 댁')
  await computer.getByRole('button', { name: '추가', exact: true }).click()
  await expect(placeNames(computer)).toHaveCount(5)
  await expect(saveButton(computer)).toContainText('자동 저장됨')
  const order = await placeNames(computer).allTextContents()
  expect(server.trips.size).toBe(1)

  const phone = await openDevice(browser, server)
  await phone.setViewportSize({ width: 390, height: 844 })
  await continueTrip(phone)
  await expect(placeNames(phone)).toHaveText(order)
})

test('고치자마자 내 여행으로 나가도 마지막 수정이 저장된다', async ({ page }) => {
  await attach(page)
  await makeCourse(page)
  await saveTrip(page)
  const order = await moveFirstPlaceDown(page)
  await openMyTrips(page)
  await page.getByRole('button', { name: '일정 보기' }).click()
  await expect(page.locator('.mytrips-day li')).toHaveText(order.map((name) => new RegExp(name)))
})

test('두 기기가 부딪히면 덮어쓰지 않고 물어보고, 고른 쪽이 남는다', async ({ browser }) => {
  const server = createServer()
  const a = await openDevice(browser, server)
  await makeCourse(a)
  await saveTrip(a)
  const b = await openDevice(browser, server)
  await continueTrip(b)

  const orderA = await moveFirstPlaceDown(a)
  await expect(saveButton(a)).toContainText('자동 저장됨')

  await b.getByRole('button', { name: /코스에서 빼기/ }).last().click()
  await expect(b.getByText('다른 기기에서 이 여행을 먼저 고쳤어요')).toBeVisible()
  expect(server.trips.get('trip-1').payload.days[0].map((place) => place.name)).toEqual(orderA)

  await b.getByRole('button', { name: '다른 기기 내용 불러오기' }).click()
  await expect(placeNames(b)).toHaveText(orderA)
  await expect(b.getByText('다른 기기에서 이 여행을 먼저 고쳤어요')).toBeHidden()

  const orderB = await moveFirstPlaceDown(b)
  await expect(saveButton(b)).toContainText('자동 저장됨')
  await a.getByRole('button', { name: /코스에서 빼기/ }).last().click()
  await a.getByRole('button', { name: '지금 화면으로 덮어쓰기' }).click()
  await expect(saveButton(a)).toContainText('자동 저장됨')
  const saved = server.trips.get('trip-1').payload.days[0].map((place) => place.name)
  expect(saved).toHaveLength(3)
  expect(saved).not.toEqual(orderB)
})

test('저장에 실패한 수정은 새로고침해도 남아 있다가 다시 저장된다', async ({ page }) => {
  const server = await attach(page)
  await makeCourse(page)
  await saveTrip(page)
  server.failTrips = true
  const order = await moveFirstPlaceDown(page)
  await expect(page.getByText('고친 내용을 아직 저장하지 못했어요')).toBeVisible()
  server.failTrips = false
  await page.reload()
  await expect(placeNames(page)).toHaveText(order)
  await expect.poll(() => server.trips.get('trip-1').payload.days[0].map((place) => place.name)).toEqual(order)
})

test('저장한 여행에서 테마를 바꾸면 새 코스가 되고, 저장본은 그대로다', async ({ page }) => {
  const server = await attach(page)
  await makeCourse(page)
  await saveTrip(page)
  const before = JSON.stringify(server.trips.get('trip-1'))
  await page.getByRole('group', { name: '여행 테마' }).getByRole('button', { name: /맛집따라/ }).click()
  await expect(saveButton(page)).toContainText('현재 여행 코스 저장')
  await openMyTrips(page)
  await expect(page.getByRole('button', { name: '이어서 편집하기' })).toBeVisible()
  expect(JSON.stringify(server.trips.get('trip-1'))).toBe(before)
})
