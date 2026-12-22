// ─────────────────────────────────────────────────────────────
// lib/tripIntent.js — 문장으로 받은 여행 조건을 화면 흐름에 맞추기
//
// 서버(/api/trip-intent)는 { destination, startDate, nights, theme, budget, transport, mustVisit } 를
// 돌려주고, 모르는 칸은 null 이다. 여기서는 그 값을 가지고
//   · 확인 칩에 보여 줄 문구를 만들고      describeIntent
//   · 출발일·귀가일·기간 라벨을 정하고     planDates
//   · 아직 안 정해진 첫 단계로 보낸다      nextStepForIntent
// 화면 없이 계산만 하는 함수라 테스트로 고정해 둔다.
// ─────────────────────────────────────────────────────────────

import { journeyThemes } from '../data/travelOptions.js'
import { addDaysISO, durationLabelFromNights, formatShortDate } from './datetime.js'

// 조건 고르기 흐름은 테마 → 예산 → 날짜 → 출발지 순서다. 문장에서 이미 알아낸 단계는 건너뛰고,
// 처음으로 비어 있는 단계부터 보여 준다. 출발지는 문장으로 받지 않으므로 늘 마지막에 직접 고른다.
export function nextStepForIntent(intent) {
  if (!intent?.theme) return 'themes'
  if (!intent.budget) return 'budget'
  if (!intent.startDate) return 'dates'
  return 'origin'
}

// 날짜 화면에 미리 넣어 둘 값. 출발일을 모르면 오늘로 두되, 박 수를 알면 그만큼 귀가일을 늘려 둔다.
// 서버 날짜와 이 기기의 날짜가 하루 어긋나 지난 날이 오면 오늘로 당긴다.
export function planDates(intent, today) {
  const nights = Number.isInteger(intent?.nights) ? intent.nights : 0
  const start = intent?.startDate && intent.startDate >= today ? intent.startDate : today
  return { startDate: start, endDate: addDaysISO(start, nights), durationLabel: durationLabelFromNights(nights) }
}

// "이렇게 알아들었어요" 칩. 알아낸 것만 순서대로 보여 준다.
export function describeIntent(intent) {
  if (!intent) return []
  const chips = []
  if (intent.destination) chips.push({ key: 'destination', label: '여행지', value: intent.destination })
  if (intent.startDate) chips.push({ key: 'startDate', label: '출발', value: formatShortDate(intent.startDate) })
  if (Number.isInteger(intent.nights)) chips.push({ key: 'nights', label: '기간', value: durationLabelFromNights(intent.nights) })
  const theme = journeyThemes.find((item) => item.id === intent.theme)
  if (theme) chips.push({ key: 'theme', label: '테마', value: theme.label })
  if (intent.budget) chips.push({ key: 'budget', label: '예산', value: intent.budget })
  if (intent.transport) chips.push({ key: 'transport', label: '이동', value: intent.transport })
  if (intent.mustVisit?.length) chips.push({ key: 'mustVisit', label: '꼭 갈 곳', value: intent.mustVisit.join(', ') })
  return chips
}
