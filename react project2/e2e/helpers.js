import { expect } from '@playwright/test'

// 홈에서 시작해 조건을 하나씩 골라 코스 화면까지 간다.
export async function makeCourse(page) {
  await page.goto('/')
  await page.getByRole('textbox', { name: '목적지' }).fill('경주')
  await page.locator('.diary-dest-suggest').getByRole('button', { name: '경주' }).click()
  await page.getByRole('button', { name: '여행 시작하기' }).click()
  await page.getByRole('button', { name: /감성따라/ }).click()
  await page.getByRole('button', { name: /보통/ }).click()
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await page.getByRole('button', { name: '출발지 정하러 가기' }).click()
  await page.getByRole('button', { name: /에서 시작할래요/ }).click()
  await page.getByRole('button', { name: '다음', exact: true }).click()
  await page.getByRole('button', { name: '여행 코스 만들기' }).click()
  await expect(placeNames(page).first()).toBeVisible()
}

// 타임라인에 보이는 장소 이름들 (위에서부터)
export const placeNames = (page) => page.locator('.course-detail-root h3')

export const saveButton = (page) => page.locator('.course-save-button')

export const openMyTrips = (page) => page.getByRole('button', { name: '내 여행', exact: true }).click()

// 첫 장소를 한 칸 아래로 옮기고, 화면에 반영된 순서를 돌려준다.
export async function moveFirstPlaceDown(page) {
  const before = await placeNames(page).allTextContents()
  await page.getByRole('button', { name: '다음 장소와 순서 바꾸기' }).first().click()
  const after = [before[1], before[0], ...before.slice(2)]
  await expect(placeNames(page)).toHaveText(after)
  return after
}
