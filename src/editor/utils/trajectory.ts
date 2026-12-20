/**
 * Motion trail: where an element's centre travels over the timeline.
 *
 * The preview draws this for the selected element so its path is visible on the
 * stage, whatever moves it: `x` / `y` tracks, a motion path (`motionPathX/Y`),
 * or both. Those are all offsets added to the element's base position, so the
 * drawn centre is the base centre plus their sum.
 *
 * Pure: the caller supplies a sampler (`timeline.getStateAtTime`).
 */
import type { AnimatableValue } from '../../engine'

export type StateValues = ReadonlyMap<string, ReadonlyMap<string, AnimatableValue>>

export interface TrailPoint {
  x: number
  y: number
}

/** Properties whose sum moves an element's centre (all offsets, in px). */
const X_PROPS = ['x', 'motionPathX'] as const
const Y_PROPS = ['y', 'motionPathY'] as const

/** Properties that make an element travel; a trail is drawn when one is animated. */
export const TRAVEL_PROPERTIES: ReadonlySet<string> = new Set(['x', 'y', 'motionPath', 'motionPathX', 'motionPathY'])

const num = (v: AnimatableValue | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** The drawn centre of `target` in one sampled state. */
export function centreAt(values: StateValues | undefined, target: string, base: TrailPoint): TrailPoint {
  const props = values?.get(target)
  let x = base.x
  let y = base.y
  for (const p of X_PROPS) x += num(props?.get(p))
  for (const p of Y_PROPS) y += num(props?.get(p))
  return { x, y }
}

/** Evenly spaced sample times over `[0, duration]`, always including both ends. */
export function trailTimes(duration: number, samples = 60): number[] {
  if (!(duration > 0) || samples < 1) return [0]
  const times: number[] = []
  for (let i = 0; i <= samples; i++) times.push((duration * i) / samples)
  return times
}

/** SVG path data for a polyline through the points (empty for fewer than two). */
export function trailPathData(points: ReadonlyArray<TrailPoint>): string {
  if (points.length < 2) return ''
  const r = (n: number) => Math.round(n * 10) / 10
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${r(p.x)} ${r(p.y)}`).join(' ')
}

/** True when the points do not all sit on one spot (the element really travels). */
export function trailMoves(points: ReadonlyArray<TrailPoint>, tolerance = 0.5): boolean {
  if (points.length < 2) return false
  const [first] = points
  return points.some((p) => Math.abs(p.x - first.x) > tolerance || Math.abs(p.y - first.y) > tolerance)
}
