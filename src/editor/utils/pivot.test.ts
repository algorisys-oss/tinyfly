import { describe, it, expect } from 'vitest'
import { PIVOT_PRESETS, pivotOnStage, pivotTracks } from './pivot'

describe('pivot', () => {
  it('offers nine presets, centre included', () => {
    expect(PIVOT_PRESETS).toHaveLength(9)
    expect(PIVOT_PRESETS).toContainEqual({ x: 50, y: 50 })
    expect(PIVOT_PRESETS[0]).toEqual({ x: 0, y: 0 })
  })

  it('stores an off-centre pivot as constant origin tracks', () => {
    expect(pivotTracks({ x: 0, y: 100 })).toEqual([
      { property: 'originX', keyframes: [{ time: 0, value: 0 }] },
      { property: 'originY', keyframes: [{ time: 0, value: 100 }] },
    ])
    // One axis off-centre keeps both, so the pair stays together.
    expect(pivotTracks({ x: 50, y: 0 })[0].keyframes).toEqual([{ time: 0, value: 50 }])
  })

  it('removes the tracks for the centre', () => {
    expect(pivotTracks({ x: 50, y: 50 }).every((t) => t.keyframes.length === 0)).toBe(true)
  })

  it('places the pivot on the stage, plus any animated offset', () => {
    expect(pivotOnStage({ x: 10, y: 20, width: 100, height: 50 }, { x: 0, y: 100 })).toEqual({ x: 10, y: 70 })
    expect(pivotOnStage({ x: 10, y: 20, width: 100, height: 50 }, { x: 50, y: 50 }, { x: 5, y: -5 })).toEqual({ x: 65, y: 40 })
  })
})
