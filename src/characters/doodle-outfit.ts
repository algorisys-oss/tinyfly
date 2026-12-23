import type { SketchPen } from '../adapters/canvas/sketch'
import type { FigureLayer, FigureLayers, SleeveLayer, StickJoints, StickSide, StickStyle } from './stick-figure'
import { headPoint } from './stick-figure'

/**
 * A stick figure dressed the way a child draws people: a box for a shirt with
 * little sleeves, a box of shorts with the legs coming out of the bottom, a
 * long kurta with a V neck, or a dress; ears, a hooked nose, scribbled fingers
 * and a few strands of hair. They are figure layers (see `StickStyle.layers`),
 * so they bend and lean with every pose and walk, and when the figure is
 * sketched they are drawn with its pen: they boil, and in chalk they are chalk.
 *
 * ```ts
 * stickFigureTarget({
 *   x: 400, y: 560,
 *   style: {
 *     height: 220, headSize: 0.42, shoulderWidth: 0.07, headFill: 'none',
 *     sketch: { texture: 'chalk' },
 *     layers: doodleLayers({ top: 'shirt', shorts: true, fill: SLATE_COLOR }),
 *   },
 * })
 * ```
 *
 * Clothes are outlines. With a `fill` (the colour of the paper or slate
 * underneath) the inside of each piece is painted first, so the spine and the
 * tops of the legs do not show through, as in a drawing where the legs start
 * under the shorts. Spread {@link DOODLE_FIGURE} into the style so the arms
 * come out at the shirt's top corners, and give it a `shoulderWidth` (about
 * 0.09 to 0.15) for how wide the shirt is.
 */
export interface DoodleOutfit {
  /** What is worn on top (default `shirt`) */
  top?: 'shirt' | 'kurta' | 'dress' | 'none'
  /** A box of shorts under the shirt or kurta (default false) */
  shorts?: boolean
  /**
   * How far the top reaches below the hips, as a fraction of the height
   * (default 0.08 for a shirt, 0.14 for a kurta, 0.18 for a dress). A child
   * draws a long body and short legs: a longer top gives that.
   */
  length?: number
  /** The paper's or slate's colour, painted inside the clothes; omit to leave them see-through */
  fill?: string
  /** Half-circle ears on both sides of the head (default true) */
  ears?: boolean
  /** A big hooked nose, pointing the way the figure faces (default true) */
  nose?: boolean
  /** A few scribbled fingers at each wrist (default true) */
  fingers?: boolean
  /** Strands of hair on top of the head (default 5; 0 for none), for `hairStyle: 'strands'` */
  hair?: number
  /** Strands that stick out every way, as a boy's do (default false) */
  wildHair?: boolean
  /**
   * `strands` (default): a few lines on top. `long`: hair framing the face
   * down to the shoulders, with a fringe. `bun`: hair close over the top,
   * parted, with a bun at the back.
   */
  hairStyle?: 'strands' | 'long' | 'bun'
  /** A dot on the forehead (default false) */
  bindi?: boolean
}

/**
 * Stick-figure style that goes with these clothes: the arms start just under
 * the shirt's top corners, no line joins the shoulders (the shirt's top edge
 * is that line), and the eyes are rings with a dot. Spread it into the style.
 */
export const DOODLE_FIGURE: Pick<StickStyle, 'shoulderDrop' | 'shoulderLine' | 'eyes'> = {
  shoulderDrop: 0.03,
  shoulderLine: 'none',
  eyes: 'ring',
}

/** Sizes as fractions of the figure's height. */
const SIZE = {
  /** Half the shirt's width when the figure's shoulders are one point */
  halfWidth: 0.075,
  /** How far each top reaches below the hips by default */
  drop: { shirt: 0.08, kurta: 0.14, dress: 0.18, none: 0 },
  /** A sleeve's width round the arm, and a kurta's at its cuff */
  sleeve: 0.05,
  kurtaCuff: 0.1,
  /** How far below the top's hem the shorts reach, and how far they stand off the thigh */
  shortsBelow: 0.14,
  shortsSpread: 0.045,
  /** A scribbled finger's length, and its line as a share of the figure's */
  finger: 0.045,
  fingerLine: 0.45,
}

