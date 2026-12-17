// ─────────────────────────────────────────────────────────────
// screens/community/ComposeView.jsx — 글쓰기: '내 여행'에 저장한 코스를 골라 공유
//
// 새로 코스를 짜는 게 아니라 "내 여행"에 이미 저장해 둔 코스 중 하나를 골라
// 소개 글과 별점을 붙여 올린다.
// ─────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from 'react'
import { sharePost, uploadPostImages } from '../../lib/communityApi.js'
import { compressImage, UPLOAD_BATCH_BYTES } from '../../lib/imageCompress.js'
import { listTrips } from '../../lib/tripsApi.js'
import { RoutePreview } from './RoutePreview.jsx'
import { StarPicker } from './Stars.jsx'

const MAX_PHOTOS = 5
// 고를 수 있는 원본 크기. 고른 뒤 브라우저에서 줄이므로 넉넉하게 받는다.
const MAX_SOURCE_BYTES = 30 * 1024 * 1024

export function ComposeView({ onClose, onDone, initialTripId }) {
  const [trips, setTrips] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [message, setMessage] = useState('')
  const [tripId, setTripId] = useState('')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [body, setBody] = useState('')
  const [rating, setRating] = useState(0)
  const [photos, setPhotos] = useState([]) // 아직 안 올린 사진 File 목록
  const [busy, setBusy] = useState(false)
  const [uploadingPhotos, setUploadingPhotos] = useState(false)
  const [preparingPhotos, setPreparingPhotos] = useState(false) // 고른 사진을 줄이는 중

  // photos 와 순서를 맞춘 미리보기 URL. photos 가 바뀔 때만 새로 만들고,
  // 다음번에 바뀌거나 화면을 나갈 때 이전 URL을 메모리에서 정리한다.
  const previews = useMemo(() => photos.map((file) => URL.createObjectURL(file)), [photos])
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews])

  // 고르자마자 브라우저에서 줄여 둔다. 미리보기도 줄인 사진으로 보여 주고,
  // 올릴 때는 이미 작아져 있어서 배포 환경의 요청 크기 한도에 걸리지 않는다.
  const handlePhotoSelect = async (event) => {
    const picked = Array.from(event.target.files || [])
    event.target.value = '' // 같은 파일을 다시 골라도 onChange 가 또 일어나게
    if (picked.length === 0) return
    const room = MAX_PHOTOS - photos.length
    if (room <= 0) {
      setMessage(`사진은 최대 ${MAX_PHOTOS}장까지 올릴 수 있어요.`)
      return
    }
    const sources = picked.filter((file) => file.size <= MAX_SOURCE_BYTES).slice(0, room)
    setPreparingPhotos(true)
    const compressed = await Promise.all(sources.map((file) => compressImage(file)))
    setPreparingPhotos(false)
    const ready = compressed.filter((file) => file.size <= UPLOAD_BATCH_BYTES)
    if (ready.length < picked.length) {
      setMessage(
        picked.length > room
          ? `사진은 최대 ${MAX_PHOTOS}장까지라 일부만 담았어요.`
          : '너무 크거나 열 수 없는 사진은 제외했어요.',
      )
    }
    setPhotos((prev) => [...prev, ...ready].slice(0, MAX_PHOTOS))
  }

  const removePhoto = (index) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index))
  }

  // 목록·상세에서는 항상 첫 번째 사진을 대표 사진으로 쓰므로, 대표로 지정한다는 건
  // 곧 그 사진을 맨 앞으로 옮긴다는 뜻이다.
  const makeCover = (index) => {
    setPhotos((prev) => {
      if (index <= 0) return prev
      const next = prev.slice()
      const [file] = next.splice(index, 1)
      next.unshift(file)
      return next
    })
  }

  useEffect(() => {
    let alive = true
    listTrips()
      .then((rows) => {
        if (!alive) return
        setTrips(rows)
        setStatus('ready')
        // '내 여행'에서 특정 코스를 골라 넘어온 경우 그 코스를, 아니면 첫 번째 코스를 기본 선택한다.
        const picked = (initialTripId && rows.find((row) => row.id === initialTripId)) || rows[0]
        if (picked) {
          setTripId(picked.id)
          setTitle(picked.title || picked.city + ' 여행 코스')
        }
      })
      .catch((error) => {
        if (!alive) return
        setMessage(error.message)
        setStatus('error')
      })
    return () => {
      alive = false
    }
  }, [initialTripId])

  const picked = trips.find((t) => t.id === tripId) || null

  const submit = async (event) => {
    event.preventDefault()
    if (!picked) {
      setMessage('공유할 코스를 골라 주세요.')
      return
    }
    if (!title.trim()) {
      setMessage('제목을 입력해 주세요.')
      return
    }
    if (!rating) {
      setMessage('별점을 먼저 매겨 주세요.')
      return
    }
    setBusy(true)
    try {
      let images = []
      if (photos.length > 0) {
        setUploadingPhotos(true)
        images = await uploadPostImages(photos)
        setUploadingPhotos(false)
      }
      const post = await sharePost({
        title: title.trim(),
        city: picked.city,
        dayCount: picked.dayCount,
        summary: summary.trim(),
        body: body.trim(),
        rating,
        payload: picked.payload,
        images,
      })
      onDone(post)
    } catch (error) {
      setMessage(error.message)
      setBusy(false)
      setUploadingPhotos(false)
    }
  }

  return (
    <div className="tw-mx-auto tw-max-w-[720px] tw-px-5 tw-py-6">
      <button
        type="button"
        onClick={onClose}
        className="tw-mb-4 tw-inline-flex tw-items-center tw-gap-1 tw-text-[13px] tw-font-semibold tw-text-cink-muted hover:tw-text-cink"
      >
        ← 목록으로
      </button>
      <h1 className="tw-mb-1 tw-text-[20px] tw-font-bold tw-text-cink">코스 공유하기</h1>
      <p className="tw-mb-5 tw-text-[13px] tw-text-cink-muted">
        &lsquo;내 여행&rsquo;에 저장한 코스를 골라 다른 여행자에게 공유해요.
      </p>

      {status === 'loading' && <p className="tw-py-16 tw-text-center tw-text-sm tw-text-cink-faint">불러오는 중…</p>}
      {status === 'error' && <p className="tw-py-16 tw-text-center tw-text-sm tw-text-cink-muted">{message}</p>}

      {status === 'ready' && trips.length === 0 && (
        <div className="tw-rounded-2xl tw-border tw-border-dashed tw-border-cline tw-py-14 tw-text-center">
          <p className="tw-text-sm tw-text-cink-muted">아직 저장한 코스가 없어요.</p>
          <p className="tw-mt-1 tw-text-[13px] tw-text-cink-faint">
            코스를 만든 뒤 &lsquo;현재 여행 코스 저장&rsquo; 으로 &lsquo;내 여행&rsquo;에 담으면 여기서 공유할 수 있어요.
          </p>
        </div>
      )}

      {status === 'ready' && trips.length > 0 && (
        <form onSubmit={submit} className="tw-space-y-5">
          <div>
            <p className="tw-mb-2 tw-text-[13px] tw-font-bold tw-text-cink">공유할 코스</p>
            <div className="tw-space-y-2">
              {trips.map((t) => (
                <label
                  key={t.id}
                  className={`tw-flex tw-cursor-pointer tw-items-center tw-gap-3 tw-rounded-2xl tw-border tw-p-3 tw-transition-colors ${
                    t.id === tripId
                      ? 'tw-border-caccent-edge tw-bg-caccent-soft'
                      : 'tw-border-cline tw-bg-surface hover:tw-border-caccent/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="trip"
                    value={t.id}
                    checked={t.id === tripId}
                    onChange={() => setTripId(t.id)}
                    className="tw-accent-caccent-ink"
                  />
                  <span className="tw-min-w-0 tw-flex-1">
                    <span className="tw-block tw-truncate tw-text-[14px] tw-font-semibold tw-text-cink">{t.title}</span>
                    <span className="tw-text-[12px] tw-text-cink-faint">
                      {t.city} · {t.dayCount}일 코스
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {picked && (
            <div className="tw-rounded-2xl tw-border tw-border-cline tw-bg-surface tw-p-4">
              <p className="tw-mb-2 tw-text-[13px] tw-font-bold tw-text-cink">이 코스의 동선</p>
              <RoutePreview payload={picked.payload} />
            </div>
          )}

          <label className="tw-block">
            <span className="tw-mb-1.5 tw-block tw-text-[13px] tw-font-bold tw-text-cink">제목</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="예: 제주 감성 사진 코스 2박 3일"
              className="tw-w-full tw-rounded-2xl tw-border tw-border-cline tw-bg-cbg tw-px-3 tw-py-2.5 tw-text-[14px] tw-text-cink placeholder:tw-text-cink-faint focus:tw-border-caccent-ink focus:tw-outline-none"
            />
          </label>

          <label className="tw-block">
            <span className="tw-mb-1.5 tw-block tw-text-[13px] tw-font-bold tw-text-cink">
              한 줄 소개 <span className="tw-font-normal tw-text-cink-faint">(선택)</span>
            </span>
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={120}
              placeholder="예: 뚜벅이 기준 · 사진 스팟 위주"
              className="tw-w-full tw-rounded-2xl tw-border tw-border-cline tw-bg-cbg tw-px-3 tw-py-2.5 tw-text-[14px] tw-text-cink placeholder:tw-text-cink-faint focus:tw-border-caccent-ink focus:tw-outline-none"
            />
          </label>

          <label className="tw-block">
            <span className="tw-mb-1.5 tw-block tw-text-[13px] tw-font-bold tw-text-cink">
              후기 <span className="tw-font-normal tw-text-cink-faint">(선택)</span>
            </span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="이 동선의 좋았던 점, 팁, 주의할 점을 적어 주세요."
              className="tw-w-full tw-rounded-2xl tw-border tw-border-cline tw-bg-cbg tw-p-3 tw-text-[13.5px] tw-leading-relaxed tw-text-cink placeholder:tw-text-cink-faint focus:tw-border-caccent-ink focus:tw-outline-none"
            />
          </label>

          <div>
            <span className="tw-mb-1.5 tw-block tw-text-[13px] tw-font-bold tw-text-cink">
              사진 <span className="tw-font-normal tw-text-cink-faint">(선택, 최대 {MAX_PHOTOS}장)</span>
            </span>
            {photos.length > 1 && (
              <p className="tw-mb-2 tw-text-[11.5px] tw-text-cink-faint">대표 사진은 목록·상세 화면 썸네일로 쓰여요.</p>
            )}
            <div className="tw-flex tw-flex-wrap tw-gap-2.5">
              {photos.map((file, index) => (
                <div key={`${file.name}-${index}`} className="tw-relative tw-h-20 tw-w-20 tw-shrink-0 tw-overflow-hidden tw-rounded-xl tw-border tw-border-cline">
                  <img src={previews[index]} alt={`첨부 사진 ${index + 1}`} className="tw-h-full tw-w-full tw-object-cover" />
                  {index === 0 ? (
                    <span className="tw-absolute tw-bottom-1 tw-left-1 tw-rounded tw-bg-caccent tw-px-1.5 tw-py-0.5 tw-text-[10px] tw-font-semibold tw-text-cink">
                      대표
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => makeCover(index)}
                      className="tw-absolute tw-bottom-1 tw-left-1 tw-rounded tw-bg-black/60 tw-px-1.5 tw-py-0.5 tw-text-[10px] tw-font-semibold tw-text-white hover:tw-bg-black/75"
                    >
                      대표로
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removePhoto(index)}
                    aria-label="사진 빼기"
                    className="tw-absolute tw-right-1 tw-top-1 tw-grid tw-h-5 tw-w-5 tw-place-items-center tw-rounded-full tw-bg-black/60 tw-text-[11px] tw-text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label
                  aria-busy={preparingPhotos}
                  className="tw-flex tw-h-20 tw-w-20 tw-shrink-0 tw-cursor-pointer tw-flex-col tw-items-center tw-justify-center tw-gap-1 tw-rounded-xl tw-border tw-border-dashed tw-border-cline tw-text-cink-faint hover:tw-border-caccent/50 hover:tw-text-caccent-ink"
                >
                  {preparingPhotos ? (
                    <span className="tw-text-[11px]">사진 준비 중…</span>
                  ) : (
                    <>
                      <span className="tw-text-[20px] tw-leading-none">+</span>
                      <span className="tw-text-[11px]">사진 추가</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={preparingPhotos}
                    onChange={handlePhotoSelect}
                    className="tw-hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="tw-flex tw-items-center tw-gap-3">
            <span className="tw-text-[13px] tw-font-bold tw-text-cink">
              내 별점 <b className="tw-font-normal tw-text-cink-faint">(필수)</b>
            </span>
            <StarPicker value={rating} onChange={setRating} />
            <span className="tw-text-[13px] tw-font-semibold tw-tabular-nums tw-text-cink">
              {rating ? `${rating}.0` : '선택 안 함'}
            </span>
          </div>
          <p className="tw-text-[11.5px] tw-text-cink-faint">
            이 별점은 다른 여행자의 후기와 함께 평균 별점에 반영돼요.
          </p>

          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-pt-1">
            <button
              type="submit"
              disabled={busy || preparingPhotos}
              className="tw-rounded-full tw-border tw-border-caccent-edge tw-bg-caccent tw-px-5 tw-py-2.5 tw-text-[13px] tw-font-semibold tw-text-cink disabled:tw-opacity-50 tw-shadow-cpaper hover:tw-shadow-cpaper-raised"
            >
              {uploadingPhotos ? '사진 올리는 중…' : busy ? '공유 중…' : '공유하기'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="tw-rounded-full tw-border tw-border-cline tw-px-5 tw-py-2.5 tw-text-[13px] tw-font-medium tw-text-cink-muted hover:tw-text-cink"
            >
              취소
            </button>
            {/* 늘 그려 두고 내용만 바꿔야 화면 낭독기가 새 안내를 읽어 준다 */}
            <span role="status" aria-live="polite" className="tw-text-[12px] tw-text-[#C0522E]">
              {message}
            </span>
          </div>
        </form>
      )}
    </div>
  )
}
