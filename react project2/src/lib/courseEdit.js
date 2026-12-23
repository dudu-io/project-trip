// ─────────────────────────────────────────────────────────────
// lib/courseEdit.js — 말로 코스 고치기: 서버에 보낼 정보 만들기 + 받은 편집을 안전하게 적용하기
//
// "점심을 해산물로 바꿔 줘" 라고 하면 LLM(server/courseEdit.js)은
//   · 무엇을 할지      빼기 / 바꾸기 / 추가 / 옮기기
//   · 어울리는 후보    우리가 보낸 실제 장소 목록 중 최대 5곳
// 까지만 고른다. 마지막 결정은 여기서 코드가 한다. 후보마다 실제로 하루 시간표에 넣어 보고
//   1) 그날 쉬는 곳  2) 도착할 때 닫혀 있는 곳  3) 시간대에 안 맞는 곳(점심에 공원 등)
//   4) 걸어갈 수 없는 곳(도보 여행)  5) 뒤 일정을 마감 뒤로 밀어내는 곳
// 을 뺀 다음, 이동시간이 가장 짧은 곳을 쓴다. LLM 은 거리와 시각 계산을 잘 못하기 때문이다.
//
// 화면 없이 계산만 하는 함수라 테스트로 고정해 둔다.
// ─────────────────────────────────────────────────────────────

import { SLOT_LABELS } from '../data/travelOptions.js'
import { slotRule } from './course.js'
import { arrangeDay } from './dayPlan.js'
import { isClosedOnDate } from './openingHours.js'
import { placeKindOf } from './placeKind.js'
import { arrivesAfterClose, formatClock, isOpenAround } from './schedule.js'
import { formatDurationMin, isWithinWalkLimit } from './travelTime.js'

export const MAX_EDIT_TEXT = 200
export const MAX_EDIT_CANDIDATES = 160
const LONG_LEG_MIN = 40 // 앞뒤 장소와 이보다 오래 걸리면 미리보기에 알린다

const KIND_LABELS = {
  cafe: '카페', bar: '술집', restaurant: '음식점', museum: '박물관·전시(실내)', viewpoint: '전망대(야외)',
  market: '시장', themepark: '테마파크', spa: '온천·스파(실내)', nature: '자연(야외)', history: '유적(야외)', sight: '볼거리',
}

// 장소가 어떤 곳인지 한 줄로. 카카오 분류("음식점 > 한식 > 해물,생선")는 뜻이 있어 붙이고,
// TourAPI 분류("A02050200")는 코드라 LLM 이 읽을 수 없어 뺀다.
function infoOf(place) {
  const category = String(place.category || '')
  const readable = category.includes('>') ? category.split('>').slice(1).map((part) => part.trim()).join(' ') : ''
  return [KIND_LABELS[placeKindOf(place)], readable].filter(Boolean).join(', ')
}

// 후보 고르기. 풀은 수백 곳이라 다 보내지 않는다. 문장에 이름이 나온 곳을 맨 앞에 두고,
// 나머지는 종류별로 번갈아 담아 박물관처럼 수가 적은 종류도 빠지지 않게 한다.
export function pickEditCandidates(pool, usedNames, text, limit = MAX_EDIT_CANDIDATES) {
  const seen = new Set(usedNames)
  const named = []
  const byKind = new Map()
  for (const place of pool) {
    if (seen.has(place.name)) continue
    seen.add(place.name)
    if (text.includes(place.name)) {
      named.push(place)
      continue
    }
    const kind = placeKindOf(place)
    if (!byKind.has(kind)) byKind.set(kind, [])
    byKind.get(kind).push(place)
  }
  const mixed = []
  const groups = [...byKind.values()]
  for (let i = 0; groups.some((group) => i < group.length); i += 1) {
    for (const group of groups) if (i < group.length) mixed.push(group[i])
  }
  return [...named, ...mixed].slice(0, limit)
}

