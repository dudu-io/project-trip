// ─────────────────────────────────────────────────────────────
// playwright.config.js — 화면 검사 설정 (npm run test:e2e)
//
// 배포할 때와 같은 방식으로 빌드한 앱을 진짜 크롬에서 열어, 사람이 누르듯 눌러 본다.
// 서버·DB·외부 API 는 전부 가짜 응답(e2e/fakeBackend.js)이라 .env 도 인터넷도 필요 없고,
// 무료 한도를 쓰거나 실제 데이터를 건드릴 일도 없다.
//
// 처음 한 번은 크롬을 받아야 한다: npx playwright install chromium
// ─────────────────────────────────────────────────────────────

import { defineConfig } from '@playwright/test'

const PORT = 4174
const URL = `http://127.0.0.1:${PORT}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // 막히면 오래 기다리지 않고 바로 실패를 알린다.
  timeout: 25_000,
  use: {
    actionTimeout: 6_000,
    baseURL: URL,
    viewport: { width: 1280, height: 900 },
    timezoneId: 'Asia/Seoul',
    locale: 'ko-KR',
    trace: 'retain-on-failure',
  },
  webServer: {
    // 결과 폴더를 따로 둬서 배포용 dist 를 덮어쓰지 않는다.
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: URL,
    timeout: 120_000,
    // 여기 값이 .env 보다 우선하므로, 내 컴퓨터의 진짜 키가 검사에 섞이지 않는다.
    env: {
      VITE_API_BASE_URL: '',
      VITE_SUPABASE_URL: 'https://fake.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'fake',
      VITE_KAKAO_MAP_API_KEY: 'fake',
      VITE_ODSAY_WEB_KEY: 'fake-web-key',
    },
  },
})
