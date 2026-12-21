import { createSignal } from 'solid-js'
import type { BlendMode } from '../../adapters/blend-mode'
import type { ChartDatum, ChartKind, ChartSeries, CodeLanguage, HairSpec, OrganicBodyOptions, LeafOutfitOptions, BeanOptions } from '../../characters'
import type { CharacterActing } from '../utils/character-acting'
import { createStore } from 'solid-js/store'
import { measureTextLetters } from '../utils/split-text'
import { polyStarPath, type PolyStarSpec } from '../utils/poly-star'
import { canLinkParent } from '../utils/parent-links'
import { moveElement as shiftElement } from '../utils/flatten-groups'
import type { SketchStyle } from '../../adapters/canvas'
import type { Scene3D } from '../../scene-3d'

export type { PolyStarSpec }

export type ElementType = 'rect' | 'circle' | 'text' | 'image' | 'audio' | 'video' | 'line' | 'arrow' | 'path' | 'group' | 'symbol' | 'character' | 'map' | 'scene3d' | 'code' | 'chart'

/** Device-frame preset silhouettes. */
export type DeviceVariant = 'phone' | 'landscape' | 'tablet'

// Gradient types
export interface GradientStop {
  offset: number // 0-1
  color: string
}

export interface LinearGradient {
  type: 'linear'
  angle: number // degrees, 0 = left to right, 90 = top to bottom
  stops: GradientStop[]
}

export interface RadialGradient {
  type: 'radial'
  centerX: number // 0-1, relative to element
  centerY: number // 0-1, relative to element
  radius: number // 0-1, relative to element size
  stops: GradientStop[]
}

export type Gradient = LinearGradient | RadialGradient
export type FillValue = string | Gradient

/**
 * Check if a fill value is a gradient.
 */
export function isGradient(fill: FillValue): fill is Gradient {
  return typeof fill === 'object' && fill !== null && 'type' in fill
}

/**
 * Convert a fill value to CSS string.
 */
export function fillToCss(fill: FillValue): string {
  if (typeof fill === 'string') {
    return fill
  }

  if (fill.type === 'linear') {
    const stops = fill.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')
    return `linear-gradient(${fill.angle}deg, ${stops})`
  }

  if (fill.type === 'radial') {
    const stops = fill.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')
    return `radial-gradient(circle at ${fill.centerX * 100}% ${fill.centerY * 100}%, ${stops})`
  }

  return 'transparent'
}

/**
 * Create a default linear gradient.
 */
export function createLinearGradient(color1 = '#4a9eff', color2 = '#2ecc71'): LinearGradient {
  return {
    type: 'linear',
    angle: 90,
    stops: [
      { offset: 0, color: color1 },
      { offset: 1, color: color2 },
    ],
  }
}

/**
 * Create a default radial gradient.
 */
export function createRadialGradient(color1 = '#4a9eff', color2 = '#2ecc71'): RadialGradient {
  return {
    type: 'radial',
    centerX: 0.5,
    centerY: 0.5,
    radius: 0.5,
    stops: [
      { offset: 0, color: color1 },
      { offset: 1, color: color2 },
    ],
  }
}

export interface BaseElement {
  id: string
  type: ElementType
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  visible: boolean
  locked: boolean
  /** How the element's colours mix with what is beneath it. Absent = normal. */
  blendMode?: BlendMode
  /**
   * The id of an element this one moves, turns and scales with (not its
   * opacity). Both must be top-level and not groups; see utils/parent-links.ts.
   */
  parentId?: string
}

/**
 * Shapes that can be drawn in pencil strokes (the Canvas renderer and raster
 * export draw them sketched; DOM and SVG draw them clean).
 */
export interface Sketchable {
  sketch?: SketchStyle
}

export interface RectElement extends BaseElement, Sketchable {
  type: 'rect'
  fill: FillValue
  stroke: string
  strokeWidth: number
  borderRadius: number
}

export interface CircleElement extends BaseElement, Sketchable {
  type: 'circle'
  fill: FillValue
  stroke: string
  strokeWidth: number
}

export interface TextElement extends BaseElement {
  type: 'text'
  text: string
  fontSize: number
  fontFamily: string
  fontWeight: number
  fill: string
  textAlign: 'left' | 'center' | 'right'
}

export interface ImageElement extends BaseElement {
  type: 'image'
  src: string
  objectFit: 'contain' | 'cover' | 'fill'
}

export interface AudioElement extends BaseElement {
  type: 'audio'
  /** Audio source (URL or data URI). */
  src: string
  /** Volume 0..1. */
  volume: number
  /** Muted while previewing. */
  muted: boolean
  /** Loop the clip. */
  loop: boolean
  /** Timeline time (ms) at which the audio begins playing. */
  startTime: number
  /** The music's tempo, beats per minute: with it the timeline shows a beat grid */
  bpm?: number
  /** Where the first beat falls, ms into the audio (default 0) */
  beatOffset?: number
  /** Beats in a bar (default 4) */
  beatsPerBar?: number
}

export interface VideoElement extends BaseElement {
  type: 'video'
  /** Video source (URL or data URI). */
  src: string
  /** How the frame fits the element box. */
  objectFit: 'contain' | 'cover' | 'fill'
  /** Corner radius in px (rounds the video frame, e.g. a device screen). */
  borderRadius: number
  /** Volume 0..1. */
  volume: number
  /** Muted while previewing. */
  muted: boolean
  /** Loop the clip. */
  loop: boolean
  /** Timeline time (ms) at which the video begins playing. */
  startTime: number
}

export interface LineElement extends BaseElement, Sketchable {
  type: 'line'
  x2: number
  y2: number
  stroke: string
  strokeWidth: number
  lineCap: 'butt' | 'round' | 'square'
}

export interface ArrowElement extends BaseElement {
  type: 'arrow'
  x2: number
  y2: number
  stroke: string
  strokeWidth: number
  headSize: number
  startHead: boolean
  endHead: boolean
}

