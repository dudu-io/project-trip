// ─────────────────────────────────────────────────────────────
// lib/imageCompress.js — 커뮤니티 사진을 올리기 전에 브라우저에서 줄이기
//
// 배포 환경(Vercel)은 요청 하나에 4.5MB까지만 받는다. 휴대폰 원본 사진은
// 한 장에 3~8MB라서 그대로 보내면 한두 장만 골라도 업로드가 실패한다.
// 그래서 ① 고를 때 긴 쪽을 1600px로 줄여 다시 저장하고(보통 300~600KB),
// ② 보낼 때도 한 요청이 UPLOAD_BATCH_BYTES를 넘지 않게 나눠 보낸다.
// ─────────────────────────────────────────────────────────────

export const MAX_EDGE = 1600
const QUALITY = 0.82
// Vercel 한도(4.5MB)에서 multipart 헤더 몫을 넉넉히 뺀 값
export const UPLOAD_BATCH_BYTES = 4 * 1024 * 1024

// 가로·세로 비율을 지키면서 긴 쪽이 maxEdge 이하가 되는 크기. 이미 작으면 그대로.
export function fitWithin(width, height, maxEdge = MAX_EDGE) {
  const longest = Math.max(width, height)
  if (!longest || longest <= maxEdge) return { width, height }
  const scale = maxEdge / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

// 파일 크기 목록을 순서대로 묶어, 한 묶음의 합이 limit을 넘지 않게 나눈다.
// 돌려주는 값은 원래 순서의 인덱스 묶음. limit보다 큰 파일 하나는 혼자 한 묶음이 된다.
export function packIntoBatches(sizes, limit = UPLOAD_BATCH_BYTES) {
  const batches = []
  let current = []
  let total = 0
  sizes.forEach((size, index) => {
    if (current.length > 0 && total + size > limit) {
      batches.push(current)
      current = []
      total = 0
    }
    current.push(index)
    total += size
  })
  if (current.length > 0) batches.push(current)
  return batches
}

function canvasToBlob(canvas, type) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY))
}

function renamed(name, ext) {
  const base = (name || 'photo').replace(/\.[^.]+$/, '')
  return `${base}.${ext}`
}

// 사진 한 장을 줄인다. 줄일 수 없는 경우(움직이는 gif, 브라우저가 못 여는 형식)나
// 줄인 결과가 오히려 더 크면 원본을 그대로 돌려준다.
export async function compressImage(file) {
  if (file.type === 'image/gif') return file // 다시 그리면 움직임이 사라진다
  let bitmap
  try {
    // 기본값으로 EXIF 회전을 반영해 그린다 → 세로 사진이 눕지 않는다
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  // 투명 png 를 jpeg 로 바꿀 때 배경이 검게 나오지 않도록 흰 바탕을 깐다
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()

  // webp 를 못 만드는 브라우저는 png 를 돌려주므로 그때는 jpeg 로 다시 만든다
  let blob = await canvasToBlob(canvas, 'image/webp')
  let ext = 'webp'
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg')
    ext = 'jpg'
  }
  if (!blob || blob.size >= file.size) return file
  return new File([blob], renamed(file.name, ext), { type: blob.type, lastModified: Date.now() })
}
