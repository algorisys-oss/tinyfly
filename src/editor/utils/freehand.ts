/**
 * The freehand brush: turn the points of a drag into a smooth path.
 *
 * A dragged stroke has many points, most of them jitter from the hand and the
 * mouse. Two steps make it a clean, editable path:
 *
 * 1. Simplify (Ramer–Douglas–Peucker): keep only the points the stroke needs to
 *    stay within `tolerance` px of the drawn line. Jitter smaller than that goes.
 * 2. Smooth: give each kept point Bézier handles along the line through its
 *    neighbours (Catmull–Rom), so the path curves through them with no corners.
 *
 * The result is ordinary pen nodes (pen-path.ts): the same path element the pen
 * tool makes, editable point by point. Pure and deterministic: the same points
 * always give the same path.
 */
import type { PenNode } from './pen-path'

export interface Point {
  x: number
  y: number
}

/** How far the path may stray from the drawn points, in px (default 1.5). */
export const DEFAULT_FREEHAND_TOLERANCE = 1.5

/** The distance from p to the segment a–b. */
function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSq = dx * dx + dy * dy
  if (lengthSq === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** The points a polyline needs to stay within `tolerance` of itself (Ramer–Douglas–Peucker). */
export function simplifyPoints(points: readonly Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points.slice()
  const keep = new Array<boolean>(points.length).fill(false)
  keep[0] = true
  keep[points.length - 1] = true
  // An explicit stack instead of recursion: long strokes have thousands of points.
  const stack: Array<[number, number]> = [[0, points.length - 1]]
  while (stack.length > 0) {
    const [first, last] = stack.pop()!
    let farthest = -1
    let farthestDistance = tolerance
    for (let i = first + 1; i < last; i++) {
      const distance = distanceToSegment(points[i], points[first], points[last])
      if (distance > farthestDistance) {
        farthest = i
        farthestDistance = distance
      }
    }
    if (farthest !== -1) {
      keep[farthest] = true
      stack.push([first, farthest], [farthest, last])
    }
  }
  return points.filter((_, i) => keep[i])
}

/**
 * Pen nodes that curve smoothly through the points: each handle points along
 * the line from the previous point to the next (Catmull–Rom, a sixth of it),
 * and the ends have none, so the path starts and ends exactly at them.
 */
export function smoothNodes(points: readonly Point[]): PenNode[] {
  if (points.length < 3) return points.map((p) => ({ x: p.x, y: p.y }))
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return { x: p.x, y: p.y }
    const tx = (points[i + 1].x - points[i - 1].x) / 6
    const ty = (points[i + 1].y - points[i - 1].y) / 6
    return { x: p.x, y: p.y, hIn: { x: p.x - tx, y: p.y - ty }, hOut: { x: p.x + tx, y: p.y + ty } }
  })
}

/**
 * The pen nodes for a freehand stroke, or [] for a click with no drag. Points
 * closer than a tenth of the tolerance to the last kept one are dropped first
 * (a mouse held still repeats its position).
 */
export function freehandNodes(points: readonly Point[], tolerance = DEFAULT_FREEHAND_TOLERANCE): PenNode[] {
  const distinct: Point[] = []
  for (const p of points) {
    const last = distinct[distinct.length - 1]
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > tolerance / 10) distinct.push({ x: p.x, y: p.y })
  }
  if (distinct.length < 2) return []
  return smoothNodes(simplifyPoints(distinct, tolerance))
}