/** Scribbled fingers: each one's angle off the hand (radians) and its length against the longest. */
const FINGERS = [
  [-0.75, 0.7],
  [-0.25, 1],
  [0.25, 0.95],
  [0.75, 0.75],
] as const

type Point = { x: number; y: number }

const along = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const plus = (p: Point, d: Point, k: number): Point => ({ x: p.x + d.x * k, y: p.y + d.y * k })

/** The unit vector from `a` to `b`, and the one square to it (turned a quarter clockwise on screen). */
function axes(a: Point, b: Point): { u: Point; n: Point } {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
  return { u, n: { x: -u.y, y: u.x } }
}

/**
 * Draws a closed outline: painted inside with `fill` first when given, then
 * stroked with the figure's pen, or plainly when it is not sketched.
 */
function piece(ctx: CanvasRenderingContext2D, points: Point[], fill: string | undefined, pen?: SketchPen): void {
  if (fill) {
    ctx.save()
    ctx.fillStyle = fill
    ctx.beginPath()
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  stroke(ctx, [...points, points[0]], pen)
}

/** An open line, with the pen when there is one. */
function stroke(ctx: CanvasRenderingContext2D, points: Point[], pen?: SketchPen, curved = false): void {
  if (pen) return curved ? pen.curve(points) : pen.line(points)
  ctx.beginPath()
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.stroke()
}

/** The top's outline, a quadrilateral from the collar to the hem; none for `top: 'none'`. */
function topOutline(joints: StickJoints, outfit: DoodleOutfit): Point[] | undefined {
  const top = outfit.top ?? 'shirt'
  if (top === 'none') return undefined
  const { u: up, n } = axes(joints.hip, joints.neck)
  const w = halfWidth(joints)
  const hem = plus(joints.hip, up, -(outfit.length ?? SIZE.drop[top]) * joints.height)
  const flare = top === 'dress' ? 1.9 : top === 'kurta' ? 1.15 : 1
  const narrow = top === 'dress' ? 0.75 : 1
  return [plus(joints.neck, n, -w * narrow), plus(joints.neck, n, w * narrow), plus(hem, n, w * flare), plus(hem, n, -w * flare)]
}

/** Half the shirt's width: to the shoulders when they are apart, else a child's-drawing default. */
function halfWidth(joints: StickJoints): number {
  const apart = Math.hypot(joints.shoulders.right.x - joints.shoulders.left.x, joints.shoulders.right.y - joints.shoulders.left.y) / 2
  return apart > 1 ? apart : SIZE.halfWidth * joints.height
}

/** The shirt, kurta or dress, and the shorts: drawn after the legs and spine, before the arms. */
function bodyLayer(outfit: DoodleOutfit): FigureLayer {
  const top = outfit.top ?? 'shirt'
  return (ctx, joints, _time, pen) => {
    const h = joints.height
    const { u: up, n } = axes(joints.hip, joints.neck)
    const down = { x: -up.x, y: -up.y }
    const w = halfWidth(joints)
    const drop = (outfit.length ?? SIZE.drop[top]) * h
    const hem = plus(joints.hip, down, drop)

    if (outfit.shorts) {
      // A box from the top's hem round both thighs, notched between the legs.
      const thigh = Math.hypot(joints.knees.left.x - joints.hip.x, joints.knees.left.y - joints.hip.y) || 1
      const reach = (side: StickSide) => along(joints.hip, joints.knees[side], Math.min(0.95, (drop + SIZE.shortsBelow * h) / thigh))
      const outward = (side: StickSide) => {
        const { n: across } = axes(joints.hip, joints.knees[side])
        // Away from the other leg, whichever way the thigh points.
        const other = joints.knees[side === 'left' ? 'right' : 'left']
        const sign = (across.x * (joints.knees[side].x - other.x) + across.y * (joints.knees[side].y - other.y)) >= 0 ? 1 : -1
        return { x: across.x * sign, y: across.y * sign }
      }
      const s = SIZE.shortsSpread * h
      const leftOut = plus(reach('left'), outward('left'), s)
      const leftIn = plus(reach('left'), outward('left'), -s * 0.6)
      const rightOut = plus(reach('right'), outward('right'), s)
      const rightIn = plus(reach('right'), outward('right'), -s * 0.6)
      const waist = top === 'none' ? plus(joints.hip, up, 0.02 * h) : hem
      const crotch = plus(hem, down, (top === 'none' ? 0.05 : 0.04) * h)
      // Waist corners on the side each leg is drawn on.
      const leftSide = leftOut.x < rightOut.x ? -1 : 1
      piece(ctx, [plus(waist, n, w * leftSide * 0.95), plus(waist, n, -w * leftSide * 0.95), rightOut, rightIn, crotch, leftIn, leftOut], outfit.fill, pen)
    }

    const outline = topOutline(joints, outfit)
    if (!outline) return
    piece(ctx, outline, outfit.fill, pen)
    if (top === 'kurta') {
      // A V neck, from the collar's corners to the middle of the chest.
      const v = plus(joints.neck, down, 0.09 * h)
      stroke(ctx, [plus(joints.neck, n, -w * 0.45), v, plus(joints.neck, n, w * 0.45)], pen)
    }
  }
}

/** A short sleeve round the upper arm (a kurta's is long and wide), then the fingers at the wrist. */
function sleeveLayer(outfit: DoodleOutfit): SleeveLayer {
  const top = outfit.top ?? 'shirt'
  return (ctx, joints, side, _time, pen) => {
    const h = joints.height
    const shoulder = joints.shoulders[side]
    const outline = topOutline(joints, outfit)
    if (outline) {
      // A tube round the upper arm from the shoulder (a kurta's to the elbow,
      // flaring), trimmed to outside the top: it comes out of the shirt's side
      // as a flap, and none of it is drawn over the shirt.
      const kurta = top === 'kurta'
      const elbow = joints.elbows[side]
      const { u: d, n } = axes(shoulder, elbow)
      const upper = Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y)
      const root = (SIZE.sleeve * h) / 2
      const open = ((kurta ? SIZE.kurtaCuff : SIZE.sleeve) * h) / 2
      const start = plus(shoulder, d, -root)
      const cuff = plus(shoulder, d, upper * (kurta ? 1 : top === 'dress' ? 0.3 : 0.45))
      ctx.save()
      ctx.beginPath()
      ctx.rect(-10 * h, -10 * h, 20 * h, 20 * h)
      outline.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
      ctx.closePath()
      ctx.clip('evenodd')
      piece(ctx, [plus(start, n, root), plus(cuff, n, open), plus(cuff, n, -open), plus(start, n, -root)], outfit.fill, pen)
      ctx.restore()
    }
    if (outfit.fingers ?? true) {
      // Four short strokes of uneven length fanned out along the hand's direction.
      const wrist = joints.hands[side]
      const angle = joints.handAngle[side]
      ctx.lineWidth = joints.lineWidth * SIZE.fingerLine
      for (const [spread, reach] of FINGERS) {
        const a = angle + spread
        const length = SIZE.finger * h * reach
        stroke(ctx, [wrist, { x: wrist.x + Math.cos(a) * length, y: wrist.y + Math.sin(a) * length }], pen)
      }
    }
  }
}

