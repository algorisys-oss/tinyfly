/**
 * Core type definitions for tinyfly animation engine.
 * All types are JSON-serializable to support persistence and cross-platform playback.
 */

/** Supported property value types for animation */
export type AnimatableValue = number | string | number[];

/** Easing function signature - takes normalized time (0-1), returns eased value (0-1) */
export type EasingFunction = (t: number) => number;

/** Built-in easing type identifiers for JSON serialization */
export type BuiltInEasingType =
  | 'linear'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'ease-in-quad'
  | 'ease-out-quad'
  | 'ease-in-out-quad'
  | 'ease-in-cubic'
  | 'ease-out-cubic'
  | 'ease-in-out-cubic';

/** Cubic bezier control points [cp1x, cp1y, cp2x, cp2y] - values from 0 to 1 */
export type CubicBezierPoints = [number, number, number, number];

/** Custom cubic-bezier easing definition */
export interface CubicBezierEasing {
  type: 'cubic-bezier';
  /** Control points: [cp1x, cp1y, cp2x, cp2y] */
  points: CubicBezierPoints;
}

/** Which end of an ease carries its character: `out` settles at the end (the default). */
export type EaseMode = 'in' | 'out' | 'in-out';

/**
 * A stepped ease (CSS `steps()`): the value holds, then jumps. `position` says
 * where the jumps are, as in CSS: `end` (default) jumps at the end of each step,
 * `start` at the beginning, `none` holds both ends (`count` stops, `count − 1`
 * jumps), `both` jumps at both ends.
 */
export interface StepsEasing {
  type: 'steps';
  count: number;
  position?: 'start' | 'end' | 'none' | 'both';
}

/** Overshoots and oscillates. `amplitude` ≥ 1 scales the overshoot; `period` is the oscillation length (0.3). */
export interface ElasticEasing {
  type: 'elastic';
  mode?: EaseMode;
  amplitude?: number;
  period?: number;
}

/** Rebounds off the end value with decreasing height. */
export interface BounceEasing {
  type: 'bounce';
  mode?: EaseMode;
}

/** Pulls back past the start (or pushes past the end) by `overshoot` (1.70158). */
export interface BackEasing {
  type: 'back';
  mode?: EaseMode;
  overshoot?: number;
}

/** Eases with parameters that are evaluated at play time, not approximated. */
export type ParametricEasing = StepsEasing | ElasticEasing | BounceEasing | BackEasing;

/** Easing type - a built-in name, a custom cubic-bezier, or a parametric ease */
export type EasingType = BuiltInEasingType | CubicBezierEasing | ParametricEasing;

/** Type guard to check if easing is a cubic-bezier */
export function isCubicBezierEasing(easing: EasingType | undefined): easing is CubicBezierEasing {
  return typeof easing === 'object' && easing !== null && easing.type === 'cubic-bezier';
}

/** Type guard for steps / elastic / bounce / back eases */
export function isParametricEasing(easing: EasingType | undefined): easing is ParametricEasing {
  return typeof easing === 'object' && easing !== null && easing.type !== 'cubic-bezier';
}

/** A single keyframe defining a value at a specific time */
export interface Keyframe<T extends AnimatableValue = AnimatableValue> {
  /** Time in milliseconds from timeline start */
  time: number;
  /** Value at this keyframe */
  value: T;
  /** Easing function to use when interpolating TO this keyframe */
  easing?: EasingType;
}

/** A track controls a single property over time */
export interface Track<T extends AnimatableValue = AnimatableValue> {
  /** Unique identifier for this track */
  id: string;
  /** Target identifier (e.g., element id, object reference key) */
  target: string;
  /** Property name to animate (e.g., 'opacity', 'x', 'transform') */
  property: string;
  /** Ordered list of keyframes (must be sorted by time) */
  keyframes: Keyframe<T>[];
  /**
   * Shift every keyframe by this many milliseconds at evaluation time.
   * Purely a convenience: `delay: 200` is equivalent to adding 200 to each
   * keyframe's `time`. Kept separate so authoring tools can adjust a track's
   * start without rewriting its keyframes.
   */
  delay?: number;
  /**
   * Extra milliseconds held after the last keyframe. Contributes to the track's
   * duration (and therefore the timeline's) without changing its final value.
   */
  endDelay?: number;
  /**
   * Animate several targets from one track, each offset by `stagger`.
   * When present, `target` is ignored. See `StaggerConfig`.
   */
  targets?: string[];
  /** Per-target time offsets for `targets`. Ignored when `targets` is absent. */
  stagger?: StaggerConfig;
  /**
   * How keyframe values blend. Absent: chosen from the value, as always
   * (numbers, colours, arrays element-wise, path morphs). `'slerp'`: the
   * values are rotations as `[x, y, z, w]` quaternions, turned the short way
   * round at a steady speed. It is data, not guessed from a 4-number array,
   * so a file says what it means. A file that uses it is format version 2.
   */
  interpolation?: TrackInterpolation;
}

