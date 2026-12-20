import { describe, it, expect } from 'vitest'
import { animatedOffset, autoKeyLeadIn, roundKeyValue } from './auto-key'

describe('auto-key helpers', () => {
  const values = new Map([['Box', new Map<string, number | string>([['x', 40], ['fill', '#f00']])]])

  it('reads the animated offset, or 0 when the property is not animated', () => {
    expect(animatedOffset(values, 'Box', 'x')).toBe(40)
    expect(animatedOffset(values, 'Box', 'y')).toBe(0)
    expect(animatedOffset(values, 'Other', 'x')).toBe(0)
    expect(animatedOffset(undefined, 'Box', 'x')).toBe(0)
  })

  it('starts a later track from a zero offset at time 0', () => {
    expect(autoKeyLeadIn('x', 500)).toEqual([{ time: 0, value: 0 }])
    expect(autoKeyLeadIn('x', 0)).toEqual([])
  })

  it('rounds keyed values to two decimals', () => {
    expect(roundKeyValue(12.34567)).toBe(12.35)
  })
})