export function buildEditRequest({ text, days, activeDay, pool }) {
  const usedNames = days.flatMap((day) => day.map((place) => place.name))
  return {
    text,
    activeDay,
    days: days.map((day) =>
      day.map((place) => ({
        name: place.name,
        slot: place.assignedSlot,
        info: infoOf(place),
        time: `${formatClock(place.arriveMin)}~${formatClock(place.departMin)}`,
        mustVisit: Boolean(place.mustVisit),
      })),
    ),
    candidates: pickEditCandidates(pool, usedNames, text).map((place) => ({ name: place.name, info: infoOf(place) })),
  }
}

// 편집 상태(currentTimelineDays)에 저장하는 최소한의 모양. 나머지 정보는 풀에서 다시 채워진다.
const slim = ({ name, location, assignedSlot, manual, mustVisit }) => ({ name, location, assignedSlot, manual, mustVisit })

// 시간대 순서에 맞는 자리에 끼워 넣는다. (순서를 직접 정한 날은 자동 정렬을 안 하므로 자리가 중요하다)
function insertBySlot(day, place) {
  const slot = SLOT_LABELS.indexOf(place.assignedSlot)
  const at = day.findIndex((item) => SLOT_LABELS.indexOf(item.assignedSlot) > slot)
  return at === -1 ? [...day, place] : [...day.slice(0, at), place, ...day.slice(at)]
}

const travelTotal = (day) => day.reduce((sum, place) => sum + (place.travelToNextMin || 0), 0)
const closedNames = (day) => new Set(day.filter(arrivesAfterClose).map((place) => place.name))