export interface PathElement extends BaseElement, Sketchable {
  type: 'path'
  /** SVG path data (d attribute) */
  d: string
  fill: FillValue
  stroke: string
  strokeWidth: number
  lineCap: 'butt' | 'round' | 'square'
  lineJoin: 'miter' | 'round' | 'bevel'
  /** Whether the path is closed */
  closed: boolean
  /**
   * Present when this path is a parametric polygon/star. `d` is regenerated from
   * the spec + the element's width/height, so it stays a plain path everywhere
   * while still being editable (sides/points/inner ratio) and resizable.
   */
  shape?: PolyStarSpec
}

export interface GroupElement extends BaseElement {
  type: 'group'
  childIds: string[]
}

/**
 * An instance of a reusable {@link SymbolDefinition}. The base transform
 * (x/y/width/height/rotation/opacity) places and sizes the instance; the
 * symbol's contents render scaled from its intrinsic size into that box.
 */
export interface SymbolInstanceElement extends BaseElement {
  type: 'symbol'
  /** References `SymbolDefinition.id` in the project Library. */
  symbolId: string
  /**
   * Ordered symbol ids this instance can swap between over time (the lip-sync
   * primitive). When set, a `swapIndex` track picks which one shows:
   * `swapSet[floor(swapIndex)]`. Empty/undefined → always shows `symbolId`.
   */
  swapSet?: string[]
  /** Reserved for later per-instance property overrides. */
  overrides?: Record<string, unknown>
}

/**
 * A posable character (the v2 character system): drawn by code, so it shows in
 * the DOM preview through a small canvas, and in the Canvas preview and GIF /
 * MP4 export as a canvas target. Its feet stand at the bottom centre of its
 * box and its height is the box's height.
 */
export interface CharacterElement extends BaseElement {
  type: 'character'
  /** `stick`: traditional; `fluid`: tapered limbs; `organic`: filled cartoon anatomy; `bean`: white outlined figure. */
  figure: 'fluid' | 'stick' | 'organic' | 'bean'
  /** The bean figure's options (limbs, torso, widths, colours); its outfit colours come from `shirt`/`trousers` when `outfit` is basic. */
  bean?: BeanOptions
  /** JSON contour profiles and skin material; used by organic figures. */
  body?: OrganicBodyOptions
  leafOutfit?: LeafOutfitOptions
  look: 'clean' | 'pencil' | 'silhouette'
  /** Line colour */
  ink: string
  /** Head fill, shared with organic body/hands; `none` leaves it see-through. */
  skin: string
  /** Basic clothes or organic leaf garments. */
  outfit: 'none' | 'basic' | 'leaves'
  shirt: string
  trousers: string
  top?: 'tshirt' | 'shirt' | 'blouse' | 'dress'
  trouserStyle?: 'plain' | 'jeans' | 'cargo'
  /** Outfit cut and extras (see basicOutfit): sleeves, below the waist, collar, tie colour, an apron or lab coat */
  sleeves?: 'short' | 'long' | 'none'
  bottom?: 'trousers' | 'shorts' | 'skirt'
  collar?: boolean
  tie?: string
  over?: 'apron' | 'labCoat' | 'hoodie' | 'cardigan' | 'overalls' | 'sari'
  /** On the feet: boots, or nothing */
  shoes?: 'none' | 'boots'
  /**
   * Hands: round (default), cartoon gloves, or natural five-fingered hands.
   * Gloves and natural hands take hand shapes (`hand.left.*` fields).
   */
  hands?: 'dot' | 'cartoon' | 'natural' | 'mitten'
  /**
   * The pose when nothing animates it: only the fields that differ from rest
   * (`turn` is the view: 0 front, 1 side, 2 back, 3 other side). Keyframes on
   * these field names animate it.
   */
  pose: Record<string, number>
  /** The named pose and face last picked (for the property panel) */
  poseName?: string
  faceName?: string
  /** Body shape: proportions, head size, shoulder and hip width, limb lengths (default: the bold standard build) */
  build?: CharacterBuild
  /**
   * The beat script it acts (`characterScript`), when it was generated or
   * written from one: kept with the element so the story travels with the
   * JSON. The tracks are what play; the script is the source they came from.
   * Beats may aim at the scene's surfaces (`{ surface, anchor }` places and
   * `then` cues): see `compileCharacterBeats`.
   */
  beats?: Array<{ do: string }>
  /** Hairstyle preset (`HAIR_STYLES`); none when left out */
  hair?: string
  /** Hair colour (default the style's brown) */
  hairColor?: string
  /** Editable preset hair overrides; a new hairstyle selection clears these. */
  hairDetails?: Omit<HairSpec, 'style' | 'color'>
  /** Facial hair preset (`FACIAL_HAIR_STYLES`); none when left out */
  facialHair?: string
  /** Glasses (`round`, `square`, `sunglasses`); none when left out */
  glasses?: string
  /** Hat (`cap`, `beanie`, `hardHat`, `sunHat`, `bowler`); none when left out */
  hat?: string
  /** Draw ears */
  ears?: boolean
  /** Show teeth, a tongue, when the mouth opens */
  teeth?: boolean
  tongue?: boolean
  /** Face drawing style; expressions still use the normal pose fields. */
  faceStyle?: 'simple' | 'anime' | 'oval'
  /** Optional character stroke width in pixels. */
  lineWidth?: number
  faceShape?: 'round' | 'angular'
  faceProjection?: 'cartoon' | 'volume'
  jawWidth?: number
  chinWidth?: number
  jawRoundness?: number
  handSize?: number
  eyeScale?: number
  eyeAspect?: number
  faceNose?: boolean
  irisColor?: string
  eyeLashes?: boolean
  /** Subtle age creases, 0..1. */
  ageLines?: number
  /** The feet's shape (`FOOT_SHAPES`; default round) */
  feet?: string
  /** What each hand holds (`HELD_ITEMS` names); a `held.*` track lets go */
  holding?: { left?: string; right?: string; both?: string }
  /**
   * Acting, when on: the plain key poses, the style, and spoken lines. The
   * character's tracks are generated from these (see character-acting.ts),
   * so keying a pose or adding a gag re-acts the whole performance.
   */
  acting?: CharacterActing
}

