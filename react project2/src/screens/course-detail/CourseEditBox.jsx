// ─────────────────────────────────────────────────────────────
// screens/course-detail/CourseEditBox.jsx — "말로 고치기" 입력칸 (타임라인 맨 위)
//
// "점심을 해산물로 바꿔 줘"처럼 적으면 무엇이 어떻게 바뀌는지 먼저 보여 주고,
// 사용자가 눌러야 코스가 바뀐다. 바꾼 뒤에도 한 번에 되돌릴 수 있다.
// 상태와 흐름은 hooks/useCourseEdit.js 가 들고 있고 여기서는 그리기만 한다.
// ─────────────────────────────────────────────────────────────

import { useRef, useState } from 'react'
import { MAX_EDIT_TEXT, describeChange } from '../../lib/courseEdit.js'

const EXAMPLES = ['너무 빡빡해, 하나 빼 줘', '비 온대, 실내로 바꿔 줘', '점심을 다른 곳으로 바꿔 줘']

const FOCUS = 'focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-caccent-ink'
const PRESS = 'tw-transition-transform tw-duration-150 active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100'
const PRIMARY = `tw-min-h-[44px] tw-shrink-0 tw-rounded-lg tw-border tw-border-caccent-edge tw-bg-caccent tw-px-4 tw-text-[14px] tw-font-semibold tw-text-cink tw-shadow-cpaper disabled:tw-opacity-50 ${FOCUS} ${PRESS}`
const PLAIN = `tw-min-h-[44px] tw-rounded-lg tw-border tw-border-cline tw-bg-surface tw-px-4 tw-text-[14px] tw-font-semibold tw-text-cink-muted hover:tw-text-cink ${FOCUS} ${PRESS}`

function ChangeRow({ change }) {
  const { label, dayLabel, before, after, note } = describeChange(change)
  return (
    <li className="tw-border-t tw-border-cline tw-py-2.5 first:tw-border-t-0">
      <p className="tw-text-[12px] tw-font-semibold tw-text-caccent-ink">{dayLabel} · {label}</p>
      <p className="tw-mt-0.5 tw-break-words tw-text-[14px] tw-leading-snug">
        {before && (
          <span className={change.type === 'move' ? 'tw-text-cink' : 'tw-text-cink-muted tw-line-through'}>{before}</span>
        )}
        {before && after && <span className="tw-mx-1.5 tw-text-cink-muted"><span aria-hidden="true">→</span><span className="tw-sr-only">에서</span></span>}
        {after && <strong className="tw-font-semibold tw-text-cink">{after}</strong>}
      </p>
      {note && <p className="tw-mt-1 tw-text-[12px] tw-text-cink-muted">{note}</p>}
    </li>
  )
}

export function CourseEditBox({ edit }) {
  const [text, setText] = useState('')
  const inputRef = useRef(null)
  const { status, changes = [], skipped = [], message, submit, reset, apply, undo } = edit
  const loading = status === 'loading'

  const applyAndClear = () => {
    apply()
    setText('')
    inputRef.current?.focus()
  }

  return (
    <section aria-label="말로 코스 고치기" className="tw-mb-3 tw-rounded-cxl tw-border tw-border-cline tw-bg-surface tw-p-4 tw-shadow-ccard">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!loading) submit(text)
        }}
      >
        <label htmlFor="course-edit-text" className="tw-mb-2 tw-block tw-font-chand tw-text-[18px] tw-text-cink">
          어떻게 바꿀까요?
        </label>
        <div className="tw-flex tw-gap-2">
          <input
            ref={inputRef}
            id="course-edit-text"
            name="course-edit"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              if (status !== 'idle') reset()
            }}
            maxLength={MAX_EDIT_TEXT}
            placeholder="예: 점심을 해산물로 바꿔 줘"
            autoComplete="off"
            enterKeyHint="send"
            className={`tw-min-h-[44px] tw-min-w-0 tw-flex-1 tw-rounded-lg tw-border tw-border-cline tw-bg-cbg tw-px-3 tw-text-[16px] tw-text-cink placeholder:tw-text-cink-muted ${FOCUS}`}
          />
          <button type="submit" disabled={loading || !text.trim()} className={PRIMARY}>
            {loading ? '찾는 중…' : '고치기'}
          </button>
        </div>
      </form>

      {status === 'idle' && !text && (
        <div className="tw-mt-2.5 tw-flex tw-flex-wrap tw-gap-1.5">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setText(example)
                inputRef.current?.focus()
              }}
              className={`tw-min-h-[36px] tw-rounded-full tw-border tw-border-cline tw-bg-surface tw-px-3 tw-text-[13px] tw-text-cink-muted hover:tw-text-cink ${FOCUS} ${PRESS}`}
            >
              {example}
            </button>
          ))}
        </div>
      )}

      <div role="status" aria-live="polite">
        {loading && <p className="tw-mt-3 tw-text-[13px] tw-text-cink-muted">코스를 살펴보고 있어요…</p>}
        {status === 'error' && <p className="tw-mt-3 tw-text-[13px] tw-text-[#a3412f]">{message}</p>}
        {status === 'outdated' && (
          <p className="tw-mt-3 tw-text-[13px] tw-text-cink-muted">그 사이 코스가 바뀌었어요. 고치기를 다시 눌러 주세요.</p>
        )}
        {status === 'empty' && skipped.length === 0 && (
          <p className="tw-mt-3 tw-text-[13px] tw-leading-relaxed tw-text-cink-muted">
            바꿀 곳을 찾지 못했어요. 장소 빼기·바꾸기·추가·옮기기를 할 수 있어요. 장소 이름이나 시간대를 함께 적어 주세요.
          </p>
        )}
        {status === 'preview' && (
          <div className="tw-mt-3">
            <h3 className="tw-m-0 tw-text-[14px] tw-font-semibold tw-text-cink">이렇게 바꿀까요?</h3>
            <ul className="tw-m-0 tw-mt-1 tw-list-none tw-p-0">
              {changes.map((change) => (
                <ChangeRow key={`${change.type}-${change.from || change.to}`} change={change} />
              ))}
            </ul>
          </div>
        )}
        {(status === 'preview' || status === 'empty') && skipped.length > 0 && (
          <ul className="tw-m-0 tw-mt-2 tw-list-none tw-space-y-1 tw-p-0 tw-text-[13px] tw-leading-relaxed tw-text-cink-muted">
            {[...new Set(skipped)].map((line) => <li key={line}>{line}</li>)}
          </ul>
        )}
        {status === 'applied' && <p className="tw-mt-3 tw-text-[14px] tw-text-cink">코스를 바꿨어요.</p>}
      </div>

      {status === 'preview' && (
        <div className="tw-mt-3 tw-flex tw-flex-wrap tw-gap-2">
          <button type="button" onClick={applyAndClear} className={PRIMARY}>이대로 바꾸기</button>
          <button type="button" onClick={reset} className={PLAIN}>그만두기</button>
        </div>
      )}
      {status === 'applied' && (
        <button type="button" onClick={undo} className={`tw-mt-2 ${PLAIN}`}>되돌리기</button>
      )}
    </section>
  )
}
