// ─────────────────────────────────────────────────────────────
// lib/communityApi.js — 커뮤니티(코스 공유·후기·추천)
//
// 목록·상세는 비로그인도 볼 수 있지만 "내가 이미 추천했는지"는 로그인해야
// 알 수 있다. 그래서 모든 요청을 authedRequest 로 보낸다 — 토큰이 있으면
// 서버가 내 추천 여부까지 채워 주고, 없으면 공개 정보만 내려온다.
//
// 쓰는 곳: CommunityScreen
// ─────────────────────────────────────────────────────────────

// 커뮤니티 — 공유된 코스 / 후기 / 추천 API.
// 읽기(list·get)는 비로그인도 되지만, "내가 추천했는지" 같은 건 액세스 토큰이 있어야 채워지므로
// 모든 요청에 Supabase 액세스 토큰을 함께 보낸다(로그인 안 했으면 토큰 없이 그냥 보낸다).
import { authedRequest as request } from './apiClient.js'
import { packIntoBatches } from './imageCompress.js'

// 목록. sort: 'recent' | 'likes' | 'rating'. 나머지 조건은 비어 있으면(빈 문자열·0·false) 전체.
// limit 은 "더보기"를 누를 때마다 커지는 값 — total 이 posts.length 보다 크면 더 있다는 뜻.
export async function listCommunityPosts({
  city = '', theme = '', q = '', days = 0, budget = '', transport = '', photos = false,
  sort = 'recent', limit = 60,
} = {}) {
  const params = new URLSearchParams()
  if (city) params.set('city', city)
  if (theme) params.set('theme', theme)
  if (q) params.set('q', q)
  if (days) params.set('days', String(days))
  if (budget) params.set('budget', budget)
  if (transport) params.set('transport', transport)
  if (photos) params.set('photos', '1')
  if (sort) params.set('sort', sort)
  params.set('limit', String(limit))
  const data = await request(`/api/community?${params.toString()}`)
  return { posts: data.posts || [], total: data.total ?? (data.posts || []).length }
}

export async function getCommunityPost(id) {
  const data = await request(`/api/community/${id}`)
  return data.post
}

// 지금 보고 있는 코스를 공유한다. payload 는 "내 여행" 저장과 같은 모양.
// images 는 uploadPostImages 로 먼저 올려 받은 공개 URL 배열(선택).
export async function sharePost({ title, city, dayCount, summary, body, rating, payload, images }) {
  const data = await request('/api/community', {
    method: 'POST',
    body: JSON.stringify({ title, city, dayCount, summary, body, rating, payload, images }),
  })
  return data.post
}

// 글쓰기 화면에서 고른 사진 파일들을 올리고 공개 URL 배열을 받는다.
// 배포 환경의 요청 크기 한도를 넘지 않게 여러 번에 나눠 보내고, 순서는 그대로 지킨다.
export async function uploadPostImages(files) {
  const urls = []
  for (const batch of packIntoBatches(files.map((file) => file.size))) {
    const formData = new FormData()
    batch.forEach((index) => formData.append('photos', files[index]))
    const data = await request('/api/community/upload', { method: 'POST', body: formData })
    urls.push(...(data.urls || []))
  }
  return urls
}

export async function deletePost(id) {
  await request(`/api/community/${id}`, { method: 'DELETE' })
}

// 후기 남기기 (한 사람당 하나, 다시 보내면 갱신).
export async function writeReview(postId, { rating, body }) {
  const data = await request(`/api/community/${postId}/reviews`, {
    method: 'POST',
    body: JSON.stringify({ rating, body }),
  })
  return data.review
}

export async function deleteMyReview(postId) {
  await request(`/api/community/${postId}/reviews`, { method: 'DELETE' })
}

// 추천 토글 → { liked, likeCount }
export async function toggleLike(postId) {
  return request(`/api/community/${postId}/like`, { method: 'POST' })
}