/**
 * A character's body shape. Sizes are fractions of the height; anything left
 * out takes the standard build's value.
 */
export interface CharacterBuild {
  /** `bold` (default): head 30% of the height, heavy lines. `thin`: head 24%, fine lines */
  proportions?: 'bold' | 'thin'
  /** Head diameter (bold 0.3, thin 0.24) */
  headSize?: number
  /** Half the shoulder width (default 0.06; fluid figures) */
  shoulderWidth?: number
  /** Half the hip width (default 0.022; fluid figures) */
  hipWidth?: number
  /** Leg length as a share of the standard (default 1) */
  legLength?: number
  /** Arm length as a share of the standard (default 1) */
  armLength?: number
}

/** A place on a map element: a pin with a label. Its id names its tracks (`<id>.show`). */
export interface MapElementPlace {
  id: string
  name: string
  lon: number
  lat: number
}

/**
 * An animated map: a base map with places (pins) and a route through them.
 * The view (`lon`, `lat`, `zoom`), each place's `<id>.show` and the route's
 * `route.draw` and `route.marker` are its animatable properties.
 */
export interface MapElement extends BaseElement {
  type: 'map'
  /** `tiles`: OpenStreetMap street map. `outline`: the offline world map. `pencil`: the outline in pencil */
  base: 'tiles' | 'outline' | 'pencil'
  /** The view when nothing animates it */
  view: { lon: number; lat: number; zoom: number }
  places: MapElementPlace[]
  /** A route through the places, in order */
  route: {
    show: boolean
    shape: 'arc' | 'great-circle' | 'straight'
    color: string
    dashed: boolean
    marker: 'arrow' | 'dot'
  }
  pinColor: string
}

/**
 * A code panel on the stage (`codePanel()`): a listing with line numbers,
 * drawn by code. Its lines are places a Character's beats aim at
 * (`target: { surface: '<its name>', anchor: 'line:3' }`) and change
 * (`then: { edit: 'highlight', anchor: 'line:3' }`); its edits are tracks on
 * the element named `line.N.highlight`, `line.N.strike`, `line.N.wipe`,
 * `line.N.reveal` and so on. Its height follows its lines.
 */
export interface CodeElement extends BaseElement {
  type: 'code'
  code: string
  language: CodeLanguage
  fontSize: number
  lineNumbers: boolean
  /** Lines that start hidden, to be typed in (1-based) */
  hidden?: number[]
}

/**
 * A chart on the stage (`chart()`): a bar, line, pie or donut chart from data.
 * Its bars, points and slices are places a Character's beats aim at and
 * change (`set`, `show`, `highlight`, `pull`), and its edits are tracks on the
 * element named `bar.ID.value`, `slice.ID.pull` and so on. A figure that
 * leaps onto a bar rides it as it grows.
 */
export interface ChartElement extends BaseElement {
  type: 'chart'
  chartKind: ChartKind
  data: ChartDatum[]
  /** Several series (bar and line charts), each datum then with `values` by series id */
  series?: ChartSeries[]
  title?: string
  theme: 'light' | 'dark'
  /** The value at the top of the plot (default: a round number above the largest value) */
  max?: number
  axis?: { x?: string; y?: string }
  decimals?: number
  prefix?: string
  suffix?: string
  /** Show the values (default true) */
  values?: boolean
}

/**
 * A 3D scene in a box on the stage: cameras, lights, meshes and characters
 * as `@algorisys/tinyfly/scene-3d` JSON, drawn through the scene's camera.
 * Its objects animate by tracks on the element named `<objectId>.<property>`
 * (`cube.rotateY`), and `activeCamera` cuts between cameras.
 */
export interface Scene3DElement extends BaseElement {
  type: 'scene3d'
  scene: Scene3D
}

export type SceneElement = RectElement | CircleElement | TextElement | ImageElement | AudioElement | VideoElement | LineElement | ArrowElement | PathElement | GroupElement | SymbolInstanceElement | CharacterElement | MapElement | Scene3DElement | CodeElement | ChartElement

export interface SceneState {
  elements: SceneElement[]
  selectedElementId: string | null
  selectedElementIds: string[]  // For multi-selection
}

const DEFAULT_RECT: Omit<RectElement, 'id' | 'name'> = {
  type: 'rect',
  x: 0,
  y: 0,
  width: 60,
  height: 60,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  fill: '#4a9eff',
  stroke: 'transparent',
  strokeWidth: 0,
  borderRadius: 4,
}

const DEFAULT_CIRCLE: Omit<CircleElement, 'id' | 'name'> = {
  type: 'circle',
  x: 0,
  y: 0,
  width: 60,
  height: 60,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  fill: '#2ecc71',
  stroke: 'transparent',
  strokeWidth: 0,
}

const DEFAULT_TEXT: Omit<TextElement, 'id' | 'name'> = {
  type: 'text',
  x: 0,
  y: 0,
  width: 100,
  height: 30,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  text: 'Text',
  fontSize: 16,
  fontFamily: 'system-ui, sans-serif',
  fontWeight: 400,
  fill: '#ffffff',
  textAlign: 'center',
}

const DEFAULT_LINE: Omit<LineElement, 'id' | 'name'> = {
  type: 'line',
  x: 0,
  y: 0,
  x2: 100,
  y2: 0,
  width: 100,
  height: 2,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  stroke: '#ffffff',
  strokeWidth: 2,
  lineCap: 'round',
}

const DEFAULT_ARROW: Omit<ArrowElement, 'id' | 'name'> = {
  type: 'arrow',
  x: 0,
  y: 0,
  x2: 100,
  y2: 0,
  width: 100,
  height: 10,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  stroke: '#ffffff',
  strokeWidth: 2,
  headSize: 10,
  startHead: false,
  endHead: true,
}

