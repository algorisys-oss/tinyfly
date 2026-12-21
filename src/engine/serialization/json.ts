import type { Keyframe, AnimatableValue, Track, TimelineDefinition, AnyTrack, MotionPathTrack, SpringTrack, TextTrack, InertiaTrack } from '../types'
import { isMotionPathTrack, isSpringTrack, isTextTrack, isInertiaTrack, FORMAT_VERSION, formatVersionFor } from '../types'
import { Timeline } from '../core/timeline'
import { createTrack } from '../core/track'
import { resolveValueRefs, type RefValues } from './value-refs'

/** Options for reading animation JSON. */
export interface DeserializeOptions {
  /**
   * Values for the file's `{ "$ref": name }` tokens, filled in once before the
   * timeline is built (see value-refs.ts). A token this does not name takes its
   * `default`.
   */
  resolve?: RefValues
}

/**
 * Serialize a track to a plain JSON-compatible object.
 * Handles both regular tracks and motion path tracks.
 */
export function serializeTrack(track: AnyTrack): AnyTrack {
  if (isInertiaTrack(track)) {
    return {
      id: track.id,
      target: track.target,
      property: track.property,
      kind: 'inertia',
      inertia: copyInertia(track.inertia),
      ...scheduling(track),
    }
  }

  if (isSpringTrack(track)) {
    return {
      id: track.id,
      target: track.target,
      property: track.property,
      kind: 'spring',
      spring: { ...track.spring },
      ...scheduling(track),
    }
  }

  if (isTextTrack(track)) {
    return {
      id: track.id,
      target: track.target,
      property: 'text',
      textConfig: { ...track.textConfig },
      keyframes: track.keyframes.map(serializeKeyframe),
      ...scheduling(track),
    }
  }

  if (isMotionPathTrack(track)) {
    return {
      id: track.id,
      target: track.target,
      property: 'motionPath',
      motionPathConfig: { ...track.motionPathConfig },
      keyframes: track.keyframes.map(serializeKeyframe),
      ...scheduling(track),
    }
  }

  return {
    id: track.id,
    target: track.target,
    property: track.property,
    keyframes: track.keyframes.map(serializeKeyframe),
    ...(track.interpolation !== undefined && { interpolation: track.interpolation }),
    ...scheduling(track),
  }
}

/** A copy of an inertia config, not sharing its `end` array with the original. */
function copyInertia(inertia: InertiaTrack['inertia']): InertiaTrack['inertia'] {
  return { ...inertia, ...(Array.isArray(inertia.end) && { end: [...inertia.end] }) }
}

function serializeKeyframe<T extends AnimatableValue>(kf: Keyframe<T>) {
  return {
    time: kf.time,
    value: kf.value,
    ...(kf.easing && { easing: kf.easing }),
  }
}

/**
 * Scheduling fields shared by every track kind. Omitted when unset so existing
 * JSON round-trips byte-identically.
 */
function scheduling(track: AnyTrack) {
  const endDelay = (track as Track).endDelay
  return {
    ...(track.delay !== undefined && { delay: track.delay }),
    ...(endDelay !== undefined && { endDelay }),
    ...(track.targets !== undefined && { targets: [...track.targets] }),
    ...(track.stagger !== undefined && { stagger: { ...track.stagger } }),
  }
}

/**
 * Deserialize a plain object to a Track.
 * Handles both regular tracks and motion path tracks.
 * Ensures keyframes are sorted by time.
 */
export function deserializeTrack(data: AnyTrack): AnyTrack {
  if (isInertiaTrack(data)) {
    const inertiaData = data as InertiaTrack
    return {
      id: inertiaData.id,
      target: inertiaData.target,
      property: inertiaData.property,
      kind: 'inertia',
      inertia: copyInertia(inertiaData.inertia),
      ...scheduling(inertiaData),
    }
  }

  if (isSpringTrack(data)) {
    const springData = data as SpringTrack
    return {
      id: springData.id,
      target: springData.target,
      property: springData.property,
      kind: 'spring',
      spring: { ...springData.spring },
      ...scheduling(springData),
    }
  }

  if (isTextTrack(data)) {
    const textData = data as TextTrack
    return {
      id: textData.id,
      target: textData.target,
      property: 'text',
      textConfig: { ...textData.textConfig },
      keyframes: [...textData.keyframes].sort((a, b) => a.time - b.time),
      ...scheduling(textData),
    }
  }

  // Check if this is a motion path track
  if (data.property === 'motionPath' && 'motionPathConfig' in data) {
    const motionData = data as MotionPathTrack
    const sortedKeyframes = [...motionData.keyframes].sort((a, b) => a.time - b.time)
    return {
      id: motionData.id,
      target: motionData.target,
      property: 'motionPath',
      motionPathConfig: { ...motionData.motionPathConfig },
      keyframes: sortedKeyframes,
      ...scheduling(motionData),
    }
  }

  return createTrack({
    id: data.id,
    target: data.target,
    property: data.property,
    keyframes: (data as Track).keyframes,
    ...((data as Track).interpolation !== undefined && { interpolation: (data as Track).interpolation }),
    ...scheduling(data),
  } as Track)
}

/**
 * Serialize a Timeline to a TimelineDefinition object.
 */
export function serializeTimeline(timeline: Timeline): TimelineDefinition {
  const markers = timeline['_config'].markers
  return {
    formatVersion: formatVersionFor(timeline.tracks as Track[]),
    id: timeline.id,
    name: timeline.name,
    config: {
      duration: timeline.duration > 0 ? timeline.duration : undefined,
      loop: timeline['_config'].loop,
      speed: timeline['_config'].speed,
      alternate: timeline['_config'].alternate,
      repeatDelay: timeline['_config'].repeatDelay,
      ...(timeline['_config'].drawingRate ? { drawingRate: timeline['_config'].drawingRate } : {}),
      ...(markers && { markers: markers.map((marker) => ({ ...marker })) }),
    },
    tracks: timeline.tracks.map(serializeTrack),
    ...(timeline.captions && { captions: JSON.parse(JSON.stringify(timeline.captions)) as Record<string, Record<string, string>> }),
  }
}

/**
 * Deserialize a TimelineDefinition to a Timeline instance. A file written for a
 * newer format version is refused with a clear error rather than played wrongly.
 */
export function deserializeTimeline(source: TimelineDefinition, options: DeserializeOptions = {}): Timeline {
  const version = source.formatVersion ?? 1
  if (version > FORMAT_VERSION) {
    throw new Error(
      `tinyfly: this animation uses format version ${version}, but this tinyfly reads up to version ${FORMAT_VERSION}. Update tinyfly to play it.`
    )
  }
  // Tokens are filled before anything else reads the values.
  const definition = resolveValueRefs(source, options.resolve)
  return new Timeline({
    id: definition.id,
    name: definition.name,
    config: definition.config,
    tracks: definition.tracks.map(deserializeTrack),
    captions: definition.captions,
  })
}

/**
 * Convert a Timeline to a JSON string.
 */
export function toJSON(timeline: Timeline): string {
  return JSON.stringify(serializeTimeline(timeline))
}

/**
 * Parse a JSON string to a Timeline instance.
 */
export function fromJSON(json: string, options: DeserializeOptions = {}): Timeline {
  const definition = JSON.parse(json) as TimelineDefinition
  return deserializeTimeline(definition, options)
}
