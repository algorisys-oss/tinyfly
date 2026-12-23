import { describe, it, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { boilFrame, chalkStroke, sketchPen, type SketchStyle } from '../adapters/canvas/sketch'
import { drawSlate } from '../adapters/canvas/slate'
import { createRandom } from '../engine/authoring/random'
import { drawStickFigure, REST_POSE } from './stick-figure'

const context = () => createCanvas(200, 200).getContext('2d') as unknown as CanvasRenderingContext2D

/** Draw with a fresh canvas and return its pixels, to compare frames. */
function pixels(draw: (ctx: CanvasRenderingContext2D) => void): string {
  const ctx = context()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 200, 200)
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3
  draw(ctx)
  return Buffer.from(ctx.getImageData(0, 0, 200, 200).data).toString('base64')
}

const square = (style: SketchStyle, time: number) => (ctx: CanvasRenderingContext2D) => {
  const pen = sketchPen(ctx, style, time)
  pen.line([{ x: 40, y: 40 }, { x: 160, y: 40 }, { x: 160, y: 160 }])
  pen.circle(90, 110, 30)
}

describe('boilFrame', () => {
  it('counts redraws per second, and holds at 0 without boil', () => {
    expect(boilFrame(0, 8)).toBe(0)
    expect(boilFrame(124, 8)).toBe(0)
    expect(boilFrame(125, 8)).toBe(1)
    expect(boilFrame(1000, 8)).toBe(8)
    expect(boilFrame(5000, 0)).toBe(0)
    expect(boilFrame(-50, 8)).toBe(0)
  })
})

describe('sketchPen', () => {
  it('draws the same lines for the same time: frames are deterministic', () => {
    expect(pixels(square({}, 1300))).toBe(pixels(square({}, 1300)))
  })

  it('keeps its wobble within a boil frame and changes it on the next', () => {
    expect(pixels(square({ boil: 8 }, 0))).toBe(pixels(square({ boil: 8 }, 120)))
    expect(pixels(square({ boil: 8 }, 0))).not.toBe(pixels(square({ boil: 8 }, 130)))
  })

  it('holds still with boil 0', () => {
    expect(pixels(square({ boil: 0 }, 0))).toBe(pixels(square({ boil: 0 }, 9000)))
  })

  it('wobbles differently for a different seed', () => {
    expect(pixels(square({ seed: 1 }, 0))).not.toBe(pixels(square({ seed: 2 }, 0)))
  })

  it('restores the line width and alpha after its extra passes', () => {
    const ctx = context()
    ctx.lineWidth = 4
    ctx.globalAlpha = 0.8
    sketchPen(ctx, { passes: 3 }, 0).line([{ x: 0, y: 0 }, { x: 100, y: 100 }])
    expect(ctx.lineWidth).toBe(4)
    expect(ctx.globalAlpha).toBeCloseTo(0.8)
  })
})

describe('a sketched stick figure', () => {
  const figure = (time: number, sketch?: SketchStyle) => (ctx: CanvasRenderingContext2D) => {
    ctx.translate(100, 190)
    drawStickFigure(ctx, REST_POSE, { height: 170, color: '#000000', sketch }, time)
  }

  it('boils over time, while a clean one ignores the time', () => {
    expect(pixels(figure(0))).toBe(pixels(figure(500)))
    expect(pixels(figure(0, {}))).not.toBe(pixels(figure(500, {})))
    expect(pixels(figure(0, {}))).not.toBe(pixels(figure(0)))
  })
})