const DEFAULT_PATH: Omit<PathElement, 'id' | 'name'> = {
  type: 'path',
  x: 0,
  y: 0,
  width: 100,
  height: 100,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  // Simple bezier curve as default
  d: 'M 10 80 Q 50 10 90 80',
  fill: 'transparent',
  stroke: '#4a9eff',
  strokeWidth: 2,
  lineCap: 'round',
  lineJoin: 'round',
  closed: false,
}

const DEFAULT_AUDIO: Omit<AudioElement, 'id' | 'name'> = {
  type: 'audio',
  x: 20,
  y: 20,
  width: 40,
  height: 40,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  src: '',
  volume: 1,
  muted: false,
  loop: false,
  startTime: 0,
}

const DEFAULT_VIDEO: Omit<VideoElement, 'id' | 'name'> = {
  type: 'video',
  x: 60,
  y: 40,
  width: 180,
  height: 120,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  src: '',
  objectFit: 'contain',
  borderRadius: 0,
  volume: 1,
  muted: false,
  loop: false,
  startTime: 0,
}

const DEFAULT_CHARACTER: Omit<CharacterElement, 'id' | 'name'> = {
  type: 'character',
  x: 110,
  y: 30,
  width: 112,
  height: 140,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  figure: 'fluid',
  look: 'clean',
  ink: '#1e293b',
  skin: '#f2c49b',
  outfit: 'basic',
  shirt: '#e2493b',
  trousers: '#24476b',
  pose: {},
}

const DEFAULT_MAP: Omit<MapElement, 'id' | 'name'> = {
  type: 'map',
  x: 0,
  y: 0,
  width: 300,
  height: 200,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  base: 'tiles',
  view: { lon: 20, lat: 20, zoom: 0.6 },
  places: [],
  route: { show: true, shape: 'arc', color: '#b91c1c', dashed: false, marker: 'arrow' },
  pinColor: '#dc2626',
}

const DEFAULT_CODE: Omit<CodeElement, 'id' | 'name'> = {
  type: 'code',
  x: 40,
  y: 40,
  width: 380,
  height: 160,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  code: 'function greet(name) {\n  return `Hello, ${name}!`\n}\n\ngreet("tinyfly")',
  language: 'javascript',
  fontSize: 16,
  lineNumbers: true,
}

const DEFAULT_CHART: Omit<ChartElement, 'id' | 'name'> = {
  type: 'chart',
  x: 40,
  y: 40,
  width: 420,
  height: 280,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  chartKind: 'bar',
  title: 'Sales',
  theme: 'light',
  suffix: 'k',
  data: [
    { id: 'q1', label: 'Q1', value: 45 },
    { id: 'q2', label: 'Q2', value: 60 },
    { id: 'q3', label: 'Q3', value: 30 },
    { id: 'q4', label: 'Q4', value: 75 },
  ],
}

/** A new 3D scene: a camera at three-quarters, a key light and ambient light, a floor and a box. */
export function defaultScene3D(): Scene3D {
  return {
    id: 'scene',
    camera: 'camera',
    background: '#1e293b',
    materials: {
      floor: { color: '#334155', shading: 'flat' },
      red: { color: '#ef4444', shading: 'toon', outline: { width: 2, color: '#0f172a' } },
    },
    objects: [
      { id: 'camera', kind: 'camera', projection: 'perspective', fov: 40, near: 0.1, far: 60, position: [3.5, 2.8, 5.5], lookAt: [0, 0.5, 0] },
      { id: 'sun', kind: 'light', light: 'directional', color: '#ffffff', intensity: 0.9, position: [4, 6, 3] },
      { id: 'ambient', kind: 'light', light: 'ambient', color: '#9bb4c7', intensity: 0.4 },
      { id: 'floor', kind: 'mesh', layer: -1, geometry: { type: 'plane', size: [12, 12], segments: 8 }, material: 'floor' },
      { id: 'box', kind: 'mesh', geometry: { type: 'box', size: [1, 1, 1] }, material: 'red', position: [0, 0.5, 0] },
    ],
  }
}

const DEFAULT_SCENE3D: Omit<Scene3DElement, 'id' | 'name' | 'scene'> = {
  type: 'scene3d',
  x: 0,
  y: 0,
  width: 320,
  height: 180,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
}

