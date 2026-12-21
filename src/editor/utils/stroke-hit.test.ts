import { describe, it, expect } from 'vitest'
import { STROKE_HIT_TYPES, hitPointerEvents, hitStrokeWidth } from './stroke-hit'

describe('stroke hit-testing helpers', () => {
  it('covers lines, arrows and paths only', () => {
    expect([...STROKE_HIT_TYPES].sort()).toEqual(['arrow', 'line', 'path'])
    expect(STROKE_HIT_TYPES.has('rect')).toBe(false)
  })

  it('widens a thin stroke to ten screen pixels at any zoom', () => {
    expect(hitStrokeWidth(2, 1)).toBe(10)
    expect(hitStrokeWidth(2, 0.5)).toBe(20)
    expect(hitStrokeWidth(0.2, 16)).toBe(10 / 16)
    expect(hitStrokeWidth(2, 16)).toBe(2)
    expect(hitStrokeWidth(0.01, 0.02)).toBe(500)
  })

  it('keeps a stroke that is already wide enough', () => {
    expect(hitStrokeWidth(40, 1)).toBe(40)
    expect(hitStrokeWidth(4, 4)).toBe(4)
    expect(hitStrokeWidth(1000, 0.1)).toBe(1000)
  })

  it('treats a bad width or scale as none and as 1', () => {
    expect(hitStrokeWidth(Number.NaN, 1)).toBe(10)
    expect(hitStrokeWidth(-5, 1)).toBe(10)
    expect(hitStrokeWidth(2, 0)).toBe(10)
    expect(hitStrokeWidth(2, Number.POSITIVE_INFINITY)).toBe(10)
  })

  it('picks the inside of filled paths, and only the stroke of unfilled ones', () => {
    for (const fill of [undefined, null, '', 'none', ' NONE ', 'transparent']) expect(hitPointerEvents(fill)).toBe('stroke')
    for (const fill of ['#f00', 'red', 'rgba(0,0,0,0.1)', { type: 'linear', stops: [] }]) expect(hitPointerEvents(fill)).toBe('all')
  })
})