describe('drawing on', () => {
  const inked = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    const data = ctx.getImageData(x, y, w, h).data
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128) return true
    return false
  }
  const across = [{ x: 20, y: 100 }, { x: 100, y: 100 }, { x: 180, y: 100 }]

  it('draws a stroke only as far as its progress', () => {
    for (const draw of [
      (pen: ReturnType<typeof sketchPen>, t: number) => pen.line(across, t),
      (pen: ReturnType<typeof sketchPen>, t: number) => pen.curve(across, t),
    ]) {
      const half = context()
      half.fillStyle = '#ffffff'
      half.fillRect(0, 0, 200, 200)
      half.lineWidth = 3
      draw(sketchPen(half, {}, 0), 0.4)
      expect(inked(half, 20, 85, 40, 30)).toBe(true)
      expect(inked(half, 120, 85, 60, 30)).toBe(false)
    }
  })

  it('draws nothing at 0, and the whole stroke at 1', () => {
    const line = (t?: number) => (ctx: CanvasRenderingContext2D) => sketchPen(ctx, {}, 0).line(across, t)
    expect(pixels(line(0))).toBe(pixels(() => {}))
    expect(pixels(line(1))).toBe(pixels(line()))
    const circle = (t?: number) => (ctx: CanvasRenderingContext2D) => sketchPen(ctx, {}, 0).circle(100, 100, 40, t)
    expect(pixels(circle(1))).toBe(pixels(circle()))
    expect(pixels(circle(0.5))).not.toBe(pixels(circle()))
  })

  it('keeps each stroke’s wobble its own: a stroke drawn partway does not move the next', () => {
    const scene = (first: number) => (ctx: CanvasRenderingContext2D) => {
      const pen = sketchPen(ctx, {}, 0)
      pen.line([{ x: 20, y: 40 }, { x: 60, y: 40 }, { x: 100, y: 40 }], first)
      pen.line([{ x: 20, y: 150 }, { x: 180, y: 150 }])
    }
    const lower = (draw: (ctx: CanvasRenderingContext2D) => void) => {
      const ctx = context()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, 200, 200)
      ctx.lineWidth = 3
      draw(ctx)
      return Array.from(ctx.getImageData(0, 120, 200, 60).data).join()
    }
    expect(lower(scene(0.3))).toBe(lower(scene(1)))
  })
})