function generateId(): string {
  return `el-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function generateName(type: ElementType, elements: SceneElement[]): string {
  const count = elements.filter((el) => el.type === type).length + 1
  const names: Record<ElementType, string> = {
    rect: 'Rectangle',
    circle: 'Circle',
    text: 'Text',
    image: 'Image',
    audio: 'Audio',
    video: 'Video',
    line: 'Line',
    arrow: 'Arrow',
    path: 'Path',
    group: 'Group',
    symbol: 'Symbol',
    character: 'Character',
    map: 'Map',
    scene3d: '3D Scene',
    code: 'Code',
    chart: 'Chart',
  }
  return `${names[type]} ${count}`
}

/**
 * Create a scene store for managing preview elements.
 */

/**
 * The elements with every parent link that touches `ids` removed: links to
 * them, and with `andFrom`, their own links too.
 */
function withoutLinksTo(elements: SceneElement[], ids: readonly string[], andFrom = false): SceneElement[] {
  const gone = new Set(ids)
  return elements.map((el) => {
    if (el.parentId === undefined) return el
    if (!gone.has(el.parentId) && !(andFrom && gone.has(el.id))) return el
    const { parentId: _old, ...rest } = el
    return rest as SceneElement
  })
}
export function createSceneStore() {
  const [state, setState] = createStore<SceneState>({
    elements: [],
    selectedElementId: null,
    selectedElementIds: [],
  })

  // Version counter for reactivity
  const [version, setVersion] = createSignal(0)
  const bumpVersion = () => setVersion((v) => v + 1)

  // Undo/redo integration: the editor store injects a hook that snapshots the
  // full editor state before a mutation. Continuous gestures (drag/resize/rotate)
  // wrap their many updates in begin/endInteraction so they form ONE undo step.
  let historyHook: (() => void) | null = null
  let interactionActive = false
  let interactionSnapshotTaken = false
  const setHistoryHook = (fn: (() => void) | null) => {
    historyHook = fn
  }
  /**
   * Snapshot the current state for undo. During a continuous gesture, exactly one
   * snapshot is taken — on the first mutation — so the whole gesture is one undo
   * step (and a gesture with no mutation records nothing).
   */
  const snapshot = () => {
    if (interactionActive) {
      if (!interactionSnapshotTaken) {
        historyHook?.()
        interactionSnapshotTaken = true
      }
      return
    }
    historyHook?.()
  }
  /** Begin a continuous gesture (drag/resize/rotate) or a compound operation. */
  const beginInteraction = () => {
    interactionActive = true
    interactionSnapshotTaken = false
  }
  /** End the current gesture/compound operation. */
  const endInteraction = () => {
    interactionActive = false
    interactionSnapshotTaken = false
  }

  // Clipboard for copy/paste operations
  const [clipboard, setClipboard] = createSignal<SceneElement[]>([])

  /**
   * Add a new element to the scene.
   */
  function addElement(type: ElementType, overrides: Partial<SceneElement> = {}): SceneElement {
    snapshot()
    const id = generateId()
    // Use override name if provided, otherwise generate one
    const name = overrides.name ?? generateName(type, state.elements)

    let element: SceneElement

    switch (type) {
      case 'rect':
        element = { ...DEFAULT_RECT, ...overrides, id, name } as RectElement
        break
      case 'circle':
        element = { ...DEFAULT_CIRCLE, ...overrides, id, name } as CircleElement
        break
      case 'text':
        element = { ...DEFAULT_TEXT, ...overrides, id, name } as TextElement
        break
      case 'image':
        element = {
          type: 'image',
          id,
          name,
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src: '',
          objectFit: 'contain',
          ...overrides,
        } as ImageElement
        break
      case 'line':
        element = { ...DEFAULT_LINE, ...overrides, id, name } as LineElement
        break
      case 'arrow':
        element = { ...DEFAULT_ARROW, ...overrides, id, name } as ArrowElement
        break
      case 'path':
        element = { ...DEFAULT_PATH, ...overrides, id, name } as PathElement
        break
      case 'audio':
        element = { ...DEFAULT_AUDIO, ...overrides, id, name } as AudioElement
        break
      case 'video':
        element = { ...DEFAULT_VIDEO, ...overrides, id, name } as VideoElement
        break
      case 'character':
        element = { ...DEFAULT_CHARACTER, pose: {}, ...overrides, id, name } as CharacterElement
        break
      case 'scene3d':
        element = { ...DEFAULT_SCENE3D, scene: defaultScene3D(), ...overrides, id, name } as Scene3DElement
        break
      case 'map':
        element = {
          ...DEFAULT_MAP,
          view: { ...DEFAULT_MAP.view },
          places: [],
          route: { ...DEFAULT_MAP.route },
          ...overrides,
          id,
          name,
        } as MapElement
        break
      case 'code':
        element = { ...DEFAULT_CODE, ...overrides, id, name } as CodeElement
        break
      case 'chart':
        element = { ...DEFAULT_CHART, data: DEFAULT_CHART.data.map((d) => ({ ...d })), ...overrides, id, name } as ChartElement
        break
      case 'group':
        // Groups are created via groupElements(), not addElement()
        throw new Error('Use groupElements() to create groups')
      case 'symbol':
        // Symbol instances are placed from the Library, not via addElement()
        throw new Error('Use the Library / Convert to Symbol flow to place symbol instances')
    }

    setState('elements', (elements) => [...elements, element])
    setState('selectedElementId', id)
    bumpVersion()

    return element
  }

  /**
   * Add a parametric polygon or star as a closed path. The `d` is generated from
   * the spec + box so it renders/exports like any path, while `shape` keeps it
   * editable and re-generated on resize.
   */
  function addPolyStar(spec: PolyStarSpec, overrides: Partial<PathElement> = {}): SceneElement {
    const width = overrides.width ?? 120
    const height = overrides.height ?? 120
    return addElement('path', {
      x: 80,
      y: 80,
      width,
      height,
      fill: '#4a9eff',
      stroke: '#2b6cb0',
      strokeWidth: 0,
      closed: true,
      ...overrides,
      shape: spec,
      d: polyStarPath(spec, overrides.width ?? width, overrides.height ?? height),
    } as Partial<PathElement>)
  }

  /** Update a polygon/star's spec (sides/points/inner ratio), regenerating `d`. */
  function updateShape(elementId: string, patch: Partial<PolyStarSpec>): void {
    const el = state.elements.find((e) => e.id === elementId) as PathElement | undefined
    if (!el || el.type !== 'path' || !el.shape) return
    const shape = { ...el.shape, ...patch }
    updateElement(elementId, { shape, d: polyStarPath(shape, el.width, el.height) } as Partial<SceneElement>)
  }

  /**
   * Stamp a device mockup: a dark rounded body, a rounded video "screen" (drop
   * your screen-recording in via its `src`), and a camera cutout. The three
   * elements are created at the top level (video renders on the DOM target /
   * export / player) and multi-selected so they can be moved or grouped as one.
   *
   * The `variant` picks the silhouette; sizing is derived from the canvas so the
   * device fits whatever aspect ratio the project uses.
   */
  function addDeviceFrame(opts: {
    variant?: DeviceVariant
    centerX: number
    centerY: number
    canvasWidth: number
    canvasHeight: number
  }): SceneElement[] {
    // One undo step for the whole device (three elements added below).
    beginInteraction()
    const variant = opts.variant ?? 'phone'
    // Silhouette parameters per variant.
    const spec = {
      phone: { aspect: 0.49, cornerFactor: 0.16, notch: 'pill' as const, label: 'Phone' },
      landscape: { aspect: 0.49, cornerFactor: 0.16, notch: 'dot' as const, label: 'Phone' },
      tablet: { aspect: 0.72, cornerFactor: 0.06, notch: 'dot' as const, label: 'Tablet' },
    }[variant]

    // Long side fits the canvas dimension it runs along; then scale to fit both.
    const landscape = variant === 'landscape'
    const longMax = (landscape ? opts.canvasWidth : opts.canvasHeight) * 0.92
    let longSide = Math.min(longMax, 640)
    let shortSide = Math.round(longSide * spec.aspect)
    let w = landscape ? Math.round(longSide) : shortSide
    let h = landscape ? shortSide : Math.round(longSide)
    const fit = Math.min(1, (opts.canvasWidth * 0.92) / w, (opts.canvasHeight * 0.92) / h)
    w = Math.round(w * fit)
    h = Math.round(h * fit)

    const bx = Math.round(opts.centerX - w / 2)
    const by = Math.round(opts.centerY - h / 2)
    const minSide = Math.min(w, h)
    const bezel = Math.max(5, Math.round(minSide * 0.05))
    const bodyRadius = Math.round(minSide * spec.cornerFactor)
    const screenRadius = Math.max(2, bodyRadius - Math.round(bezel * 0.7))

    const body = addElement('rect', {
      name: `${spec.label} Body`,
      x: bx,
      y: by,
      width: w,
      height: h,
      fill: '#0b0b0f',
      stroke: '#2a2a33',
      strokeWidth: 2,
      borderRadius: bodyRadius,
    })

    const sx = bx + bezel
    const sy = by + bezel
    const screen = addElement('video', {
      name: `${spec.label} Screen`,
      x: sx,
      y: sy,
      width: w - bezel * 2,
      height: h - bezel * 2,
      objectFit: 'cover',
      borderRadius: screenRadius,
      muted: true,
      loop: true,
    })

    // Camera: a wide pill notch for a portrait phone, otherwise a small dot.
    let camera: SceneElement
    if (spec.notch === 'pill') {
      const nw = Math.round(w * 0.36)
      const nh = Math.max(10, Math.round(bezel * 1.5))
      camera = addElement('rect', {
        name: 'Notch',
        x: Math.round(opts.centerX - nw / 2),
        y: sy + 3,
        width: nw,
        height: nh,
        fill: '#0b0b0f',
        stroke: 'transparent',
        strokeWidth: 0,
        borderRadius: Math.round(nh / 2),
      })
    } else {
      const d = Math.max(5, Math.round(bezel * 0.8))
      // Landscape front camera sits on the left short edge; else top-centre.
      const cx = landscape ? bx + Math.round(bezel / 2) + d / 2 : opts.centerX
      const cy = landscape ? opts.centerY : by + Math.round(bezel / 2) + d / 2
      camera = addElement('circle', {
        name: 'Camera',
        x: Math.round(cx - d / 2),
        y: Math.round(cy - d / 2),
        width: d,
        height: d,
        fill: '#1c1c22',
        stroke: 'transparent',
        strokeWidth: 0,
      })
    }

    setState('selectedElementId', screen.id)
    setState('selectedElementIds', [body.id, screen.id, camera.id])
    endInteraction()
    bumpVersion()

    return [body, screen, camera]
  }

  /**
   * Remove an element from the scene.
   */
  function removeElement(elementId: string): void {
    snapshot()
    setState('elements', (elements) => withoutLinksTo(elements.filter((el) => el.id !== elementId), [elementId]))

    if (state.selectedElementId === elementId) {
      setState('selectedElementId', null)
    }

    bumpVersion()
  }

  /** Build a symbol-instance element (not yet added to the scene). */
  function makeSymbolInstance(
    symbolId: string,
    box: { x: number; y: number; width: number; height: number },
    name?: string
  ): SymbolInstanceElement {
    return {
      type: 'symbol',
      id: generateId(),
      name: name ?? generateName('symbol', state.elements),
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      symbolId,
    }
  }

  /** Place an instance of a symbol on the stage and select it. */
  function addSymbolInstance(
    symbolId: string,
    box: { x: number; y: number; width: number; height: number },
    name?: string
  ): SymbolInstanceElement {
    snapshot()
    const instance = makeSymbolInstance(symbolId, box, name)
    setState('elements', (els) => [...els, instance])
    setState('selectedElementId', instance.id)
    setState('selectedElementIds', [instance.id])
    bumpVersion()
    return instance
  }

  /**
   * Replace a set of elements with a single symbol instance (the second half of
   * "Convert to Symbol"). One history step.
   */
  function replaceElementsWithSymbol(
    ids: string[],
    symbolId: string,
    box: { x: number; y: number; width: number; height: number },
    name?: string
  ): SymbolInstanceElement {
    snapshot()
    const idSet = new Set(ids)
    const instance = makeSymbolInstance(symbolId, box, name)
    setState('elements', (els) => [...els.filter((el) => !idSet.has(el.id)), instance])
    setState('selectedElementId', instance.id)
    setState('selectedElementIds', [instance.id])
    bumpVersion()
    return instance
  }

  /**
   * Update an element's properties.
   */
  function updateElement(elementId: string, updates: Partial<SceneElement>): void {
    snapshot()
    setState('elements', (elements) =>
      elements.map((el) => {
        if (el.id !== elementId) return el
        const merged = { ...el, ...updates } as SceneElement
        // Keep a parametric polygon/star's `d` in sync with its box + spec.
        if (
          merged.type === 'path' &&
          (merged as PathElement).shape &&
          ('width' in updates || 'height' in updates || 'shape' in updates)
        ) {
          const p = merged as PathElement
          p.d = polyStarPath(p.shape!, p.width, p.height)
        }
        return merged
      })
    )
    bumpVersion()
  }

  /**
   * Select an element (single selection clears multi-selection).
   */
  function selectElement(elementId: string | null): void {
    setState('selectedElementId', elementId)
    setState('selectedElementIds', elementId ? [elementId] : [])
  }

  /**
   * Toggle element in multi-selection (for Ctrl/Cmd+click).
   */
  function toggleElementSelection(elementId: string): void {
    const currentIds = [...state.selectedElementIds]
    const index = currentIds.indexOf(elementId)

    if (index === -1) {
      currentIds.push(elementId)
    } else {
      currentIds.splice(index, 1)
    }

    setState('selectedElementIds', currentIds)
    setState('selectedElementId', currentIds.length > 0 ? currentIds[currentIds.length - 1] : null)
    bumpVersion()
  }

  /**
   * Select multiple elements.
   */
  function selectElements(elementIds: string[]): void {
    setState('selectedElementIds', elementIds)
    setState('selectedElementId', elementIds.length > 0 ? elementIds[elementIds.length - 1] : null)
  }

  /**
   * Clear all selection.
   */
  function clearSelection(): void {
    setState('selectedElementId', null)
    setState('selectedElementIds', [])
  }

  /**
   * Move an element in the layer order.
   */
  function moveElement(elementId: string, direction: 'up' | 'down' | 'top' | 'bottom'): void {
    const elements = [...state.elements]
    const index = elements.findIndex((el) => el.id === elementId)
    if (index === -1) return
    snapshot()

    const element = elements[index]
    elements.splice(index, 1)

    switch (direction) {
      case 'up':
        elements.splice(Math.min(index + 1, elements.length), 0, element)
        break
      case 'down':
        elements.splice(Math.max(index - 1, 0), 0, element)
        break
      case 'top':
        elements.push(element)
        break
      case 'bottom':
        elements.unshift(element)
        break
    }

    setState('elements', elements)
    bumpVersion()
  }

  /**
   * Duplicate an element.
   */
  function duplicateElement(elementId: string): SceneElement | null {
    const element = state.elements.find((el) => el.id === elementId)
    if (!element) return null
    snapshot()

    const newId = generateId()
    const newName = `${element.name} copy`
    const newElement = {
      ...element,
      id: newId,
      name: newName,
      x: element.x + 20,
      y: element.y + 20,
    }

    setState('elements', (elements) => [...elements, newElement])
    setState('selectedElementId', newId)
    bumpVersion()

    return newElement
  }

  /**
   * Clear all elements.
   */
  function clearElements(): void {
    setState('elements', [])
    setState('selectedElementId', null)
    setState('selectedElementIds', [])
    bumpVersion()
  }

  /**
   * Copy selected elements to clipboard.
   */
  function copyElements(elementIds: string[]): void {
    const elementsToCopy = state.elements.filter((el) => elementIds.includes(el.id))
    if (elementsToCopy.length === 0) return

    // Deep clone elements for clipboard
    const cloned = elementsToCopy.map((el) => ({ ...el }))
    setClipboard(cloned)
  }

  /**
   * Cut selected elements (copy to clipboard and remove).
   */
  function cutElements(elementIds: string[]): void {
    beginInteraction() // one undo step for the whole cut
    copyElements(elementIds)
    elementIds.forEach((id) => removeElement(id))
    setState('selectedElementId', null)
    setState('selectedElementIds', [])
    endInteraction()
  }

  /**
   * Paste elements from clipboard.
   */
  function pasteElements(): SceneElement[] {
    const clipboardContent = clipboard()
    if (clipboardContent.length === 0) return []
    snapshot()

    const pastedElements: SceneElement[] = []
    const newIds: string[] = []

    clipboardContent.forEach((el) => {
      const newId = generateId()
      const newName = `${el.name} copy`
      const newElement = {
        ...el,
        id: newId,
        name: newName,
        x: el.x + 20,
        y: el.y + 20,
      }
      pastedElements.push(newElement)
      newIds.push(newId)
    })

    setState('elements', (elements) => [...elements, ...pastedElements])
    setState('selectedElementIds', newIds)
    setState('selectedElementId', newIds.length > 0 ? newIds[0] : null)
    bumpVersion()

    return pastedElements
  }

  /**
   * Check if clipboard has content.
   */
  function hasClipboardContent(): boolean {
    return clipboard().length > 0
  }

  /**
   * Group selected elements into a new group.
   */
  function groupElements(elementIds: string[]): GroupElement | null {
    if (elementIds.length < 2) return null

    // Get elements to group
    const elementsToGroup = state.elements.filter((el) => elementIds.includes(el.id))
    if (elementsToGroup.length < 2) return null
    snapshot()

    // Calculate bounding box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    elementsToGroup.forEach((el) => {
      // A line or arrow spans its two ends.
      const ends = el.type === 'line' || el.type === 'arrow' ? (el as LineElement) : null
      minX = Math.min(minX, ends ? Math.min(ends.x, ends.x2) : el.x)
      minY = Math.min(minY, ends ? Math.min(ends.y, ends.y2) : el.y)
      maxX = Math.max(maxX, ends ? Math.max(ends.x, ends.x2) : el.x + el.width)
      maxY = Math.max(maxY, ends ? Math.max(ends.y, ends.y2) : el.y + el.height)
    })

    // Create group
    const groupId = generateId()
    const groupName = generateName('group', state.elements)
    const group: GroupElement = {
      type: 'group',
      id: groupId,
      name: groupName,
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      childIds: elementIds,
    }

    // Update child positions to be relative to group
    const updatedElements = state.elements.map((el) => {
      // Line and arrow ends move with them.
      if (elementIds.includes(el.id)) return shiftElement(el, -minX, -minY)
      return el
    })

    // Remove grouped elements from top level and add group
    const newElements = updatedElements.filter((el) => !elementIds.includes(el.id))
    newElements.push(group)

    // Store children inside a separate structure (keep them in elements but mark as grouped)
    // Actually, let's keep them in elements but track via childIds
    // Put children back but they'll be rendered via group
    elementIds.forEach((childId) => {
      const child = updatedElements.find((el) => el.id === childId)
      if (child) {
        newElements.push(child)
      }
    })

    // Grouped elements leave any parent link, in either direction.
    setState('elements', withoutLinksTo(newElements, elementIds, true))
    setState('selectedElementId', groupId)
    setState('selectedElementIds', [groupId])
    bumpVersion()

    return group
  }

  /**
   * Ungroup a group element, restoring children to top level.
   */
  function ungroupElement(groupId: string): SceneElement[] | null {
    const group = state.elements.find((el) => el.id === groupId && el.type === 'group') as GroupElement | undefined
    if (!group) return null
    snapshot()

    // Get child elements
    const children = state.elements.filter((el) => group.childIds.includes(el.id))

    // Restore child positions to absolute
    const restoredChildren = children.map((child) => shiftElement(child, group.x, group.y))

    // Remove group and update children
    const newElements = state.elements
      .filter((el) => el.id !== groupId && !group.childIds.includes(el.id))
      .concat(restoredChildren)

    setState('elements', newElements)
    setState('selectedElementIds', group.childIds)
    setState('selectedElementId', group.childIds.length > 0 ? group.childIds[0] : null)
    bumpVersion()

    return restoredChildren
  }

  /**
   * Check if an element is part of a group.
   */
  /**
   * Link `childId` to a parent element (it then moves, turns and scales with
   * it), or unlink it with null. Refuses a link that would not count (see
   * utils/parent-links.ts) and returns false. One undo step.
   */
  function setParent(childId: string, parentId: string | null): boolean {
    const child = state.elements.find((el) => el.id === childId)
    if (!child) return false
    if (parentId !== null && !canLinkParent(state.elements, childId, parentId)) return false
    if ((child.parentId ?? null) === parentId) return true
    snapshot()
    setState('elements', (elements) =>
      elements.map((el) => {
        if (el.id !== childId) return el
        const { parentId: _old, ...rest } = el
        return (parentId === null ? rest : { ...rest, parentId }) as SceneElement
      })
    )
    bumpVersion()
    return true
  }

  function getParentGroup(elementId: string): GroupElement | null {
    for (const el of state.elements) {
      if (el.type === 'group' && (el as GroupElement).childIds.includes(elementId)) {
        return el as GroupElement
      }
    }
    return null
  }

  /**
   * Get all top-level elements (not inside a group).
   */
  function getTopLevelElements(): SceneElement[] {
    const groupedIds = new Set<string>()
    state.elements.forEach((el) => {
      if (el.type === 'group') {
        (el as GroupElement).childIds.forEach((id) => groupedIds.add(id))
      }
    })
    return state.elements.filter((el) => !groupedIds.has(el.id))
  }

  /**
   * Result of splitting a text element into per-letter elements.
   */
  interface SplitTextResult {
    /** Ids of the created letter elements, in reading order. */
    letterIds: string[]
    /** The characters, in the same order as {@link letterIds}. */
    chars: string[]
  }

  /**
   * Split a text element into one text element per glyph.
   *
   * This mirrors Adobe Animate's "break apart" workflow: the source text is
   * replaced by a series of single-character text elements positioned to
   * reproduce the original layout. Each letter is an ordinary scene element, so
   * it can be animated independently (e.g. staggered entrances) with the same
   * public API used for any other element.
   *
   * Whitespace does not produce an element — it only advances the layout. Returns
   * null when the target is not a (non-empty) text element.
   */
  function splitTextElement(elementId: string): SplitTextResult | null {
    const source = state.elements.find((el) => el.id === elementId)
    if (!source || source.type !== 'text') return null

    const text = source as TextElement
    const letters = measureTextLetters(text)
    if (letters.length === 0) return null

    const letterIds: string[] = []
    const chars: string[] = []
    const letterElements: TextElement[] = letters.map((layout, i) => {
      const id = generateId()
      letterIds.push(id)
      chars.push(layout.char)
      return {
        type: 'text',
        id,
        name: `${text.name} · ${i + 1}`,
        x: layout.x,
        y: layout.y,
        width: layout.width,
        height: layout.height,
        rotation: 0,
        opacity: text.opacity,
        visible: true,
        locked: false,
        text: layout.char,
        fontSize: text.fontSize,
        fontFamily: text.fontFamily,
        fontWeight: text.fontWeight,
        fill: text.fill,
        textAlign: 'center',
      }
    })

    // Replace the source text element with its letters, preserving overall order.
    const index = state.elements.findIndex((el) => el.id === elementId)
    const next = [...state.elements]
    next.splice(index, 1, ...letterElements)
    setState('elements', next)
    setState('selectedElementId', letterIds[0] ?? null)
    setState('selectedElementIds', letterIds)
    bumpVersion()

    return { letterIds, chars }
  }

  /**
   * Load elements from serialized data.
   */
  function loadElements(elements: SceneElement[]): void {
    setState('elements', elements)
    setState('selectedElementId', null)
    bumpVersion()
  }

  /**
   * Get elements as serializable data.
   */
  function exportElements(): SceneElement[] {
    return [...state.elements]
  }

  // Getter functions (use version() for reactivity in SolidJS components)
  const elements = () => {
    version() // Track for reactivity
    return state.elements
  }

  const selectedElement = () => {
    version() // Track for reactivity
    return state.elements.find((el) => el.id === state.selectedElementId) ?? null
  }

  const elementCount = () => {
    version() // Track for reactivity
    return state.elements.length
  }

  const selectedElementIds = () => {
    version() // Track for reactivity
    return state.selectedElementIds
  }

  const topLevelElements = () => {
    version() // Track for reactivity
    return getTopLevelElements()
  }

  return {
    // State
    state,

    // Computed
    elements,
    selectedElement,
    elementCount,
    selectedElementIds,
    topLevelElements,

    // Actions
    addElement,
    addPolyStar,
    updateShape,
    addDeviceFrame,
    addSymbolInstance,
    replaceElementsWithSymbol,
    removeElement,
    updateElement,
    selectElement,
    toggleElementSelection,
    selectElements,
    clearSelection,
    moveElement,
    duplicateElement,
    clearElements,
    loadElements,
    exportElements,
    groupElements,
    ungroupElement,
    setHistoryHook,
    beginInteraction,
    endInteraction,
    splitTextElement,
    getParentGroup,
    setParent,
    getTopLevelElements,
    copyElements,
    cutElements,
    pasteElements,
    hasClipboardContent,
  }
}

export type SceneStore = ReturnType<typeof createSceneStore>
