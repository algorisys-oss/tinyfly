/**
 * Editor playback helpers: frame stepping at the project frame rate, and a
 * loop / play range (a work area) for previewing part of a scene.
 *
 * Editor-only: none of this is in the animation JSON, so playback in the
 * player and in exports is unchanged. Pure, so it is testable without a clock.
 */

/** Frame rates offered in the editor. */
export const FPS_CHOICES = [12, 15, 24, 25, 30, 50, 60] as const

/** The editor's frame rate when a project does not set one. */
export const DEFAULT_FPS = 30

/** A usable frame rate: a positive whole number up to 240, else the default. */
export function normalizeFps(fps: unknown): number {
  return typeof fps === 'number' && Number.isFinite(fps) && fps >= 1 && fps <= 240 ? Math.round(fps) : DEFAULT_FPS
}

/** The frame a time falls on (frame 0 starts at 0 ms). */
export function frameAt(timeMs: number, fps: number): number {
  return Math.floor((timeMs * fps) / 1000 + 1e-6)
}

/**
 * The time `direction` frames away from `timeMs`, snapped to the frame grid and
 * clamped to `[0, duration]`.
 */
export function stepFrame(timeMs: number, fps: number, direction: number, duration: number): number {
  const frame = frameAt(timeMs, fps) + direction
  const time = (frame * 1000) / fps
  return Math.max(0, Math.min(duration, Math.round(time * 1000) / 1000))
}

/** A play range in ms; `start < end`. */
export interface PlayRange {
  start: number
  end: number
}

/** A valid range inside `[0, duration]`, or null when it is empty. */
export function clampRange(range: PlayRange | null, duration: number): PlayRange | null {
  if (!range) return null
  const start = Math.max(0, Math.min(duration, Math.min(range.start, range.end)))
  const end = Math.max(0, Math.min(duration, Math.max(range.start, range.end)))
  return end - start >= 1 ? { start, end } : null
}

/**
 * Where the playhead goes after a tick lands on `timeMs`.
 *
 * - With a range, playback stays inside it: past its end it wraps to its start
 *   when looping, or stops at its end.
 * - Without a range, looping wraps from the scene's end to 0.
 *
 * `ended` is true when playback has finished (the timeline reached its end).
 */
export function afterTick(
  timeMs: number,
  ended: boolean,
  duration: number,
  range: PlayRange | null,
  loop: boolean
): { time: number; stop: boolean; wrapped: boolean } {
  const r = clampRange(range, duration)
  const start = r?.start ?? 0
  const end = r?.end ?? duration
  const pastEnd = r ? timeMs >= end : ended || timeMs >= duration
  if (!pastEnd) return { time: timeMs, stop: false, wrapped: false }
  if (loop) return { time: start, stop: false, wrapped: true }
  return { time: end, stop: true, wrapped: false }
}

/** Where Play starts: inside the range when the playhead is outside it. */
export function playStart(timeMs: number, duration: number, range: PlayRange | null): number {
  const r = clampRange(range, duration)
  if (!r) return timeMs >= duration ? 0 : timeMs
  return timeMs < r.start || timeMs >= r.end ? r.start : timeMs
}
