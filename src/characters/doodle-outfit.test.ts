import { describe, it, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { DOODLE_FIGURE, doodleLayers } from './doodle-outfit'
import { drawStickFigure, stickFigureJoints, REST_POSE, type StickStyle, type FigureLayers } from './stick-figure'

const SIZE = 240
const FEET = { x: 120, y: 230 }
const STYLE: StickStyle = { height: 200, headSize: 0.4, shoulderWidth: 0.12, color: '#000000', lineWidth: 4, headFill: 'none' }

/** Draws a figure on white and returns the context to read. */
function drawn(style: StickStyle): CanvasRenderingContext2D {
  const ctx = createCanvas(SIZE, SIZE).getContext('2d') as unknown as CanvasRenderingContext2D
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.translate(FEET.x, FEET.y)
  drawStickFigure(ctx, REST_POSE, style, 0)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  return ctx
}

/** Whether any pixel in the box round (x, y) in the figure's space is dark. */
function inked(ctx: CanvasRenderingContext2D, x: number, y: number, half = 3): boolean {
  const data = ctx.getImageData(Math.round(FEET.x + x - half), Math.round(FEET.y + y - half), half * 2, half * 2).data
  for (let i = 0; i < data.length; i += 4) if (data[i] < 128) return true
  return false
}

const pixels = (ctx: CanvasRenderingContext2D) => Buffer.from(ctx.getImageData(0, 0, SIZE, SIZE).data).toString('base64')

describe('doodleLayers', () => {
  const joints = stickFigureJoints(REST_POSE, STYLE)
  const chest = { x: (joints.neck.x + joints.hip.x) / 2, y: (joints.neck.y + joints.hip.y) / 2 }

  it('hides the spine inside the shirt when it has a fill, and shows it without one', () => {
    expect(inked(drawn(STYLE), chest.x, chest.y)).toBe(true)
    expect(inked(drawn({ ...STYLE, layers: doodleLayers({ top: 'shirt', fill: '#ffffff' }) }), chest.x, chest.y)).toBe(false)
    expect(inked(drawn({ ...STYLE, layers: doodleLayers({ top: 'shirt' }) }), chest.x, chest.y)).toBe(true)
  })

  it('starts the legs under the shorts: their tops are hidden', () => {
    // Just below the hips, on the left thigh: inside the shirt's hem or the shorts.
    const thigh = { x: joints.hip.x + (joints.knees.left.x - joints.hip.x) * 0.45, y: joints.hip.y + (joints.knees.left.y - joints.hip.y) * 0.45 }
    expect(inked(drawn(STYLE), thigh.x, thigh.y, 2)).toBe(true)
    expect(inked(drawn({ ...STYLE, layers: doodleLayers({ top: 'shirt', shorts: true, fill: '#ffffff' }) }), thigh.x, thigh.y, 2)).toBe(false)
  })

  it('draws each kind of top differently, and nothing for none with the extras off', () => {
    const plain = pixels(drawn(STYLE))
    const bare = doodleLayers({ top: 'none', ears: false, nose: false, fingers: false, hair: 0 })
    expect(pixels(drawn({ ...STYLE, layers: bare }))).toBe(plain)
    const tops = (['shirt', 'kurta', 'dress'] as const).map((top) => pixels(drawn({ ...STYLE, layers: doodleLayers({ top, fill: '#ffffff' }) })))
    expect(new Set([plain, ...tops]).size).toBe(4)
  })

  it('runs the extra layers after its own, in the same places', () => {
    const calls: string[] = []
    const extra: FigureLayers = {
      body: () => calls.push('extra body'),
      overHead: () => calls.push('extra head'),
      front: () => calls.push('extra front'),
    }
    const layers = doodleLayers({}, extra)
    expect(layers.front).toBe(extra.front)
    drawn({ ...STYLE, layers })
    expect(calls).toEqual(['extra body', 'extra head', 'extra front'])
  })

  it('draws with the figure’s pen when sketched, so it boils and is deterministic', () => {
    const sketched = (time: number) => {
      const ctx = createCanvas(SIZE, SIZE).getContext('2d') as unknown as CanvasRenderingContext2D
      ctx.translate(FEET.x, FEET.y)
      drawStickFigure(ctx, REST_POSE, { ...STYLE, sketch: { texture: 'chalk', boil: 8 }, layers: doodleLayers({ shorts: true }) }, time)
      return pixels(ctx)
    }
    expect(sketched(0)).toBe(sketched(0))
    expect(sketched(0)).not.toBe(sketched(200))
  })

  it('draws long hair and a bun differently from strands, and a bindi', () => {
    const head = (outfit: Parameters<typeof doodleLayers>[0]) =>
      pixels(drawn({ ...STYLE, layers: doodleLayers({ top: 'none', ears: false, nose: false, fingers: false, ...outfit }) }))
    const styles = [head({}), head({ hairStyle: 'long' }), head({ hairStyle: 'bun' }), head({ hairStyle: 'bun', bindi: true })]
    expect(new Set(styles).size).toBe(4)
  })
})

describe('stick figure eyes and head shape', () => {
  const head = stickFigureJoints(REST_POSE, STYLE).head

  it('draws ring eyes as a circle with a dot, where dot eyes are solid', () => {
    // Across the right eye: dot eyes are ink in the middle; ring eyes have ink at the rim too.
    const eyeY = head.center.y + head.eyeY * head.ry
    const row = (style: StickStyle) => {
      const ctx = drawn(style)
      // From just inside the eye to just past it: the right eye is about a third of the way out.
      const from = head.center.x + (head.faceX + 0.12) * head.rx
      const data = ctx.getImageData(Math.round(FEET.x + from), Math.round(FEET.y + eyeY), Math.round(0.45 * head.rx), 1).data
      let runs = 0
      let dark = false
      for (let i = 0; i < data.length; i += 4) {
        const now = data[i] < 128
        if (now && !dark) runs++
        dark = now
      }
      return runs
    }
    // A dot is one run of ink across; a ring with its dot is three (rim, dot, rim).
    expect(row(STYLE)).toBe(1)
    expect(row({ ...STYLE, eyes: 'ring' })).toBe(3)
  })

  it('makes the head narrower, not shorter, with headAspect', () => {
    const tall = stickFigureJoints(REST_POSE, { ...STYLE, headAspect: 1.25 }).head
    expect(tall.ry).toBeCloseTo(head.ry)
    expect(tall.rx).toBeCloseTo(head.rx / 1.25)
  })

  it('starts the arms where shoulderDrop says, and drops the shoulder line with shoulderLine none', () => {
    const low = stickFigureJoints(REST_POSE, STYLE)
    const high = stickFigureJoints(REST_POSE, { ...STYLE, shoulderDrop: 0.03 })
    expect(low.shoulders.right.y - low.neck.y).toBeCloseTo(0.1 * 200, 0)
    expect(high.shoulders.right.y - high.neck.y).toBeCloseTo(0.03 * 200, 0)
    // The round shoulder line arches over the spine, between the neck and the
    // shoulders: look down a column halfway out to the right shoulder.
    const arch = (ctx: CanvasRenderingContext2D) => {
      const x = Math.round(FEET.x + (low.neck.x + low.shoulders.right.x) / 2)
      const top = Math.round(FEET.y + low.neck.y + 3)
      const data = ctx.getImageData(x, top, 1, Math.round(low.shoulders.right.y - low.neck.y) - 3).data
      for (let i = 0; i < data.length; i += 4) if (data[i] < 128) return true
      return false
    }
    expect(arch(drawn(STYLE))).toBe(true)
    expect(arch(drawn({ ...STYLE, shoulderLine: 'none' }))).toBe(false)
  })
})

describe('doodle sleeves', () => {
  it('draw nothing over the shirt: a sleeve only shows outside it', () => {
    const style: StickStyle = { ...STYLE, ...DOODLE_FIGURE }
    const joints = stickFigureJoints(REST_POSE, style)
    // Just inside the shirt's side, level with the sleeve's root.
    const inside = { x: joints.shoulders.right.x - 0.035 * 200, y: joints.shoulders.right.y + 0.03 * 200 }
    const outside = { x: joints.shoulders.right.x + 0.04 * 200, y: joints.shoulders.right.y + 0.03 * 200 }
    const ctx = drawn({ ...style, layers: doodleLayers({ top: 'shirt', fill: '#ffffff', fingers: false }) })
    expect(inked(ctx, inside.x, inside.y, 2)).toBe(false)
    // The sleeve's flap is out there: its outline crosses the band beside the shoulder.
    const band = ctx.getImageData(Math.round(FEET.x + outside.x - 4), Math.round(FEET.y + joints.shoulders.right.y - 12), 8, 30).data
    let ink = false
    for (let i = 0; i < band.length; i += 4) if (band[i] < 128) ink = true
    expect(ink).toBe(true)
  })
})
