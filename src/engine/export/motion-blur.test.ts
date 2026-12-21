import { describe, it, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { shutterSampleTimes, withMotionBlur } from './motion-blur'

const make = (w: number, h: number) => createCanvas(w, h) as unknown as HTMLCanvasElement
const context = (w = 100, h = 10) => createCanvas(w, h).getContext('2d') as unknown as CanvasRenderingContext2D
const alphaRow = (ctx: CanvasRenderingContext2D, y = 5) => Array.from({ length: 100 }, (_, x) => ctx.getImageData(x, y, 1, 1).data)

/** A 10 px wide box moving 1 px per ms from x = 0 at t = 0. */
const box = (ctx: CanvasRenderingContext2D, t: number) => {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(Math.round(t), 0, 10, 10)
}

describe('shutterSampleTimes', () => {
  it('spreads the samples from the frame\'s time across the open shutter', () => {
    // 25 fps: a 40 ms frame; a 180° shutter is open 20 ms.
    expect(shutterSampleTimes(1000, 25, 4)).toEqual([1000, 1005, 1010, 1015])
    expect(shutterSampleTimes(0, 25, 2, 1)).toEqual([0, 20])
    expect(shutterSampleTimes(80, 25, 1)).toEqual([80])
  })
})

describe('withMotionBlur', () => {
  it('returns the renderer itself for one sample', () => {
    expect(withMotionBlur(box, { samples: 1, fps: 25, createCanvas: make })).toBe(box)
  })

  it('smears a moving shape across the shutter, over the background, the same every time', async () => {
    const draw = async () => {
      const ctx = context()
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, 100, 10)
      // 25 fps, full shutter (40 ms), 4 samples at 0, 10, 20, 30 ms.
      await withMotionBlur(box, { samples: 4, shutter: 1, fps: 25, createCanvas: make })(ctx, 0)
      return ctx
    }
    const ctx = await draw()
    const brightness = alphaRow(ctx).map((p) => p[0])
    expect(brightness[5]).toBeGreaterThan(50) // only the first sample covers x 0..9
    expect(brightness[5]).toBeLessThan(90) //   …so about a quarter white
    expect(brightness[35]).toBeGreaterThan(50) // only the last sample covers x 30..39
    expect(brightness[60]).toBe(0) // past the smear: background
    expect(ctx.getImageData(60, 5, 1, 1).data[3]).toBe(255) // the background stays opaque
    const again = await draw()
    expect(alphaRow(again).map((p) => p[0])).toEqual(brightness)
  })
})
