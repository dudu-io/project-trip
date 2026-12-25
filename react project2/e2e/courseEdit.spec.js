// 코스 화면에서 말로 고친 내용이 확인을 거쳐 적용되고, 되돌릴 수 있고, 저장한 여행에도 남는지 본다.
// AI 의 답은 가짜다. 말을 얼마나 잘 알아듣는지는 여기서 검사하지 않는다.
import { expect, test } from '@playwright/test'
import { attach, createServer } from './fakeBackend.js'
import { makeCourse, moveFirstPlaceDown, placeNames, saveButton } from './helpers.js'

async function ask(page, text) {
  await page.getByLabel('어떻게 바꿀까요?').fill(text)
  await page.getByRole('button', { name: '고치기', exact: true }).click()
}

// 첫 장소를 빼라고 답하는 가짜 AI
const fakeAi = (page) =>
  page.route('**/api/course-edit', (route) => {
    const target = route.request().postDataJSON().days[0][0].name
    return route.fulfill({ json: { edits: [{ type: 'remove', target, day: null, slot: null, options: [] }] } })
  })

test('미리보기에서는 그대로고, 누르면 바뀌고, 되돌리면 돌아오며, 바뀐 코스가 자동 저장된다', async ({ page }) => {
  const server = createServer()
  await attach(page, server)
  await fakeAi(page)
  await makeCourse(page)
  await saveButton(page).click()
  await expect(saveButton(page)).toContainText('자동 저장됨')
  const before = await placeNames(page).allTextContents()

  await ask(page, '첫 번째 빼 줘')
  await expect(page.getByText('이렇게 바꿀까요?')).toBeVisible()
  // 미리보기 제목도 h3 라서 카드에 있는 이름만 센다.
  await expect(page.locator('[id^="course-place-"]')).toHaveCount(before.length)

  await page.getByRole('button', { name: '이대로 바꾸기' }).click()
  await expect(placeNames(page)).toHaveText(before.slice(1))
  const savedNames = () => [...server.trips.values()][0].payload.days[0].map((place) => place.name)
  await expect.poll(savedNames).toEqual(before.slice(1))

  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(placeNames(page)).toHaveText(before)
  await expect.poll(savedNames).toEqual(before)
})

test('미리보기를 보는 사이 직접 순서를 바꾸면 옛 미리보기를 버린다', async ({ page }) => {
  await attach(page)
  await fakeAi(page)
  await makeCourse(page)
  await moveFirstPlaceDown(page)
  await ask(page, '첫 번째 빼 줘')
  await expect(page.getByRole('button', { name: '이대로 바꾸기' })).toBeVisible()
  await page.getByRole('button', { name: '다음 장소와 순서 바꾸기' }).first().click()
  await expect(page.getByText('그 사이 코스가 바뀌었어요')).toBeVisible()
  await expect(page.getByRole('button', { name: '이대로 바꾸기' })).toHaveCount(0)
})
