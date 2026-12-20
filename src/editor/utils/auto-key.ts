/**
 * Auto-key: turn on-stage edits into keyframes at the playhead.
 *
 * With auto-key on, dragging or rotating an element on the stage does not
 * change its base `x`, `y` or `rotation`. It keys the `x`, `y` and `rotate`
 * tracks instead. Those tracks are offsets added on top of the base values
 * (the DOM adapter turns them into `translateX/Y` and `rotate`), so the base
 * pose at time 0 stays as it was.
 *
 * Pure helpers; the preview panel does the pointer work.
 */
import type { AnimatableValue, Keyframe } from '../../engine'

/** The properties an on-stage move or rotate keys. */
export type AutoKeyProperty = 'x' | 'y' | 'rotate'

/** Animated values per target, as `timeline.getStateAtTime(t).values` holds them. */
export type StateValues = ReadonlyMap<string, ReadonlyMap<string, AnimatableValue>>

/** The animated offset of `property` on `target`, or 0 when it is not animated. */
export function animatedOffset(values: StateValues | undefined, target: string, property: AutoKeyProperty): number {
  const value = values?.get(target)?.get(property)
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/**
 * Keys to put before the first key of a new auto-key track. A new track at a
 * later time starts from a zero offset at time 0, so the element still looks
 * the same before the playhead.
 */
export function autoKeyLeadIn(_property: string, time: number): Keyframe[] {
  return time > 0 ? [{ time: 0, value: 0 }] : []
}

/** Round a keyed value so the JSON stays readable (0.01 px / degree). */
export function roundKeyValue(value: number): number {
  return Math.round(value * 100) / 100
}
