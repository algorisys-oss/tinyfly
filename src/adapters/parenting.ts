/**
 * Parenting: a target follows another target's move, turn and scale.
 *
 * The adapters draw a target as its base box moved by the animated offset and
 * turned and scaled about its pivot:
 *
 *   drawn = pivot + offset + R(rotate) · S(scaleX, scaleY) · (point − pivot)
 *
 * where `pivot` is `originX` / `originY` percent of the base box (50/50 = the
 * centre). `transformPartsOf` reads those parts from a frame's values; the
 * rules are the DOM adapter's:
 * - `motionPathX/Y` stand in for `x` / `y`, and `motionPathRotate` for `rotate`.
 * - An animated `rotate` (or `rotateZ`) replaces the base rotation; without
 *   one the base rotation is drawn.
 * - `scale` multiplies `scaleX` and `scaleY`.
 *
 * A child is drawn where it is at rest, and follows its parent's change from
 * the parent's rest: if the parent is moved, turned or scaled (about the
 * parent's pivot), so is the child. In matrices, with M a target's own
 * transform at a frame and M₀ its transform at rest:
 *
 *   world(child) = world(parent) · M₀(parent)⁻¹ · M(child)
 *
 * Linking or unlinking a parent therefore never moves anything at rest, and
 * chains (a hand on a forearm on an upper arm) compose. Opacity, colours and
 * 3D turns are not inherited.
 *
 * `resolveParenting` rewrites each child's values into the offset, rotate and
 * scale that draw it at its world transform, so every adapter draws it without
 * knowing about parents. A non-uniform parent scale on a turned child would
 * need a skew; the skew is dropped (the pivot still lands exactly).
 *
 * Pure: plain data in, plain data out. No DOM.
 */
import type { AnimatableValue, AnimationState } from '../engine/types'

export type StateValues = ReadonlyMap<string, ReadonlyMap<string, AnimatableValue>>

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** How a target is drawn: offset, turn and scale about a pivot. */
export interface TransformParts {
  /** Animated translation, in px. */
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

/** What the resolver needs to know about a target that has, or is, a parent. */
export interface ParentingRest {
  /** The base box the target turns and scales about, in the parent's space (the stage). */
  box: Box
  /** Base rotation in degrees, drawn when the frame animates none. */
  rotate?: number
  /** The parent's target name. */
  parent?: string
  /** The target's own base opacity (default 1), drawn when the frame animates none. */
  opacity?: number
  /**
   * Also take the parent's drawn opacity: the target is drawn at its own
   * opacity times its parent's, as the children of a group are. Off by
   * default: a linked element follows its parent's transform only.
   */
  followOpacity?: boolean
}

/**
 * A 2D affine transform, as Canvas and SVG write it: a point (x, y) goes to
 * (a·x + c·y + e, b·x + d·y + f).
 */
export type Affine = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

export const IDENTITY: Affine = [1, 0, 0, 1, 0, 0]

const num = (v: AnimatableValue | undefined): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined

/** The transform parts in a target's frame values; `baseRotation` is its own rotation. */
export function transformPartsOf(props: ReadonlyMap<string, AnimatableValue> | undefined, baseRotation = 0): TransformParts {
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

/** a · b: apply b first, then a. */
export function multiplyAffine(a: Affine, b: Affine): Affine {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ]
}

/** The inverse transform; a collapsed one (zero scale) inverts to the identity. */
export function invertAffine(m: Affine): Affine {
  const det = m[0] * m[3] - m[1] * m[2]
  if (Math.abs(det) < 1e-12) return IDENTITY
  const a = m[3] / det
  const b = -m[1] / det
  const c = -m[2] / det
  const d = m[0] / det
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])]
}

export function applyAffine(m: Affine, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }
}

/** A vector (a drag, a size) through the transform: turn and scale only. */
export function applyAffineToVector(m: Affine, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y, y: m[1] * x + m[3] * y }
}

export function isIdentityAffine(m: Affine, epsilon = 1e-9): boolean {
  return m.every((v, i) => Math.abs(v - IDENTITY[i]) <= epsilon)
}

