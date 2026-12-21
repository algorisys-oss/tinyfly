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

/** A target's transform at rest. */
export interface TransformRest {
  /** Base rotation in degrees, drawn when the frame animates no rotation. */
  rotate?: number
}

/** Options for registering a DOM or SVG target. */
export interface TargetOptions {
  /** The transform drawn where the frame animates none of it. */
  rest?: TransformRest
}

/** The attribute that carries a target's rest rotation in HTML, in degrees. */
export const REST_ROTATE_ATTRIBUTE = 'data-tinyfly-rotate'

/** The rest values written on an element as attributes; undefined when it has none. */
export function transformRestFromElement(element: { getAttribute(name: string): string | null }): TransformRest | undefined {
  const raw = element.getAttribute(REST_ROTATE_ATTRIBUTE)
  if (raw === null || raw.trim() === '') return undefined
  const rotate = Number(raw)
  return Number.isFinite(rotate) && rotate !== 0 ? { rotate } : undefined
}

/** Whether a frame's properties already rotate the target. */
export function framesRotation(has: (property: string) => boolean): boolean {
  return has('rotate') || has('rotateZ') || has('motionPathRotate')
}
