# 발길따라(balgil-ttara) 개선 계획 (재진단 — 2026-12-17)

2026-09-27 판의 "1순위 — 테스트 0개"는 이미 해결돼 있어(지금 218개) 코드 기준으로 다시 정리했습니다.
지금 상태: `npm test` 218개 통과 · `npm run lint` 경고 0 · `npm run build` 성공.

## 이번에 끝낸 것 (2026-12-17)

- **배포 환경 사진 업로드 실패**: 앱은 "한 장 8MB, 5장"까지 받는다고 안내했지만 Vercel은 요청 하나에
  4.5MB까지만 받아서, 휴대폰 사진 한두 장만 골라도 업로드가 실패할 수 있었다.
  → 고르는 순간 브라우저에서 긴 쪽 1600px로 줄이고(`src/lib/imageCompress.js`),
  올릴 때도 한 요청이 4MB를 넘지 않게 나눠 보낸다(`uploadPostImages`). 12MB 사진이 약 1MB 이하가 된다.
- **제목 손글씨 폰트 용량**: ttf 1.7MB → woff2 844KB. 글자 수(2,945자)와 모양은 그대로이고
  원본과 같은 문장을 그려 픽셀까지 같은지 확인했다.
- **커뮤니티 글 삭제 찌꺼기**: 글을 먼저 지우고 후기·추천을 따로 지워서, 뒤쪽이 실패하면 주인 없는
  후기·추천이 남을 수 있었다. → 셋을 한 트랜잭션으로 묶었다(`server/communityStore.js`의 `deletePost`).
- **문서 정리**: 이 파일과 README의 테스트 개수·배포 한계 설명을 지금 코드에 맞췄다.

## 2026-12-18에 끝낸 것

- **화면 나눠 불러오기**: 홈에 필요 없는 화면(코스·커뮤니티·내 여행·발자국 지도·계정·회원가입)을
  `React.lazy`로 따로 받고, 첫 화면이 뜬 뒤 브라우저가 한가할 때 미리 받아 둔다.
  첫 화면에서 받는 자바스크립트가 압축 후 약 199KB → 142KB, 느린 4G에서 홈이 보이기까지 4.5초 → 3.5초.
- **`App.jsx` 나누기**: 로그인 창(`components/AuthPanel.jsx`), 화면 전환·뒤로가기(`hooks/useScreenNavigation.js`),
  타임라인 편집(`hooks/useTimelineEdits.js`), 코스 화면(`screens/CourseScreen.jsx`)으로 떼어 냈다.
  바꾸기 전과 후를 같은 순서로 조작해 9개 화면을 찍어 비교했고 픽셀까지 같았다.

## 예전에 끝낸 것 (요약)

- `index.css`(9,596줄)를 `src/styles/` 아래 화면별 파일로 분리하고 죽은 CSS 2,000줄 이상 제거
- 쓰이지 않던 옛 코스 편집 컴포넌트와 딸린 서버 라우트 제거
- `server/app.js`를 도메인별 `server/routes/`로, `CourseDetail`·`CommunityScreen`을 하위 컴포넌트로 분리
- 코스 생성 파이프라인을 `hooks/useCourseBuilder.js`로 분리
- 인증은 Supabase Auth, 외부 API 키는 전부 서버 전용(브라우저에는 카카오맵 JS 키·Supabase anon 키만)
- 순수 함수 위주로 Vitest 테스트 추가

## 남은 것 (우선순위별)

### 1순위 — `App.jsx` 더 나누기

- 2026-12-18에 로그인 창·화면 전환·타임라인 편집·코스 화면을 떼어 내 1,100줄 → 832줄로 줄였다.
  아직 코스 저장·공유(`saveCourse`·`shareCourse`)와 조건 선택 흐름(`pickTheme`·`confirmOrigin` 등)이
  남아 있다. 여행 조건을 많이 읽는 코드라, 나눌 때는 `useTripPlan` 과 함께 묶는 방식을 검토한다.

### 2순위 — CSS 패치 파일 정리

- `09-global-patches.css`, `13-responsive-fixes.css`는 "나중에 덧댄" 규칙 모음이다.
  이미 지운 옛 화면의 선택자(`.sch-day`, `.schedule-head` 등)가 남아 있으니, 각 규칙을 원래 화면 파일로
  옮기면서 안 쓰는 선택자를 걷어 내면 좋다.

### 3순위 — 배포 환경에서 안 되는 기능 안내

- ODsay 서버 키는 등록한 IP에서만 동작하는데 Vercel 함수는 IP가 고정되지 않아 대중교통 경로가 실패한다
  (직선 동선으로 대체됨). 사용자 화면에 이 사실이 충분히 드러나는지 확인하고, 필요하면 안내 문구를 추가.
- `KakaoRouteMap.jsx`에 `console.warn`/`console.error`로만 처리되는 실패 경로가 있다. 사용자에게 영향을
  주는 실패라면 화면 안내로 승격.

### 4순위 — 콘솔에서 직접 확인할 것

- Kakao Map JS 키에 사이트 도메인 제한이 걸려 있는지 Kakao Developers 콘솔에서 확인
  (브라우저에 노출되는 키라 필수).

### 5순위 — 배포 환경 설정 확인

- 레이트 리밋 카운터는 Upstash Redis 환경변수가 있을 때만 인스턴스끼리 공유된다(`server/rateLimitStore.js`).
  Vercel 프로젝트에 Upstash 연동이 연결돼 있는지 확인한다. 없으면 인스턴스마다 따로 세어 상한이 거의 걸리지 않는다.