/** Explicit interpolation modes a track can ask for (see `Track.interpolation`). */
export type TrackInterpolation = 'slerp';

/** Where a stagger starts fanning out from */
export type StaggerFrom = 'start' | 'end' | 'center' | 'edges' | number;

/**
 * Runtime stagger: expands one track across `targets` by offsetting each
 * target's time. Serializable, and cheaper than baking N tracks when N is large.
 */
export interface StaggerConfig {
  /** Milliseconds between consecutive targets. Ignored when `amount` is set. */
  each?: number;
  /** Total spread in milliseconds, divided across the targets. Wins over `each`. */
  amount?: number;
  /** Which target gets offset 0 and which way the fan runs (default: 'start') */
  from?: StaggerFrom;
  /**
   * Explicit milliseconds per target, in target order — for layouts no 1D fan
   * describes (grids, random order). Wins over `each`, `amount` and `from`.
   */
  offsets?: number[];
}

/** Timeline playback state */
export type PlaybackState = 'idle' | 'playing' | 'paused';

/** Timeline playback direction */
export type PlaybackDirection = 'forward' | 'reverse';

/** Timeline configuration */
export interface TimelineConfig {
  /** Total duration in milliseconds (auto-calculated from tracks if not specified) */
  duration?: number;
  /** Number of times to loop (0 = no loop, -1 = infinite) */
  loop?: number;
  /** Playback speed multiplier (1 = normal, 2 = double speed, 0.5 = half speed) */
  speed?: number;
  /** Whether to alternate direction on each loop iteration */
  alternate?: boolean;
  /** Milliseconds to hold at the end before starting the next loop iteration */
  repeatDelay?: number;
  /**
   * Drawings per second: values hold on each drawing for several frames, as
   * hand-drawn animation is timed (12 is "on twos" at 24 fps, 8 "on threes").
   * Absent or 0: every frame is a new drawing.
   */
  drawingRate?: number;
  /**
   * Named points in time, in order — the steps of a teaching animation. Players
   * can step between them, stop at them and show their captions.
   */
  markers?: TimelineMarker[];
}

/** A named step on a timeline. */
export interface TimelineMarker {
  /** Unique within the timeline; captions are keyed by it */
  id: string;
  /** Milliseconds from the start */
  time: number;
  /** A short label, in the timeline's own language (captions can translate it) */
  label?: string;
  /** Playback stops here, even when not stepping (predict-then-reveal) */
  pause?: boolean;
  /** A question to show while stopped here, before revealing the next step */
  question?: string;
}

/**
 * The newest JSON format version this engine reads. It writes the lowest
 * version a file needs (see `formatVersionFor`), so files that use nothing new
 * still open in older players.
 *
 * - 1: the original format.
 * - 2: tracks may set `interpolation: 'slerp'` (quaternion rotations).
 * - 3: values may be `{ "$ref": name, "default": value }` tokens, filled in at
 *   load (see serialization/value-refs.ts). A file using them should say 3,
 *   so an older player refuses it instead of reading a token as a value.
 */
export const FORMAT_VERSION = 3;

/** The format version a timeline's tracks need: 2 when any track sets `interpolation`, else 1. */
export function formatVersionFor(tracks: ReadonlyArray<{ interpolation?: TrackInterpolation }>): number {
  return tracks.some((track) => track.interpolation !== undefined) ? 2 : 1;
}

/** Serializable timeline definition */
export interface TimelineDefinition {
  /**
   * The format version the file was written for (absent means 1). A reader
   * refuses files from a newer format rather than playing them wrongly.
   */
  formatVersion?: number;
  /** Unique identifier */
  id: string;
  /** Human-readable name */
  name?: string;
  /** Timeline configuration */
  config: TimelineConfig;
  /** Tracks in this timeline (keyframed, motion-path, or spring) */
  tracks: AnyTrack[];
  /**
   * Caption text per language, per marker id: `{ en: { grow: 'The slice grows' } }`.
   * Kept out of the tracks so translating an animation never touches its timing.
   */
  captions?: Record<string, Record<string, string>>;
}

