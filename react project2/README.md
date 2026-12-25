# 발길따라

> 조건만 고르면 국내 여행 하루 코스가 시간표까지 완성되는 웹 앱.
> 여행지·테마·예산·교통편·날짜를 고르면, 실제 장소 데이터와 날씨·영업시간·이동거리를
> 반영해 오전·점심·오후·저녁 네 개 시간대의 코스를 만들고 지도에 동선을 그려 준다.

`React 19` · `Vite` · `Express 5` · `Prisma` · `Supabase(Postgres + Auth)` · `Gemini` · 외부 API 10종

---

## 목차

- [무엇을 해결하는가](#무엇을-해결하는가)
- [화면](#화면)
- [핵심 기능](#핵심-기능)
- [기술적으로 공들인 지점](#기술적으로-공들인-지점)
- [아키텍처](#아키텍처)
- [데이터 모델](#데이터-모델)
- [기술 스택](#기술-스택)
- [외부 API](#외부-api)
- [실행 방법](#실행-방법)
- [프로젝트 구조](#프로젝트-구조)
- [설계 판단 기록](#설계-판단-기록)
- [알려진 한계와 다음 계획](#알려진-한계와-다음-계획)

---

## 무엇을 해결하는가

국내 여행 계획의 실제 병목은 "어디 갈까"가 아니라 **"고른 곳들을 하루에 어떻게 넣을까"** 다.
블로그에서 장소 열 곳을 모아도, 그중 몇 곳이 그날 휴무인지, 동선이 왔다 갔다 하지 않는지,
비 오는 날 야외 코스만 남지 않았는지는 직접 확인해야 한다.

발길따라는 그 조립 단계를 대신한다. 사용자는 **조건만 고르고**, 앱이

1. 그 도시의 실제 장소를 모아 (관광지·문화시설·맛집·카페)
2. 조건과 맥락으로 점수를 매겨 시간대별로 한 곳씩 뽑고
3. 총 이동거리가 짧아지도록 순서를 다시 짜고
4. 체류시간과 이동시간을 누적해 **도착 시각이 붙은 시간표**로 만든다.

## 화면

| 홈 | 여행지 선택 |
|---|---|
| ![홈](docs/screenshots/home.png) | ![여행지](docs/screenshots/destinations.png) |

| 코스 타임라인 | 커뮤니티 |
|---|---|
| ![코스](docs/screenshots/course.png) | ![커뮤니티](docs/screenshots/community.png) |

커뮤니티 조건 검색 (검색어 · 여행지 · 기간 · 예산 · 교통편 · 테마 · 사진 유무)

![커뮤니티 검색](docs/screenshots/community-search.png)

## 핵심 기능

**코스 생성**
- 홈에서 "다음 주 토요일 부모님이랑 경주 1박 2일, 한정식은 꼭"처럼 **한 문장으로 적으면** 여행지·날짜·기간·테마·예산·교통편·꼭 갈 곳을 알아듣고, 칩으로 확인받은 뒤 아직 안 정한 단계부터 이어 간다
- 완성된 코스도 "점심을 해산물로 바꿔 줘", "둘째 날 하나 빼 줘"처럼 **말로 고친다**. 무엇이 바뀌는지 먼저 보여 주고, 바꾼 뒤에도 한 번에 되돌릴 수 있다
- 여행지 40곳(대표 10곳 + 지역별 30곳), 테마 5종, 예산 3단계, 교통편 3종 조합
- 당일 ~ 3박 4일까지 일수별 코스. 날짜가 달라도 같은 장소를 두 번 넣지 않는다
- "꼭 가고 싶은 곳"을 직접 입력하면 가중치를 크게 줘서 코스에 반드시 포함시킨다
- 출발지·숙소를 지정하면 그 지점을 동선의 시작·끝으로 고정한다

**맥락 반영**
- **영업시간·휴무일**: 여행 날짜에 정기 휴무인 장소는 후보에서 제외. 도착 시각이 마감 이후면 배치하지 않는다
- **날씨**: 비·눈 예보인 날은 야외 노출이 큰 장소를 감점하고 실내 위주를 가점한다
- **교통편**: 자차면 주차 가능 여부, 도보·대중교통이면 최근접 지하철역 등급으로 가감점
- **예산**: 입장료·가격대를 등급화해 선택한 예산대에 맞춰 보정

**편집과 지도**
- 타임라인에서 ↑↓ 버튼으로 장소 순서 변경, 검색해서 장소 추가, 코스에서 빼기
- 직접 순서를 바꾼 날은 자동 최적화에서 제외해 편집 결과를 보호한다
- 교통 모드별 실제 경로: 자차(카카오모빌리티), 대중교통(ODsay), 도보(OpenRouteService)
- 카카오맵·네이버지도 연결

**계정과 공유**
- Supabase Auth 기반 이메일 가입 + 카카오·구글 소셜 로그인
- "내 여행"에 코스 저장 → 그 뒤로 고친 내용은 자동 저장, 다른 기기에서 "이어서 편집하기" / 같은 조건으로 다시 계획하기
- 두 기기가 같은 여행을 고쳐 부딪히면 말없이 덮어쓰지 않고, 어느 쪽을 남길지 물어본다
- 커뮤니티에 코스 공유, 후기 작성, 좋아요
- 커뮤니티 조건 검색: 검색어 · 여행지 · 기간 · 예산 · 교통편 · 테마 · 사진 유무를 AND 로 조합하고, 개수(total)까지 서버에서 걸러서 센다

## 기술적으로 공들인 지점

포트폴리오로서 봐 주셨으면 하는 부분을 따로 모았다.

### 1. 동선 최적화 — 외부 API 없이 브라우저에서

[`src/lib/geo.js`](src/lib/geo.js)

하루 4~8곳의 방문 순서를 **최근접 이웃으로 초기 경로를 만든 뒤 2-opt로 개선**한다.
출발지·숙소 앵커가 있으면 그 두 점을 고정하고 사이 순서만 뒤집는다.

haversine 직선거리 기준이라 도로 실측은 아니지만, 이 규모에서 "왔다 갔다"를 없애기에는 충분하고
**외부 길찾기 API 호출이 0회**라는 이점이 있다. 이렇게 정한 순서를 자차 모드에서만
카카오모빌리티에 넘겨 실제 도로로 다시 그린다 — 최적화는 무료로, 실측은 필요할 때만.

### 2. 외부 API 비용을 캐시 설계로 흡수

[`server/placeCache.js`](server/placeCache.js) · [`server/app.js`](server/app.js)

도시 하나의 장소 풀을 만들려면 TourAPI(관광지·문화시설) + 카카오 로컬(맛집·카페) +
Google Places(영업시간·사진) + Gemini(추천 이유·주의사항)를 모두 거쳐야 한다. 매 요청마다 하면
느리고 비싸다. 그래서 `PlaceCache` 테이블에 결과를 모아 두고 **stale-while-revalidate**로 응답한다.

- 캐시가 있으면 **오래됐어도 즉시 응답**하고, 갱신은 백그라운드로 돌린다
- 캐시가 전혀 없는 첫 조회만 외부 API를 기다린다
- 사진이 비어 있는 과거 행은 응답과 별개로 조용히 채운다

결과적으로 같은 도시를 다시 모은 뒤 7일 동안은 외부 호출이 0회다. 오래됐는지는 행이 처음 생긴 시각이
아니라 도시 풀을 마지막으로 다시 모은 시각(`refreshedAt`)으로 판단한다 — 처음 생긴 시각을 쓰면
7일이 지난 뒤부터 조회할 때마다 다시 모으게 된다.

### 3. LLM 응답을 신뢰할 수 있게 받는 방법

[`server/placeEnrich.js`](server/placeEnrich.js)

Gemini에 장소 목록을 주고 추천 이유·주의사항·테마 태그를 받는다. 자유 텍스트로 받으면
파싱이 깨지므로 **`responseSchema`로 구조를 강제**하고, 테마·예산 값은 `enum`으로 고정해
모델이 임의 라벨을 만들어내지 못하게 했다.

배치 크기도 실측으로 정했다 — 한 번에 70곳을 보내면 응답이 잘리거나 503을 맞고,
40곳은 안정적으로 성공한다. 429·5xx는 지수 백오프로 3회까지 재시도한다.

홈의 "한 문장으로 말해 보세요"([`server/tripIntent.js`](server/tripIntent.js))도 같은 방식이다.
LLM에게는 **칸 채우기만** 맡기고 코스는 지금처럼 실제 장소 풀에서 짜므로, 모델이 없는 가게를 지어내 코스에 넣을 길이 없다.
여행지는 지원하는 40곳 이름을 `enum`으로 주고, 답이 와도 `normalizeTripIntent`가 한 번 더 걸러
목록 밖 값·지난 날짜·1년 넘게 뒤 날짜·너무 긴 글은 버리고 빈칸으로 둔다. 빈칸은 그 단계 화면에서 직접 고른다.
"다음 주 토요일" 같은 말을 풀 수 있게 프롬프트에 한국 기준 오늘 날짜와 요일을 넣고,
사람이 기다리는 요청이라 재시도는 한 번만 한다. 같은 날 같은 문장은 메모리 캐시로 다시 묻지 않는다.

코스 화면의 말로 고치기([`server/courseEdit.js`](server/courseEdit.js) · [`src/lib/courseEdit.js`](src/lib/courseEdit.js))는
일을 둘로 나눴다. 지금 코스와 실제 장소 후보에 번호를 붙여 보내면, LLM은 "p2를 c7·c12 중 하나로 바꾸기"처럼
**번호로만** 답한다. 이름을 쓸 수 없으니 없는 가게를 지어낼 길이 없다. 마지막 선택은 코드가 한다 — 후보를 하나씩
시간표에 넣어 보고 휴무·영업시간·시간대·도보 거리에 안 맞는 곳을 뺀 뒤 이동시간이 가장 짧은 곳을 쓴다.
LLM은 거리와 시각 계산을 자주 틀리기 때문이다. 물어보는 사이 사용자가 코스를 직접 고쳤으면 옛 미리보기는 버린다.

### 4. 외부 API가 하나 죽어도 앱이 죽지 않게

[`server/concurrency.js`](server/concurrency.js)

- `mapLimit`으로 동시 호출 수를 제한한다 — 수십 개를 한꺼번에 던져 일부가 멈추면 전체가 지연된다
- 모든 외부 fetch에 `AbortSignal.timeout`을 건다
- 선택적 API(OpenRouteService·Google Places·네이버 트렌드)는 키가 없으면 **그 기능만 빠지고 나머지는 동작**한다.
  도보 경로는 직선 동선으로, 맛집은 영업시간·사진 없이 표시된다

### 5. 키를 브라우저에 내보내지 않기

외부 API 키 중 **브라우저에 노출되는 것은 카카오맵 JavaScript 키, Supabase anon 키, ODsay 웹 키뿐**이다
(셋 다 공개를 전제로 한 키. 카카오맵과 ODsay 웹 키는 등록한 사이트 주소에서만 동작한다). 나머지는 전부 서버에서만 쓰고 프록시 엔드포인트로 중계한다.

Google Places 사진도 키가 필요해서, 키를 내보내는 대신 `/api/place-photo`가 실제 이미지 주소를
받아 302로 리다이렉트한다. 이때 서버가 임의 URL로 요청을 날리는 SSRF를 막기 위해
**Google 사진 리소스 이름 형태만 통과시킨다**.

## 아키텍처

```
┌─────────────────────────── 브라우저 ────────────────────────────┐
│  React 19 (Vite)                                                │
│    screens/  조건 선택 → 코스 → 내 여행 → 커뮤니티              │
│    lib/course.js   조건·맥락 기반 장소 스코어링 + 슬롯 배치      │
│    lib/geo.js      동선 최적화 (최근접이웃 + 2-opt)             │
│    lib/schedule.js 체류·이동시간 누적 → 도착 시각 계산           │
│    카카오맵 JS SDK  지도 렌더링 · 경로 폴리라인                  │
└────────────┬─────────────────────────────┬──────────────────────┘
             │ /api/*                      │ Supabase JS
             │ (Bearer 액세스 토큰)         │ (로그인 · 세션)
┌────────────▼─────────────────────────┐   │
│  Express 5  (server/app.js)          │   │
│    requireAuth → Supabase 토큰 검증   │   │
│    외부 API 프록시 + 캐시 계층        │   │
└──┬───────────────────────────────┬───┘   │
   │ Prisma                        │ fetch │
┌──▼───────────────────────┐  ┌────▼───────▼──────────────────────┐
│ Supabase Postgres        │  │ TourAPI · 카카오 로컬/모빌리티    │
│  Profile                 │  │ Google Places · Gemini            │
│  SavedCourse             │  │ ODsay · OpenRouteService · OpenWeather · 네이버│
│  PlaceCache  ← 캐시       │  └───────────────────────────────────┘
│  CoursePost/Review/Like  │
└──────────────────────────┘
```

**개발 중에는 프로세스가 하나다.** [`vite.config.js`](vite.config.js)가 Express 앱을 Vite 개발 서버의
미들웨어로 직접 마운트해서, `npm run dev` 한 번이면 프런트와 API가 같은 포트(5173)에서 함께 뜬다.
`configureServer`는 `vite dev`에서만 실행되므로 **프로덕션 빌드에는 서버 코드가 섞이지 않는다.**
백엔드를 따로 띄우고 싶으면 `npm run server`(4000 포트)를 쓴다.

## 데이터 모델

[`prisma/schema.prisma`](prisma/schema.prisma)

```mermaid
erDiagram
  Profile ||..o{ SavedCourse : "저장"
  Profile ||..o{ CoursePost : "작성"
  Profile ||..o{ CourseReview : "후기"
  Profile ||..o{ CourseLike : "추천"
  CoursePost ||..o{ CourseReview : "받음"
  CoursePost ||..o{ CourseLike : "받음"
  Profile {
    string id PK "Supabase uuid"
    string name
    string birthdate
    string gender
    string phone
    datetime createdAt
  }
  SavedCourse {
    uuid id PK
    string userId FK
    string title
    string city
    int dayCount
    json payload "동선 스냅샷"
    datetime updatedAt
  }
  CoursePost {
    uuid id PK
    string userId FK
    string authorName
    string title
    string city "index"
    string journeyTheme "index"
    int rating
    json payload "동선 스냅샷"
    json images
    datetime createdAt "index"
  }
  CourseReview {
    uuid id PK
    string postId FK "userId 와 함께 unique"
    string userId FK
    int rating
    string body
  }
  CourseLike {
    uuid id PK
    string postId FK "userId 와 함께 unique"
    string userId FK
    datetime createdAt
  }
  PlaceCache {
    string id PK "tour- / kakao-"
    string source "tourapi 또는 kakao"
    string cityKey "index"
    string name
    float lat
    float lng
    json slots "오전 점심 카페 저녁"
    int opensAt
    int closesAt
    string costTier
    string transitScore
    float rating
    json themes "Gemini 생성"
    datetime hoursFetchedAt "Google 갱신 시각"
    datetime refreshedAt "도시 풀 갱신 시각"
  }
```

- **로그인 정보는 이 DB에 없다.** 이메일·비밀번호·소셜 계정은 Supabase `auth.users`가 관리하고, `Profile`은 앱에만 필요한 필드를 담는다. `Profile.id`는 그 유저의 uuid를 그대로 쓴다.
- **점선 관계는 DB 외래키가 아니다.** `userId`·`postId`는 문자열 칼럼이고 Prisma `@relation`을 걸지 않았다. 그래서 글을 지워도 후기·추천이 DB 차원에서 함께 지워지지는 않는다.
- **`PlaceCache`는 사용자 데이터와 연결되지 않는다.** 저장 코스와 커뮤니티 글은 장소를 참조하는 대신 `payload`에 동선 스냅샷 JSON을 통째로 담는다. 캐시를 비우거나 다시 만들어도 이미 저장된 코스는 그대로다.
- 그림에서 `json`으로 적은 칼럼은 실제로는 JSON 문자열을 담는 `String`이다. `PlaceCache`는 영업시간·비용·교통·사진 칼럼이 더 있지만 코스 생성에 쓰는 핵심만 추렸다.

## 기술 스택

| 영역 | 사용 기술 | 선택 이유 |
|---|---|---|
| 프런트엔드 | React 19, Vite 8 | 상태 관리 라이브러리 없이 훅으로 해결 — 화면 수가 적고 전역 상태가 여행 조건 하나로 수렴해서 |
| 스타일 | 커스텀 CSS + Tailwind 3 (부분 도입) | 아래 설명 참고 |
| 백엔드 | Express 5 | async 라우트 에러가 자동 전달돼 프록시 엔드포인트 코드가 단순해진다 |
| DB | Supabase Postgres + Prisma 6 | 스키마를 코드로 관리하고, Auth·DB를 한 곳에서 |
| 인증 | Supabase Auth | 이메일 + 카카오·구글 OAuth를 직접 구현하지 않고 확보 |
| LLM | Gemini (`@google/genai`) | 구조화 출력(`responseSchema`) 지원 + 무료 티어 |
| 린트 | ESLint 10 (flat config) | 현재 경고 0 |
| 테스트 | Vitest | 코스 생성·시간표·동선 계산·지역 필터·휴무일 해석·일정 검사·사진 압축 계산·회원 탈퇴·문장 입력 조건 거르기·말로 고치기·자동 저장 등 285개. 커뮤니티 글 삭제는 가짜 DB로 트랜잭션 묶음을 검사한다. `vite.config.js` 의 Express 플러그인이 딸려 오지 않게 설정을 분리 |
| 화면 검사 | Playwright | 빌드한 앱을 진짜 크롬에서 눌러 보는 검사 13개 — 조건 선택부터 코스까지, 말로 고치기, 두 기기 이어서 편집과 충돌, 대중교통 지도. 서버·외부 API는 가짜 응답이라 키가 필요 없다 |

**Tailwind를 전면 도입하지 않은 이유** — 기존 화면은 전부 손으로 쓴 CSS(`src/styles/` 아래 화면별 파일)로 스타일링돼 있었고,
Tailwind는 나중에 만든 "코스 상세" 화면 하나에만 필요했다. 전역 도입은 기존 화면을 깨뜨리므로
[`tailwind.config.js`](tailwind.config.js)에서 **preflight(전역 리셋)를 끄고 모든 유틸에 `tw-` 접두사**를 붙여
클래스 이름 충돌을 원천 차단했다. 새 화면에 필요한 최소 리셋만 `.course-detail-root` 스코프에 따로 넣었다.

## 외부 API

아래 10종을 쓰지만 **전부 필수는 아니다.** 없으면 해당 기능만 빠진다.

| API | 역할 | 없으면 | 발급 |
|---|---|---|---|
| 카카오맵 JavaScript | 지도 렌더링, 경로 표시 | 지도 안 나옴 | [developers.kakao.com](https://developers.kakao.com) · 무료 |
| 카카오 로컬 (REST) | 맛집·카페 검색, 지오코딩 | 맛집·카페 없음 | 같은 앱의 REST API 키 · 무료 |
| 카카오모빌리티 (REST) | 자차 모드 실제 도로 경로 | 직선 동선으로 대체 | 위와 같은 키 · 무료 |
| TourAPI (한국관광공사) | 관광지·문화시설·야경, 영업시간, 주차 | 코스 후보 대부분 없음 | [data.go.kr](https://data.go.kr) · 무료 |
| Gemini | 추천 이유·주의사항·테마 태그 생성 | 설명 문구 없음 | [aistudio.google.com](https://aistudio.google.com/apikey) · 무료 |
| Supabase | 로그인, DB | 로그인·저장 불가 | [supabase.com](https://supabase.com) · 무료 티어 |
| OpenWeatherMap | 날씨 배지, 비 예보 반영 | 날씨 미반영 | [openweathermap.org](https://openweathermap.org) · 무료 |
| Google Places (New) | 맛집·카페 영업시간·사진 | 영업시간·사진 없음 | Google Cloud Console · 월 $200 무료 크레딧 |
| ODsay | 대중교통 경로·소요시간 | 직선 동선으로 대체 | [lab.odsay.com](https://lab.odsay.com) · 무료 |
| OpenRouteService | 도보 경로 | 직선 동선으로 대체 | [openrouteservice.org](https://openrouteservice.org/dev/#/signup) · 무료(가입만, 신용카드 불필요) |
| 네이버 데이터랩 | "지금 뜨는 중" 배지 | 배지 없음 | [developers.naver.com](https://developers.naver.com) · 무료 |

> **최소 구성으로 돌려보려면** 카카오(JS + REST) · TourAPI · Supabase 네 개만 있으면 코스 생성과
> 지도까지 동작한다. 각 키의 발급 경로와 콘솔 설정은 [`.env.example`](.env.example)에 단계별로 적어 두었다.

## 실행 방법

**요구 사항** — Node.js 20 이상 (개발 환경 24.18.0), npm

```bash
# 1. 설치
npm install

# 2. 환경변수 — .env.example 을 복사해 키를 채운다
cp .env.example .env

# 3. DB 스키마를 Supabase 에 반영
npm run db:push

# 4. 개발 서버 (프런트 + API 가 함께 5173 포트에 뜬다)
npm run dev
```

http://localhost:5173 으로 접속한다. 포트는 5173으로 고정돼 있다 —
카카오 디벨로퍼스에 등록하는 도메인과 `CLIENT_ORIGIN`이 이 포트를 전제로 하므로,
이미 사용 중이면 다른 포트로 조용히 넘어가는 대신 에러를 낸다.

### 그 밖의 스크립트

| 명령 | 설명 |
|---|---|
| `npm run build` | 프로덕션 빌드 |
| `npm run preview` | 빌드 결과 미리보기 |
| `npm run server` | 백엔드만 따로 4000 포트에 띄운다 |
| `npm run lint` | ESLint (현재 경고 0) |
| `npm test` | Vitest 유닛 테스트 (`src/lib/*.test.js`, `server/*.test.js`) |
| `npm run test:e2e` | 화면 검사 (`e2e/*.spec.js`). 처음 한 번 `npx playwright install chromium` 필요 |
| `npm run db:studio` | Prisma Studio 로 DB 열기 |
| `npm run db:prewarm` | 주요 도시의 장소 캐시를 미리 채운다 |
| `npm run db:clear-places` | `PlaceCache` 비우기 |
| `npm run db:reclassify-tours` | 캐시된 관광지의 시간대·종류만 TourAPI 새 분류로 다시 매긴다 (Gemini·Google 호출 없음) |

### 소셜 로그인을 쓰려면

카카오·구글 OAuth는 코드는 이미 연결돼 있고 `.env`에 추가할 키가 없다. 대신 대시보드
두 곳(각 Provider 콘솔 + Supabase Authentication → Providers)을 한 번 설정해야 한다.
단계별 설명은 [`.env.example`](.env.example) 하단에 있다.

### 배포 (Vercel)

화면과 Express API를 Vercel 프로젝트 하나에 함께 올린다. 설정은 저장소 맨 위의
[`vercel.json`](../vercel.json)과 [`api/index.mjs`](../api/index.mjs)에 있다.

- **Root Directory는 비워 둔다.** Vercel은 함수 이름을 경로로 짓는데 이 폴더 이름의 공백
  (`react project2/api/...`)을 거부한다. 그래서 함수 진입점은 저장소 맨 위에 두고,
  설치·빌드만 `react project2` 안에서 하도록 `vercel.json`에 지정했다.
- **환경변수**는 `.env` 내용을 Vercel의 Environment Variables 입력칸에 통째로 붙여넣는다.
  `CLIENT_ORIGIN`은 배포 주소로 바꾸고, `VITE_API_BASE_URL`은 비운다(같은 오리진).
- 함수 리전은 Supabase와 같은 서울(`icn1`)이다. DB 왕복이 태평양을 건너지 않게 하기 위해서다.
- 배포 주소를 카카오 디벨로퍼스 사이트 도메인과 Supabase Redirect URLs에 등록해야
  지도와 로그인이 동작한다.
- **rate limit 공유 저장소(권장)**: 서버리스는 요청이 여러 인스턴스로 흩어져 메모리 카운터로는 IP 당 상한이
  거의 안 걸린다. Vercel Marketplace에서 Upstash Redis를 연결해 `UPSTASH_REDIS_REST_URL`·`UPSTASH_REDIS_REST_TOKEN`을
  (또는 연동이 넣어 주는 `KV_REST_API_URL`·`KV_REST_API_TOKEN`을) 넣으면 카운터를 공유한다(`server/rateLimitStore.js`). 없으면 메모리로 동작하고, 저장소 오류 때는 제한 없이 통과시킨다.

**배포 환경에서 다르게 하는 것** — ODsay 서버 키는 등록한 IP에서만 동작하는데 Vercel 함수는 IP가
고정되지 않는다. 그래서 `VITE_ODSAY_WEB_KEY`(ODsay 웹 키)를 넣으면 브라우저가 직접 조회한다
([`src/lib/odsayWeb.js`](src/lib/odsayWeb.js), 발급 방법은 [`.env.example`](.env.example)).
이 키가 없으면 대중교통 경로는 직선으로 나오고, 화면에 예상값이라고 알린다. 커뮤니티 사진은 Vercel 요청 한도(4.5MB)에 걸리지 않도록
브라우저에서 긴 쪽 1600px로 줄인 뒤([`src/lib/imageCompress.js`](src/lib/imageCompress.js)),
한 요청이 4MB를 넘지 않게 나눠 보낸다.

## 프로젝트 구조

```
react project2/
├─ src/
│  ├─ App.jsx              화면 조립 · 여행 조건 전역 상태 (홈에 필요 없는 화면은 React.lazy 로 나중에 받는다)
│  ├─ screens/             조건 선택(출발지·날짜·테마·예산·필수방문) · 코스 · 내 여행 · 커뮤니티
│  ├─ components/          지도 · 홈 · 발자국 애니메이션 · 아이콘
│  ├─ hooks/               useAuth · useTripPlan · useCourseBuilder · useScreenNavigation · useTimelineEdits · useCourseEdit · useCityPool · useTripForecast · useCityHighlights
│  ├─ lib/
│  │  ├─ course.js         조건·맥락 스코어링 + 슬롯 배치  ← 코스 생성의 핵심
│  │  ├─ courseEdit.js     말로 고친 내용 검사·적용
│  │  ├─ geo.js            동선 최적화 (최근접이웃 + 2-opt)
│  │  ├─ schedule.js       체류·이동시간 누적 → 도착 시각
│  │  ├─ openingHours.js   휴무일·영업시간 판정
│  │  ├─ cost.js           예산 등급 보정
│  │  └─ api*.js           백엔드 · Supabase 통신
│  ├─ styles/              화면별 CSS (index.css 는 순서대로 @import 만 한다)
│  └─ data/                여행지 40곳 · 테마·예산·교통 옵션
├─ server/
│  ├─ app.js               Express 앱 조립 + 미들웨어, routes/ 에 도메인별 라우트
│  ├─ routes/              profile · trips · community · directions · coursePool · tripIntent · courseEdit · misc
│  ├─ authMiddleware.js    Supabase 액세스 토큰 검증
│  ├─ placeCache.js        stale-while-revalidate 캐시
│  ├─ gemini.js            Gemini 클라이언트 · 재시도 (placeEnrich · tripIntent · courseEdit 가 같이 씀)
│  ├─ placeEnrich.js       Gemini 구조화 출력
│  ├─ tripIntent.js        문장 → 여행 조건 (Gemini + 값 다시 거르기)
│  ├─ courseEdit.js        말 → 코스 편집 명령 (Gemini + 번호 다시 거르기)
│  ├─ tourApi.js / kakaoLocal.js / googlePlaces.js / odsay.js / ors.js / weather.js / naverTrend.js
│  └─ concurrency.js       동시 호출 제한 · fetch 타임아웃
├─ prisma/schema.prisma    Profile · SavedCourse · PlaceCache · CoursePost/Review/Like
├─ ROADMAP.md              다음 마일스톤(함께 짜는 코스) 설계와 판단 근거
└─ IMPROVEMENT_PLAN.md     기술 부채 진단과 우선순위
```

## 설계 판단 기록

기능을 넣은 이유만큼 **넣지 않은 이유**도 남겨 두었다.

- [`ROADMAP.md`](ROADMAP.md) — 다음 마일스톤인 "함께 짜는 여행 코스"에서 실시간 공동 편집(A안)을
  검토했지만 **제안 기반 편집(B안)을 택한 근거**. 현재 저장 단위가 코스 전체 JSON 한 덩이라
  실시간 공동 편집은 last-write-wins로 **데이터가 조용히 사라지는 버그**가 구조적으로 발생한다.
  그리고 자동 동선 최적화와 수동 편집 보호 규칙이 편집자가 여럿이면 무너진다 —
  "누구를 기준으로 최적화할 것인가"에 정답이 없다.
- [`IMPROVEMENT_PLAN.md`](IMPROVEMENT_PLAN.md) — 기술 부채를 스스로 진단하고 우선순위를 매긴 기록.

## 알려진 한계와 다음 계획

솔직하게 적는다.

| 한계 | 현재 상태 | 계획 |
|---|---|---|
| 저장하지 않은 코스는 그 기기에만 있다 | "저장"을 한 번 눌러야 자동 저장과 기기 간 이어보기가 시작된다. 그 전에는 브라우저 로컬 스냅샷으로 새로고침만 견딘다 | 읽기 전용 공유 링크 (ROADMAP 1단계) |
| 레이트 리밋 공유 저장소가 선택 사항이다 | `/api` 전체 IP당 분당 200회, Gemini 를 쓰는 `/api/course-pool`·`/api/trip-intent`·`/api/course-edit` 는 각각 분당 10회. Upstash 환경변수가 없으면 카운터가 메모리라 서버리스 인스턴스마다 따로 센다 | 배포 환경에는 Upstash Redis 연결 (위 배포 절 참고) |
| 서버 검사가 일부뿐이다 | 화면 검사는 가짜 서버를 쓰고, 서버는 회원 탈퇴·길찾기·장소 풀·문장 입력 라우트와 저장 규칙만 검사한다. 실제 DB 조회(`communityStore` 의 검색 조건 등)는 테스트가 없다 | 서버 쪽 `buildWhere` 분리 후 테스트 |
| 동선 최적화가 직선거리 기준 | 하루 4~8곳 규모에서는 충분 | 자차 모드는 이미 실측 경로로 보정 |

---

국내 여행 코스를 **조건에서 시간표까지** 자동으로 조립하는 것을 목표로 만들었다.
실행에 막히는 부분이 있으면 [`.env.example`](.env.example)의 주석을 먼저 확인해 주세요 —
각 키의 발급 경로와 없을 때 어떤 기능이 빠지는지를 적어 두었습니다.
