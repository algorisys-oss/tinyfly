/**
 * Transform rest values: what a target's transform is when the frame does not
 * animate it.
 *
 * An element can have a base rotation of its own (the editor's Rotation
 * field). The DOM and SVG adapters write a whole `transform` each frame, which
 * would replace that rotation as soon as any transform property is animated
 * (an `x` alone). A rest value tells them what to draw instead: a frame with
 * no rotation of its own (`rotate`, `rotateZ` or `motionPathRotate`) is drawn
 * with the rest rotation; an animated rotation replaces it. That is how the
 * Canvas adapter treats a target's own `rotate`, so all three draw alike.
 *
 * Rest values are plain data passed when a target is registered. Pages built
 * from HTML (embeds, exports) carry them as attributes, read by
 * `transformRestFromElement`.
 */

import type { Box, ParentingRest } from './parenting'

/** A target's transform at rest. */
export interface TransformRest {
  /** Base rotation in degrees, drawn when the frame animates no rotation. */
  rotate?: number
  /**
   * The base box the target turns and scales about, in stage px. Needed by a
   * target that has a parent, and by one that is a parent (see parenting.ts).
   */
  box?: Box
  /** The target name of the parent this target moves, turns and scales with. */
  parent?: string
  /** The target's own base opacity (default 1); used with `followOpacity`. */
  opacity?: number
  /** Also take the parent's opacity, as a group's children do (default: transform only). */
  followOpacity?: boolean
}

/** Options for registering a DOM or SVG target. */
export interface TargetOptions {
  /** The transform drawn where the frame animates none of it. */
  rest?: TransformRest
}

/** The attribute that carries a target's rest rotation in HTML, in degrees. */
export const REST_ROTATE_ATTRIBUTE = 'data-tinyfly-rotate'
/** The attribute that carries a target's base box in HTML: "x y width height", in px. */
export const REST_BOX_ATTRIBUTE = 'data-tinyfly-box'
/** The attribute that names a target's parent in HTML (the parent's `data-tinyfly` name). */
export const REST_PARENT_ATTRIBUTE = 'data-tinyfly-parent'

/** "x y width height" for the box attribute. */
export function formatRestBox(box: Box): string {
  return [box.x, box.y, box.width, box.height].map((v) => String(Math.round(v * 1000) / 1000)).join(' ')
}

function parseRestBox(raw: string | null): Box | undefined {
  if (raw === null) return undefined
  const parts = raw.trim().split(/[\s,]+/).map(Number)
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return undefined
  const [x, y, width, height] = parts
  return { x, y, width, height }
}

/** The rest values written on an element as attributes; undefined when it has none. */
export function transformRestFromElement(element: { getAttribute(name: string): string | null }): TransformRest | undefined {
  const rest: TransformRest = {}
  const raw = element.getAttribute(REST_ROTATE_ATTRIBUTE)
  const rotate = raw === null || raw.trim() === '' ? NaN : Number(raw)
  if (Number.isFinite(rotate) && rotate !== 0) rest.rotate = rotate
  const box = parseRestBox(element.getAttribute(REST_BOX_ATTRIBUTE))
  if (box) rest.box = box
  const parent = element.getAttribute(REST_PARENT_ATTRIBUTE)?.trim()
  if (parent) rest.parent = parent
  return Object.keys(rest).length > 0 ? rest : undefined
}

/** Whether a rest value asks an adapter for anything. */
export function hasRest(rest: TransformRest | undefined): rest is TransformRest {
  return rest !== undefined && (rest.rotate !== undefined || rest.box !== undefined || rest.parent !== undefined)
}

/** The parenting view of a target's rest; undefined when it has no box. */
export function parentingRestOf(rest: TransformRest | undefined): ParentingRest | undefined {
  if (!rest?.box) return undefined
  return { box: rest.box, rotate: rest.rotate, parent: rest.parent, opacity: rest.opacity, followOpacity: rest.followOpacity }
}

/** Whether a frame's properties already rotate the target. */
export function framesRotation(has: (property: string) => boolean): boolean {
  return has('rotate') || has('rotateZ') || has('motionPathRotate')
}
