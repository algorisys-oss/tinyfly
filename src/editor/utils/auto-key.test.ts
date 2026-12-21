import { describe, it, expect } from 'vitest'
import { animatedOffset, autoKeyLeadIn, roundKeyValue, scaleKeysFor } from './auto-key'

describe('auto-key helpers', () => {
  const values = new Map([['Box', new Map<string, number | string>([['x', 40], ['fill', '#f00']])]])

  it('reads the animated offset, or 0 when the property is not animated', () => {
    expect(animatedOffset(values, 'Box', 'x')).toBe(40)
    expect(animatedOffset(values, 'Box', 'y')).toBe(0)
    expect(animatedOffset(values, 'Other', 'x')).toBe(0)
    expect(animatedOffset(undefined, 'Box', 'x')).toBe(0)
  })

  it('reads a scale of 1 when the scale is not animated', () => {
    expect(animatedOffset(values, 'Box', 'scaleX')).toBe(1)
    expect(animatedOffset(new Map([['Box', new Map([['scaleY', 0.25]])]]), 'Box', 'scaleY')).toBe(0.25)
  })

  it('starts a later track from a zero offset at time 0', () => {
    expect(autoKeyLeadIn('x', 500)).toEqual([{ time: 0, value: 0 }])
    expect(autoKeyLeadIn('x', 0)).toEqual([])
  })

  it('starts a later scale track from 1, and a rotate track from the rest it is given', () => {
    expect(autoKeyLeadIn('scaleX', 250)).toEqual([{ time: 0, value: 1 }])
    expect(autoKeyLeadIn('scale', 250)).toEqual([{ time: 0, value: 1 }])
    expect(autoKeyLeadIn('rotate', 250, 30)).toEqual([{ time: 0, value: 30 }])
    expect(autoKeyLeadIn('rotate', 250)).toEqual([{ time: 0, value: 0 }])
  })

  it('rounds keyed values to two decimals, and scales to four', () => {
    expect(roundKeyValue(12.34567)).toBe(12.35)
    expect(roundKeyValue(-1234.5678)).toBe(-1234.57)
    expect(roundKeyValue(1.234567, 'scaleX')).toBe(1.2346)
    expect(roundKeyValue(0.000049, 'scale')).toBe(0)
  })

  it('keys the scale axes a resize handle drives', () => {
    const plain = { hasUniformScale: false, lockAspect: false }
    expect(scaleKeysFor({ x: true, y: false }, plain)).toEqual(['scaleX'])
    expect(scaleKeysFor({ x: false, y: true }, plain)).toEqual(['scaleY'])
    expect(scaleKeysFor({ x: true, y: true }, plain)).toEqual(['scaleX', 'scaleY'])
    expect(scaleKeysFor({ x: false, y: true }, { hasUniformScale: false, lockAspect: true })).toEqual(['scaleX', 'scaleY'])
    expect(scaleKeysFor({ x: true, y: false }, { hasUniformScale: true, lockAspect: false })).toEqual(['scale'])
  })
})
