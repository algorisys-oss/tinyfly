/**
 * Pivot: the point an element rotates and scales about.
 *
 * Stored as the animatable `originX` / `originY` properties (percent of the
 * element's box, 50/50 = centre), which every adapter already applies. A pivot
 * set in the editor is a constant: one keyframe at time 0. Centre is the
 * default, so choosing it removes the tracks.
 */
import type { Keyframe } from '../../engine'

export interface Pivot {
  /** Percent across the box (0 = left, 100 = right). */
  x: number
  /** Percent down the box (0 = top, 100 = bottom). */
  y: number
}

export const CENTRE_PIVOT: Pivot = { x: 50, y: 50 }

/** The nine pivot presets: corners, edge midpoints and the centre. */
export const PIVOT_PRESETS: ReadonlyArray<Pivot> = [0, 50, 100].flatMap((y) => [0, 50, 100].map((x) => ({ x, y })))

const clampPercent = (v: number) => (Number.isFinite(v) ? Math.max(-100, Math.min(200, v)) : 50)

/** Tracks that hold `pivot` as a constant; empty keyframes (removing them) for the centre. */
export function pivotTracks(pivot: Pivot): Array<{ property: 'originX' | 'originY'; keyframes: Keyframe[] }> {
  const x = clampPercent(pivot.x)
  const y = clampPercent(pivot.y)
  const constant = (value: number): Keyframe[] => (value === 50 ? [] : [{ time: 0, value }])
  // Keep both when either is off-centre, so the pair always reads as one setting.
  const both = x !== 50 || y !== 50
  return [
    { property: 'originX', keyframes: both ? [{ time: 0, value: x }] : constant(x) },
    { property: 'originY', keyframes: both ? [{ time: 0, value: y }] : constant(y) },
  ]
}

/** Where the pivot sits on the stage, for an element box and its animated offset. */
export function pivotOnStage(
  box: { x: number; y: number; width: number; height: number },
  pivot: Pivot,
  offset: { x: number; y: number } = { x: 0, y: 0 }
): { x: number; y: number } {
  // Rotation and scale happen about the pivot, so they never move it.
  return {
    x: box.x + (box.width * pivot.x) / 100 + offset.x,
    y: box.y + (box.height * pivot.y) / 100 + offset.y,
  }
}
