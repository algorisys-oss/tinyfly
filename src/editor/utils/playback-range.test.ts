import { describe, it, expect } from 'vitest'
import { DEFAULT_FPS, afterTick, clampRange, frameAt, normalizeFps, playStart, stepFrame } from './playback-range'

describe('frame helpers', () => {
  it('normalizes the frame rate', () => {
    expect(normalizeFps(24)).toBe(24)
    expect(normalizeFps(29.97)).toBe(30)
    expect(normalizeFps(0)).toBe(DEFAULT_FPS)
    expect(normalizeFps('24')).toBe(DEFAULT_FPS)
  })

  it('finds the frame for a time', () => {
    expect(frameAt(0, 24)).toBe(0)
    expect(frameAt(41.6667, 24)).toBe(1)
    expect(frameAt(999, 24)).toBe(23)
    expect(frameAt(1000, 24)).toBe(24)
  })

  it('steps by whole frames on the frame grid, clamped to the scene', () => {
    expect(stepFrame(0, 25, 1, 2000)).toBe(40)
    expect(stepFrame(50, 25, 1, 2000)).toBe(80) // 50 ms is in frame 1; the next frame starts at 80
    expect(stepFrame(50, 25, -1, 2000)).toBe(0)
    expect(stepFrame(0, 25, -1, 2000)).toBe(0)
    expect(stepFrame(1990, 25, 1, 2000)).toBe(2000)
  })
})

describe('play range and loop', () => {
  it('clamps and orders a range, dropping empty ones', () => {
    expect(clampRange({ start: 800, end: 200 }, 1000)).toEqual({ start: 200, end: 800 })
    expect(clampRange({ start: 500, end: 5000 }, 1000)).toEqual({ start: 500, end: 1000 })
    expect(clampRange({ start: 300, end: 300 }, 1000)).toBeNull()
    expect(clampRange(null, 1000)).toBeNull()
  })

  it('wraps inside a looping range and stops at a non-looping range end', () => {
    expect(afterTick(650, false, 1000, { start: 200, end: 600 }, true)).toEqual({ time: 200, stop: false, wrapped: true })
    expect(afterTick(650, false, 1000, { start: 200, end: 600 }, false)).toEqual({ time: 600, stop: true, wrapped: false })
    expect(afterTick(400, false, 1000, { start: 200, end: 600 }, true)).toEqual({ time: 400, stop: false, wrapped: false })
  })

  it('loops the whole scene without a range', () => {
    expect(afterTick(1000, true, 1000, null, true)).toEqual({ time: 0, stop: false, wrapped: true })
    expect(afterTick(1000, true, 1000, null, false)).toEqual({ time: 1000, stop: true, wrapped: false })
    expect(afterTick(500, false, 1000, null, true).wrapped).toBe(false)
  })

  it('starts playback inside the range', () => {
    expect(playStart(900, 1000, { start: 200, end: 600 })).toBe(200)
    expect(playStart(300, 1000, { start: 200, end: 600 })).toBe(300)
    expect(playStart(1000, 1000, null)).toBe(0)
    expect(playStart(400, 1000, null)).toBe(400)
  })
})