// edits: 서버가 걸러 준 [{ type, target, day, slot, options }]. target·options 는 장소 이름, day 는 0부터.
// -> { days, changes, skipped }
//    days     바뀐 뒤의 currentTimelineDays
//    changes  미리보기에 보여 줄 [{ type, day, from, to, fromDay, slot, note }]
//    skipped  하지 못한 일과 이유 (문장 목록)
export function applyCourseEdits(edits, { days, dayDates, placeByName, anchors, manualOrderDays, dayStartMin, transport }) {
  const arrange = (list, d) =>
    arrangeDay(list, { placeByName, anchors, manualOrder: manualOrderDays.has(d), dayStartMin, transport })
  let next = days.map((day) => day.map(slim))
  const used = new Set(next.flat().map((place) => place.name)) // 이번에 뺀 곳을 다시 넣지 않으려고 지우지 않는다
  const changes = []
  const skipped = []
  const setDay = (d, list) => {
    next = next.map((day, i) => (i === d ? list : day))
  }

  // 후보를 하나씩 시간표에 넣어 보고, 조건에 맞는 곳 중 이동시간이 가장 짧은 곳을 고른다.
  const choose = (options, d, slotOf, place) => {
    const before = closedNames(arrange(next[d], d))
    let best = null
    for (const name of options) {
      const found = placeByName.get(name)
      if (!found || used.has(name) || isClosedOnDate(found, dayDates[d])) continue
      const slot = slotOf(found)
      if (!slotRule(slot).fallback(found)) continue
      const list = place({ name, location: found.location, assignedSlot: slot })
      const trial = arrange(list, d)
      const index = trial.findIndex((item) => item.name === name)
      if (!isOpenAround(found, trial[index].arriveMin)) continue
      if ([...closedNames(trial)].some((closed) => !before.has(closed))) continue
      if (transport === '도보') {
        const neighbors = [trial[index - 1], trial[index + 1]].filter(Boolean)
        if (neighbors.some((neighbor) => !isWithinWalkLimit(neighbor, found))) continue
      }
      const cost = travelTotal(trial)
      if (!best || cost < best.cost) best = { name, slot, list, cost }
    }
    return best
  }

  for (const edit of edits) {
    if (edit.type === 'add') {
      const d = edit.day
      if (!next[d]) continue
      const best = choose(edit.options, d, (found) => edit.slot || found.slots?.[0] || SLOT_LABELS[0], (item) => insertBySlot(next[d], item))
      if (!best) {
        skipped.push(`Day ${d + 1}에 넣을 만한 곳을 찾지 못했어요. 쉬는 날이거나, 시간·거리가 맞지 않았어요.`)
        continue
      }
      used.add(best.name)
      setDay(d, best.list)
      changes.push({ type: 'add', day: d, to: best.name, slot: best.slot })
      continue
    }

    const from = next.findIndex((day) => day.some((place) => place.name === edit.target))
    if (from === -1) continue // 앞선 편집에서 이미 빠진 곳
    const index = next[from].findIndex((place) => place.name === edit.target)
    const target = next[from][index]
    const mustNote = target.mustVisit ? '꼭 가고 싶다고 적은 곳이에요.' : ''

    if (edit.type === 'remove') {
      if (next[from].length === 1) {
        skipped.push(`Day ${from + 1}에는 한 곳만 남아서 '${target.name}'은(는) 그대로 뒀어요.`)
        continue
      }
      setDay(from, next[from].filter((_, i) => i !== index))
      changes.push({ type: 'remove', day: from, from: target.name, note: mustNote })
    } else if (edit.type === 'replace') {
      const best = choose(edit.options, from, () => target.assignedSlot, (item) => next[from].map((place, i) => (i === index ? item : place)))
      if (!best) {
        skipped.push(`'${target.name}' 대신 갈 곳을 찾지 못해 그대로 뒀어요. 쉬는 날이거나, 시간·거리가 맞지 않았어요.`)
        continue
      }
      used.add(best.name)
      setDay(from, best.list)
      changes.push({ type: 'replace', day: from, from: target.name, to: best.name, note: mustNote })
    } else if (edit.type === 'move') {
      const to = next[edit.day] ? edit.day : from
      const slot = edit.slot || target.assignedSlot
      if (to === from && slot === target.assignedSlot) continue
      if (to !== from && next[from].length === 1) {
        skipped.push(`Day ${from + 1}에는 한 곳만 남아서 '${target.name}'은(는) 그대로 뒀어요.`)
        continue
      }
      setDay(from, next[from].filter((_, i) => i !== index))
      setDay(to, insertBySlot(next[to], { ...target, assignedSlot: slot }))
      changes.push({ type: 'move', day: to, fromDay: from, from: target.name, slot })
    }
  }

  // 다 고친 시간표로 다시 확인해, 바꾸기 전에 알아야 할 점을 미리보기에 적는다.
  // 옮긴 곳은 사용자가 콕 집어 말한 것이라 막지 않고, 문이 닫혀 있을 수 있으면 알려만 준다.
  const arranged = next.map(arrange)
  for (const change of changes) {
    if (change.type === 'remove') continue
    const name = change.type === 'move' ? change.from : change.to
    const day = arranged[change.day]
    const index = day.findIndex((item) => item.name === name)
    if (index === -1) continue
    const place = day[index]
    const notes = [change.note]
    if (isClosedOnDate(place, dayDates[change.day])) notes.push('그날은 쉬는 날일 수 있어요.')
    else if (!isOpenAround(place, place.arriveMin)) notes.push('도착할 때 문이 닫혀 있거나 어두울 수 있어요.')
    const leg = Math.max(day[index - 1]?.travelToNextMin || 0, place.travelToNextMin || 0)
    if (leg > LONG_LEG_MIN) notes.push(`옆 장소와 멀어서 이동에 약 ${formatDurationMin(leg)} 걸려요.`)
    change.note = notes.filter(Boolean).join(' ')
  }

  // 정렬된 순서로 저장해 둬야 공유·저장 때도 화면과 같은 순서로 나간다.
  return { days: arranged.map((day) => day.map(slim)), changes, skipped }
}

const CHANGE_LABELS = { remove: '빼기', replace: '바꾸기', add: '추가', move: '옮기기' }

// 미리보기 한 줄에 쓸 문구. -> { label, dayLabel, before, after, note }
export function describeChange(change) {
  const moved = change.type === 'move'
  return {
    label: CHANGE_LABELS[change.type],
    dayLabel: `Day ${(moved ? change.fromDay : change.day) + 1}`,
    before: change.from || '',
    after: moved
      ? [change.fromDay === change.day ? '' : `Day ${change.day + 1}`, change.slot].filter(Boolean).join(' ')
      : change.to || '',
    note: change.note || '',
  }
}
