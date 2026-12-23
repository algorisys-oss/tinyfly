import { createRandom, hashSeed } from '../../engine/authoring/random'

/**
 * A slate (or a chalkboard) to draw chalk on: a dark ground with the cloudy
 * smudges and wiped streaks that old chalk leaves behind. Draw it first, then
 * draw over it with a `sketchPen` whose texture is `chalk`.
 *
 * ```ts
 * drawSlate(ctx, { width: 1280, height: 720, seed: 3 })
 * const pen = sketchPen(ctx, { texture: 'chalk', roughness: 2.5 }, time)
 * ```
 *
 * Every smudge comes from a generator seeded by `seed`, so the slate is the
 * same in every frame and every render. It does not depend on the time: a
 * slate does not boil.
 */
export interface SlateStyle {
  width: number
  height: number
  /** The slate's colour (default a dark blue-grey slate) */
  color?: string
  /** What old chalk left on it: its smudges and streaks (default a pale chalk) */
  dust?: string
  /** How dusty it is, 0 clean .. 1 heavily smudged (default 0.5) */
  smudge?: number
  /** Seed for where the smudges fall (default 1) */
  seed?: number
}

/** Default slate: a dark blue-grey, with pale chalk dust on it. */
export const SLATE_COLOR = '#2b2f2e'
export const SLATE_DUST = '#e8e6dc'

/** At full `smudge`: how many cloudy smudges, and how many wiped streaks across it */
const SMUDGES = 22
const STREAKS = 6

/** Paints the slate over the rectangle (0, 0, width, height). */
export function drawSlate(ctx: CanvasRenderingContext2D, style: SlateStyle): void {
  const { width, height } = style
  const amount = Math.min(1, Math.max(0, style.smudge ?? 0.5))
  const dust = style.dust ?? SLATE_DUST
  const random = createRandom(hashSeed(`slate:${style.seed ?? 1}`))
  const size = Math.max(width, height)

  ctx.save()
  ctx.fillStyle = style.color ?? SLATE_COLOR
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = dust
  ctx.strokeStyle = dust
  ctx.lineCap = 'round'

  // Clouds of rubbed-in chalk: soft-edged, faint, overlapping.
  for (let i = 0; i < Math.round(SMUDGES * amount); i++) {
    const x = random.next() * width
    const y = random.next() * height
    const r = size * (0.08 + random.next() * 0.18)
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r)
    glow.addColorStop(0, dust)
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = glow
    ctx.globalAlpha = 0.03 + random.next() * 0.05
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // Wipes: broad, very faint arcs where a cloth or a palm went across.
  for (let i = 0; i < Math.round(STREAKS * amount); i++) {
    const x = random.next() * width
    const y = random.next() * height
    const reach = size * (0.12 + random.next() * 0.25)
    const angle = (random.next() - 0.5) * 0.8
    const bend = (random.next() - 0.5) * reach * 0.4
    ctx.lineWidth = size * (0.04 + random.next() * 0.06)
    ctx.globalAlpha = 0.008 + random.next() * 0.014
    const dx = Math.cos(angle) * reach
    const dy = Math.sin(angle) * reach
    ctx.beginPath()
    ctx.moveTo(x - dx / 2, y - dy / 2)
    // The control point sits off the middle, square to the wipe, so it arcs.
    ctx.quadraticCurveTo(x - Math.sin(angle) * bend, y + Math.cos(angle) * bend, x + dx / 2, y + dy / 2)
    ctx.stroke()
  }
  ctx.restore()
}
