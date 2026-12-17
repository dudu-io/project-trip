import { describe, expect, it } from 'vitest'
import { fitWithin, packIntoBatches } from './imageCompress.js'

describe('fitWithin', () => {
  it('긴 쪽을 1600px로 맞추고 비율을 지킨다', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 })
  })

  it('이미 작은 사진은 키우지 않는다', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })

  it('아주 긴 파노라마도 1px 아래로 줄지 않는다', () => {
    expect(fitWithin(100000, 10)).toEqual({ width: 1600, height: 1 })
  })
})

describe('packIntoBatches', () => {
  const MB = 1024 * 1024

  it('합이 한도를 넘지 않게 순서대로 나눈다', () => {
    expect(packIntoBatches([1.5 * MB, 1.5 * MB, 1.5 * MB, 0.5 * MB], 4 * MB)).toEqual([[0, 1], [2, 3]])
  })

  it('작은 사진들은 한 번에 보낸다', () => {
    expect(packIntoBatches([0.4 * MB, 0.5 * MB, 0.3 * MB], 4 * MB)).toEqual([[0, 1, 2]])
  })

  it('한도보다 큰 파일 하나는 혼자 한 묶음이 된다', () => {
    expect(packIntoBatches([5 * MB, 1 * MB], 4 * MB)).toEqual([[0], [1]])
  })

  it('빈 목록이면 보낼 것이 없다', () => {
    expect(packIntoBatches([])).toEqual([])
  })
})