/** Current state of an animation at a given time */
export interface AnimationState {
  /** Map of target -> property -> current value */
  values: Map<string, Map<string, AnimatableValue>>;
  /** Current time in milliseconds */
  currentTime: number;
  /** Current playback state */
  playbackState: PlaybackState;
  /** Current direction */
  direction: PlaybackDirection;
  /** Current loop iteration (0-indexed) */
  loopIteration: number;
}

/** Interpolator function signature */
export type Interpolator<T extends AnimatableValue = AnimatableValue> = (
  from: T,
  to: T,
  progress: number
) => T;

// ============================================
// Motion Path Types
// ============================================

/** Configuration for motion path animation */
export interface MotionPathConfig {
  /** SVG path data string (d attribute) */
  pathData: string;
  /** Whether to auto-rotate element to follow path tangent */
  autoRotate?: boolean;
  /** Rotation offset in degrees (added to tangent angle when autoRotate is true) */
  rotateOffset?: number;
  /**
   * Affine transform `[a, b, c, d, e, f]` applied to every point on the path
   * (x' = a·x + c·y + e, y' = b·x + d·y + f), and to its tangent. Places a path
   * drawn in one coordinate space — an SVG's user units — into the space of the
   * element that follows it. Omit for identity.
   */
  matrix?: [number, number, number, number, number, number];
}

/** A track that animates along a motion path */
export interface MotionPathTrack {
  /** Unique identifier for this track */
  id: string;
  /** Target identifier (e.g., element id) */
  target: string;
  /** Property type - always 'motionPath' for motion path tracks */
  property: 'motionPath';
  /** Motion path configuration */
  motionPathConfig: MotionPathConfig;
  /** Keyframes with progress values (0-1) */
  keyframes: Keyframe<number>[];
  /** Shift every keyframe by this many milliseconds at evaluation time */
  delay?: number;
  /** Extra milliseconds held after the last keyframe */
  endDelay?: number;
  /** Animate several targets along the path, each offset by `stagger` */
  targets?: string[];
  /** Per-target offsets for `targets` */
  stagger?: StaggerConfig;
}

/** Result of computing position on a motion path */
export interface MotionPathPoint {
  /** X coordinate on the path */
  x: number;
  /** Y coordinate on the path */
  y: number;
  /** Tangent angle in degrees */
  angle: number;
}

// ============================================
// Text Types
// ============================================

/** How a text track gets from one string to another. */
export type TextMode = 'type' | 'scramble';

/** A character set name, or a string of the characters to use. */
export type TextChars = 'upperCase' | 'lowerCase' | 'upperAndLowerCase' | 'numbers' | (string & {});

/**
 * Parameters for animating text. Plain data: the string at any moment is a pure
 * function of these, the eased progress and the elapsed time.
 */
export interface TextConfig {
  /** Text at progress 0 (default: empty) */
  from?: string;
  /** Text at progress 1 */
  to: string;
  /**
   * `type`: the new text replaces the old one character at a time.
   * `scramble`: unrevealed characters cycle through random ones, then settle.
   */
  mode: TextMode;
  /** Scramble: characters to draw from (default: `upperCase`) */
  chars?: TextChars;
  /** Scramble: how often random characters change, per second (default: 20) */
  refreshRate?: number;
  /** Scramble: fraction of the tween (0–1) before characters start to settle */
  revealDelay?: number;
  /** Scramble: grow or shrink the length from `from` to `to` over the tween (default: true) */
  tweenLength?: boolean;
  /** Reveal from the end of the string instead of the start */
  rightToLeft?: boolean;
  /** Scramble: seed for the random characters, so every playback matches */
  seed?: number;
}

/**
 * A track that animates text. Keyframes carry progress (0–1) with easing, like
 * a motion path, and the timeline expands progress into the string.
 */
export interface TextTrack {
  id: string;
  target: string;
  /** Always 'text' for text tracks */
  property: 'text';
  textConfig: TextConfig;
  /** Keyframes with progress values (0-1) */
  keyframes: Keyframe<number>[];
  delay?: number;
  endDelay?: number;
  targets?: string[];
  stagger?: StaggerConfig;
}

/** Type guard to check if a track is a text track */
export function isTextTrack(track: AnyTrack): track is TextTrack {
  return track.property === 'text' && 'textConfig' in track;
}

// ============================================
// Spring Types
// ============================================

/**
 * Parameters for a physically-simulated spring. Serializable: the animation is
 * the parameters, not a baked curve, so a spring track is as portable as a
 * keyframe track.
 */
