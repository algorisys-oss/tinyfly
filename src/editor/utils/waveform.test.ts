import { describe, it, expect } from 'vitest'
import { computePeaks, peakAtTime } from './waveform'

describe('waveform peaks', () => {
  it('takes the loudest sample per bucket across channels', () => {
    // 1000 Hz, 10 peaks a second: buckets of 100 samples, 0.4 s of audio.
    const left = new Float32Array(400)
    const right = new Float32Array(400)
    left[10] = 0.5
    right[20] = -0.8
    left[250] = 0.3
    const peaks = computePeaks([left, right], 1000, 10)
    expect(peaks.durationMs).toBe(400)
    expect(Array.from(peaks.levels).map((v) => Math.round(v * 10) / 10)).toEqual([0.8, 0, 0.3, 0])
  })

  it('reads the peak at a timeline time, honouring start and loop', () => {
    const peaks = { levels: new Float32Array([0.1, 0.9]), durationMs: 1000 }
    expect(peakAtTime(peaks, 100, 0, false)).toBeCloseTo(0.1)
    expect(peakAtTime(peaks, 600, 0, false)).toBeCloseTo(0.9)
    expect(peakAtTime(peaks, 100, 500, false)).toBe(0) // before the clip starts
    expect(peakAtTime(peaks, 1500, 0, false)).toBe(0) // after it ends
    expect(peakAtTime(peaks, 1100, 0, true)).toBeCloseTo(0.1) // a loop repeats
  })

  it('is silent for an empty clip', () => {
    expect(peakAtTime({ levels: new Float32Array(0), durationMs: 0 }, 0, 0, true)).toBe(0)
  })
})
