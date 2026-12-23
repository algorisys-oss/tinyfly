# API Reference

Complete reference for the tinyfly animation engine, player, and adapters.

## Table of Contents

- [Character Cast and Proportions](#character-cast-and-proportions)
- [Core Types](#core-types)
- [Timeline](#timeline)
- [Track](#track)
- [Clock](#clock)
- [Easing](#easing)
- [Interpolators](#interpolators)
- [3D Math](#3d-math)
- [3D Scenes](#3d-scenes)
- [Motion Path](#motion-path)
- [Text Tracks](#text-tracks)
- [Serialization](#serialization)
- [TinyflyPlayer](#tinyflyplayer)
- [TinyflySequencer](#tinyflysequencer)
- [Media Sync](#media-sync)
- [DOMAdapter](#domadapter)
- [CanvasAdapter](#canvasadapter)
- [SVGAdapter](#svgadapter)
- [Export Formats](#export-formats)
- [Headless Video](#headless-video)
- [WebGLAdapter](#webgladapter)
- [Inertia Tracks](#inertia-tracks)
- [Spring Tracks](#spring-tracks)
- [Stagger](#stagger)
- [Baking](#baking)
- [Authoring Values](#authoring-values)
- [Drivers](#drivers)
- [Interaction](#interaction)
- [Flip](#flip)
- [GSAP Compat](#gsap-compat)

Entry points: `tinyfly` (engine), `@algorisys/tinyfly/export` (CSS, Lottie, GIF, WebP,
video and sprite-sheet exporters), `@algorisys/tinyfly/player`, `@algorisys/tinyfly/adapters` (DOM,
Canvas, SVG and WebGL adapters, Flip helpers), `@algorisys/tinyfly/drivers`,
`@algorisys/tinyfly/interaction`, `@algorisys/tinyfly/gsap-compat`, `@algorisys/tinyfly/scene-3d` (3D scenes), `@algorisys/tinyfly/math`
(maths figures, equations and lessons; see [Maths Animations](math.md)), `@algorisys/tinyfly/browser` (the live
runtime and everything except the exporters, for `<script>` tags), and `@algorisys/tinyfly/headless`
(video and stills rendering in Node).

---

## Core Types

### AnimatableValue

```typescript
type AnimatableValue = number | string | number[]
```

All values that can be animated. Numbers for position/opacity, strings for colors, arrays for multi-dimensional values.

### EasingType

```typescript
type BuiltInEasingType =
  | 'linear'
  | 'ease-in' | 'ease-out' | 'ease-in-out'
  | 'ease-in-quad' | 'ease-out-quad' | 'ease-in-out-quad'
  | 'ease-in-cubic' | 'ease-out-cubic' | 'ease-in-out-cubic'

interface CubicBezierEasing {
  type: 'cubic-bezier'
  points: [number, number, number, number]  // [cp1x, cp1y, cp2x, cp2y]
}

type EaseMode = 'in' | 'out' | 'in-out'

type ParametricEasing =
  | { type: 'steps'; count: number; position?: 'start' | 'end' | 'none' | 'both' }
  | { type: 'elastic'; mode?: EaseMode; amplitude?: number; period?: number }
  | { type: 'bounce'; mode?: EaseMode }
  | { type: 'back'; mode?: EaseMode; overshoot?: number }

type EasingType = BuiltInEasingType | CubicBezierEasing | ParametricEasing
```

Parametric eases are evaluated when played, so they stay one keyframe in JSON.
`isParametricEasing(easing)` tells them apart; `expandParametricEasings(track)`
samples them into linear keyframes for keyframe-only formats.

### Keyframe

```typescript
interface Keyframe<T extends AnimatableValue = AnimatableValue> {
  time: number          // Time in milliseconds from timeline start
  value: T              // Value at this keyframe
  easing?: EasingType   // Easing function to use when interpolating TO this keyframe
}
```

### Track

```typescript
interface Track<T extends AnimatableValue = AnimatableValue> {
  id: string            // Unique identifier
  target: string        // Target element name
  property: string      // Property to animate (e.g., 'opacity', 'x')
  keyframes: Keyframe<T>[]  // Must be sorted by time
  delay?: number        // Shift every keyframe by this many ms at evaluation time
  endDelay?: number     // Extra ms held after the last keyframe (extends duration)
  targets?: string[]    // Drive several targets; `target` is then ignored
  stagger?: StaggerConfig  // Per-target time offsets for `targets`
  interpolation?: 'slerp'  // Values are [x, y, z, w] quaternions: turn the short way (format version 2)
}

interface StaggerConfig {
  each?: number         // ms between consecutive targets
  amount?: number       // Total spread in ms (wins over `each`)
  from?: 'start' | 'end' | 'center' | 'edges' | number  // default 'start'
}
```

Every track kind accepts `delay`, `targets` and `stagger`. `endDelay` takes
effect on keyframe and text tracks; spring and inertia tracks decide their own
duration. See [Stagger](#stagger).

### MotionPathTrack

```typescript
interface MotionPathConfig {
  pathData: string          // SVG path data (d attribute)
  autoRotate?: boolean      // Auto-rotate to follow path tangent
  rotateOffset?: number     // Rotation offset in degrees
  matrix?: [a, b, c, d, e, f]  // Affine transform applied to points and tangent
}

interface MotionPathTrack {
  id: string
  target: string
  property: 'motionPath'
  motionPathConfig: MotionPathConfig
  keyframes: Keyframe<number>[]  // Progress values 0-1
  delay?: number; endDelay?: number; targets?: string[]; stagger?: StaggerConfig
}
```

### AnyTrack / KeyframedTrack

```typescript
type AnyTrack = Track | MotionPathTrack | TextTrack | SpringTrack | InertiaTrack
type KeyframedTrack = Track | MotionPathTrack | TextTrack
```

`AnyTrack` is what a timeline holds. `KeyframedTrack` is the subset with
`keyframes`; spring and inertia tracks compute values from parameters instead.
See [Text Tracks](#text-tracks), [Spring Tracks](#spring-tracks) and
[Inertia Tracks](#inertia-tracks).

### TimelineConfig

```typescript
interface TimelineConfig {
  duration?: number      // Total duration in ms (auto-calculated if not set)
  loop?: number          // 0 = no loop, -1 = infinite, n = n times
  speed?: number         // Playback speed multiplier (default: 1)
  alternate?: boolean    // Ping-pong effect on each loop
  repeatDelay?: number   // ms to wait between loop iterations
  drawingRate?: number   // drawings per second: 12 holds each for two frames of 24 fps ("on twos")
}
```

`drawingRate` steps every value: `getStateAtTime(t)` evaluates at the start of
the drawing showing at `t` (`heldTime(t, rate)`), as hand-drawn animation is
timed. The clock still runs smoothly; only the values hold. Set it with
`timeline.drawingRate = 12` (0 turns it off).

`repeatDelay` applies at each loop boundary. Going forward, the playhead holds
the last frame for the delay, then wraps to the start; with `alternate` it holds
at the end it reached before turning round. The delay is consumed at `speed`,
and `seek()` or `stop()` cancels a pending one.

### TimelineDefinition

```typescript
interface TimelineDefinition {
  formatVersion?: number  // 1, 2 when a track uses `interpolation`, 3 for `$ref` tokens; readers refuse newer
  id: string
  name?: string
  config: TimelineConfig
  tracks: AnyTrack[]
}
```

The JSON-serializable format used for saving, loading, and embedding animations.

### AnimationState

```typescript
interface AnimationState {
  values: Map<string, Map<string, AnimatableValue>>  // target -> property -> value
  currentTime: number
  playbackState: 'idle' | 'playing' | 'paused'
  direction: 'forward' | 'reverse'
  loopIteration: number
}
```

Returned by `timeline.getStateAtTime()`. Contains the computed value for every target and property at the given time.

### Type Guards

```typescript
function isCubicBezierEasing(easing: EasingType | undefined): easing is CubicBezierEasing
function isMotionPathTrack(track: AnyTrack): track is MotionPathTrack
function isTextTrack(track: AnyTrack): track is TextTrack
function isSpringTrack(track: AnyTrack): track is SpringTrack
function isInertiaTrack(track: AnyTrack): track is InertiaTrack
function hasKeyframes(track: AnyTrack): track is KeyframedTrack
function isMotionPathPoint(value: unknown): value is MotionPathPoint
function isPathData(value: string): boolean   // starts with a moveto
```

---

## Timeline

The central class that orchestrates animation playback across multiple tracks.

### Constructor

```typescript
new Timeline(options: TimelineOptions)
```

```typescript
interface TimelineOptions {
  id: string
  name?: string
  tracks?: AnyTrack[]
  config?: TimelineConfig
}
```

**Example:**
```typescript
const timeline = new Timeline({
  id: 'my-animation',
  name: 'Fade Pulse',
  config: { duration: 2000, loop: -1, speed: 1 },
  tracks: [myTrack1, myTrack2]
})
```

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique identifier (readonly) |
| `name` | `string \| undefined` | Human-readable name (readonly) |
| `tracks` | `AnyTrack[]` | Copy of all tracks (readonly) |
| `duration` | `number` | Total duration in ms (readonly, auto-calculated if not explicit) |
| `currentTime` | `number` | Current playback position in ms (readonly) |
| `playbackState` | `PlaybackState` | `'idle'`, `'playing'`, or `'paused'` (readonly) |
| `direction` | `PlaybackDirection` | `'forward'` or `'reverse'` (readonly) |
| `loopIteration` | `number` | Current loop iteration, 0-indexed (readonly) |
| `speed` | `number` | Playback speed multiplier (get/set) |

### Methods

#### `play(): void`

Start or resume playback. If at the end (forward) or beginning (reverse), resets to the opposite end.

#### `pause(): void`

Pause playback at the current position.

#### `stop(): void`

Stop playback and reset to the beginning (time = 0, direction = forward).

#### `seek(time: number): void`

Jump to a specific time in milliseconds. Clamped to `[0, duration]`.

#### `reverse(): void`

Toggle playback direction between forward and reverse.

#### `tick(delta: number): void`

Advance the timeline by `delta` milliseconds. Call this from your animation loop (e.g., `requestAnimationFrame`). The delta is scaled by the `speed` multiplier. Handles looping, alternate direction, `repeatDelay`, and completion automatically. Does nothing unless the timeline is playing.

#### `getStateAtTime(time: number): AnimationState`

Compute the animation state at a specific time. Returns a map of all target/property values at that time. For motion path tracks, expands the progress value into `motionPathX`, `motionPathY`, and optionally `motionPathRotate`.

When several tracks drive the same target and property, the value comes from the track that **started most recently** (its first keyframe plus delay and stagger, at or before `time`). Before any of them has started, the one that **starts first** supplies its starting value. Ties on start time go to the track added last. This is what lets a sequence of tweens on one property play in order. `findConflicts()` names winners by the same rule.

#### `addTrack(track: AnyTrack): void`

Add a track to the timeline. Accepts every track kind.

#### `replaceTrack(trackId: string, track: AnyTrack): void`

Swap a track for a new version, keeping its position in the track order (which
decides ties between overlapping tracks). The new track may have a different id.
Does nothing if no track has `trackId`.

#### `removeTrack(trackId: string): void`

Remove a track by its ID.

#### `getTracks(filter?: TrackFilter): AnyTrack[]`

Tracks matching every field of the filter. An empty filter returns all tracks.

#### `removeTracks(filter?: TrackFilter): string[]`

Remove every track matching the filter and return their ids.
`timeline.removeTracks({ target: 'box' })` is the equivalent of killing all
tweens on an element.

```typescript
interface TrackFilter {
  target?: string                          // includes one of a multi-target track's `targets`
  property?: string
  timeRange?: { from: number; to: number } // active span overlaps this range (ms)
  id?: string
}
```

#### `getTrackSpan(trackId: string): { from: number; to: number } | undefined`

The span a track is active over, in ms: from its first keyframe plus `delay`
(or from `delay`, for springs and inertia) to its end, including stagger and
`endDelay`. `undefined` for an unknown id or a track with no keyframes.

#### `findConflicts(): TrackConflict[]`

Pairs of tracks that write the same property of the same target over
overlapping spans, with the winner decided by the rule above. The engine
resolves these silently, so authoring tools should call this and warn.

```typescript
interface TrackConflict {
  target: string
  property: string
  losingTrackId: string    // values discarded where the spans overlap
  winningTrackId: string   // values applied
}
```

#### `setDuration(duration: number | undefined): void`

Set an explicit duration in ms. Pass `undefined` to go back to the duration
calculated from the tracks.

#### `toDefinition(): TimelineDefinition`

Return the timeline as a `TimelineDefinition`. Not a copy: `tracks` are the
timeline's own track objects. Use [`serializeTimeline`](#serialization) for a
detached copy.

### Callbacks

| Callback | Signature | Description |
|----------|-----------|-------------|
| `onUpdate` | `(state: AnimationState) => void` | Called on each `tick()` with the current state |
| `onComplete` | `() => void` | Called when the animation finishes (end of last loop) |

**Example:**
```typescript
timeline.onUpdate = (state) => {
  adapter.applyState(state)
}

timeline.onComplete = () => {
  console.log('Animation finished!')
}
```

---

## Track

### createTrack

```typescript
function createTrack<T extends AnimatableValue>(options: Track<T>): Track<T>
```

Creates a track with keyframes sorted by time.

**Example:**
```typescript
const track = createTrack({
  id: 'box-opacity',
  target: 'box',
  property: 'opacity',
  keyframes: [
    { time: 0, value: 0 },
    { time: 500, value: 1, easing: 'ease-out' },
    { time: 1000, value: 0, easing: 'ease-in' }
  ]
})
```

### Animatable Properties

Common properties you can animate:

| Property | Value Type | Description |
|----------|-----------|-------------|
| `opacity` | number (0-1) | Transparency |
| `x` | number | Horizontal position |
| `y` | number | Vertical position |
| `width` | number | Width |
| `height` | number | Height |
| `rotation` | number | Rotation in degrees |
| `scaleX` | number | Horizontal scale |
| `scaleY` | number | Vertical scale |
| `fill` | string | Fill color (hex/rgb/rgba) |
| `stroke` | string | Stroke color |
| `strokeWidth` | number | Stroke thickness |
| `borderRadius` | number | Corner radius |
| `fontSize` | number | Text font size |
| `motionPath` | number (0-1) | Progress along a motion path |

---

## Clock

### Clock (Browser/RAF)

RAF-based clock for browser environments. Automatically advances time using `requestAnimationFrame`.

```typescript
const clock = new Clock({ speed: 1 })

clock.onTick = (delta, currentTime) => {
  timeline.tick(delta)
}

clock.start()
```

| Property/Method | Type | Description |
|----------------|------|-------------|
| `currentTime` | `number` | Current time in ms (readonly) |
| `isRunning` | `boolean` | Whether the clock is ticking (readonly) |
| `speed` | `number` | Speed multiplier (get/set) |
| `onTick` | `TickCallback \| null` | Called each frame with `(delta, currentTime)` |
| `start()` | `void` | Start the RAF loop |
| `stop()` | `void` | Stop the RAF loop |
| `reset()` | `void` | Reset time to 0 |
| `seek(time)` | `void` | Set current time |

### ManualClock (Testing/Non-Browser)

For testing or environments without `requestAnimationFrame`. Time only advances when `tick()` is called explicitly.

```typescript
const clock = new ManualClock()
clock.onTick = (delta, currentTime) => {
  timeline.tick(delta)
}

clock.start()
clock.tick(16.67)  // Advance 16.67ms
clock.tick(16.67)  // Advance another 16.67ms
```

| Property/Method | Type | Description |
|----------------|------|-------------|
| `currentTime` | `number` | Current time (readonly) |
| `isRunning` | `boolean` | Running state (readonly) |
| `onTick` | `TickCallback \| null` | Tick callback |
| `start()` | `void` | Set running to true |
| `stop()` | `void` | Set running to false |
| `tick(delta)` | `void` | Advance time by delta ms |
| `reset()` | `void` | Reset time to 0 |
| `seek(time)` | `void` | Set current time |

---

## Easing

### Built-in Functions

| Function | Description |
|----------|-------------|
| `linear` | Constant speed, no acceleration |
| `easeIn` | Cubic ease in (starts slow, accelerates) |
| `easeOut` | Cubic ease out (starts fast, decelerates) |
| `easeInOut` | Cubic ease in-out |
| `easeInQuad` | Quadratic ease in (gentler curve) |
| `easeOutQuad` | Quadratic ease out |
| `easeInOutQuad` | Quadratic ease in-out |
| `easeInCubic` | Cubic ease in (same as `easeIn`) |
| `easeOutCubic` | Cubic ease out (same as `easeOut`) |
| `easeInOutCubic` | Cubic ease in-out (same as `easeInOut`) |

Each function takes a normalized time value (0-1) and returns an eased value (0-1).

### createCubicBezier

```typescript
function createCubicBezier(points: [number, number, number, number]): EasingFunction
```

Creates a custom cubic bezier easing function from 4 control points `[cp1x, cp1y, cp2x, cp2y]`. Uses Newton-Raphson iteration for accurate x-to-t mapping.

**Example:**
```typescript
const customEase = createCubicBezier([0.25, 0.1, 0.25, 1.0])
const easedValue = customEase(0.5)  // Returns ~0.8
```

### getEasingFunction

```typescript
function getEasingFunction(type: EasingType | undefined): EasingFunction
```

Resolves an easing type identifier to its function. Returns `linear` if type is undefined. Supports both built-in string types and `CubicBezierEasing` objects.

---

## Interpolators

Functions that compute intermediate values between two endpoints.

### interpolateNumber

```typescript
function interpolateNumber(from: number, to: number, progress: number): number
```

Linear interpolation between two numbers.

### interpolateColor

```typescript
function interpolateColor(from: string, to: string, progress: number): string
```

Smooth interpolation between two color values. Supports:
- Hex colors: `#ff0000`, `#00ff00`
- RGB: `rgb(255, 0, 0)`
- RGBA: `rgba(255, 0, 0, 0.5)`

Returns a color string in the same format as the inputs.

### interpolateArray

```typescript
function interpolateArray(from: number[], to: number[], progress: number): number[]
```

Element-wise interpolation of number arrays.

### interpolateQuaternion

```typescript
function interpolateQuaternion(from: number[], to: number[], progress: number): number[]
```

Spherical interpolation of `[x, y, z, w]` rotations: the short way round, at a
steady angular speed, always a unit quaternion. Used by tracks with
`interpolation: 'slerp'`.

### interpolateString

```typescript
function interpolateString(from: string, to: string, progress: number): string
```

Discrete interpolation — returns `from` when `progress < 1`, `to` when `progress >= 1`.

### morphPath (shape tween)

```typescript
function morphPath(from: string, to: string, progress: number, options?: MorphOptions): string
function isPathData(value: string): boolean

interface MorphOptions {
  shapeIndex?: number   // force the start-point alignment; negative reverses direction
}
```

Interpolate between two SVG path `d` strings. Both paths are sampled along their
length (keeping every corner) and the points are blended by `progress`, so **any**
two shapes morph smoothly and deterministically (no DOM required). `isPathData` recognises a
string that starts with a moveto. A `d` track animates a path's shape — see
[shape-morph.md](shape-morph.md).

### getInterpolator

```typescript
function getInterpolator<T extends AnimatableValue>(sampleValue: T, interpolation?: 'slerp'): Interpolator<T>
```

With `interpolation: 'slerp'`, `interpolateQuaternion`. Otherwise auto-detect
from a sample value:
- Numbers → `interpolateNumber`
- Strings starting with `#` or `rgb` → `interpolateColor`
- **SVG path data** (a moveto) → `morphPath` (shape morph)
- Other strings → `interpolateString`
- Arrays → `interpolateArray`

---

## 3D Math

Small, pure helpers for rotations and transforms, exported from the engine as
three namespaces. Values are plain arrays (JSON as they are): `Vec3` is
`[x, y, z]`, `Quat` is `[x, y, z, w]`, `Mat4` is 16 numbers, **column-major**
(as WebGL, glTF and CSS `matrix3d()`). Euler angles are degrees in **YXZ**
order: `quat.fromEuler(x, y, z)` turns as CSS `rotateY(y) rotateX(x) rotateZ(z)`.

```typescript
import { vec3, quat, mat4 } from '@algorisys/tinyfly'

vec3.add / subtract / scale / dot / cross / length / distance / normalize / lerp
quat.identity() / fromAxisAngle(axis, degrees) / fromEuler(x, y, z) / toEuler(q)
quat.multiply(a, b)   // b first, then a
quat.slerp(a, b, t) / dot / length / normalize / conjugate / rotateVec3(q, v)
mat4.identity() / multiply(a, b) / translation(v) / scaling(v) / fromQuat(q)
mat4.compose(position, rotation, scale)   // scale, then rotate, then move
mat4.invert(m) /* null when singular */ / transpose(m)
mat4.perspective(fovY, aspect, near, far) / orthographic(l, r, b, t, near, far)
mat4.lookAt(eye, target, up?) / transformPoint(m, p)
```

See [3D rotations](3d-rotations.md).

---

## 3D Scenes

`@algorisys/tinyfly/scene-3d` (and `tinyfly-scene-3d.iife.js` for script tags):

```typescript
loadScene3D(scene: Scene3D): LoadedScene3D
validateScene3D(scene: Scene3D, tracks?: { target, property }[]): string[]
resolveScene3D(loaded, values: SceneValues, { width, height, time?, valuesAt? }): ResolvedScene3D
drawScene3D(ctx, loaded, values | undefined, { width, height, time?, valuesAt? | stateAt? }): void
new Scene3DAdapter(renderer: Renderer3D, { width, height, valuesAt? })  // registerScene, unregisterScene, resize, applyState, render
new Canvas2DRenderer(ctx)                                    // render(frame); drawResolvedScene(ctx, frame)
orbitPosition(target, yaw, pitch, distance) / dollyPosition(eye, target, amount) / lookAtView(eye, target) / projectionMatrix(camera, aspect)
shadeTriangle(triangle, lights, camera, fog?) / lightAt(point, normal, lights) / fogAmount(fog, distance) / parseColor(color)
boxMesh / planeMesh / sphereMesh / cylinderMesh / coneMesh / torusMesh / extrudeMesh(path, { depth, width?, curveSegments? }) / geometryMesh / meshEdges / MeshBuilder
triangulate(outline, holes?) / signedArea / pointInPolygon
```

Objects: `group`, `mesh`, `camera`, `light`, and `line` (`points`, `closed?`)
and `trail` (`follow`, `length` ms, `samples?`, `period?`), both with
`color`, `width` (metres), `taper`, `fade`, `opacity`, `blend: 'normal' | 'add'`.
A trail needs `valuesAt` (a video frame's `stateAt` does it). See
[3D Scenes](scene-3d.md#lines-and-trails).

new WebGL2Renderer(gl, { overlay? })                         // @algorisys/tinyfly/scene-3d/webgl: render(frame), destroy()
loadScene3D(scene, { kinds: [characterObjects] })            // object kinds beyond the built-ins: ObjectKind { kind, validate?, prepare?, resolve }
// from @algorisys/tinyfly/characters:
characterObjects                                             // the `character` object kind (pen or solid look)
propObjects                                                  // the `prop` object kind: { kind: 'prop', prop: 'car', options?, values?, look?, style? }
propPreset(name, options?) / PROP_PRESETS                    // a prop preset by name (did-you-mean on a wrong one)
drawCharacterInView(ctx, character, pose, projection, { height, time? }) / characterJointsInView(…)
skeletonInView(plan, pose, { height }, projection) / stagePlanSpace(plan, pose, { height }) / solvePlanSpace(plan, pose, height)
```

Types: `Scene3D`, `Object3D` (`group`, `mesh`, `camera`, `light`, `character`, `prop`), `Geometry3D`,
`Material3D`, `ResolvedScene3D`, `DrawTriangle`. Tracks address objects as
`<sceneId>/<objectId>`; see [3D Scenes](scene-3d.md) for the properties.

---

## Motion Path

Animate elements along SVG paths.

### getMotionPathPoint

```typescript
function getMotionPathPoint(config: MotionPathConfig, progress: number): MotionPathPoint
```

Get the position and tangent angle at a given progress (0-1) along the path.

```typescript
interface MotionPathPoint {
  x: number      // X coordinate on the path
  y: number      // Y coordinate on the path
  angle: number  // Tangent angle in degrees
}
```

### interpolateMotionPath

```typescript
function interpolateMotionPath(
  config: MotionPathConfig,
  fromProgress: number,
  toProgress: number,
  t: number
): MotionPathPoint
```

Interpolate between two progress values on a path. The `t` parameter is the eased interpolation factor (0-1).

### Usage with Timeline

Motion paths are used through `MotionPathTrack`:

```typescript
const motionTrack: MotionPathTrack = {
  id: 'path-track',
  target: 'ball',
  property: 'motionPath',
  motionPathConfig: {
    pathData: 'M 0 100 Q 150 0 300 100',
    autoRotate: true,
    rotateOffset: 0
  },
  keyframes: [
    { time: 0, value: 0 },
    { time: 2000, value: 1, easing: 'ease-in-out' }
  ]
}

timeline.addTrack(motionTrack)
```

The timeline automatically expands the motion path progress into `motionPathX`, `motionPathY`, and `motionPathRotate` properties in the animation state.

Progress is by arc length, including within curves, so followers move at an even
speed. `matrix` places the path into another coordinate space (x' = a·x + c·y + e,
y' = b·x + d·y + f); the tangent is transformed too, so `autoRotate` still faces
along the path.

### Path utilities

```typescript
import { parsePath, getPointAtProgress, getPathLength, pointsToPath, shapeToPathData, morphPath } from '@algorisys/tinyfly'

getPathLength('M0 0 L30 40')                          // 50
getPointAtProgress('M0 0 Q50 100 100 0', 0.5)         // { x: 50, y: 50, angle: 0 }
pointsToPath([{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 0 }], { curviness: 1, closed: false })
shapeToPathData({ tag: 'circle', attributes: { cx: '50', cy: '50', r: '40' } })  // 'M90 50 A40 40 …'

// Trails: where something was, as a pure function of time
trailSamples(positionAt: (t) => P, time, { length, samples = 32, period?, since? }): { at: P; time; age }[]  // oldest first, age 1 → 0
ribbon(points: { x, y, width }[]): { left, right }   // a band's mitred edges
ribbonHeadCap(points): { x, y, radius, start } | null // its round end
// @algorisys/tinyfly/adapters (and the browser bundle): draw one
drawTrail(ctx, samples, { color, width = 6, taper = 1, fade = 1, opacity = 1, blend: 'normal' | 'add', head?: { radius, color? } })
```

`morphPath(from, to, progress, { shapeIndex? })` blends two paths: subpaths are
paired, the start point and winding are chosen automatically (or forced with
`shapeIndex`), and corners of both shapes are kept. `pointAtDistance(segments,
distance, start?, end?)` samples a run of parsed segments; `parsePath(d).subpaths`
lists each subpath's segment range, length and whether it is closed.

`parsePath` reads every SVG path command, absolute or relative, including compact
notation (`10-20`, `.5.5`, exponents, unseparated arc flags). It normalises to
absolute lines and cubic beziers (`Q`/`T` exactly, `S`/`T` with reflected
controls, arcs split into ≤90° cubics). Results are cached (bounded).

### GSAP-style: `motionPath`

`tf`, `timeline()` and `live` accept `motionPath: { path, curviness, autoRotate, start, end }`
(or shorthand path data / points). `live` also accepts a selector or element for
`path`, plus `align` and `alignOrigin`. See [gsap-compat.md](gsap-compat.md#motion-paths).

---

## Text Tracks

Animate text by typing or scrambling from one string to another.

```typescript
interface TextConfig {
  from?: string           // text at progress 0 (default '')
  to: string              // text at progress 1
  mode: 'type' | 'scramble'
  chars?: 'upperCase' | 'lowerCase' | 'upperAndLowerCase' | 'numbers' | string
  refreshRate?: number    // scramble: random-character changes per second (default 20)
  revealDelay?: number    // scramble: fraction of the tween before characters settle
  tweenLength?: boolean   // scramble: grow/shrink length over the tween (default true)
  rightToLeft?: boolean   // reveal / type from the end
  seed?: number           // scramble: fixes the random characters
}

interface TextTrack {
  id: string
  target: string
  property: 'text'
  textConfig: TextConfig
  keyframes: Keyframe<number>[]   // progress 0-1, with easing
  delay?: number; endDelay?: number; targets?: string[]; stagger?: StaggerConfig
}
```

The timeline expands progress into a `text` value in the animation state; the DOM
and SVG adapters set it as `textContent`, and the Canvas adapter as a text
target's `text`. `textAt(config, progress, elapsedMs)` computes the string
directly. It is pure: scramble characters come from a hash of the seed, position
and refresh step, so the same inputs always give the same string.

In `type` mode, the new text overwrites the old one character at a time over the
longer of the two strings, so typing towards shorter text deletes as it goes.

---

## Serialization

### serializeTimeline / deserializeTimeline

```typescript
function serializeTimeline(timeline: Timeline): TimelineDefinition
function deserializeTimeline(definition: TimelineDefinition, options?: { resolve?: RefValues }): Timeline
```

Convert between `Timeline` instances and JSON-serializable `TimelineDefinition` objects.
`resolve` fills the file's load-time tokens (below); `serializeTimeline` writes
the filled values, not the tokens.

### Load-time values (`$ref` tokens)

A keyframe value, a number inside an array value, or a spring's `from` / `to`
can be a named token that the host fills in when it loads the animation:

```json
{ "time": 1000, "value": { "$ref": "viewportWidth", "default": 400 } }
```

```typescript
type RefValues = ((name: string) => AnimatableValue | undefined) | Record<string, AnimatableValue>

const timeline = deserializeTimeline(json, { resolve: { viewportWidth: window.innerWidth } })
play('#stage', json, { values: { viewportWidth: window.innerWidth, brand: '#e4572e' } })
```

Tokens are filled **once, at load**, before the timeline is built: the engine
sees only plain values, nothing is evaluated per frame, and the same values
always give the same animation. A token the host does not name takes its
`default`; one with neither is an error that names it and where it is. A value
of the wrong kind (a string inside an array) is an error too. Files that use
tokens should say `"formatVersion": 3`, so older players refuse them rather
than read a token as a value.

The player (`values`), the sequencer (`values`) and the headless
`FrameRenderer` (`{ values }`) take the same option. `listValueRefs(definition)`
lists a file's tokens with their defaults and places; `resolveValueRefs(definition,
values)` returns the filled definition. `validateEmbed` (and `tinyfly validate`)
warns about a token with no default and a token file that says an older version.
`renderFrame(markup, definition, at, { values })` and `tinyfly render … --values
values.json` fill them for a still frame.

### toJSON / fromJSON

```typescript
function toJSON(timeline: Timeline): string
function fromJSON(json: string, options?: { resolve?: RefValues }): Timeline
```

Convert between `Timeline` instances and JSON strings.

### serializeTrack / deserializeTrack

```typescript
function serializeTrack(track: AnyTrack): AnyTrack
function deserializeTrack(data: AnyTrack): AnyTrack
```

Serialize/deserialize individual tracks of every kind. Scheduling fields are
kept when set and omitted otherwise; `deserializeTrack` sorts keyframes by time.

**Example:**
```typescript
// Save
const json = toJSON(timeline)
localStorage.setItem('animation', json)

// Load
const restored = fromJSON(localStorage.getItem('animation'))
restored.play()
```

---

## TinyflyPlayer

Lightweight player for embedding animations in web pages.

### Constructor

```typescript
new TinyflyPlayer(container: HTMLElement | string, options?: PlayerOptions)
```

```typescript
interface PlayerOptions {
  speed?: number           // Playback speed (default: 1)
  loop?: number            // -1 = infinite, 0 = no loop, n = n times
  alternate?: boolean      // Ping-pong effect
  autoplay?: boolean       // Auto-play on load (default: false)
  onComplete?: () => void  // Called when animation finishes
  onUpdate?: (state: AnimationState) => void  // Called each frame
}
```

The container can be an `HTMLElement` or a CSS selector string (e.g., `'#my-animation'`).

### Methods

#### `load(source: string | TimelineDefinition): Promise<void>`

Load an animation from a URL (fetches JSON) or an inline `TimelineDefinition` object. Automatically discovers target elements in the container.

#### `loadFromString(json: string): void`

Load an animation from a JSON string.

#### `registerTarget(name: string, element: HTMLElement | string): void`

Manually register a target element by name. The element can be an `HTMLElement` or a CSS selector (searched within the container). A `data-tinyfly-rotate="30"` attribute on the element is its base rotation in degrees: it is kept when other transforms are animated (see [rest rotation](#rest-rotation)). Exported HTML writes it for turned elements.

#### `play(): void`

Start or resume playback.

#### `pause(): void`

Pause at the current position.

#### `stop(): void`

Stop and reset to the beginning.

#### `seek(time: number): void`

Jump to a specific time in milliseconds.

#### `setSpeed(speed: number): void`

Change the playback speed.

#### `reverse(): void`

Toggle playback direction.

#### `attachMedia(media: SyncableMedia, options?: MediaSyncOptions): void`

Keep an `<audio>` / `<video>` element (or anything shaped like one) in sync with
the timeline. The timeline stays the clock; the media follows play, pause, seek
and speed. Replaces any media attached before. See [Media Sync](#media-sync).

#### `detachMedia(): void`

Pause and release the attached media, if any.

#### `destroy(): void`

Clean up all resources, stop the animation loop, and clear registered targets.

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `currentTime` | `number` | Current playback time in ms |
| `duration` | `number` | Total animation duration in ms |
| `isPlaying` | `boolean` | Whether currently playing |

### Target Auto-Discovery

When `load()` is called, the player automatically finds target elements by searching the container for:

1. `data-tinyfly="name"` attribute (highest priority)
2. Class name `.name`
3. ID `#name`

```html
<!-- All three are valid ways to mark a target named "box" -->
<div data-tinyfly="box"></div>
<div class="box"></div>
<div id="box"></div>
```

On `load()` the player also binds any `[data-tinyfly-media]` audio/video
elements in the container, starting each at its `data-tinyfly-start` time (ms).
The editor's embed export writes these attributes.

### Helper Functions

#### play()

```typescript
async function play(
  container: HTMLElement | string,
  source: string | TimelineDefinition,
  options?: PlayerOptions
): Promise<TinyflyPlayer>
```

Create a player and immediately start playback. Shorthand for creating a player with `autoplay: true`.

```typescript
const player = await tinyfly.play('#animation', './animation.json', {
  loop: -1
})
```

#### create()

```typescript
function create(
  container: HTMLElement | string,
  options?: PlayerOptions
): TinyflyPlayer
```

Create a player without auto-playing. Use this when you need to register targets or configure the player before loading.

```typescript
const player = tinyfly.create('#animation', { loop: -1 })
player.registerTarget('box', document.getElementById('my-box'))
await player.load('./animation.json')
player.play()
```

---

## TinyflySequencer

Multi-scene player that plays scenes in order with transitions between them.

### Constructor

```typescript
new TinyflySequencer(container: HTMLElement | string, options?: SequencerOptions)
```

```typescript
interface SequencerOptions {
  loop?: number                                    // -1 = infinite, 0 = no loop
  autoplay?: boolean                               // Auto-play on load
  onComplete?: () => void                          // Called when sequence finishes
  onSceneChange?: (sceneIndex: number) => void     // Called when scene starts
}
```

### Methods

#### `load(source: string | SequenceDefinition): Promise<void>`

Load a sequence from a URL or inline definition. Renders the first scene's elements and sets up the canvas dimensions.

#### `play(): void`

Start playing from the current scene. Does nothing if no sequence is loaded or if the sequence is empty.

#### `pause(): void`

Pause playback.

#### `stop(): void`

Stop and reset to the first scene.

#### `goToScene(index: number): void`

Jump directly to a specific scene by index. If the sequencer was playing, playback continues at the new scene. Invalid indices are ignored.

#### `destroy(): void`

Clean up all resources, remove scene containers, stop playback.

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `currentSceneIndex` | `number` | Index of the current scene |
| `sceneCount` | `number` | Total number of scenes |
| `isPlaying` | `boolean` | Whether currently playing |
| `state` | `string` | `'idle'`, `'playing-scene'`, or `'transitioning'` |

### Sequence Types

```typescript
interface SequenceDefinition {
  id: string
  name: string
  canvas: { width: number; height: number }
  scenes: SequenceScene[]
  loop?: number
}

interface SequenceScene {
  id: string
  name: string
  elements: SerializedElement[]
  timeline: TimelineDefinition | null
  transition: SceneTransition       // Ignored for first scene
}

interface SceneTransition {
  type: TransitionType
  duration: number                  // In milliseconds
}

type TransitionType = 'none' | 'fade' | 'slide-left' | 'slide-right' | 'slide-up' | 'slide-down'
```

### playSequence()

```typescript
async function playSequence(
  container: HTMLElement | string,
  source: string | SequenceDefinition,
  options?: SequencerOptions
): Promise<TinyflySequencer>
```

Create a sequencer and immediately start playback.

```typescript
const sequencer = await tinyfly.playSequence('#container', './sequence.json', {
  loop: -1,
  onSceneChange: (index) => console.log(`Now playing scene ${index}`)
})
```

---

## Media Sync

Locks media to a timeline. Depends only on a small structural subset of
`HTMLMediaElement`, so it can drive any media source and is testable without a
browser.

```typescript
import { MediaSync, syncMediaElement } from '@algorisys/tinyfly/player'

interface SyncableMedia {
  currentTime: number        // seconds
  readonly paused: boolean
  playbackRate: number
  play(): Promise<void> | void
  pause(): void
}

interface MediaSyncOptions {
  offset?: number            // seconds added to timeline time (default 0)
  driftTolerance?: number    // seconds of drift allowed while playing (default 0.15)
}
```

| `MediaSync` method | Description |
|--------|-------------|
| `new MediaSync(media, options?)` | Wrap a media element |
| `update(timelineTimeMs, isPlaying)` | Call each frame. Plays or pauses the media to match; re-seeks while playing only when drift exceeds the tolerance, and exactly while paused |
| `seek(timelineTimeMs)` | Hard-align on an explicit seek |
| `setRate(rate)` | Mirror the timeline speed onto `playbackRate` |
| `dispose()` | Pause the media |

`syncMediaElement(sync, media, timelineMs, isPlaying, startMs)` handles media
that starts partway through: before `startMs` it keeps the media paused at 0,
after it syncs to the elapsed time. A `play()` rejected by autoplay policy is
ignored, so blocked audio never stops the animation.

---

## DOMAdapter

Applies animation state to HTML elements using CSS transforms and styles.

### Usage

```typescript
import { DOMAdapter } from '@algorisys/tinyfly/adapters'

const adapter = new DOMAdapter()
adapter.registerTarget('box', document.getElementById('my-box'))

// In animation loop:
const state = timeline.getStateAtTime(timeline.currentTime)
adapter.applyState(state)
```

### Methods

| Method | Description |
|--------|-------------|
| `registerTarget(id, element, options?)` | Register an HTML element as a target; `options.rest` is its transform at rest (below) |
| `unregisterTarget(id)` | Remove a target |
| `getTarget(id)` | Get a registered element |
| `clearTargets()` | Remove all targets |
| `applyState(state)` | Apply animation state to all registered targets |

### Rest rotation

The adapter writes a whole `style.transform` for each frame that animates a
transform property, which replaces any `transform` the element had. An element
with a base rotation of its own passes it as a rest value, and keeps it:

```typescript
adapter.registerTarget('card', card, { rest: { rotate: 30 } })
// A frame with x: 60 writes translateX(60px) rotate(30deg).
// A frame with rotate: 90 writes rotate(90deg): an animated rotation replaces the rest one.
```

The rest rotation goes where an animated `rotate` would (after translate,
before scale), about the element's `transform-origin`, as the Canvas adapter
draws a target's own `rotate`. A frame that animates no transform writes
nothing, so the element's own CSS stays. The SVG adapter takes the same option.
In HTML, `data-tinyfly-rotate` carries it, read by the player and by
`transformRestFromElement(element)`.

### Parenting

A target can move, turn and scale with another one. Give each target in a
link its base `box` (the box it turns and scales about, in stage px), and the
child its `parent` (the parent's target id):

```typescript
adapter.registerTarget('arm', arm, { rest: { box: { x: 100, y: 100, width: 100, height: 20 } } })
adapter.registerTarget('hand', hand, { rest: { box: { x: 200, y: 100, width: 20, height: 20 }, parent: 'arm' } })
// A frame with arm.rotate: 90 swings the hand about the arm's centre, even if the hand has no tracks.
```

At rest the child is drawn where it is; it follows the parent's change from
the parent's rest (offset, turn and scale about the parent's pivot, with the
parent's base `rotate` as its rest). Its own tracks apply on top. Opacity and
colours are not inherited. Chains compose; a loop, or a parent that is not
registered, is ignored. A non-uniform parent scale on a turned child would
need a skew, which is dropped.

A child can follow its parent's opacity too, as the children of a group do:
give it `followOpacity: true` and each target its own base `opacity`
(default 1). It is then drawn at its own opacity times its parent's, animated
or not, down a chain.

```typescript
adapter.registerTarget('group', g, { rest: { box: groupBox, opacity: 0.5 } })
adapter.registerTarget('badge', b, { rest: { box: badgeBox, parent: 'group', opacity: 1, followOpacity: true } })
```

The SVG adapter takes the same options. Canvas targets take a `parent` field
(`{ type: 'rect', …, parent: 'arm' }`) and `followParentOpacity: true`; their
box is their own bounds and their `opacity` is their own. In
HTML, `data-tinyfly-box="x y width height"` and `data-tinyfly-parent="arm"`
carry it, read by the player and `transformRestFromElement`.

`@algorisys/tinyfly/adapters` exports the pure maths too:
`resolveParenting(values, rests)` rewrites a frame's values so each child is
drawn in its parent's frame (what the adapters do in `applyState`), and
`parentDelta`, `transformPartsOf`, `partsToAffine` / `affineToParts`,
`multiplyAffine` / `invertAffine` / `applyAffine` work with the matrices.

### Property Mappings

The DOM adapter maps animation properties to CSS:

**Transform properties** (applied via `style.transform`):
- `x` → `translateX`
- `y` → `translateY`
- `rotation` / `rotate` → `rotate`
- `scale` → `scale`
- `scaleX` → `scaleX`
- `scaleY` → `scaleY`
- `skewX` → `skewX`
- `skewY` → `skewY`
- `z`, `rotateX`, `rotateY`, `rotateZ`, `scaleZ` → `translateZ`, `rotateX`, … (3D)
- `perspective` → `perspective()`, first in the list
- `quaternion` (`[x, y, z, w]`, a track with `interpolation: 'slerp'`) → `matrix3d()`
- Written in one order whatever the track order: perspective, translate, rotate, rotateX, rotateY, quaternion, scale, skew (as the SVG, Canvas and WebGL adapters compose them)

**3D layout:** `childPerspective` (px) and `perspectiveOriginX` / `perspectiveOriginY` (%) set CSS `perspective` / `perspective-origin` on a parent for its children; `transformStyle` and `backfaceVisibility` pass through as CSS. The Canvas and WebGL adapters take `z`, `rotateX`, `rotateY`, `quaternion`, `perspective` and `backfaceVisibility` too, in true perspective (see [3D transforms](3d-rotations.md)).

**Style properties:**
- `opacity` → `style.opacity`
- `fill` → `style.backgroundColor` (or `style.color` for text)
- `stroke` → `style.borderColor`
- `strokeWidth` → `style.borderWidth`
- `width` → `style.width`
- `height` → `style.height`
- `borderRadius` → `style.borderRadius`
- `fontSize` → `style.fontSize`

**Motion path properties:**
- `motionPathX` → adds `translateX` override
- `motionPathY` → adds `translateY` override
- `motionPathRotate` → adds `rotate` override

---

## CanvasAdapter

Draws animated shapes on a Canvas 2D context.

### Usage

```typescript
import { CanvasAdapter } from '@algorisys/tinyfly/adapters'

const canvas = document.getElementById('my-canvas') as HTMLCanvasElement
const ctx = canvas.getContext('2d')
const adapter = new CanvasAdapter()

// Register targets
adapter.registerTarget('box', {
  type: 'rect',
  x: 50, y: 50, width: 100, height: 100,
  fillStyle: '#4a9eff'
})

// Animation loop
function animate() {
  const state = timeline.getStateAtTime(timeline.currentTime)
  adapter.applyState(state)

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  adapter.render(ctx)
  requestAnimationFrame(animate)
}
```

### Methods

| Method | Description |
|--------|-------------|
| `registerTarget(id, target, aliasFor?)` | Register a canvas target |
| `unregisterTarget(id)` | Remove a target |
| `getTarget(id)` | Get a registered target |
| `clearTargets()` | Remove all targets |
| `applyState(state)` | Update target properties from animation state |
| `render(ctx)` | Draw all targets to a canvas context |
| `static loadImage(src)` | Load an image for use as ImageTarget |

### Sketched and drawn-on shapes

Rect, circle, line and path targets take two more properties:

| Property | |
|---|---|
| `sketch` | A `SketchStyle` (`roughness`, `passes`, `boil`, `seed`, `texture`): the outline is drawn in hand-drawn strokes that boil; the fill stays clean. `texture` is `pencil` (default) or `chalk` |
| `drawOn` | 0..1, how much of the outline is drawn (default 1). Animate it to draw a shape on; the fill appears once the outline is complete. Circles start at the top and go clockwise |

```typescript
adapter.registerTarget('box', {
  type: 'rect', x: 50, y: 50, width: 100, height: 100,
  fillStyle: '#fde68a', strokeStyle: '#2f2f33', lineWidth: 4,
  sketch: { roughness: 3, boil: 8 },
})
// …and a track: { target: 'box', property: 'drawOn', keyframes: [{ time: 0, value: 0 }, { time: 800, value: 1 }] }
```

Without `sketch`, and with `drawOn` at 1, shapes draw exactly as before. The
pen and the outline helpers are exported too: `sketchPen()`, `boilFrame()`,
`pathOutline()`, `rectOutline()`, `drawOutline()`, `partialPath()`,
`pointAlong()`, `pathLength()`.

#### Chalk on a slate

`texture: 'chalk'` draws each stroke as chalk: a faint haze the full width of
the line, with thin grainy layers over it that are broken where the chalk
skipped. The wobble is exactly the pencil's; only the mark differs. It works
wherever a `SketchStyle` does: these shapes, `stickFigureTarget` (the face is
drawn in chalk too), `drawnPathTarget` and `sketchPen`. `pen.stroke()` strokes
any path you built with plain canvas calls in the pen's texture, without
wobbling it. `chalkStroke(ctx, random)` is the mark on its own.

`drawSlate(ctx, { width, height, color?, dust?, smudge?, seed? })` paints a
slate to draw on, with the cloudy smudges and wipe marks old chalk leaves
(`smudge` 0..1, default 0.5). It is seeded and does not change over time.
Painting it again a little see-through over part of the scene wipes that part
and leaves a chalky ghost. See `examples/headless-video/chalk-slate.mjs`.

`doodleLayers(outfit, extra?)` dresses a stick figure the way a child draws
people, as figure layers (`style.layers`), so the clothes bend and lean with
every pose and walk and, on a sketched figure, are drawn with its pen:

| Option | |
|---|---|
| `top` | `shirt` (a box with little sleeves, default), `kurta` (long, V neck, flared sleeves), `dress` or `none` |
| `shorts` | A box of shorts from the top's hem round both thighs; the legs come out from under it |
| `length` | How far the top reaches below the hips, as a fraction of the height (a long body and short legs, as children draw them) |
| `fill` | The paper's or slate's colour, painted inside each piece so the spine and leg tops do not show through (`SLATE_COLOR` on a slate) |
| `ears`, `nose`, `fingers` | Half-circle ears, a hooked nose pointing the way the figure faces, scribbled fingers (all on by default) |
| `hairStyle` | `strands` (default), `long` (framing the face down to the shoulders, with a fringe) or `bun` (close over the top, parted, a bun at the back) |
| `hair`, `wildHair` | For strands: how many (default 5), and sticking out every way |
| `bindi` | A dot on the forehead |

Two stick-figure style options go with it: `eyes: 'ring'` draws each open eye
as a small circle with the pupil a dot inside (it looks around within the
ring; shut eyes are still a lid line), and `headAspect` (height over width,
default 1) makes the head long and narrow without changing its height.

Two more say where the arms start: `shoulderDrop` (how far below the neck, as a
fraction of the height, default 0.1) and `shoulderLine` (`round` by default,
`straight`, or `none` where a shirt's top edge stands in for it).
`DOODLE_FIGURE` sets all three for these clothes (`shoulderDrop: 0.03`,
`shoulderLine: 'none'`, `eyes: 'ring'`): spread it into the style, so the arms
come out at the shirt's top corners. Sleeves are tubes round the upper arm,
trimmed to outside the top, so they show as flaps off its side.

`extra` layers run after the outfit's own in the same places (a moustache
`overHead`, a stick in `front`). Give the style a `shoulderWidth` (about 0.1 to
0.15) for how wide the shirt is, and hold the arms a little out
(`leftShoulder` / `rightShoulder` about 16, about 28 in a flared dress) for a
child's-drawing stance.

```typescript
stickFigureTarget({
  x: 400, y: 560,
  style: {
    ...DOODLE_FIGURE,
    height: 220, headSize: 0.42, shoulderWidth: 0.15, headFill: 'none', color: '#f1efe6',
    sketch: { texture: 'chalk' },
    layers: doodleLayers({ top: 'shirt', shorts: true, fill: SLATE_COLOR, hair: 7, wildHair: true }),
  },
})
```

```typescript
drawSlate(ctx, { width: 1280, height: 720, seed: 4 })
ctx.strokeStyle = '#f1efe6'
ctx.lineWidth = 6
const pen = sketchPen(ctx, { texture: 'chalk', roughness: 2.5, boil: 6 }, time)
pen.circle(170, 140, 52)
```

#### Drawing on, line by line

A stick figure's `draw` prop (0..1, default 1) is how much of it is drawn.
Below 1 it appears line by line, in the order its strokes are drawn (legs,
body, clothes, arms, head, face, hair), at an even speed along its lines, as
if a hand were still drawing it. Key it 0 → 1 with linear easing to chalk a
figure in:

```typescript
{ id: 'dad-draw', target: 'dad', property: 'draw', keyframes: [{ time: 0, value: 0 }, { time: 3000, value: 0 }, { time: 4500, value: 1 }] }
```

`drawOn(ctx, progress, draw)` does the same for any canvas drawing (it is what
the prop uses): it runs `draw` once to measure every stroke and again to paint,
showing only the first `progress` of the total length. Strokes before the cut
are drawn whole, the stroke at the cut is drawn up to it, and later ones not at
all. A path stroked several times (chalk's grain layers) counts once. Fills,
text and images appear whole once the drawing reaches them; clips always
apply. The drawing must draw the same strokes both times, which tinyfly
drawings do for a given time.

```typescript
ctx.translate(x, groundY)
drawOn(ctx, progress, (c) => drawStickFigure(c, pose, style, time))
```

### Target Types

#### RectTarget

```typescript
{
  type: 'rect'
  x: number, y: number, width: number, height: number
  opacity?: number, rotate?: number, scale?: number
  fillStyle?: string | LinearGradient | RadialGradient
  strokeStyle?: string, lineWidth?: number
  borderRadius?: number
}
```

#### CircleTarget

```typescript
{
  type: 'circle'
  x: number, y: number, radius: number
  opacity?: number, rotate?: number, scale?: number
  fillStyle?: string | LinearGradient | RadialGradient
  strokeStyle?: string, lineWidth?: number
}
```

#### TextTarget

```typescript
{
  type: 'text'
  x: number, y: number, text: string
  fontSize?: number, fontFamily?: string, fontWeight?: number
  textAlign?: 'left' | 'center' | 'right'
  textBaseline?: CanvasTextBaseline
  fillStyle?: string | LinearGradient | RadialGradient
  strokeStyle?: string
}
```

#### LineTarget

```typescript
{
  type: 'line'
  x: number, y: number, x2: number, y2: number
  strokeStyle?: string, lineWidth?: number
  lineCap?: CanvasLineCap
}
```

#### PathTarget

```typescript
{
  type: 'path'
  x: number, y: number, d: string    // SVG path data
  fillStyle?: string | LinearGradient | RadialGradient
  strokeStyle?: string, lineWidth?: number
  lineCap?: CanvasLineCap, lineJoin?: CanvasLineJoin
}
```

#### ImageTarget

```typescript
{
  type: 'image'
  x: number, y: number, width: number, height: number
  image: CanvasImageSource | null
  opacity?: number
}
```

#### CustomTarget

Drawn by code, animated by the timeline. The context is translated to `x`/`y`
with opacity, transforms, fill, stroke and filters applied, so `draw` works in
local coordinates. A track whose property is a key of `props` writes into
`props`; base properties (`x`, `opacity`, `rotate`, …) behave as usual.

```typescript
{
  type: 'custom'
  x: number, y: number, width: number, height: number  // box = transform pivot
  draw: (ctx: CanvasRenderingContext2D, target: CustomTarget, time: number) => void
  props?: Record<string, AnimatableValue>              // values tracks may animate
  opacity?: number, rotate?: number, scale?: number
}
```

### Gradient Support

```typescript
interface LinearGradient {
  type: 'linear'
  angle: number          // Degrees
  stops: GradientStop[]
}

interface RadialGradient {
  type: 'radial'
  centerX: number        // 0-1, relative to target
  centerY: number        // 0-1, relative to target
  radius: number         // 0-1, relative to target
  stops: GradientStop[]
}

interface GradientStop {
  offset: number         // 0-1
  color: string
}
```

---

## SVGAdapter

Applies animation state to SVG elements.

### Usage

```typescript
import { SVGAdapter } from '@algorisys/tinyfly/adapters'

const adapter = new SVGAdapter()
const circle = document.querySelector('circle') as SVGElement
adapter.registerTarget('ball', circle)

// In animation loop:
adapter.applyState(state)
```

### Methods

Same interface as DOMAdapter:

| Method | Description |
|--------|-------------|
| `registerTarget(id, element, options?)` | Register an SVG element; `options.rest` as in the [DOM adapter](#rest-rotation) |
| `unregisterTarget(id)` | Remove a target |
| `getTarget(id)` | Get a registered element |
| `clearTargets()` | Remove all targets |
| `applyState(state)` | Apply state to SVG elements |

### Property Mappings

**SVG attributes** (set via `setAttribute`):
- `fill`, `stroke`, `d`, `points`
- `x`, `y`, `cx`, `cy`, `r`, `rx`, `ry`
- `width`, `height`
- `strokeWidth` → `stroke-width`
- `borderRadius` → `rx`

**Transform properties** (set via `style.transform`):
- `x`, `y` → `translateX`/`translateY` (for non-positioning elements)
- `rotation` → `rotate`
- `scale`, `scaleX`, `scaleY` → `scale`

**Style properties:**
- `opacity` → `style.opacity`
- `fontSize` → `style.fontSize`

---

## Export Formats

The exporters are their own entry point, `@algorisys/tinyfly/export`, so the engine stays
small for pages that only play animations (the exporters are about half its size).

### CSS Export

```typescript
import { exportToCSS } from '@algorisys/tinyfly/export'

interface CSSExportOptions {
  classPrefix?: string              // CSS class prefix (default: 'tinyfly')
  includeKeyframes?: boolean        // Include @keyframes (default: true)
  includeAnimation?: boolean        // Include animation properties (default: true)
  minify?: boolean                  // Minify output (default: false)
  propertyMap?: Record<string, string>  // Custom property name mapping
}

interface CSSExportResult {
  css: string                        // Full CSS output
  keyframes: Map<string, string>     // Individual @keyframes blocks
  selectors: Map<string, string>     // Individual animation properties
}

const result = exportToCSS(timeline, {
  classPrefix: 'my-anim',
  minify: true
})

// result.css contains the full CSS output
```

Generates standard CSS `@keyframes` animations. Combines transform properties automatically and maps easing to CSS timing functions.

### Lottie Export

```typescript
import { exportToLottie } from '@algorisys/tinyfly/export'

interface LottieExportOptions {
  name?: string                     // Animation name
  frameRate?: number                // Frame rate (default: 60)
  width?: number                    // Canvas width (default: 512)
  height?: number                   // Canvas height (default: 512)
  backgroundColor?: string          // Background color
  blendModes?: Record<string, string> // Blend mode per target ('screen', …) → each layer's bm
}

const lottie = exportToLottie(timeline, {
  name: 'My Animation',
  frameRate: 30,
  width: 800,
  height: 600
})

// lottie is a bodymovin-compatible JSON object
```

Exports animations in the Lottie/bodymovin format. Supports position, rotation, scale, and opacity properties. Blend modes are scene data, not tracks, so pass them by target name in `blendModes`; `lottieBlendMode(name)` and `LOTTIE_BLEND_MODES` give the codes (normal 0 … luminosity 15).

### GIF Export

```typescript
import { extractFrames } from '@algorisys/tinyfly/export'

interface GIFExportOptions {
  width: number
  height: number
  frameRate?: number                 // Default: 30
  quality?: number                   // 1-20, lower = better quality
  backgroundColor?: string
  loops?: number                     // 0 = infinite loop
  renderFrame?: (
    ctx: CanvasRenderingContext2D,
    values: Map<string, Map<string, AnimatableValue>>,
    time: number
  ) => void
}

interface GIFExportResult {
  frames: GIFFrame[]
  duration: number
  frameCount: number
}

const result = extractFrames(timeline, {
  width: 400,
  height: 300,
  frameRate: 15
})
```

Extracts individual frames from the animation. Use with a GIF encoder library (like gif.js or gifenc) to create the actual GIF file. The `renderFrame` callback lets you customize how each frame is drawn.

The engine also ships real encoders used by the editor, each taking a
`renderFrame` callback:

```typescript
exportToGIF(timeline: Timeline, options: GIFExportOptions): Promise<Blob>
exportToWebP(timeline: Timeline, options: WebPExportOptions): Promise<Blob>
```

### Video Export

```typescript
import { exportVideo, exportToMP4, exportToVideo, getVideoExportFormats, isVideoExportSupported } from '@algorisys/tinyfly/export'

isVideoExportSupported(): boolean
getVideoExportFormats(): VideoExportFormat[]   // { id, label, extension, deterministic }, best first
exportVideo(options: VideoExportOptions & { format?: string }): Promise<{ blob: Blob; extension: string }>
exportToMP4(options: MP4ExportOptions): Promise<Blob>
exportToVideo(options: VideoExportOptions): Promise<Blob>
```

| Function | Description |
|----------|-------------|
| `isVideoExportSupported` | Whether this environment can export video at all (needs a DOM, and WebCodecs or MediaRecorder) |
| `getVideoExportFormats` | Formats this browser can produce: MP4 (H.264) via WebCodecs first (`id: 'mp4-webcodecs'`, deterministic), then MediaRecorder codecs such as WebM VP9/VP8 (real-time) |
| `exportVideo` | Export with the format whose `id` you pass, or the best one |
| `exportToMP4` | Encode H.264 MP4 with WebCodecs. Not real-time: frames are encoded as fast as possible at exact timestamps. Throws without WebCodecs |
| `exportToVideo` | Record with MediaRecorder in real time (a 6s animation takes ~6s). `mimeType` defaults to the best supported codec |

Shared options: `width`, `height`, `durationMs`, `fps` (default 30), `bitrate`,
`background` (default white; `null` keeps transparency),
`renderFrame(ctx, timeMs)` (may be async), `onProgress(fraction)` and `signal`
(an `AbortSignal`). `exportToMP4` also takes `bitsPerPixel` (default 0.25) and
`keyFrameInterval`, and rounds the size up to even numbers. `downloadVideo(blob,
filename?)` saves the result.

`exportToLottieJSON(timeline, options?)` returns `exportToLottie`'s result as a
JSON string.

### Sprite-sheet layout

```typescript
import {
  spriteSheetLayout, frameCell, spriteFrameTimes, spriteSheetMeta
} from '@algorisys/tinyfly'

const layout = spriteSheetLayout(frames, frameWidth, frameHeight, maxColumns) // grid + sheet size
const cell   = frameCell(index, layout)          // { index, col, row, x, y }
const times  = spriteFrameTimes(frames, durationMs) // even sample times (loop-safe)
const meta   = spriteSheetMeta(layout, fps, durationMs) // portable JSON metadata
```

Pure helpers for packing animation frames into a grid PNG and writing matching
metadata (frame size, columns/rows, count, fps). The editor's **Sprite** export
uses them to render each frame into its cell and download `…-spritesheet.png` +
`…-spritesheet.json`. See [sprite-sheet-export.md](sprite-sheet-export.md).

---

### Motion blur

```typescript
import { withMotionBlur, shutterSampleTimes } from '@algorisys/tinyfly/export'

const blurred = withMotionBlur(renderFrame, { samples: 8, shutter: 0.5, fps: 30 })
await exportToMP4({ width, height, fps: 30, durationMs, renderFrame: blurred })
shutterSampleTimes(1000, 25, 4) // [1000, 1005, 1010, 1015]: a 180° shutter at 25 fps
```

Wraps any `renderFrame(ctx, timeMs)` callback: each frame becomes the average
of `samples` drawings spread across the open shutter (`shutter` as a share of
the frame, default 0.5), drawn over what the exporter put on the canvas (its
background). Deterministic; `samples` times the work. It redraws the whole
canvas, so use it for one-frame canvases (video, GIF, WebP), not a sprite
sheet's cells. `createCanvas` overrides the scratch canvases (default
`OffscreenCanvas`, else a DOM canvas). The headless renderer has the same as
`VideoScene.motionBlur`.

### Captions (SRT / WebVTT)

```typescript
import { toSRT, toWebVTT, captionCuesFromTimeline } from '@algorisys/tinyfly/export'

interface CaptionCue { start: number; end: number; text: string } // ms

toSRT(cues)       // "1\n00:00:00,350 --> 00:00:01,750\nMeet the figure.\n…"
toWebVTT(cues)    // "WEBVTT\n\n00:00:00.350 --> …"
captionCuesFromTimeline(definition, { language: 'es' }) // marker → next marker
```

---

## Headless Video

Render a scene to MP4 or PNG stills in Node (needs `@napi-rs/canvas` and
`ffmpeg`). The guide is [Rendering Video from Code](video-rendering.md).

```typescript
import { renderVideo, renderStills, FrameRenderer, sceneCaptions } from '@algorisys/tinyfly/headless'

await renderVideo(scene, { output: 'out.mp4', baseDir, scale, fps, crf, preset, audio, ffmpeg, onProgress })
await renderStills(scene, { dir: 'stills', times?: [{ id, time }] }) // default: mid-caption, else mid-marker-step

const renderer = new FrameRenderer(scene, { scale: 1 }) // no Node API: any 2D context
renderer.render(ctx, timeMs)
renderer.frameCount; renderer.frameTime(i); renderer.stillTimes()
```

| `VideoScene` field | Meaning |
|---|---|
| `width`, `height`, `fps` | Frame size and rate (fps default 30) |
| `duration` | ms; defaults to the timeline's duration |
| `timeline`, `targets` | A `TimelineDefinition` and the canvas targets it animates |
| `background` | Colour, `'transparent'`, or `(ctx, frame) => void` drawn under the targets |
| `draw` | `(ctx, frame) => void` drawn over the targets |
| `audio`, `fonts` | Soundtrack and font files, relative to `baseDir` |
| `captions` | Cues for `--srt` / `--vtt`; default from the timeline's markers |
| `bloom` | `true` or `{ threshold, strength, radius, halo, downsample }`: a glow around bright things |

Loops and glow:

```typescript
checkLoop(scene, { scale?, fps?, baseDir? }): Promise<LoopReport>  // { closure, seam, steps, loops, verdict }
psnr(a, b): number; loopReport(frames): LoopReport                // pure, on RGBA frames

// @algorisys/tinyfly/adapters (and the browser bundle): any 2D canvas
applyBloom(ctx, { threshold = 0.55, strength = 0.9, radius, halo = 0.6, downsample = 4 })
brightPass(rgba, threshold): Float32Array; boxBlur(rgb, width, height, radius): Float32Array
```

### Narration audio

```typescript
voiceNarration(scenes: VoicedScene[], { output, baseDir, sampleRate = 48000, ffmpeg, lead, gap, tail })
  : Promise<{ plan: NarrationPlan; audio: string }>   // lines carry `audio` instead of `duration`
decodeAudio(file, { sampleRate, ffmpeg }): Promise<Float32Array>   // mono float samples
assembleNarration(plan, clips: Float32Array[], sampleRate): Float32Array  // pure
encodeWav(samples, sampleRate): Uint8Array                                // pure, 16-bit mono
```

### Characters

`@algorisys/tinyfly/characters` (browser-safe): `StickPose`, `REST_POSE`, `POSES`,
`EXPRESSIONS`, `Expression`, `withExpression()`, `pose()`, `blendPose()`, `walkPose()`, `strideLength()`, `talkingMouth()`, `drawStickFigure()`, `rubberLimb()`,
`stickFigureTarget()`, `poseTracks()`, joints and costume layers: `stickFigureJoints()`, `resolveStickPose()`, `stickFigureAt()`, `jointsToScene()`, `headPoint()`, `StickStyle.layers`, `StickStyle.shoulderWidth`, the `turn` and `sit` pose fields, `seatHeight()`, `taperedLine()`, `StickStyle.classic` and `StickStyle.headSize`, and the pencil and chalk sketch style: `SketchStyle`, `SketchTexture`, `sketchPen()`, `boilFrame()`, `chalkStroke()`, the slate: `drawSlate()`, `SlateStyle`, `SLATE_COLOR`, child's-drawing clothes: `doodleLayers()`, `DoodleOutfit`, `DOODLE_FIGURE`, drawing on line by line: `drawOn()` and the stick figure `draw` prop, erasing: `erasable()`, `withErased()`, `clipErased()`, `scrubPath()`, `drawEraser()`, `partialPath()`, `pointAlong()`, `pathLength()`, and the drawing hand: `drawnPathTarget()`, `drawHand()`, `drawPencil()`, `circlePath()`. See
[Rendering Video from Code](video-rendering.md#characters).

Dance and flips (see [Dance and Flips](dance.md)): the pose fields `leftWrist`/`rightWrist`, `leftAnkle`/`rightAnkle`, `leftFootOut`/`rightFootOut`, `spin`, `rise`; `StickStyle.hands` (cartoon hands), `StickJoints.fingertips`;
`DANCE_STYLES`, `DanceStyle`, `DanceMove`, `DanceKey`, `Groove`, `RoutineStep`, `MUDRAS`, `danceFrame()`, `dancePose()`, `danceTaps()`, `danceTravel()`, `danceTravelTrack()`, `stickToHuman()`, `mirrorHumanPose()`, `handProp()`, `DanceTap`, `TapName`, `routineBeats()`, `beatAt()`, `mirrorPose()`, `applyGroove()`, `danceStance()`, `dancer()`, `danceTracks()`, `bakeDanceTracks()`, `stickFigureTarget({ dance })` with the `beat` and `dancing` props, `resolveStickFrame()`;
`FLIPS`, `Flip`, `FlipKey`, `flipPose()`, `flipTravel()`, `flipTracks()`; `POSES.sideSplit` and `POSES.frontSplit`.

Native v2 dance APIs (also from `@algorisys/tinyfly/characters`):

| API | Result / options |
|---|---|
| `HUMAN_DANCES` | JSON routines: `garba`, `garbaThreeClap`, `dandiya`, each eight beats at 120 BPM |
| `humanDanceFrame(style, beat, base?)` | `HumanDanceFrame`: `{ pose, contact: { side, start, weight }, strike }`; `style` is a `HumanDanceName` or custom `HumanDanceStyle`; `base` defaults to `HUMAN_REST` |
| `humanDanceTracks(target, options)` | `Track[]`; `HumanDanceTrackOptions`: required `style`, optional `bpm`, `beats`, `start` (ms), `pose`, `samplesPerBeat` (default 16); tempo and length default to the style |
| `danceCircleAt(beat, options)` | `DanceCircleMember[]`: `{ character, pose, position, heading, strike, planted }`; absolute beat, world position and heading in degrees |
| `danceCircleTracks(targets, options)` | Scene `Track[]` on targets such as `stage/dancer`; requires `beats`, defaults to 120 BPM, `start: 0` ms and 16 samples per beat; an explicit `count` must equal `targets.length` |
| `danceJoint(partner, chain, joint)` | World `Vec3` with grounding, yaw, roll and placement; wrist/ankle index 2, toe index 3 |
| `plantDanceFoot(partner, side, worldPoint, point = 'toe')` | `DanceFootPlant`: partner with adjusted `pose`, `position` and `reached`; `point` is `toe` or `ankle`; apply both pose and position |
| `meetDandiya(a, b, options?)` | `DandiyaMeeting`: `{ a, b, sticks, point, reached }`; `a`/`b` are poses, `sticks` a pair of `DandiyaStick` (`{ grip, tip }`); options `sideA`, `sideB` (default right), `point`, `length` (default 0.22 of the shorter height) |

`HumanDanceStyle` is `{ label, bpm, beats, keys: [{ beat, pose }], strikes }`.
Keys must be nonempty, strictly ordered within `[0, beats)`, with finite pose
values; strike beats must lie in that interval. Frames interpolate smoothly
and wrap the beat into the loop. Missing fields fall back to base, human/hand
rest, then zero. `turn` and `roll` are controlled by the caller. The contact
pattern alternates left/right at each integer beat, starting left, with full
stance through 0.6 of a beat and smooth release; custom keys do not change it.
`strike` peaks at 1 and fades to 0 a quarter beat either side of a hit.

`DanceCircleOptions` requires a positive `radius`; other fields are `center`
([x,z], default [0,0]), `count` (default 8 in direct sampling), `beatsPerTurn`
(32), `angle` (0 degrees, first dancer along +z), `direction` (1 clockwise
viewed from above, or -1), `facing` (`inward` by default, `outward`, `tangent`
or numeric degrees), `spins` (extra signed revolutions per orbit, default 0),
`style` (`garba`), `character` (default height 1.7), `pose`, `plantFeet` (true).
`DancePartner` is `{ character, pose, position: [x,y,z] }`, with placement,
stick lengths and character height in the same units. Include world heading
in `pose.turn` (quarter-turns) for contacts; object rotations are not read.
`reached` uses a tolerance of 0.002 times the character height for foot plants
or the shorter partner height for both stick tips.

The bakers return linear JSON keyframes and omit unchanged base/rest pose
fields, so rendered targets need the same base pose. Pose tracks omit
`turn`/`roll`; zero-roll circle tracks use `rotateY`, while rolled circles
use pose `turn`/`roll` and `rotateY: 0`. Core bakers include hand fields;
the editor filters them when hands are disabled. Partner IK and stick
drawing are separate from the routines and circle bakes.
See [Dance and Flips](dance.md#native-character-dances-circles-and-spins)
for loop closure, contact handling and examples.

`characterScript3D(id, beats, options)` and `checkCharacterBeats3D(beats)`
accept the `CharacterBeat3D` actions `spin` and `dance`:

| Action | Timing and behavior |
|---|---|
| `{ do: 'spin', turns?, for?, at? }` | Linear rotation from the current heading; signed/fractional `turns`, default 1, duration `for` in ms, default 1000 |
| `{ do: 'dance', dance, bpm?, beats?, for?, at? }` | Named native routine, in place; defaults to style tempo and length; `for` alone derives beats at the BPM, while `beats` with `for` fits those beats into that duration |
| `{ do: 'face', toward, for?, at? }` | Shortest turn to a heading (degrees) or [x,z]; explicit duration applies even without a turn |

Dance entry blends for `min(150 ms, duration / 4)` within the action,
preserving prior holds and heading/roll. Missing hand fields start at
`HAND_REST`; explicit zeros are retained. `at` must be finite and non-negative;
`for`, `bpm`, `beats` must be finite and positive, and `turns` finite.
See [3D Scenes](scene-3d.md#characters) for script options and result tracks.
`capabilities().character.dances` lists native human dance names;
`capabilities().stickFigure.dances` continues to map stick-figure styles to
their move names.

### Beats

In the engine (`@algorisys/tinyfly`), pure:

```typescript
interface BeatGrid { bpm: number; offset: number /* ms of a beat */; beatsPerBar?: number }
beatLength(grid): number                         // ms between beats
beatTime(grid, n): number                        // ms of beat n
beatAtTime(grid, time): number                   // which beat (fractional)
nearestBeat(grid, time): number
nextBeat(grid, time): number
beatsBetween(grid, from, to): { time, bar, n }[]
detectTempo(samples: Float32Array, sampleRate, { minBpm = 70, maxBpm = 180, maxSeconds = 60 }):
  { bpm, offset /* ms into the audio */, confidence /* 0..1 */ }
```

`detectTempo` is deterministic: onset strength from 10 ms loudness frames,
autocorrelation for the tempo (gently preferring tempos near 120 to settle
half- and double-time), then tempo and phase fitted together over the clip.
In Node, feed it `decodeAudio()` samples; the editor decodes clips in the
browser.

### Narration timing

In the engine (`@algorisys/tinyfly`):

```typescript
planNarration(scenes: NarrationScene[], { lead = 350, gap = 300, tail = 550 }): NarrationPlan
narrationMarkers(plan): TimelineMarker[]      // one per line, labelled with its text
narrationSceneAt(plan, time): NarrationSceneTiming | undefined
```

---

## WebGLAdapter

A minimal GPU render target: every element is a textured or solid-coloured quad
with a transform, opacity and tint. Covers the same ground as the Canvas adapter
for moving, scaling, rotating and fading rectangles and images. Paths, text and
gradients are out of scope — use the Canvas or SVG adapter for those.

```typescript
import { WebGLAdapter } from '@algorisys/tinyfly/adapters'

const gl = canvas.getContext('webgl')!
const adapter = new WebGLAdapter(gl)

adapter.registerTarget('box', { x: 200, y: 100, width: 80, height: 80, fill: '#4f9' })

timeline.onUpdate = (state) => {
  adapter.applyState(state)
  adapter.render()
}
```

A target's `x` / `y` is its **centre** (the Canvas adapter's rect uses its
top-left corner); animated `x` / `y` move it from there. `opacity` composites
as the Canvas adapter does (half-transparent red over white shows pink), and
the canvas holds premultiplied colour, which is what browsers expect. 3D
values (`rotateX`, `rotateY`, `z`, `perspective`, `quaternion`,
`backfaceVisibility`) land on the same pixels as the Canvas adapter. A
`texture` is uploaded once, the first time it is drawn: to show a new image
(or a video's next frame), unregister and register the target again.

The browser check `e2e/checks/webgl-adapter.mjs` runs it on a real context:
shaders, placement, animated move/turn/scale, opacity, texture orientation, 3D
against the Canvas adapter, hidden back faces, and no GL errors.

Pure helpers `quadMatrix(target, canvasWidth, canvasHeight)`, `quadMatrix3d`
and `parseColor(hex)` are exported for testing and for building your own
renderer.

---

## Inertia Tracks

A throw: a value released with a velocity that slows under friction and comes to rest.

```typescript
interface InertiaConfig {
  from: number
  velocity: number              // units per second at release
  friction?: number             // decay rate per second (default 4)
  min?: number
  max?: number
  end?: number | number[]       // snap to multiples of a number, or the nearest listed value
  restDelta?: number            // settle threshold (default: scales with distance)
}

interface InertiaTrack {
  id: string
  target: string
  property: string
  kind: 'inertia'
  inertia: InertiaConfig
  delay?: number; targets?: string[]; stagger?: StaggerConfig
}
```

`x(t) = from + (rest − from)(1 − e^(−friction·t))`, where `rest` is the free
throw's stopping point (`from + velocity / friction`), snapped, then clamped to
bounds. Settling takes the same time for any distance, like springs.

```typescript
inertiaValueAt(config, timeMs): number
inertiaVelocityAt(config, timeMs): number
inertiaRest(config): number          // where it comes to rest
naturalRest(config): number          // where a free throw would stop
inertiaDuration(config): number      // ms until settled
bakeInertiaTrack(track, options?): Track<number>
```

`Timeline.replaceTrack(id, track)` swaps a track in place — see
[Timeline methods](#methods).

---

## Spring Tracks

A track whose values come from a physical simulation rather than keyframes.

```typescript
timeline.addTrack({
  id: 'pop',
  target: 'box',
  property: 'scale',
  kind: 'spring',
  spring: { from: 0, to: 1, stiffness: 200, damping: 12, mass: 1, velocity: 0 },
})
```

| Field | Default | Meaning |
|---|---|---|
| `from` / `to` | — | Start and resting values |
| `stiffness` | 180 | Higher is snappier |
| `damping` | 12 | Higher settles sooner; 0 oscillates forever |
| `mass` | 1 | Higher is more sluggish |
| `velocity` | 0 | Initial velocity, units/second |
| `restDelta` | 0.01 | Distance from `to` that counts as settled, as a fraction of the travel distance |
| `restSpeed` | 0.1 | Speed that counts as settled, as a fraction of the travel distance per second |

Springs are integrated at a **fixed 1ms timestep from t=0** on every query, so
`getValueAtTime` stays a pure function of time: seeking backwards gives the same
values as playing forwards, and two runs are byte-identical. The simulation is
memoised, so scrubbing is cheap after the first pass. An undamped spring is
capped at 60s so its duration stays finite.

Because the animation is the *parameters*, a spring track serializes like any
other track.

```typescript
import {
  SpringSampler, springValueAt, springDuration, isUnderdamped, criticalDamping,
} from '@algorisys/tinyfly'

springDuration({ from: 0, to: 100 })     // natural settle time in ms
springValueAt({ from: 0, to: 100 }, 120) // value at 120ms
isUnderdamped({ from: 0, to: 100, damping: 4 })  // true — it overshoots
criticalDamping({ from: 0, to: 100, stiffness: 100, mass: 1 })  // 20
```

`isUnderdamped` is the closed-form test for whether a spring passes its target
before settling (`damping < 2 * sqrt(stiffness * mass)`), so it costs nothing —
no simulation needed. Overshoot is usually the point of reaching for a spring,
and its absence is the most common reason a "bouncy" one looks flat.

### Authoring in the editor

Add a spring from the **Tracks** panel (**+** → **Add Spring**), then tune it in
**Properties**: named feel presets (Gentle, Snappy, Bouncy, Wobbly…), from/to,
delay, and sliders for stiffness, damping and mass. The panel shows the settle
time and flags whether the spring overshoots.

The scene extends automatically to fit the settle time — a spring decides its
own duration, so a looser one simply takes longer, and without that the tail
would be silently cut off.

---

## Stagger

One track can drive many targets, each offset in time.

```typescript
timeline.addTrack(createTrack({
  id: 'letters',
  target: 'unused',            // ignored when `targets` is present
  targets: ['l1', 'l2', 'l3'],
  stagger: { each: 100, from: 'center' },
  property: 'opacity',
  keyframes: [{ time: 0, value: 0 }, { time: 500, value: 1 }],
}))
```

| Field | Meaning |
|---|---|
| `each` | Milliseconds between consecutive targets |
| `amount` | Total spread, divided across the targets (wins over `each`) |
| `from` | `'start'` (default), `'end'`, `'center'`, `'edges'`, or an index |

This produces exactly what baking the stagger into N separate tracks would, so
either form is valid. **Which to use is a file-size and editability trade-off,
not a speed one** — the two evaluate at the same rate (measured; see
`stagger-forms.test.ts`), but serialize very differently:

| Targets | Baked JSON | Runtime JSON |
|---|---|---|
| 100 | 11,676 bytes | 792 bytes |
| 500 | 59,626 bytes | 3,593 bytes |

Use the **runtime** form when the stagger is uniform and you ship the JSON — a
500-letter split is 59 KB baked and 3.5 KB as one track. Use the **baked** form
when each target needs to be tuned individually, which is why the editor's
per-letter stagger bakes: it keeps every letter's keyframes draggable.

Pure helpers, shared by the editor, the engine and the compat facade:

```typescript
import { staggerOffset, staggerOffsets, staggerSpan, staggerDistance } from '@algorisys/tinyfly'

staggerOffsets(3, { each: 100 })   // [0, 100, 200]
staggerSpan(4, { each: 100 })      // 300 — how far it extends a timeline
```

### Track scheduling

Every track kind also accepts:

| Field | Meaning |
|---|---|
| `delay` | Shift every keyframe by this many ms at evaluation time |
| `endDelay` | Extra ms held after the last keyframe (extends duration). Keyframe and text tracks |

---

## Baking

Turning a computed animation into plain keyframes, for export formats that only
understand keyframes (CSS, Lottie) and for eases with no closed form.

```typescript
import { bakeSpringTrack, bakeEasing, toKeyframedTracks, simplifyKeyframes } from '@algorisys/tinyfly'

bakeSpringTrack(springTrack, { intervalMs: 1000 / 60, tolerance: 0.01 })
bakeEasing(fromKeyframe, toKeyframe, elasticFn, { intervalMs: 16 })
toKeyframedTracks(timeline.tracks)   // springs baked, everything else untouched
```

Baking is lossy in file size, not fidelity: sampling a deterministic simulation
always produces the same keyframes. `simplifyKeyframes` drops points that lie on
a straight line between their neighbours.

---

## Authoring Values

Relative and random values are resolved when the timeline is **built**, not when
it runs, so what lands in the JSON is a plain number.

```typescript
import { ValueResolver, resolveValue, resolveSequence, createRandom } from '@algorisys/tinyfly'

resolveValue('+=100', { base: 50 })          // 150
resolveSequence(['+=100', '+=100'], 0)       // [100, 200]

const resolver = new ValueResolver(2024)     // the seed
resolver.resolve('random(-50, 50)')          // same seed → same number, always
resolver.seed                                // store alongside the timeline
```

Operators: `+=`, `-=`, `*=`, `/=`. Random: `random(min, max)` and
`random(min, max, step)`. Non-expression values (numbers, colours, path data)
pass through untouched.

---

## Drivers

Modules that decide *when* a timeline advances and *to what time*. They may
touch the DOM; the engine never imports them. See
[scroll-animation.md](scroll-animation.md).

```typescript
import { VisibilityDriver, ScrollDriver, scrollProgress } from '@algorisys/tinyfly/drivers'

new VisibilityDriver({ timeline, trigger, behaviour: 'once' }).start()
new ScrollDriver({ timeline, trigger, start: 'top bottom', end: 'bottom top', scrub: true }).start()
```

Both implement `Driver` (`start()`, `stop()`, `destroy()`, each safe to call
twice). Drivers only move the playhead: `VisibilityDriver` calls `play()`, so
something must still tick the timeline; `ScrollDriver` calls `seek()`, so render
in its `onUpdate`.

```typescript
interface ScrollDriverOptions {
  timeline?: Timeline            // optional: without it, only progress and callbacks
  trigger: Element
  start?: TriggerPosition        // 'top bottom'
  end?: TriggerPosition          // 'bottom top'; '+=600' / '+=150%' from the start
  scrub?: boolean | number       // true exact; seconds of smoothing
  pin?: boolean | Element        // hold the trigger (or an element) through the range
  snap?: SnapOption              // number | number[] | (p) => number | { snapTo, duration, delay, ease }
  markers?: boolean | MarkerOptions
  container?: ContainerAxis      // { range(), progress(), shiftAt(progress) } for horizontal triggers
  scroller?: HTMLElement | null  // default: the window
  onUpdate?: (progress: number, velocity: number) => void   // velocity px/s, 0 after scrolling stops
  onEnter?, onLeave?, onEnterBack?, onLeaveBack?: () => void
}
```

| `ScrollDriver` member | |
|---|---|
| `progress` / `velocity` | 0..1 through the range / scroll speed in px/s |
| `refresh()` | Re-measure (automatic on resize); `sample()` is the same |
| `update(scrollPosition?)` | Update from the scroll offset — no layout reads; pass a value to drive it from a virtual scroller |
| `ScrollDriver.refreshAll()` | Re-measure every started driver, in start order |
| `startOffset` / `endOffset` | The range as scroll offsets |
| `destroy()` | Stop and remove any pin spacer |

`ScrollPin` (also exported) is the sticky-spacer pin the driver uses.

```typescript
playWhenVisible(options: VisibilityDriverOptions): VisibilityDriver   // new VisibilityDriver(options), started
scrubOnScroll(options: ScrollDriverOptions): ScrollDriver             // new ScrollDriver(options), started
```

Pure helpers, so trigger geometry can be tested without a browser (`rect` is
`{ top, bottom, height }` in viewport coordinates):

| Function | Returns |
|----------|---------|
| `parseTrigger(position)` | `{ elementFraction, viewportFraction, offsetPx, absolutePx? }` for a `"<element edge> <viewport edge>"` string or a pixel number |
| `triggerDistance(rect, viewportHeight, position)` | Scroll distance in px until the trigger fires; positive means it is still ahead |
| `scrollProgress(rect, viewportHeight, start, end)` | Progress between the two triggers, clamped to 0..1 |
| `smoothToward(current, target, smoothingSeconds, deltaMs)` | `current` moved toward `target` by exponential smoothing (what `scrub: <seconds>` uses); returns `target` when `smoothingSeconds <= 0` |
| `clamp01(value)` | `value` clamped to 0..1 |

The editor's **⇅ Scroll** preview attaches the same `ScrollDriver` to a real
scroll strip, so triggers tuned there behave identically on a page.

---

## Interaction

Live input. **Has no serializable representation** — a dragged position is not
part of an animation document.

```typescript
import { Observer, Draggable } from '@algorisys/tinyfly/interaction'

// Drag to scrub a timeline
new Draggable({ target: el, mode: 'scrub', timeline, scrubDistance: 500 }).start()

// Drag to move, with bounds and snapping
new Draggable({ target: el, axis: 'x', bounds: { minX: 0, maxX: 300 }, snap: 25 }).start()
```

`Observer` normalises pointer, touch and wheel into one `{ deltaX, deltaY,
velocityX, velocityY, totalX, totalY, isDragging }` shape.

Snapping shares the editor stage's math (`snapAxis` / `gridLinesFor`, also
exported from this entry point). Pass `snapLinesX` / `snapLinesY` to snap to
other elements' edges or guides, and read `draggable.snapLines` — or the
`onSnap` callback — to draw a guide for whichever line caught. `snapThreshold`
defaults to half the grid size, so a plain `snap: n` behaves like rounding.

---

## Flip

FLIP layout transitions, compiled to ordinary keyframes at authoring time.

```typescript
import { flip, recordFlipState, buildFlipTracks } from '@algorisys/tinyfly/adapters'

const tracks = flip(
  [{ name: 'card', element: cardEl }],
  () => container.classList.add('grid-layout'),   // your layout change
  { duration: 600, easing: 'ease-out' }
)
tracks.forEach((t) => timeline.addTrack(t))
```

Measurement happens in the DOM layer, so the engine stays free of live layout
reads. The trade-off: the resulting JSON is a snapshot of one specific layout
change — recompute it when the layout it was measured against changes.

---

## GSAP Compat

A GSAP-flavoured authoring surface that desugars to ordinary tracks. See
[gsap-compat.md](gsap-compat.md) for the full mapping table.

```typescript
import { timeline, quickPlay } from '@algorisys/tinyfly/gsap-compat'

const tl = timeline()
tl.fromTo('box', { x: 0 }, { x: 200, duration: 1, ease: 'power2.out' })
tl.to('box', { rotate: 180, duration: 0.5 }, '-=0.25')

quickPlay({ timeline: tl.timeline, targets: { box: '#box' } })
```

`quickPlay` also stands alone: it wires a timeline to the DOM and runs the rAF
loop, replacing the usual boilerplate.

### `live` — play on real elements

```typescript
import { live, createLive, Stage } from '@algorisys/tinyfly/gsap-compat'

live.to('.box', { x: 200, duration: 1 })          // → LiveTimeline, already playing
live.from(target, vars)
live.fromTo(target, fromVars, toVars)
live.set(target, vars)                            // applied on the next microtask
live.timeline(options?: LiveTimelineOptions)      // chainable .to/.from/.fromTo/.set/.addLabel/.add
```

`target` is a CSS selector, an `Element`, a plain object, a `NodeList`, or an
array of those. A plain object's properties are tweened from its current values
and assigned back onto it each frame (for canvas, WebGL or any custom renderer).

```typescript
live.ticker.add(callback: TickerCallback): void
live.ticker.remove(callback: TickerCallback): void

type TickerCallback = (time: number, deltaTime: number, frame: number) => void
```

Ticker callbacks run every frame after animations are applied: `time` is seconds
since the ticker started, `deltaTime` milliseconds since the last frame. The loop
runs while any callback is registered.

| `LiveTimelineOptions` | |
|---|---|
| `repeat`, `yoyo`, `repeatDelay`, `timeScale`, `defaults`, `bakeEases`, `onWarning` | As on `timeline()` |
| `paused` | Do not autoplay |
| `onStart`, `onUpdate`, `onComplete` | Lifecycle callbacks |

`LiveTimeline` methods: `play()`, `pause()`, `resume()`, `restart()`,
`reverse()`, `seek(secondsOrLabel)`, `progress(value?)`, `timeScale(value?)`,
`duration()`, `isActive()`, `kill()`, `toDefinition()`. The engine timeline is
`.timeline`, the compiled compat timeline `.compat`.

`createLive(stage?)` binds the same API to a separate `Stage`; `live.stage` is
the one the default `live` uses.

```typescript
live.convertToPath(targets: string | Element | ArrayLike<Element>): Element[]
live.draggable(target: TargetInput, options?: LiveDraggableOptions): LiveDraggable

interface LiveDraggable {
  readonly draggable: Draggable            // the underlying tinyfly/interaction Draggable
  readonly position: { x: number; y: number }  // where the element is now
  destroy(): void                          // stop listening and stop any throw in progress
}
```

`convertToPath` replaces basic SVG shapes with equivalent `<path>` elements
(selectors resolve within the stage's root) and returns the resulting elements
in order. It changes the document. `draggable` options are listed in
[gsap-compat.md](gsap-compat.md#inertia-and-dragging); it throws if the target
matches nothing.

### Springs on `live`

```typescript
live.to(target, { x: 0, spring: true | SpringPresetName | SpringOptions })

type SpringPresetName = 'gentle' | 'default' | 'snappy' | 'bouncy' | 'wobbly' | 'stiff'
interface SpringOptions {
  preset?: SpringPresetName
  stiffness?: number
  damping?: number
  mass?: number
  velocity?: number | Record<string, number>   // units/s; unset → the property's current velocity
  restDelta?: number
}

SPRING_PRESETS: Record<SpringPresetName, { stiffness: number; damping: number; mass: number }>  // from tinyfly
stage.velocityOf(name, property): number | undefined   // units/s from the playing timeline that animates it
```

Numeric properties compile to spring tracks; the tween lasts until the slowest
settles. `CompatTimelineOptions.startVelocity(target, property)` is the hook `live`
uses to carry momentum. See [gsap-compat.md](gsap-compat.md#springs).

### Line drawing

```typescript
live.to(shape, { drawSVG: true | false | number | string })   // '60%', '20% 80%', '10 50%'

drawSegment(value: DrawSvgValue, length: number): [start: number, end: number]
drawSvgProperties(value: DrawSvgValue, length: number): { strokeDasharray: [number, number]; strokeDashoffset: number }
```

`live` measures `getTotalLength()` once per element and compiles to
`strokeDasharray` / `strokeDashoffset` tracks. See [gsap-compat.md](gsap-compat.md#line-drawing).

### Scroll triggers

```typescript
live.timeline({ scrollTrigger: ScrollTriggerVars, ...options })
live.to(target, { ...vars, scrollTrigger: ScrollTriggerVars })
live.scrollTrigger(vars: ScrollTriggerVars & { trigger }): ScrollDriver | undefined
live.refreshScroll(): void
tl.scrollTrigger: ScrollDriver | undefined     // after the next microtask
tl.reversed(): boolean
tl.invalidate(): LiveTimeline                  // rebuild from the same calls (function values re-run)

interface ScrollTriggerVars {
  trigger?: string | Element
  start?: TriggerPosition | (() => TriggerPosition)   // functions re-run on refresh
  end?: TriggerPosition | (() => TriggerPosition)
  invalidateOnRefresh?: boolean  // rebuild the animation on every refresh
  scrub?: boolean | number
  pin?: boolean | string | Element
  scroller?: string | HTMLElement
  toggleActions?: string         // 'play none none none'
  once?: boolean
  snap?: number | number[] | 'labels' | ((progress: number) => number)
       | { snapTo, duration?: number | { min, max }, delay?: number, ease?: string }
  markers?: boolean | { startColor?, endColor?, fontSize?, indent?, id? }
  containerAnimation?: LiveTimeline   // triggers inside a horizontally sliding row
  onUpdate?: (self: { progress: number; velocity: number; direction: 1 | -1 }) => void
  onEnter?, onLeave?, onEnterBack?, onLeaveBack?: () => void
}
```

See [gsap-compat.md](gsap-compat.md#scroll-triggers).

### Split text

```typescript
live.splitText(targets: string | Element | ArrayLike<Element>, options?: SplitTextOptions): SplitTextResult
splitText(elements: Element[], options?: SplitTextOptions): SplitTextResult   // from tinyfly/gsap-compat

interface SplitTextOptions {
  type?: string              // 'chars,words,lines' (default), any subset
  mask?: 'chars' | 'words' | 'lines'
  charsClass?: string        // 'char'
  wordsClass?: string        // 'word'
  linesClass?: string        // 'line'
  aria?: boolean             // true: aria-label on the element, aria-hidden on the pieces
  autoSplit?: boolean        // re-split when width changes or fonts load
  onSplit?: (self: SplitTextResult) => { kill?(): unknown; revert?(): unknown } | void
}

interface SplitTextResult {
  elements: Element[]
  chars: HTMLElement[]
  words: HTMLElement[]
  lines: HTMLElement[]
  masks: HTMLElement[]
  split(): void              // re-split now
  revert(): void
}
```

Lines are measured from layout once, at split time. See
[gsap-compat.md](gsap-compat.md#split-text) for what the markup looks like.

### Custom eases

```typescript
// tinyfly (engine): pure generators
customEase(definition: string | CubicBezierPoints): { fn: EasingFunction; bezier?: CubicBezierPoints }
customBounce(options?: { strength?: number }): EasingFunction
customWiggle(options?: { wiggles?: number; type?: 'easeOut' | 'easeInOut' | 'uniform' }): EasingFunction

// tinyfly/gsap-compat: register by name
CustomEase.create(name, definition): string      // also live.customEase(name, definition)
CustomBounce.create(name, options?): string      // live.customBounce
CustomWiggle.create(name, options?): string      // live.customWiggle
registerEase(name, { fn, bezier? }): string
```

`bakeEasing` ends on the ease's own final value, so an ease that does not end at 1
(a wiggle) bakes correctly.

### Page transitions

```typescript
live.pageTransition(options: PageTransitionOptions): Promise<void>

interface PageTransitionOptions {
  update: () => void | Promise<void>
  from?: TargetInput
  to?: TargetInput | (() => TargetInput)
  shared?: string                 // selector; matched by data-flip-id
  leave?: TweenVars | false       // { opacity: 0, y: -16 }
  enter?: TweenVars | false       // { opacity: 0, y: 16 }
  duration?: number               // 0.35 per phase
  ease?: string                   // 'power2.inOut'
  native?: boolean                // View Transitions API when available
}
```

### Image sequences

```typescript
live.imageSequence(canvas: string | HTMLCanvasElement, options: ImageSequenceOptions): ImageSequence

interface ImageSequenceOptions {
  frames: number
  url: (index: number) => string
  fit?: 'cover' | 'contain'      // 'cover'
  concurrency?: number           // 6
  onProgress?: (loaded: number, total: number) => void
}

class ImageSequence {
  frame: number                  // set it (or tween it) to draw the nearest frame
  readonly frames: number
  readonly loaded: number
  resize(): void
  destroy(): void
}
```

### quickTo

```typescript
live.quickTo(target: TargetInput, property: string, vars?: { duration?: number; ease?: string; spring?: SpringVars }): QuickTo

interface QuickTo {
  (value: number): void     // animate toward value from the current one; applied next frame
  readonly tween: LiveTimeline
  kill(): void
}
```

Defaults: `duration` 0.4, `ease` `'power3.out'`. See [gsap-compat.md](gsap-compat.md#values-that-change-every-event-quickto).

### Contexts and media queries

```typescript
live.context(fn?: (ctx: LiveContext) => unknown, scope?: ParentNode): LiveContext
live.matchMedia(scope?: ParentNode): LiveMatchMedia

class LiveContext {
  conditions: Record<string, boolean>   // set by matchMedia
  add<T>(fn: () => T): T                 // run fn collecting; a returned function is cleanup
  revert(): void                         // undo everything, restore elements' inline style and SVG d
}

class LiveMatchMedia {
  add(conditions: string | Record<string, string>, setup: (ctx: LiveContext) => unknown): this
  revert(): void
}
```

Function values: any non-configuration tween var may be `(index, target) => value`.
See [gsap-compat.md](gsap-compat.md#surviving-resizes) and
[responsive setups](gsap-compat.md#responsive-setups-reduced-motion-and-cleanup).

### Stage

The shared runtime behind `live`: one frame loop, one DOM adapter, and the
values last applied to each element, merged per element so concurrent
animations compose.

```typescript
new Stage(options?: StageOptions)

interface StageOptions {
  scheduler?: FrameScheduler   // { request(cb): number; cancel(id): void } — default requestAnimationFrame
  root?: ParentNode            // where selectors resolve (default: document)
  onWarning?: (message: string) => void  // warnings from every live timeline on this stage
}

type ObjectTarget = Record<string, unknown>
type TargetInput = string | Element | ObjectTarget | ArrayLike<Element> | ReadonlyArray<string | Element | ObjectTarget>
```

| Member | Description |
|--------|-------------|
| `root` | The `ParentNode` selectors resolve in (read lazily, so a stage can exist without a document) |
| `resolveTargets(input)` | Engine target names for a selector, element, object or list, registering new ones (an element with an `id` is named `#id`, objects `obj-N`) |
| `query(selector)` | First matching element within `root` |
| `elementFor(name)` | The element registered under a target name |
| `objectFor(name)` | The plain object registered under a target name |
| `ticker` | `add(callback)` / `remove(callback)`: run after each frame's values are applied; keeps the loop running |
| `appliedValue(name, property)` | The last value applied to that property |
| `apply(name, values)` | Write values for one target immediately, without a timeline (e.g. while dragging); later tweens start from them |
| `render(timeline)` | Apply a timeline's state at its current time, immediately |
| `activate(timeline)` / `deactivate(timeline)` | Add a playing timeline to the loop (moving it last, so it wins merges) / remove it, keeping its applied values |
| `tick(deltaMs)` | Advance every active timeline and apply the merged result. The loop calls it; call it yourself when you own the loop |
| `destroy()` | Stop everything, release elements, and ignore later playback |

### Flip

```typescript
live.getFlipState(targets): LiveFlipState
live.flipFrom(state, { duration?, ease?, stagger?, scale?, targets?, enter?, fade?, onComplete? }): LiveTimeline
live.flip(targets, change: () => void, vars?): LiveTimeline
```

Measures where elements appear before a layout change (transforms included) and
where they are laid out after (transforms ignored), then animates each from the
difference back to rest using centre offsets, plus scale for size changes.
Newly visible elements get the `enter` animation — unless they share a
`data-flip-id` with a recorded element, in which case they flip from that
element's box (`fade: true` cross-fades the two). A flip that starts while
another is running takes over each element from where it appears.

### Browser bundle

`@algorisys/tinyfly/browser` (and `lib/browser/tinyfly.iife.js` for `<script>` tags, global
`tinyfly`) re-exports the engine, player, drivers, interaction, `tf`, `live`,
`Stage` and `quickPlay`, with `to`, `from`, `fromTo`, `set`, `timeline`,
`ticker` and `splitText` at the top level bound to `live`.

## Character Cast and Proportions

Import these APIs from `@algorisys/tinyfly/characters` (or the browser bundle's
`tinyfly` global).

| API | Purpose |
|---|---|
| `ANIME_CAST`, `MANGA_CAST`, `CHARACTER_CAST` | Editable character option presets and their labels, groups and height scales |
| `castMember(name, height, changes)` | Resolve a preset, scaled to the adult height, with optional option overrides |
| `character(options)` | Create the native human rig with editable face, hair, build and clothing |
| `FaceOptions` | Simple/anime style, iris, lashes, age creases; round/angular shape, jaw/chin widths, eye scale/aspect, nose and mouth extras |
| `HairSpec`, `HairSpike` | Editable hair fields and pointed tufts that follow the head's turn |
| `StickStyle.armLength` | Positive finite multiplier of both original stick-figure arm bones, default 1; used by draw, target and joints APIs |

See [Character Appearance](character-appearance.md#young-adult-manga-cast)
for parameter ranges, examples and JSON semantics. `AnimeCastName` and
`MangaCastName` type the preset names.
