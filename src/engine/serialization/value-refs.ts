/**
 * Load-time values: named tokens in animation JSON that the host fills in.
 *
 * A keyframe value (or a number inside an array value, or a spring's
 * `from` / `to`) may be a token instead of a value:
 *
 *     { "time": 1000, "value": { "$ref": "viewportWidth", "default": 400 } }
 *
 * The host names the values when it loads the animation; a token it does not
 * name takes its `default`. They are resolved once, before the timeline is
 * built, so the engine only ever sees plain values: the same inputs always
 * give the same animation, nothing is evaluated per frame, and no code runs.
 * A token with neither a value nor a default is an error naming it.
 */
import type { AnimatableValue, TimelineDefinition } from '../types'

/** A named value the host supplies at load. */
export interface ValueRef {
  $ref: string
  /** The value used when the host does not supply one. */
  default?: AnimatableValue
}

/**
 * Where load-time values come from: a function from token name to value
 * (undefined for "not mine"), or a plain object of values.
 */
export type RefValues = ((name: string) => AnimatableValue | undefined) | Readonly<Record<string, AnimatableValue>>

/** One token in a timeline definition. */
export interface ValueRefUse {
  name: string
  default?: AnimatableValue
  /** Where it is: `tracks[2].keyframes[1].value`, `tracks[0].spring.to`, … */
  path: string
}

function isAnimatableValue(value: unknown): value is AnimatableValue {
  return (
    (typeof value === 'number' && Number.isFinite(value)) ||
    typeof value === 'string' ||
    (Array.isArray(value) && value.every((v) => typeof v === 'number' && Number.isFinite(v)))
  )
}

/** Whether a value in animation JSON is a token. */
export function isValueRef(value: unknown): value is ValueRef {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && typeof (value as { $ref?: unknown }).$ref === 'string'
}

function lookup(resolve: RefValues | undefined, name: string): AnimatableValue | undefined {
  if (resolve === undefined) return undefined
  if (typeof resolve === 'function') return resolve(name)
  return Object.prototype.hasOwnProperty.call(resolve, name) ? resolve[name] : undefined
}

type Visit = (value: unknown, path: string, numberOnly: boolean) => unknown

/** Walks every place a token may stand, replacing each value with visit's result. */
function walk(definition: TimelineDefinition, visit: Visit): TimelineDefinition {
  let changed = false
  const swap = (value: unknown, path: string, numberOnly: boolean): unknown => {
    const next = visit(value, path, numberOnly)
    if (next !== value) changed = true
    return next
  }
  const value = (v: unknown, path: string): unknown =>
    Array.isArray(v) ? v.map((item, i) => swap(item, `${path}[${i}]`, true)) : swap(v, path, false)

  // Tracks are read as plain data: the kinds differ in where values sit.
  type TrackData = { keyframes?: Array<{ value: unknown }>; spring?: Record<string, unknown> }
  const tracks = (definition.tracks as unknown as TrackData[]).map((track, t) => {
    const base = `tracks[${t}]`
    const out: Record<string, unknown> = { ...track }
    if (Array.isArray(track.keyframes)) {
      out.keyframes = track.keyframes.map((keyframe, k) => ({ ...keyframe, value: value(keyframe.value, `${base}.keyframes[${k}].value`) }))
    }
    const spring = track.spring
    if (spring) out.spring = { ...spring, from: swap(spring.from, `${base}.spring.from`, true), to: swap(spring.to, `${base}.spring.to`, true) }
    return out
  })
  return changed ? ({ ...definition, tracks } as unknown as TimelineDefinition) : definition
}

/** Every token in a definition, in track order: what a host has to supply. */
export function listValueRefs(definition: TimelineDefinition): ValueRefUse[] {
  const uses: ValueRefUse[] = []
  walk(definition, (value, path) => {
    if (isValueRef(value)) uses.push({ name: value.$ref, ...(value.default !== undefined ? { default: value.default } : {}), path })
    return value
  })
  return uses
}

/**
 * The definition with every token replaced by the host's value or its
 * default. Returns the same object when it has no tokens. Throws, naming the
 * token and where it is, for a token with no value and no default, or a value
 * of the wrong kind (a number is needed inside an array and in a spring).
 */
export function resolveValueRefs(definition: TimelineDefinition, resolve?: RefValues): TimelineDefinition {
  return walk(definition, (value, path, numberOnly) => {
    if (!isValueRef(value)) return value
    const supplied = lookup(resolve, value.$ref)
    const resolved = supplied !== undefined ? supplied : value.default
    if (resolved === undefined) {
      throw new Error(`tinyfly: no value for "${value.$ref}" (${path}) and no default. Pass it when loading, or give the token a "default".`)
    }
    if (numberOnly ? typeof resolved !== 'number' || !Number.isFinite(resolved) : !isAnimatableValue(resolved)) {
      throw new Error(`tinyfly: "${value.$ref}" (${path}) needs ${numberOnly ? 'a number' : 'a number, a string or an array of numbers'}, got ${JSON.stringify(resolved)}.`)
    }
    return resolved
  })
}
