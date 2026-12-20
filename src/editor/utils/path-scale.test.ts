import { describe, it, expect } from 'vitest'
import { fitPathToBox, scalePathData } from './path-scale'

describe('scalePathData', () => {
  it('scales absolute and relative commands on their own axes', () => {
    expect(scalePathData('M 10 20 L 30 40 H 50 V 60 Z', 2, 3)).toBe('M 20 60 L 60 120 H 100 V 180 Z')
    expect(scalePathData('m10,20 l5-5 h4 v-2 z', 2, 2)).toBe('m 20 40 l 10 -10 h 8 v -4 z')
  })

  it('scales curves and repeated argument groups', () => {
    expect(scalePathData('M0 0 C 1 2 3 4 5 6', 2, 10)).toBe('M 0 0 C 2 20 6 40 10 60')
    expect(scalePathData('M0 0 L 1 1 2 2', 2, 3)).toBe('M 0 0 L 2 3 4 6')
  })

  it('scales arc radii and end point but keeps rotation and flags', () => {
    expect(scalePathData('M0 0 A 10 20 45 1 0 30 40', 2, 0.5)).toBe('M 0 0 A 20 10 45 1 0 60 20')
  })

  it('returns the input unchanged at scale 1', () => {
    expect(scalePathData('M 0 0 L 1 1', 1, 1)).toBe('M 0 0 L 1 1')
  })
})

describe('fitPathToBox', () => {
  it('fits one box into another', () => {
    expect(fitPathToBox('M 0 0 L 50 100', { width: 50, height: 100 }, { width: 100, height: 50 })).toBe('M 0 0 L 100 50')
  })

  it('leaves a zero-sized axis unscaled', () => {
    expect(fitPathToBox('M 0 0 L 50 0', { width: 50, height: 0 }, { width: 100, height: 80 })).toBe('M 0 0 L 100 0')
  })
})
