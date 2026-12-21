/**
 * Auto-key: turn on-stage edits into keyframes at the playhead.
 *
 * With auto-key on, dragging, rotating or resizing an element on the stage
 * does not change its base `x`, `y`, `rotation`, `width` or `height`. It keys
 * the `x`, `y`, `rotate` and `scaleX` / `scaleY` (or `scale`) tracks instead,
 * so the base pose at time 0 stays as it was. `x` / `y` are offsets added to
 * the base position; an animated `rotate` replaces the base rotation, and the
 * scales multiply the base size.
 *
 * Pure helpers; the preview panel does the pointer work.
 */
import type { AnimatableValue, Keyframe } from '../../engine'

/** The properties an on-stage move, rotate or resize keys. */
export type AutoKeyProperty = 'x' | 'y' | 'rotate' | 'scale' | 'scaleX' | 'scaleY'

/**
 * What each property is when it is not animated: no offset, no scale. A new
 * `rotate` track rests at the element's base rotation instead (the caller
 * passes it), since an animated rotate replaces the base one.
 */
export const AUTO_KEY_REST: Readonly<Record<AutoKeyProperty, number>> = {
  x: 0,
  y: 0,
  rotate: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
}

/** Animated values per target, as `timeline.getStateAtTime(t).values` holds them. */
export type StateValues = ReadonlyMap<string, ReadonlyMap<string, AnimatableValue>>

/** The animated value of `property` on `target`, or its rest value when it is not animated. */
export function animatedOffset(values: StateValues | undefined, target: string, property: AutoKeyProperty): number {
  const value = values?.get(target)?.get(property)
  return typeof value === 'number' && Number.isFinite(value) ? value : AUTO_KEY_REST[property]
}

/**
 * Keys to put before the first key of a new auto-key track. A new track at a
 * later time starts from the property's rest value at time 0 (no offset, a
 * scale of 1, or `rest` when given), so the element still looks the same
 * before the playhead.
 */
export function autoKeyLeadIn(property: string, time: number, rest?: number): Keyframe[] {
  if (!(time > 0)) return []
  const value = rest ?? AUTO_KEY_REST[property as AutoKeyProperty] ?? 0
  return [{ time: 0, value }]
}

/**
 * Which scale properties a resize keys. An element that already animates the
 * uniform `scale` keeps doing so (the resize then keeps its aspect); otherwise
 * `scaleX` for a handle that drives the width, `scaleY` for one that drives the
 * height, and both for corners or when the aspect is locked.
 */
export function scaleKeysFor(
  handle: { x: boolean; y: boolean },
  options: { hasUniformScale: boolean; lockAspect: boolean }
): Array<'scale' | 'scaleX' | 'scaleY'> {
  if (options.hasUniformScale) return ['scale']
  if (options.lockAspect) return ['scaleX', 'scaleY']
  const keys: Array<'scaleX' | 'scaleY'> = []
  if (handle.x) keys.push('scaleX')
  if (handle.y) keys.push('scaleY')
  return keys
}

/**
 * Round a keyed value so the JSON stays readable: 0.01 px or degree, and 0.0001
 * for a scale (where 0.01 of a wide element is already a visible step).
 */
export function roundKeyValue(value: number, property?: string): number {
  const step = property === 'scale' || property === 'scaleX' || property === 'scaleY' ? 10000 : 100
  return Math.round(value * step) / step
}
