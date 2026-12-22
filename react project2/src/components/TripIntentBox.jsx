// ─────────────────────────────────────────────────────────────
// components/TripIntentBox.jsx — "한 문장으로 말해 보세요" 입력칸 (홈 화면)
//
// 버튼을 여러 번 누르는 대신 "다음 주 토요일 부모님이랑 경주 1박 2일, 한정식은 꼭" 처럼
// 한 문장으로 적으면 AI(Gemini)가 조건을 알아듣고, 아직 안 정한 단계부터 이어 가게 한다.
//
// 알아들은 내용은 바로 적용하지 않고 칩으로 먼저 보여 준다. 잘못 알아들었으면
// "다시 쓰기"로 고치면 되고, 실패해도 위쪽 목적지 칸으로 평소처럼 고를 수 있다.
//
// 쓰는 곳: TravelSketchHome.jsx
// ─────────────────────────────────────────────────────────────

import { useRef, useState } from 'react'
import { useTripIntent } from '../hooks/useTripIntent.js'
import { describeIntent } from '../lib/tripIntent.js'

const MAX_LENGTH = 200

export default function TripIntentBox({ onApply }) {
  const [text, setText] = useState('')
  const inputRef = useRef(null)
  const { status, intent, message, submit, reset } = useTripIntent()
  const loading = status === 'loading'

  const chips = describeIntent(intent)
  const candidates = intent?.destinationCandidates || []

  const rewrite = () => {
    reset()
    inputRef.current?.focus()
  }

  return (
    <div className="intent-box">
      <form
        className="intent-form"
        onSubmit={(event) => {
          event.preventDefault()
          submit(text)
        }}
      >
        <label className="intent-label" htmlFor="trip-intent-text">
          또는 한 문장으로 말해 보세요
        </label>
        <div className="intent-row">
          <input
            ref={inputRef}
            id="trip-intent-text"
            className="intent-input"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              if (status === 'error') reset()
            }}
            maxLength={MAX_LENGTH}
            placeholder="예: 다음 주 토요일 부모님이랑 경주 1박 2일, 한정식은 꼭"
            autoComplete="off"
            enterKeyHint="send"
          />
          <button type="submit" className="intent-submit" disabled={loading || !text.trim()}>
            {loading ? '읽는 중…' : '조건 채우기'}
          </button>
        </div>
      </form>

      <div className="intent-status" role="status" aria-live="polite">
        {loading && <p className="intent-note">문장을 읽고 있어요…</p>}
        {status === 'error' && <p className="intent-note is-error">{message}</p>}

        {status === 'done' && (
          <section className="intent-result" aria-label="알아들은 여행 조건">
            {chips.length > 0 ? (
              <>
                <h2 className="intent-result-title">이렇게 알아들었어요</h2>
                <ul className="intent-chips">
                  {chips.map((chip) => (
                    <li key={chip.key} className="intent-chip">
                      <span>{chip.label}</span>
                      {chip.value}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <h2 className="intent-result-title">여행 조건을 찾지 못했어요</h2>
            )}

            {intent.destination ? (
              <>
                <p className="intent-note">비어 있는 조건은 다음 화면에서 이어서 골라요.</p>
                <div className="intent-actions">
                  <button type="button" className="intent-go" onClick={() => onApply(intent)}>
                    이대로 이어 가기 <span aria-hidden="true">→</span>
                  </button>
                  <button type="button" className="intent-retry" onClick={rewrite}>
                    다시 쓰기
                  </button>
                </div>
              </>
            ) : candidates.length > 0 ? (
              <>
                <p className="intent-note">어디로 갈지 골라 주세요.</p>
                <div className="intent-actions">
                  {candidates.map((name) => (
                    <button
                      key={name}
                      type="button"
                      className="intent-candidate"
                      onClick={() => onApply({ ...intent, destination: name })}
                    >
                      {name}
                    </button>
                  ))}
                  <button type="button" className="intent-retry" onClick={rewrite}>
                    다시 쓰기
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="intent-note">여행지 이름을 넣어 다시 적어 주세요. (예: 강릉, 여수)</p>
                <div className="intent-actions">
                  <button type="button" className="intent-retry" onClick={rewrite}>
                    다시 쓰기
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