export interface SpringConfig {
  /** Starting value */
  from: number;
  /** Resting target value */
  to: number;
  /** Spring constant — higher is snappier (default: 180) */
  stiffness?: number;
  /** Damping coefficient — higher settles sooner, 0 oscillates forever (default: 12) */
  damping?: number;
  /** Mass — higher is more sluggish (default: 1) */
  mass?: number;
  /** Initial velocity in units per second (default: 0) */
  velocity?: number;
  /**
   * How close to `to` counts as settled, as a fraction of the spring's travel
   * distance (default: 0.01, i.e. within 1% of the journey).
   *
   * Relative rather than absolute so that settling depends on the spring's
   * parameters and not on the units of the property it drives — `scale: 0→1`
   * and `x: 0→100` settle at the same time.
   */
  restDelta?: number;
  /**
   * How slow counts as settled, as a fraction of the travel distance per
   * second (default: 0.1). Relative for the same reason as `restDelta`.
   */
  restSpeed?: number;
}

/**
 * A track whose values come from a spring simulation instead of keyframes.
 *
 * Evaluated by integrating forward from t=0 at a fixed timestep, so it stays a
 * pure function of time — seeking backwards yields the same values as playing
 * forwards, and two runs produce identical output.
 */
export interface SpringTrack {
  /** Unique identifier for this track */
  id: string;
  /** Target identifier */
  target: string;
  /** Property name to animate */
  property: string;
  /** Marks this as a spring track for serialization and dispatch */
  kind: 'spring';
  /** Spring parameters */
  spring: SpringConfig;
  /** Milliseconds before the spring starts */
  delay?: number;
  /** Animate several targets, each offset by `stagger` */
  targets?: string[];
  /** Per-target offsets for `targets` */
  stagger?: StaggerConfig;
}

// ============================================
// Inertia Types
// ============================================

/**
 * A throw: a value released with a velocity that slows under friction and comes
 * to rest — optionally snapping to a chosen resting place and staying in
 * bounds. Plain data; the motion is a closed-form function of time.
 */
export interface InertiaConfig {
  /** Value at release */
  from: number;
  /** Speed at release, in units per second (negative moves down) */
  velocity: number;
  /** How quickly it slows: exponential decay rate per second (default: 4) */
  friction?: number;
  /** Lowest resting value */
  min?: number;
  /** Highest resting value */
  max?: number;
  /**
   * Where it may come to rest. A number snaps to multiples of it (a grid); an
   * array snaps to the nearest listed value. It still slows the same way, just
   * aimed so it lands exactly there.
   */
  end?: number | number[];
  /** How close to the resting value counts as settled (default: scales with distance) */
  restDelta?: number;
}

/** A track whose value is a throw with inertia, not keyframes. */
export interface InertiaTrack {
  id: string;
  target: string;
  property: string;
  /** Marks this as an inertia track for serialization and dispatch */
  kind: 'inertia';
  inertia: InertiaConfig;
  /** Milliseconds before the release */
  delay?: number;
  targets?: string[];
  stagger?: StaggerConfig;
}

/** Type guard to check if a track is an inertia track */
export function isInertiaTrack(track: AnyTrack): track is InertiaTrack {
  return (track as InertiaTrack).kind === 'inertia' && 'inertia' in track;
}

/** Type guard to check if a track is a spring track */
export function isSpringTrack(track: AnyTrack): track is SpringTrack {
  return (track as SpringTrack).kind === 'spring' && 'spring' in track;
}

/** Type guard to check if a track is a motion path track */
export function isMotionPathTrack(track: AnyTrack): track is MotionPathTrack {
  return track.property === 'motionPath' && 'motionPathConfig' in track;
}

/** Type guard to check if a value is a motion path point */
export function isMotionPathPoint(value: unknown): value is MotionPathPoint {
  return (
    typeof value === 'object' &&
    value !== null &&
    'x' in value &&
    'y' in value &&
    'angle' in value
  );
}

/** Union type for any track */
export type AnyTrack = Track | MotionPathTrack | TextTrack | SpringTrack | InertiaTrack;

/**
 * Tracks whose values come from keyframes — everything except springs and
 * inertia, whose motion is computed from parameters.
 * Most authoring and export code only makes sense for these.
 */
export type KeyframedTrack = Track | MotionPathTrack | TextTrack;

/**
 * Narrow a track to the keyframed kinds. Use this before reaching for
 * `.keyframes`, which spring and inertia tracks do not have.
 */
export function hasKeyframes(track: AnyTrack): track is KeyframedTrack {
  return 'keyframes' in track;
}
