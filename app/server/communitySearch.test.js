import { describe, expect, it } from 'vitest'
import { buildWhere, parseListQuery } from './communitySearch.js'

describe('parseListQuery', () => {
  it('아무 조건이 없으면 전부 빈 값(= 거르지 않음)', () => {
    expect(parseListQuery({})).toEqual({
      city: '', theme: '', q: '', days: 0, budget: '', transport: '', photos: false, sort: 'recent', limit: 60,
    })
  })

  it('공백을 다듬고, 검색어는 40자까지만 쓴다', () => {
    const parsed = parseListQuery({ city: ' 제주 ', q: `  ${'야'.repeat(50)}  ` })
    expect(parsed.city).toBe('제주')
    expect(parsed.q).toHaveLength(40)
  })

  it('일수는 양의 정수만 받고, 나머지는 조건 없음(0)으로 본다', () => {
    expect(parseListQuery({ days: '2' }).days).toBe(2)
    expect(parseListQuery({ days: '0' }).days).toBe(0)
    expect(parseListQuery({ days: '-3' }).days).toBe(0)
    expect(parseListQuery({ days: 'abc' }).days).toBe(0)
  })

  it('사진 있는 글만: "1" 또는 "true" 일 때만 켠다', () => {
    expect(parseListQuery({ photos: '1' }).photos).toBe(true)
    expect(parseListQuery({ photos: 'true' }).photos).toBe(true)
    expect(parseListQuery({ photos: 'yes' }).photos).toBe(false)
  })

  it('같은 키가 여러 번 와서 배열이 돼도 문자열로 다룬다', () => {
    expect(parseListQuery({ city: ['제주', '부산'] }).city).toBe('제주,부산')
  })
})

describe('buildWhere', () => {
  it('조건이 없으면 where 를 붙이지 않는다', () => {
    expect(buildWhere({})).toBeUndefined()
  })

  it('여러 조건은 AND 로 묶인다', () => {
    const where = buildWhere({ city: '제주', theme: 'sns', photos: true })
    expect(where).toEqual({ AND: [{ city: '제주' }, { journeyTheme: 'sns' }, { NOT: { images: '[]' } }] })
  })

  it('검색어는 제목·요약·본문·도시 중 하나에만 있어도 맞는다(대소문자 무시)', () => {
    const [cond] = buildWhere({ q: 'Night' }).AND
    expect(cond.OR.map((c) => Object.keys(c)[0])).toEqual(['title', 'summary', 'body', 'city'])
    expect(cond.OR.every((c) => Object.values(c)[0].mode === 'insensitive')).toBe(true)
  })

  it('4일 이상은 한 칸으로 묶는다', () => {
    expect(buildWhere({ days: 2 }).AND).toEqual([{ dayCount: 2 }])
    expect(buildWhere({ days: 4 }).AND).toEqual([{ dayCount: { gte: 4 } }])
    expect(buildWhere({ days: 7 }).AND).toEqual([{ dayCount: { gte: 4 } }])
  })

  it('예산·교통편은 저장된 payload JSON 조각과 정확히 같은 모양으로 찾는다', () => {
    const where = buildWhere({ budget: '보통', transport: '도보' })
    const stored = JSON.stringify({ meta: { budget: '보통', transport: '도보' }, days: [] })
    for (const cond of where.AND) expect(stored).toContain(cond.payload.contains)
  })

  it('따옴표가 섞인 값은 이스케이프돼 다른 키까지 맞히지 않는다', () => {
    const [cond] = buildWhere({ budget: 'x","transport":"도보' }).AND
    expect(cond.payload.contains).toBe('"budget":"x\\",\\"transport\\":\\"도보"')
    expect(JSON.stringify({ meta: { budget: 'x', transport: '도보' } })).not.toContain(cond.payload.contains)
  })
})