/** The pivot on the stage, before the offset is added. */
function pivotOf(box: Box, parts: TransformParts): { x: number; y: number } {
  return { x: box.x + (box.width * parts.pivotX) / 100, y: box.y + (box.height * parts.pivotY) / 100 }
}

/** The matrix that draws a box under its transform parts. */
export function partsToAffine(box: Box, parts: TransformParts): Affine {
  const p = pivotOf(box, parts)
  const r = (parts.rotate * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  const a = cos * parts.scaleX
  const b = sin * parts.scaleX
  const c = -sin * parts.scaleY
  const d = cos * parts.scaleY
  // translate(p + offset) · R · S · translate(−p)
  return [a, b, c, d, p.x + parts.offsetX - (a * p.x + c * p.y), p.y + parts.offsetY - (b * p.x + d * p.y)]
}

/**
 * The transform parts that draw `box` (pivot at `pivotX/Y` percent) under the
 * matrix `m`, as nearly as parts can: exact for moves, turns and scales; a
 * skew is dropped. The rotation is the one nearest `hint` (a whole number of
 * turns apart), so it does not jump between −180° and 180°.
 */
export function affineToParts(m: Affine, box: Box, pivotX: number, pivotY: number, hint = 0): TransformParts {
  const [a, b, c, d] = m
  const scaleX = Math.hypot(a, b)
  let rotate: number
  let scaleY: number
  if (scaleX < 1e-9) {
    // Collapsed horizontally: take the turn from the second column.
    rotate = (Math.atan2(-c, d) * 180) / Math.PI
    scaleY = Math.hypot(c, d)
  } else {
    rotate = (Math.atan2(b, a) * 180) / Math.PI
    scaleY = (a * d - b * c) / scaleX
  }
  rotate += 360 * Math.round((hint - rotate) / 360)
  const p = { x: box.x + (box.width * pivotX) / 100, y: box.y + (box.height * pivotY) / 100 }
  const drawn = applyAffine(m, p.x, p.y)
  return { offsetX: drawn.x - p.x, offsetY: drawn.y - p.y, rotate, scaleX, scaleY, pivotX, pivotY }
}

/** Whether a parented target has a parent that is drawn (registered). */
export function hasParents(rests: ReadonlyMap<string, ParentingRest>): boolean {
  for (const rest of rests.values()) if (rest.parent !== undefined && rests.has(rest.parent)) return true
  return false
}

/**
 * World transforms at one frame, memoised. A parent link that would make a
 * loop, or that names a target with no rest, is ignored.
 */
class ParentingFrame {
  private readonly worlds = new Map<string, Affine>()
  private readonly deltas = new Map<string, Affine>()
  private readonly visiting = new Set<string>()
  private readonly values: StateValues
  private readonly rests: ReadonlyMap<string, ParentingRest>

  constructor(values: StateValues, rests: ReadonlyMap<string, ParentingRest>) {
    this.values = values
    this.rests = rests
  }

  own(target: string): Affine {
    const rest = this.rests.get(target)
    if (!rest) return IDENTITY
    return partsToAffine(rest.box, transformPartsOf(this.values.get(target), rest.rotate ?? 0))
  }

  /** The target at rest: its base rotation about the frame's pivot. */
  private atRest(target: string): Affine {
    const rest = this.rests.get(target)
    if (!rest) return IDENTITY
    const parts = transformPartsOf(this.values.get(target), rest.rotate ?? 0)
    return partsToAffine(rest.box, { ...parts, offsetX: 0, offsetY: 0, rotate: rest.rotate ?? 0, scaleX: 1, scaleY: 1 })
  }

  /** The parent's change from its rest: what the target's own transform is drawn through. */
  delta(target: string): Affine {
    const cached = this.deltas.get(target)
    if (cached) return cached
    const parent = this.rests.get(target)?.parent
    let delta: Affine = IDENTITY
    if (parent !== undefined && this.rests.has(parent) && !this.visiting.has(parent)) {
      this.visiting.add(target)
      delta = multiplyAffine(this.world(parent), invertAffine(this.atRest(parent)))
      this.visiting.delete(target)
    }
    this.deltas.set(target, delta)
    return delta
  }

  world(target: string): Affine {
    const cached = this.worlds.get(target)
    if (cached) return cached
    const world = multiplyAffine(this.delta(target), this.own(target))
    this.worlds.set(target, world)
    return world
  }

  /**
   * The opacity a target is drawn at: its own (animated, or its base), times
   * its parent's drawn opacity when it follows it.
   */
  opacity(target: string, seen: Set<string> = new Set()): number {
    const rest = this.rests.get(target)
    const own = num(this.values.get(target)?.get('opacity')) ?? rest?.opacity ?? 1
    seen.add(target)
    const parent = rest?.followOpacity ? rest.parent : undefined
    if (parent === undefined || !this.rests.has(parent) || seen.has(parent)) return own
    return own * this.opacity(parent, seen)
  }

  /** Whether the target or any of its ancestors is animated in this frame. */
  chainAnimated(target: string): boolean {
    const seen = new Set<string>()
    let current: string | undefined = target
    while (current !== undefined && !seen.has(current)) {
      if (this.values.has(current)) return true
      seen.add(current)
      const parent: string | undefined = this.rests.get(current)?.parent
      current = parent !== undefined && this.rests.has(parent) ? parent : undefined
    }
    return false
  }
}

/** Transform properties a resolved child is drawn from, replaced by its world parts. */
const REPLACED = ['x', 'y', 'motionPathX', 'motionPathY', 'motionPathRotate', 'rotate', 'rotateZ', 'scale', 'scaleX', 'scaleY']

/**
 * The parent's change from its rest at this frame, as a matrix: what
 * `target`'s own transform is drawn through. The identity when it has no
 * parent. For editors that turn stage drags back into the child's own units.
 */
export function parentDelta(values: StateValues, rests: ReadonlyMap<string, ParentingRest>, target: string): Affine {
  return new ParentingFrame(values, rests).delta(target)
}

/**
 * A frame's values with every parented target's move, turn and scale replaced
 * by the ones that draw it in its parent's frame. Targets with no parent are
 * passed through as they are; a parented target that is not animated itself
 * gets an entry when its parent is. Returns `values` itself when no target has
 * a registered parent.
 */
export function resolveParenting(values: StateValues, rests: ReadonlyMap<string, ParentingRest>): StateValues {
  if (!hasParents(rests)) return values
  const frame = new ParentingFrame(values, rests)
  let resolved: Map<string, ReadonlyMap<string, AnimatableValue>> | null = null
  for (const [target, rest] of rests) {
    if (rest.parent === undefined || !rests.has(rest.parent)) continue
    // The adapters draw a target at its own opacity, so a follower always gets
    // its product written, animated or not.
    if (rest.followOpacity) {
      const props = new Map(resolved?.get(target) ?? values.get(target) ?? [])
      props.set('opacity', frame.opacity(target))
      resolved ??= new Map(values)
      resolved.set(target, props)
    }
    // A chain with nothing animated draws everything at rest: leave it alone.
    if (!frame.chainAnimated(target)) continue
    const own = transformPartsOf(values.get(target), rest.rotate ?? 0)
    const delta = frame.delta(target)
    const hint = own.rotate + (Math.atan2(delta[1], delta[0]) * 180) / Math.PI
    const world = affineToParts(frame.world(target), rest.box, own.pivotX, own.pivotY, hint)
    const props = new Map(resolved?.get(target) ?? values.get(target) ?? [])
    for (const property of REPLACED) props.delete(property)
    props.set('x', world.offsetX)
    props.set('y', world.offsetY)
    props.set('rotate', world.rotate)
    props.set('scaleX', world.scaleX)
    props.set('scaleY', world.scaleY)
    resolved ??= new Map(values)
    resolved.set(target, props)
  }
  return resolved ?? values
}

/**
 * A frame with parenting resolved (see `resolveParenting`); the same frame
 * object when nothing is parented. This is what the adapters draw.
 */
export function resolveStateParenting(state: AnimationState, rests: ReadonlyMap<string, ParentingRest>): AnimationState {
  const values = resolveParenting(state.values, rests)
  if (values === state.values) return state
  // Every map in `values` is a real Map: the frame's own, or a new one.
  return { ...state, values: values as AnimationState['values'] }
}