/** Ears, a hooked nose and strands of hair, over the head. */
function headLayer(outfit: DoodleOutfit): FigureLayer {
  return (ctx, joints, _time, pen) => {
    const head = joints.head
    const facing = joints.facing
    ctx.lineWidth = joints.lineWidth * 0.8
    if (outfit.ears ?? true) {
      for (const side of [-1, 1]) {
        const at = (x: number, y: number) => headPoint(head, side * x, y)
        stroke(ctx, [at(0.97, head.eyeY - 0.05), at(1.2, head.eyeY + 0.02), at(1.17, head.eyeY + 0.25), at(0.96, head.eyeY + 0.3)], pen, true)
      }
    }
    if (outfit.nose ?? true) {
      // Down from between the eyes, out toward the facing side, and hooked back under.
      const x = head.faceX
      const middle = (head.eyeY + head.mouthY) / 2
      const at = (dx: number, y: number) => headPoint(head, x + facing * dx, y)
      stroke(ctx, [at(0, head.eyeY + 0.06), at(0.1, middle - 0.02), at(0.13, middle + 0.1), at(-0.06, middle + 0.08)], pen, true)
    }
    const style = outfit.hairStyle ?? 'strands'
    // Head units mirrored for facing, so the back of the head is behind the face.
    const at = (x: number, y: number) => headPoint(head, facing * x, y)
    if (style === 'long') {
      // Down one side to the shoulder, over the top, and down the other side.
      stroke(ctx, [at(-1.12, 1.05), at(-1.22, 0.35), at(-1.12, -0.55), at(-0.6, -1.08), at(0.2, -1.12), at(0.85, -0.85), at(1.18, -0.2), at(1.2, 0.45), at(1.1, 1.05)], pen, true)
      // A fringe swept across the forehead from the parting.
      stroke(ctx, [at(0.1, -1.08), at(-0.25, -0.72), at(-0.85, -0.5)], pen, true)
    } else if (style === 'bun') {
      stroke(ctx, [at(-1.02, -0.05), at(-0.85, -0.85), at(0, -1.12), at(0.85, -0.85), at(1.02, -0.05)], pen, true)
      stroke(ctx, [at(0.05, -1.1), at(0.12, -0.72)], pen)
      const bun = at(-0.75, -1.05)
      const r = head.rx * 0.32
      if (pen) pen.circle(bun.x, bun.y, r)
      else {
        ctx.beginPath()
        ctx.arc(bun.x, bun.y, r, 0, Math.PI * 2)
        ctx.stroke()
      }
    } else {
      const strands = outfit.hair ?? 5
      for (let i = 0; i < strands; i++) {
        const across = strands === 1 ? 0 : -0.55 + (1.1 * i) / (strands - 1)
        // Each strand leans and reaches a little differently, as a child scribbles them.
        const jitter = Math.sin(i * 12.9898) * 0.12
        const wild = outfit.wildHair ?? false
        const root = headPoint(head, across, -0.94 + Math.abs(across) * 0.25)
        const tip = headPoint(head, across * (wild ? 1.5 : 1.15) + jitter, -1.25 - (wild ? 0.2 : 0) + Math.abs(across) * 0.2 + jitter * 0.5)
        stroke(ctx, [root, tip], pen)
      }
    }
    if (outfit.bindi) {
      const dot = headPoint(head, head.faceX, head.eyeY - 0.3)
      ctx.beginPath()
      ctx.arc(dot.x, dot.y, Math.max(1.5, head.rx * 0.06), 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/**
 * Figure layers for a child's-drawing outfit. `extra` layers run after the
 * outfit's own in the same place, for what a scene adds (a moustache over the
 * head, a stick in front).
 */
export function doodleLayers(outfit: DoodleOutfit = {}, extra: FigureLayers = {}): FigureLayers {
  const body = bodyLayer(outfit)
  const sleeve = sleeveLayer(outfit)
  const head = headLayer(outfit)
  const then = <T extends unknown[]>(first: (...args: T) => void, after?: (...args: T) => void) =>
    after ? (...args: T) => (first(...args), after(...args)) : first
  return {
    ...extra,
    body: then(body, extra.body),
    sleeve: then(sleeve, extra.sleeve),
    overHead: then(head, extra.overHead),
  }
}
