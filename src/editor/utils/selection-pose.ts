/**
 * Selection pose: where an element is drawn at the playhead, so the stage's
 * selection handles can sit on the drawing instead of on the base box.
 *
 * The adapters draw an element as its base box moved by the animated offset
 * and turned and scaled about its pivot:
 *
 *   drawn = pivot + offset + R(rotate) · S(scaleX, scaleY) · (point − pivot)
 *
 * where `pivot` is `originX` / `originY` percent of the base box (50/50 = the
 * centre). This module computes that pose from a sampled state and maps points
 * and drag deltas through it. Pure: no DOM, no store.
 *
 * The rules follow the DOM adapter:
 * - `motionPathX/Y` stand in for `x` / `y`, and `motionPathRotate` for `rotate`.
 * - An animated `rotate` (or `rotateZ`) replaces the base rotation; it does not
 *   add to it. Without one the base rotation is drawn.
 * - `scale` multiplies `scaleX` and `scaleY`.
 */
import type { AnimatableValue } from '../../engine'

export type StateValues = ReadonlyMap<string, ReadonlyMap<string, AnimatableValue>>

export interface Point {
  x: number
  y: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Pose {
  /** Animated translation, in stage px. */
  offsetX: number
  offsetY: number
  /** Drawn rotation, in degrees (the animated rotate, or the base rotation). */
  rotate: number
  /** Drawn scale per axis (`scale` already multiplied in). */
  scaleX: number
  scaleY: number
  /** Pivot, in percent of the base box. */
  pivotX: number
  pivotY: number
}

/** A resize handle, named by compass point. */
export type ResizeHandle = 'nw' | 'n' | 'ne' | 'w' | 'e' | 'sw' | 's' | 'se'

/** Where each handle sits on the box, as fractions of its width and height. */
export const HANDLE_FRACTIONS: Readonly<Record<ResizeHandle, Point>> = {
  nw: { x: 0, y: 0 },
  n: { x: 0.5, y: 0 },
  ne: { x: 1, y: 0 },
  w: { x: 0, y: 0.5 },
  e: { x: 1, y: 0.5 },
  sw: { x: 0, y: 1 },
  s: { x: 0.5, y: 1 },
  se: { x: 1, y: 1 },
}

const num = (v: AnimatableValue | undefined): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined

/** The pose of `target` in a sampled state; `baseRotation` is the element's own rotation. */
export function poseAt(values: StateValues | undefined, target: string, baseRotation = 0): Pose {
  const props = values?.get(target)
  const get = (property: string) => num(props?.get(property))
  const uniform = get('scale') ?? 1
  return {
    offsetX: get('motionPathX') ?? get('x') ?? 0,
    offsetY: get('motionPathY') ?? get('y') ?? 0,
    rotate: get('motionPathRotate') ?? get('rotate') ?? get('rotateZ') ?? baseRotation,
    scaleX: uniform * (get('scaleX') ?? 1),
    scaleY: uniform * (get('scaleY') ?? 1),
    pivotX: get('originX') ?? 50,
    pivotY: get('originY') ?? 50,
  }
}

/** True when the pose draws the base box as it is (nothing moved, turned or scaled). */
export function isIdentityPose(pose: Pose): boolean {
  return (
    pose.offsetX === 0 &&
    pose.offsetY === 0 &&
    ((pose.rotate % 360) + 360) % 360 === 0 &&
    pose.scaleX === 1 &&
    pose.scaleY === 1
  )
}

/** The pivot on the stage before the offset is added. */
export function pivotPoint(box: Box, pose: Pose): Point {
  return { x: box.x + (box.width * pose.pivotX) / 100, y: box.y + (box.height * pose.pivotY) / 100 }
}

/** Rotate a vector by `degrees` (clockwise on screen, as CSS and Canvas do). */
function rotateVector(v: Point, degrees: number): Point {
  const a = (degrees * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  return { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos }
}

/** Where a point of the base box (stage units) is drawn under the pose. */
export function poseToStage(box: Box, pose: Pose, point: Point): Point {
  const pivot = pivotPoint(box, pose)
  const turned = rotateVector({ x: (point.x - pivot.x) * pose.scaleX, y: (point.y - pivot.y) * pose.scaleY }, pose.rotate)
  return { x: pivot.x + pose.offsetX + turned.x, y: pivot.y + pose.offsetY + turned.y }
}

/** A point of the box at fractions of its width and height, drawn under the pose. */
export function boxPointOnStage(box: Box, pose: Pose, fraction: Point): Point {
  return poseToStage(box, pose, { x: box.x + box.width * fraction.x, y: box.y + box.height * fraction.y })
}

/** A scale that can be divided by: a zero scale counts as a tiny one of the same sign. */
const safeScale = (s: number) => (Math.abs(s) < 1e-6 ? (s < 0 ? -1e-6 : 1e-6) : s)

/**
 * A drag on the stage, as a delta in the base box's own units: the turn and the
 * scale taken back out. Translation does not change a delta.
 */
export function stageDeltaToLocal(pose: Pose, dx: number, dy: number): Point {
  const unturned = rotateVector({ x: dx, y: dy }, -pose.rotate)
  return { x: unturned.x / safeScale(pose.scaleX), y: unturned.y / safeScale(pose.scaleY) }
}

/**
 * The rotation handle: `distance` px outward from the drawn top-centre, along
 * the drawn box's "up". A negative `scaleY` puts the top edge underneath, so
 * outward is then down the box.
 */
export function rotationHandleOnStage(box: Box, pose: Pose, distance: number): { handle: Point; edge: Point } {
  const edge = boxPointOnStage(box, pose, { x: 0.5, y: 0 })
  const up = rotateVector({ x: 0, y: pose.scaleY < 0 ? 1 : -1 }, pose.rotate)
  return { edge, handle: { x: edge.x + up.x * distance, y: edge.y + up.y * distance } }
}

/** The handle across the box from `handle`, which a resize keeps in place. */
export function oppositeFraction(handle: ResizeHandle): Point {
  const f = HANDLE_FRACTIONS[handle]
  return { x: 1 - f.x, y: 1 - f.y }
}

/**
 * Move a resized base box so the point at `anchor` (fractions of the box) is
 * drawn where it was before the resize. Resizing changes the pivot, which
 * would otherwise slide a turned or scaled element across the stage.
 */
export function keepAnchorOnResize(before: Box, after: Box, pose: Pose, anchor: Point): Box {
  const was = boxPointOnStage(before, pose, anchor)
  const now = boxPointOnStage(after, pose, anchor)
  return { ...after, x: after.x + was.x - now.x, y: after.y + was.y - now.y }
}

/**
 * A new drawn scale for the same base box, with the offset adjusted so the
 * point at `anchor` (fractions of the box) stays where it is drawn. Pass no
 * anchor to scale about the pivot (the offset stays).
 */
export function rescalePose(box: Box, pose: Pose, scaleX: number, scaleY: number, anchor?: Point): Pose {
  const next = { ...pose, scaleX, scaleY }
  if (!anchor) return next
  const was = boxPointOnStage(box, pose, anchor)
  const now = boxPointOnStage(box, next, anchor)
  return { ...next, offsetX: pose.offsetX + was.x - now.x, offsetY: pose.offsetY + was.y - now.y }
}

/** Which axes a handle drives: corners both, edge midpoints one. */
export function handleAxes(handle: ResizeHandle): { x: boolean; y: boolean } {
  const f = HANDLE_FRACTIONS[handle]
  return { x: f.x !== 0.5, y: f.y !== 0.5 }
}

/**
 * Resize a box by dragging one handle `dx` / `dy` (in the box's own units).
 * The opposite handle stays put; `lockAspect` keeps the width-to-height ratio
 * (a corner takes the smaller change, an edge resizes the other axis about its
 * middle). Neither side goes below `minSize`.
 */
export function resizeBox(start: Box, handle: ResizeHandle, dx: number, dy: number, lockAspect: boolean, minSize = 10): Box {
  const f = HANDLE_FRACTIONS[handle]
  const axes = handleAxes(handle)
  // A handle on the left/top edge grows the box when dragged left/up.
  const dw = f.x === 0 ? -dx : dx
  const dh = f.y === 0 ? -dy : dy
  let width = axes.x ? Math.max(minSize, start.width + dw) : start.width
  let height = axes.y ? Math.max(minSize, start.height + dh) : start.height
  if (lockAspect) {
    if (axes.x && axes.y) {
      const scale = Math.min(width / start.width, height / start.height)
      width = Math.max(minSize, start.width * scale)
      height = Math.max(minSize, start.height * scale)
    } else if (axes.x) {
      height = Math.max(minSize, start.height * (width / start.width))
    } else {
      width = Math.max(minSize, start.width * (height / start.height))
    }
  }
  // Keep the opposite handle where it was: a left/top handle moves the origin,
  // and an edge handle's free axis resizes about its middle.
  const x = f.x === 0 ? start.x + start.width - width : f.x === 0.5 ? start.x + (start.width - width) / 2 : start.x
  const y = f.y === 0 ? start.y + start.height - height : f.y === 0.5 ? start.y + (start.height - height) / 2 : start.y
  return { x, y, width, height }
}

const CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'] as const

/** The resize cursor for a handle on the drawn box, turned with it. */
export function resizeCursor(handle: ResizeHandle, pose: Pose): (typeof CURSORS)[number] {
  const f = HANDLE_FRACTIONS[handle]
  const out = rotateVector(
    { x: (f.x - 0.5) * Math.sign(pose.scaleX || 1), y: (f.y - 0.5) * Math.sign(pose.scaleY || 1) },
    pose.rotate
  )
  // The handle's outward direction, folded onto a half turn in 45° steps.
  const degrees = (Math.atan2(out.y, out.x) * 180) / Math.PI
  const step = ((Math.round(degrees / 45) % 4) + 4) % 4
  return CURSORS[step]
}
