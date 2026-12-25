// ─────────────────────────────────────────────────────────────
// screens/course-detail/TripSyncNotice.jsx — 자동 저장이 멈췄을 때의 안내
//
// 평소 상태(저장 중·저장됨)는 저장 버튼 글자로 충분해서, 사용자가 무언가를
// 골라야 하거나 알아야 할 때만 나온다.
// ─────────────────────────────────────────────────────────────

import { useState } from 'react'

const MESSAGES = {
  conflict: '다른 기기에서 이 여행을 먼저 고쳤어요. 어느 쪽을 남길까요?',
  gone: '이 여행은 ‘내 여행’에서 지워졌어요. 저장 버튼을 누르면 지금 코스를 새 여행으로 저장해요.',
  failed: '고친 내용을 아직 저장하지 못했어요. 인터넷 연결을 확인한 뒤 저장 버튼을 눌러 주세요.',
}

export default function TripSyncNotice({ state, onLoadLatest, onOverwrite }) {
  const [loading, setLoading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

  const loadLatest = async () => {
    setLoading(true)
    setLoadFailed(false)
    const ok = await onLoadLatest()
    setLoading(false)
    setLoadFailed(!ok)
  }

  return (
    // 나중에 나타난 안내도 화면 낭독기가 읽도록 감싸는 자리는 항상 그려 둔다.
    <div role="status">
      {MESSAGES[state] && (
        <div className="trip-sync-notice">
          <p>
            {MESSAGES[state]}
            {state === 'conflict' && loadFailed && ' 최신 내용을 불러오지 못했어요. 다시 눌러 주세요.'}
          </p>
          {state === 'conflict' && (
            <div className="trip-sync-actions">
              <button type="button" className="is-primary" onClick={loadLatest} disabled={loading}>
                {loading ? '불러오는 중…' : '다른 기기 내용 불러오기'}
              </button>
              <button type="button" onClick={onOverwrite} disabled={loading}>지금 화면으로 덮어쓰기</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