describe('chalk', () => {
  /** Draws on a slate-dark ground in chalk white, and returns the ctx to read. */
  const onSlate = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    const ctx = context()
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, 200, 200)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 8
    draw(ctx)
    return ctx
  }
  const across = [{ x: 20, y: 100 }, { x: 180, y: 100 }]
  /** Brightness of each pixel along the middle of the line. */
  const alongLine = (ctx: CanvasRenderingContext2D) => Array.from(ctx.getImageData(30, 100, 140, 1).data).filter((_, i) => i % 4 === 0)

  it('leaves a broken, grainy mark where pencil leaves a solid one', () => {
    const solid = alongLine(onSlate((ctx) => sketchPen(ctx, { passes: 1, roughness: 0 }, 0).line(across)))
    const chalky = alongLine(onSlate((ctx) => sketchPen(ctx, { passes: 1, roughness: 0, texture: 'chalk' }, 0).line(across)))
    expect(Math.min(...solid)).toBeGreaterThan(240)
    // Chalk is still a line all the way (the haze), but uneven: bright grains and dim gaps.
    expect(Math.min(...chalky)).toBeGreaterThan(20)
    expect(Math.max(...chalky) - Math.min(...chalky)).toBeGreaterThan(80)
  })

  it('wobbles exactly as pencil does: only the mark differs', () => {
    /** Every path point one pen lays down, read off a recording context. */
    const pathOf = (texture: 'pencil' | 'chalk') => {
      const ctx = context()
      const points: number[][] = []
      const recording = new Proxy(ctx, {
        get(target, key) {
          const value = Reflect.get(target, key, target)
          if (typeof value !== 'function') return value
          return (...args: number[]) => {
            if (['moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo'].includes(key as string)) points.push(args)
            return value.apply(target, args)
          }
        },
        set: (target, key, value) => Reflect.set(target, key, value, target),
      })
      const pen = sketchPen(recording, { texture, roughness: 3 }, 0)
      pen.line(across)
      pen.curve([{ x: 20, y: 40 }, { x: 100, y: 60 }, { x: 180, y: 40 }])
      pen.circle(100, 150, 30)
      return points
    }
    expect(pathOf('pencil').length).toBeGreaterThan(10)
    expect(pathOf('chalk')).toEqual(pathOf('pencil'))
  })

  it('is deterministic, and restores the context it changes', () => {
    const square = (ctx: CanvasRenderingContext2D) => {
      const pen = sketchPen(ctx, { texture: 'chalk' }, 700)
      pen.line([{ x: 40, y: 40 }, { x: 160, y: 40 }, { x: 160, y: 160 }])
      pen.circle(90, 110, 30)
    }
    expect(pixels(square)).toBe(pixels(square))

    const ctx = context()
    ctx.lineWidth = 6
    ctx.globalAlpha = 0.7
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(100, 0)
    chalkStroke(ctx, createRandom(1))
    expect(ctx.lineWidth).toBe(6)
    expect(ctx.globalAlpha).toBeCloseTo(0.7)
    expect(ctx.lineCap).toBe('round')
    expect(ctx.getLineDash()).toEqual([])
  })

  it('strokes a plain path in the texture without moving the pen’s own strokes', () => {
    const scene = (extra: boolean) => (ctx: CanvasRenderingContext2D) => {
      const pen = sketchPen(ctx, { texture: 'chalk' }, 0)
      if (extra) {
        ctx.beginPath()
        ctx.arc(100, 40, 20, 0, Math.PI * 2)
        pen.stroke()
      }
      pen.line([{ x: 20, y: 150 }, { x: 180, y: 150 }])
    }
    const lower = (draw: (ctx: CanvasRenderingContext2D) => void) =>
      Array.from(onSlate(draw).getImageData(0, 120, 200, 60).data).join()
    expect(lower(scene(true))).toBe(lower(scene(false)))
    expect(pixels(scene(true))).not.toBe(pixels(scene(false)))
  })

  it('draws a stick figure’s face in chalk too', () => {
    const face = (texture?: 'chalk') => (ctx: CanvasRenderingContext2D) => {
      ctx.translate(100, 190)
      drawStickFigure(ctx, REST_POSE, { height: 170, color: '#000000', headFill: 'none', sketch: { texture } }, 0)
    }
    // The face sits inside the head: compare only that region.
    const region = (draw: (ctx: CanvasRenderingContext2D) => void) => {
      const ctx = context()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, 200, 200)
      draw(ctx)
      return Array.from(ctx.getImageData(80, 30, 40, 30).data).join()
    }
    expect(region(face('chalk'))).not.toBe(region(face()))
  })
})

describe('drawSlate', () => {
  const slate = (style: Partial<Parameters<typeof drawSlate>[1]> = {}) => (ctx: CanvasRenderingContext2D) =>
    drawSlate(ctx, { width: 200, height: 200, ...style })

  it('is the same every time for a seed, and different for another', () => {
    expect(pixels(slate({ seed: 3 }))).toBe(pixels(slate({ seed: 3 })))
    expect(pixels(slate({ seed: 3 }))).not.toBe(pixels(slate({ seed: 4 })))
  })

  it('is plain slate with no smudge, and dustier with more', () => {
    const ctx = context()
    drawSlate(ctx, { width: 200, height: 200, smudge: 0, color: '#203040' })
    const data = ctx.getImageData(0, 0, 200, 200).data
    for (let i = 0; i < data.length; i += 4 * 97) expect([data[i], data[i + 1], data[i + 2]]).toEqual([0x20, 0x30, 0x40])

    const brightness = (smudge: number) => {
      const c = context()
      drawSlate(c, { width: 200, height: 200, smudge, seed: 2 })
      return c.getImageData(0, 0, 200, 200).data.reduce((sum, v, i) => (i % 4 === 0 ? sum + v : sum), 0)
    }
    expect(brightness(1)).toBeGreaterThan(brightness(0.2))
  })

  it('leaves the context as it found it', () => {
    const ctx = context()
    ctx.globalAlpha = 0.5
    ctx.lineWidth = 3
    drawSlate(ctx, { width: 200, height: 200 })
    expect(ctx.globalAlpha).toBeCloseTo(0.5)
    expect(ctx.lineWidth).toBe(3)
  })
})
