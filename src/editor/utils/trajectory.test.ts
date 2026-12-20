import { describe, it, expect } from 'vitest'
import { centreAt, trailMoves, trailPathData, trailTimes } from './trajectory'

describe('trajectory', () => {
  it('adds x/y and motion-path offsets to the base centre', () => {
    const values = new Map([['Ball', new Map<string, number | string>([['x', 10], ['motionPathX', 5], ['y', -4], ['fill', '#fff']])]])
    expect(centreAt(values, 'Ball', { x: 100, y: 50 })).toEqual({ x: 115, y: 46 })
    expect(centreAt(values, 'Other', { x: 100, y: 50 })).toEqual({ x: 100, y: 50 })
    expect(centreAt(undefined, 'Ball', { x: 1, y: 2 })).toEqual({ x: 1, y: 2 })
  })

  it('samples evenly and includes both ends', () => {
    expect(trailTimes(1000, 4)).toEqual([0, 250, 500, 750, 1000])
    expect(trailTimes(0)).toEqual([0])
  })

  it('builds a polyline, and only for two or more points', () => {
    expect(trailPathData([{ x: 0, y: 0 }, { x: 10.04, y: 5 }])).toBe('M 0 0 L 10 5')
    expect(trailPathData([{ x: 0, y: 0 }])).toBe('')
  })

  it('tells a still element from a travelling one', () => {
    expect(trailMoves([{ x: 1, y: 1 }, { x: 1.2, y: 1 }])).toBe(false)
    expect(trailMoves([{ x: 1, y: 1 }, { x: 9, y: 1 }])).toBe(true)
  })
})
