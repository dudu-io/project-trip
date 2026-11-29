// ─────────────────────────────────────────────────────────────
// server/communitySearch.js — 커뮤니티 조건 검색
//
//   parseListQuery(query)  GET /api/community 의 쿼리 문자열 → listPosts 인자
//   buildWhere(filters)    검색 조건 → Prisma where (모든 조건은 AND)
//
// DB 를 건드리지 않는 순수 함수라 따로 떼어 테스트한다(communitySearch.test.js).
//
// 쓰는 곳: communityStore.js(buildWhere) · routes/community.js(parseListQuery)
// ─────────────────────────────────────────────────────────────

// 검색어는 이 길이까지만 쓴다. 긴 문자열로 contains 검색을 여러 칼럼에 거는 비용을 막는다.
const MAX_QUERY_LENGTH = 40

// ?city=제주 &theme=sns &q=야경 &days=2 &budget=보통 &transport=도보 &photos=1 &sort=recent|likes|rating
// 쿼리 값은 배열(?city=a&city=b)일 수도 있어서 전부 String() 으로 한 번 감싼다.
export function parseListQuery(query = {}) {
  const {
    city = '', theme = '', q = '', days = '', budget = '', transport = '', photos = '',
    sort = 'recent', limit = '60',
  } = query
  const dayCount = Number.parseInt(days, 10)
  return {
    city: String(city).trim(),
    theme: String(theme).trim(),
    q: String(q).trim().slice(0, MAX_QUERY_LENGTH),
    days: Number.isFinite(dayCount) && dayCount > 0 ? dayCount : 0,
    budget: String(budget).trim(),
    transport: String(transport).trim(),
    photos: photos === '1' || photos === 'true',
    sort: String(sort),
    limit: Number(limit),
  }
}

// 예산·교통편은 따로 컬럼이 없고 payload(JSON 문자열) 안의 meta 에만 있다. payload 는
// 항상 JSON.stringify 로 저장돼 공백 없는 `"budget":"보통"` 꼴이므로 그 조각을 contains 로
// 찾는다 — 컬럼을 새로 만들지 않고도 서버에서 걸러서 total(개수)까지 정확히 맞출 수 있다.
// 값도 JSON.stringify 로 감싸서, 따옴표가 섞인 입력이 다른 키까지 잘못 맞히지 않게 한다.
export function buildWhere({ city, theme, q, days, budget, transport, photos }) {
  const and = []
  if (city) and.push({ city })
  if (theme) and.push({ journeyTheme: theme })
  if (q) {
    and.push({
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
        { body: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
      ],
    })
  }
  // 4일 이상은 한 칸("4일 이상")으로 묶어 고른다.
  if (days) and.push({ dayCount: days >= 4 ? { gte: 4 } : days })
  if (budget) and.push({ payload: { contains: `"budget":${JSON.stringify(budget)}` } })
  if (transport) and.push({ payload: { contains: `"transport":${JSON.stringify(transport)}` } })
  if (photos) and.push({ NOT: { images: '[]' } })
  return and.length ? { AND: and } : undefined
}
