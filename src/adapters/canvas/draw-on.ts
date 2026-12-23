/**
 * Drawing on, line by line: run any canvas drawing and show only the first
 * part of it, as if a hand were still drawing it.
 *
 * `drawOn(ctx, progress, draw)` runs `draw` twice. The first run paints
 * nothing and measures every stroke the drawing makes, in the order it makes
 * them. The second run paints, and lets through only the first `progress` of
 * that total length: strokes before the cut in full, the stroke at the cut up
 * to the cut, and none after it. So a figure appears the way it is drawn,
 * stroke by stroke, at an even speed along its lines.
 *
 * Fills are not lines: each is painted once the drawing reaches it, whole.
 * Clipping always applies. Strokes of a Path2D, rectangles, text and images
 * appear once the drawing reaches them.
 *
 * The drawing must be deterministic (draw the same strokes both times), which
 * every tinyfly drawing is for a given time. Works with any Canvas 2D context.
 */

/** A path command as the drawing called it, to call again for a whole path. */
type Command = { name: string; args: unknown[] }

type Point = { x: number; y: number }

/** Points per curve, arc or ellipse when a path is measured or cut. */
const CURVE_STEPS = 24

/** Painting methods that draw something other than the current path: shown once the drawing reaches them. */
const WHOLE = ['fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'putImageData']

/** The current path, kept as the drawing builds it. */
class PathRecord {
  commands: Command[] = []
  /** Subpaths flattened to points, in the coordinates the drawing used */
  subpaths: Point[][] = []
  /** The length of each step between flattened points, on screen */
  lengths: number[][] = []
  /** Whether its length has been counted: a path stroked several times (chalk's layers) counts once */
  accounted = false

  private matrix: DOMMatrix | undefined

  private readonly ctx: CanvasRenderingContext2D

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  private last(): Point | undefined {
    const subpath = this.subpaths[this.subpaths.length - 1]
    return subpath?.[subpath.length - 1]
  }

  private screenLength(a: Point, b: Point): number {
    const m = this.matrix ?? (this.matrix = this.ctx.getTransform())
    const dx = b.x - a.x
    const dy = b.y - a.y
    return Math.hypot(m.a * dx + m.c * dy, m.b * dx + m.d * dy)
  }

  /** Begins a subpath at `p`. */
  start(p: Point): void {
    this.matrix = this.ctx.getTransform()
    this.subpaths.push([p])
    this.lengths.push([])
  }

  /** Continues the subpath to `p`, or starts one there when there is none. */
  to(p: Point): void {
    const from = this.last()
    if (!from) return this.start(p)
    this.subpaths[this.subpaths.length - 1].push(p)
    this.lengths[this.lengths.length - 1].push(this.screenLength(from, p))
  }

  /** Points along a curve from the current point, `at(t)` for t in (0, 1]. */
  curve(at: (t: number) => Point): void {
    for (let i = 1; i <= CURVE_STEPS; i++) this.to(at(i / CURVE_STEPS))
  }

  /** Points round an ellipse (an arc when rx = ry), joined to the current point as canvas does. */
  ellipse(x: number, y: number, rx: number, ry: number, rotation: number, start: number, end: number, anticlockwise: boolean): void {
    const sweep = arcSweep(start, end, anticlockwise)
    const cos = Math.cos(rotation)
    const sin = Math.sin(rotation)
    const point = (angle: number): Point => {
      const ex = Math.cos(angle) * rx
      const ey = Math.sin(angle) * ry
      return { x: x + ex * cos - ey * sin, y: y + ex * sin + ey * cos }
    }
    this.to(point(start))
    this.curve((t) => point(start + sweep * t))
  }

  close(): void {
    const subpath = this.subpaths[this.subpaths.length - 1]
    if (subpath && subpath.length > 1) this.to(subpath[0])
    // Canvas starts the next subpath where this one began.
    if (subpath) this.start(subpath[0])
  }

  /** The total length on screen. */
  length(): number {
    let total = 0
    for (const steps of this.lengths) for (const step of steps) total += step
    return total
  }

  /** Builds this path on the real context again: whole, or only its first `length` on screen, as straight steps. */
  rebuild(ctx: CanvasRenderingContext2D, length = Infinity): void {
    ctx.beginPath()
    if (length === Infinity) {
      for (const { name, args } of this.commands) (ctx[name as keyof CanvasRenderingContext2D] as (...a: unknown[]) => void)(...args)
      return
    }
    let left = length
    this.subpaths.forEach((points, s) => {
      if (left <= 0 || points.length < 2) return
      ctx.moveTo(points[0].x, points[0].y)
      for (let i = 1; i < points.length && left > 0; i++) {
        const step = this.lengths[s][i - 1]
        if (step <= left) {
          ctx.lineTo(points[i].x, points[i].y)
          left -= step
        } else {
          const t = left / step
          const a = points[i - 1]
          ctx.lineTo(a.x + (points[i].x - a.x) * t, a.y + (points[i].y - a.y) * t)
          left = 0
        }
      }
    })
  }
}

/** How far canvas sweeps from `start` to `end`, signed, as `arc` and `ellipse` do. */
function arcSweep(start: number, end: number, anticlockwise: boolean): number {
  const turn = Math.PI * 2
  let sweep = end - start
  if (!anticlockwise) {
    if (sweep >= turn) return turn
    sweep %= turn
    return sweep < 0 ? sweep + turn : sweep
  }
  if (-sweep >= turn) return -turn
  sweep %= turn
  return sweep > 0 ? sweep - turn : sweep
}

/**
 * A context that hands everything to `ctx` but keeps the current path, so
 * strokes can be measured or cut. `onStroke` decides what a stroke of the
 * current path does; `onPaint` what any other painting does.
 */
function recordingContext(
  ctx: CanvasRenderingContext2D,
  onStroke: (path: PathRecord, args: unknown[]) => void,
  onPaint: (name: string, args: unknown[], path: PathRecord) => void,
): CanvasRenderingContext2D {
  let path = new PathRecord(ctx)
  const real = ctx as unknown as Record<string, (...args: unknown[]) => unknown>
  const pathCommand = (name: string, record: (...args: number[]) => void) => (...args: unknown[]) => {
    path.commands.push({ name, args })
    record(...(args as number[]))
    return real[name].apply(ctx, args)
  }
  const overrides: Record<string, (...args: unknown[]) => unknown> = {
    beginPath: () => {
      path = new PathRecord(ctx)
      return ctx.beginPath()
    },
    moveTo: pathCommand('moveTo', (x, y) => path.start({ x, y })),
    lineTo: pathCommand('lineTo', (x, y) => path.to({ x, y })),
    closePath: pathCommand('closePath', () => path.close()),
    quadraticCurveTo: pathCommand('quadraticCurveTo', (cx, cy, x, y) => {
      const from = currentPoint(path, { x: cx, y: cy })
      path.curve((t) => ({ x: quad(from.x, cx, x, t), y: quad(from.y, cy, y, t) }))
    }),
    bezierCurveTo: pathCommand('bezierCurveTo', (c1x, c1y, c2x, c2y, x, y) => {
      const from = currentPoint(path, { x: c1x, y: c1y })
      path.curve((t) => ({ x: cubic(from.x, c1x, c2x, x, t), y: cubic(from.y, c1y, c2y, y, t) }))
    }),
    arc: pathCommand('arc', (x, y, r, start, end, anticlockwise) => path.ellipse(x, y, r, r, 0, start, end, Boolean(anticlockwise))),
    ellipse: pathCommand('ellipse', (x, y, rx, ry, rotation, start, end, anticlockwise) => path.ellipse(x, y, rx, ry, rotation, start, end, Boolean(anticlockwise))),
    arcTo: pathCommand('arcTo', (x1, y1) => path.to({ x: x1, y: y1 })),
    rect: pathCommand('rect', (x, y, w, h) => {
      path.start({ x, y })
      path.to({ x: x + w, y })
      path.to({ x: x + w, y: y + h })
      path.to({ x, y: y + h })
      path.close()
    }),
    stroke: (...args: unknown[]) => (args.length > 0 ? onPaint('stroke', args, path) : onStroke(path, args)),
  }
  for (const name of ['fill', 'clip', ...WHOLE]) overrides[name] = (...args: unknown[]) => onPaint(name, args, path)
  return new Proxy(ctx, {
    get(target, key) {
      if (typeof key === 'string' && key in overrides) return overrides[key]
      const value = Reflect.get(target, key)
      return typeof value === 'function' ? value.bind(target) : value
    },
    set(target, key, value) {
      return Reflect.set(target, key, value)
    },
  })
}

function currentPoint(path: PathRecord, fallback: Point): Point {
  const subpath = path.subpaths[path.subpaths.length - 1]
  const point = subpath?.[subpath.length - 1]
  if (point) return point
  path.start(fallback)
  return fallback
}

const quad = (a: number, b: number, c: number, t: number) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c
const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d

/**
 * Draws the first `progress` (0..1) of a drawing, line by line in the order it
 * strokes them. At 1 it is simply `draw(ctx)`; at 0 nothing is drawn.
 */
export function drawOn(ctx: CanvasRenderingContext2D, progress: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
  if (!(progress > 0)) return
  if (progress >= 1) return draw(ctx)

  // First run: measure every stroke, paint nothing.
  let total = 0
  ctx.save()
  draw(
    recordingContext(
      ctx,
      (path) => {
        if (!path.accounted) total += path.length()
        path.accounted = true
      },
      () => undefined,
    ),
  )
  ctx.restore()

  // Second run: paint, up to the cut.
  const budget = total * progress
  let used = 0
  /** How much of each stroked path is shown, on screen; Infinity once the real context holds it whole */
  const shown = new WeakMap<PathRecord, number>()
  const real = ctx as unknown as Record<string, (...args: unknown[]) => unknown>
  /** Fills and clips need the whole path: build it again if a stroke left it cut. */
  const whole = (path: PathRecord) => {
    const length = shown.get(path)
    if (length !== undefined && length !== Infinity) {
      path.rebuild(ctx)
      shown.set(path, Infinity)
    }
  }
  draw(
    recordingContext(
      ctx,
      (path) => {
        if (!path.accounted) {
          const length = path.length()
          const visible = Math.max(0, Math.min(length, budget - used))
          used += length
          path.accounted = true
          // The real context holds the whole path; cut it only when the cut falls inside.
          if (visible > 0 && visible < length) path.rebuild(ctx, visible)
          shown.set(path, visible >= length ? Infinity : visible)
        }
        if (shown.get(path)! > 0) ctx.stroke()
      },
      (name, args, path) => {
        // A Path2D argument is its own path; anything else paints the current one.
        const ownPath = (name === 'fill' || name === 'clip') && typeof args[0] === 'object'
        if (name === 'clip') {
          if (!ownPath) whole(path)
          real.clip.apply(ctx, args)
          return
        }
        if (used >= budget) return
        if (name === 'fill' && !ownPath) whole(path)
        real[name].apply(ctx, args)
      },
    ),
  )
}
