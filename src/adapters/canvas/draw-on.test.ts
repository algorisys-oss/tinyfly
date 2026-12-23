import { describe, it, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { drawOn } from './draw-on'
import { sketchPen } from './sketch'
import { stickFigureTarget } from '../../characters/stick-figure'
import { doodleLayers, DOODLE_FIGURE } from '../../characters/doodle-outfit'

const W = 200
const H = 100

function blank(): CanvasRenderingContext2D {
  const ctx = createCanvas(W, H).getContext('2d') as unknown as CanvasRenderingContext2D
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 4
  ctx.lineCap = 'butt'
  return ctx
}

/** Draws with `drawOn` at `progress` on a fresh white canvas. */
function drawnAt(progress: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasRenderingContext2D {
  const ctx = blank()
  drawOn(ctx, progress, draw)
  return ctx
}

const dark = (ctx: CanvasRenderingContext2D, x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[0] < 128
const pixels = (ctx: CanvasRenderingContext2D) => Buffer.from(ctx.getImageData(0, 0, W, H).data).toString('base64')

/** How far right ink reaches along the row at `y`, or -1 for none. */
function inkTo(ctx: CanvasRenderingContext2D, y: number): number {
  const row = ctx.getImageData(0, y, W, 1).data
  let last = -1
  for (let x = 0; x < W; x++) if (row[x * 4] < 128) last = x
  return last
}

/** Two lines, each 100 long: the top one first, then the bottom one. */
function twoLines(ctx: CanvasRenderingContext2D): void {
  for (const y of [30, 70]) {
    ctx.beginPath()
    ctx.moveTo(50, y)
    ctx.lineTo(150, y)
    ctx.stroke()
  }
}

describe('drawOn', () => {
  it('draws everything at 1, exactly as drawing straight, and nothing at 0', () => {
    const plain = blank()
    twoLines(plain)
    expect(pixels(drawnAt(1, twoLines))).toBe(pixels(plain))
    expect(pixels(drawnAt(0, twoLines))).toBe(pixels(blank()))
  })

  it('draws strokes in the order they are made, cutting the one at the cut', () => {
    // A quarter of the total is half the first line.
    const quarter = drawnAt(0.25, twoLines)
    expect(inkTo(quarter, 30)).toBeGreaterThan(95)
    expect(inkTo(quarter, 30)).toBeLessThan(105)
    expect(inkTo(quarter, 70)).toBe(-1)
    // Three quarters is all the first and half the second.
    const most = drawnAt(0.75, twoLines)
    expect(inkTo(most, 30)).toBeGreaterThan(145)
    expect(inkTo(most, 70)).toBeGreaterThan(95)
    expect(inkTo(most, 70)).toBeLessThan(105)
  })

  it('measures curves and arcs by their length, and lengths on screen, not in drawing units', () => {
    // A half circle of radius 100/π is 100 long, as long as the line after it,
    // which is drawn 10 units long at 10x scale.
    const draw = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath()
      ctx.arc(100, 40, 100 / Math.PI, Math.PI, 0)
      ctx.stroke()
      ctx.save()
      ctx.scale(10, 10)
      ctx.lineWidth = 0.4
      ctx.beginPath()
      ctx.moveTo(5, 8)
      ctx.lineTo(15, 8)
      ctx.stroke()
      ctx.restore()
    }
    const half = drawnAt(0.48, draw)
    // The arc's top is drawn (it is reached a quarter of the way through); the line is not.
    expect(dark(half, 100, Math.round(40 - 100 / Math.PI))).toBe(true)
    expect(inkTo(half, 80)).toBe(-1)
    const most = drawnAt(0.75, draw)
    expect(inkTo(most, 80)).toBeGreaterThan(95)
    expect(inkTo(most, 80)).toBeLessThan(105)
  })

  it('counts a path stroked several times (as chalk is) once, and cuts every stroke of it alike', () => {
    const layered = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath()
      ctx.moveTo(50, 30)
      ctx.lineTo(150, 30)
      ctx.stroke()
      ctx.lineWidth = 8
      ctx.stroke()
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(50, 70)
      ctx.lineTo(150, 70)
      ctx.stroke()
    }
    const half = drawnAt(0.5, layered)
    expect(inkTo(half, 30)).toBeGreaterThan(145)
    // Had the first path counted twice, the cut would fall at its end and the second line would not start.
    expect(inkTo(drawnAt(0.75, layered), 70)).toBeGreaterThan(95)
    // The wide second stroke of the first path is cut where the first is.
    const quarter = drawnAt(0.25, layered)
    expect(inkTo(quarter, 33)).toBeLessThan(105)
  })

  it('paints a fill once the drawing reaches it, whole', () => {
    const boxThenLine = (ctx: CanvasRenderingContext2D) => {
      twoLines(ctx)
      ctx.fillStyle = '#000000'
      ctx.beginPath()
      ctx.rect(10, 10, 20, 20)
      ctx.fill()
    }
    expect(dark(drawnAt(0.9, boxThenLine), 20, 20)).toBe(false)
    expect(dark(drawnAt(1, boxThenLine), 20, 20)).toBe(true)
    const fillFirst = (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = '#000000'
      ctx.beginPath()
      ctx.rect(10, 10, 20, 20)
      ctx.fill()
      twoLines(ctx)
    }
    expect(dark(drawnAt(0.1, fillFirst), 20, 20)).toBe(true)
  })

  it('leaves the context as the drawing itself would, and draws the same every time', () => {
    const ctx = blank()
    drawOn(ctx, 0.5, (c) => {
      c.lineWidth = 6
      twoLines(c)
    })
    expect(ctx.lineWidth).toBe(6)
    expect(ctx.getTransform().e).toBe(0)
    const sketched = (c: CanvasRenderingContext2D) => sketchPen(c, { texture: 'chalk', seed: 4 }, 500).line([{ x: 20, y: 50 }, { x: 180, y: 50 }])
    expect(pixels(drawnAt(0.6, sketched))).toBe(pixels(drawnAt(0.6, sketched)))
  })
})

describe('stick figure draw prop', () => {
  const figure = stickFigureTarget({
    x: 60,
    y: 190,
    style: { ...DOODLE_FIGURE, height: 180, lineWidth: 4, color: '#000000', headFill: 'none', shoulderWidth: 0.12, layers: doodleLayers({ top: 'shirt', fill: '#ffffff' }) },
  })
  const at = (draw: number | undefined) => {
    const ctx = createCanvas(120, 200).getContext('2d') as unknown as CanvasRenderingContext2D
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 120, 200)
    const props = { ...figure.props }
    if (draw === undefined) delete props.draw
    else props.draw = draw
    ctx.translate(figure.x, figure.y)
    figure.draw(ctx, { ...figure, props }, 0)
    return ctx
  }
  /** Ink above the neck (at y ≈ 53 here: the head) and in the bottom quarter (the legs). */
  const parts = (ctx: CanvasRenderingContext2D) => {
    const data = ctx.getImageData(0, 0, 120, 200).data
    let head = 0
    let legs = 0
    for (let y = 0; y < 200; y++)
      for (let x = 0; x < 120; x++)
        if (data[(y * 120 + x) * 4] < 128) {
          if (y < 46) head++
          if (y > 150) legs++
        }
    return { head, legs }
  }

  it('starts at 1 (drawn whole), draws nothing at 0, and the legs before the head part way', () => {
    expect(figure.props?.draw).toBe(1)
    const whole = parts(at(undefined))
    expect(parts(at(1))).toEqual(whole)
    expect(parts(at(0))).toEqual({ head: 0, legs: 0 })
    const part = parts(at(0.3))
    expect(part.legs).toBe(whole.legs)
    expect(part.head).toBe(0)
  })
})
