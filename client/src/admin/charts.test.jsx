import { describe, expect, it } from 'vitest'
import { niceTicks } from './charts.jsx'

describe('chart axis', () => {
  it('uses round steps that cover the highest value', () => {
    expect(niceTicks(63_000)).toEqual([0, 20_000, 40_000, 60_000, 80_000])
    expect(niceTicks(3)).toEqual([0, 1, 2, 3])
    expect(niceTicks(0)).toEqual([0, 1])
  })
})
