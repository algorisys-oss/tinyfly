import { onMount, onCleanup, createEffect, createRenderEffect, createSignal, createMemo, on, For, Show } from 'solid-js'
import type { Component } from 'solid-js'
import { DOMAdapter } from '../../adapters/dom'
import { CanvasAdapter } from '../../adapters/canvas'
import { SVGAdapter } from '../../adapters/svg'
import { deserializeTimeline, type Timeline, type AnimationState } from '../../engine'
import { setTextContent } from '../../adapters/text-content'
import { expandSymbolInstances, shownSymbolId } from '../utils/expand-symbols'
import { cameraFromState, applyCameraToCtx, cameraSvgTransform } from '../utils/camera'
import { ONION_FRAME_CHOICES, ONION_STEP_CHOICES, onionGhostTimes, onionTint } from '../utils/onion'
import { snapAxis, gridLinesFor } from '../../interaction/snap'
import { ScrollPreview } from './scroll-preview'
import { elementsBounds } from '../utils/element-bounds'
import { buildPenPath, localizePenPath, mirrorHandle, type PenNode } from '../utils/pen-path'
import { DEFAULT_FREEHAND_TOLERANCE, freehandNodes, type Point } from '../utils/freehand'
import type { EditorStore } from '../stores/editor-store'
import type { ProjectStore } from '../stores/project-store'
import { fillToCss, type SceneStore, type SceneElement, type RectElement, type CircleElement, type TextElement, type LineElement, type ArrowElement, type PathElement, type ImageElement, type AudioElement, type VideoElement, type GroupElement, type SymbolInstanceElement, type CharacterElement, type MapElement, type Scene3DElement, type CodeElement, type ChartElement } from '../stores/scene-store'
import { generateElementHtml } from '../utils/element-html'
import { parsePathForEditing, buildPathString, updatePathPoint, getControlLines, type EditablePoint, type EditableCommand } from '../utils/path-editor'
import { sceneElementToCanvasTarget } from '../utils/scene-to-canvas'
import { characterElementPose, paintCharacterCanvas, CHARACTER_OVERFLOW } from '../utils/character-element'
import { paintScene3DCanvas, scene3dValues } from '../utils/scene3d-element'
import { mapElementProps, onMapTile, paintMapCanvas } from '../utils/map-element'
import { codeElementProps, paintCodeCanvas } from '../utils/code-element'
import { chartElementProps, paintChartCanvas } from '../utils/chart-element'
import { MediaSync, syncMediaElement } from '../../player/media-sync'
import { animatedOffset, autoKeyLeadIn, roundKeyValue, scaleKeysFor } from '../utils/auto-key'
import {
  boxPointOnStage,
  handleAxes,
  isIdentityPose,
  keepAnchorOnResize,
  oppositeFraction,
  pivotPoint,
  poseAt,
  poseToStage,
  rescalePose,
  resizeBox,
  resizeCursor,
  rotationHandleOnStage,
  stageDeltaToLocal,
  HANDLE_FRACTIONS,
  type Box,
  type Pose,
  type ResizeHandle,
} from '../utils/selection-pose'
import { TRAVEL_PROPERTIES, centreAt, trailMoves, trailPathData, trailTimes, type TrailPoint } from '../utils/trajectory'
import { cssBlendFor } from '../../adapters/blend-mode'
import { transformRestFromElement } from '../../adapters/transform-rest'
import { IDENTITY, applyAffine, applyAffineToVector, invertAffine, isIdentityAffine, parentDelta, resolveParenting, type Affine, type ParentingRest } from '../../adapters/parenting'
import { parentNamesByName } from '../utils/parent-links'
import { STROKE_HIT_TYPES, hitPointerEvents, hitStrokeWidth } from '../utils/stroke-hit'
import { transformBoxOf } from '../utils/svg-frame'
import { flattenGroups, flatParentingRests } from '../utils/flatten-groups'
import { pivotOnStage } from '../utils/pivot'
import { FIT_VIEW, ZOOM_STEP, zoomAt, zoomForWheel, zoomLabel, type ViewState } from '../utils/view-zoom'
import './preview-panel.css'

type RendererType = 'dom' | 'canvas' | 'svg'

interface PreviewPanelProps {
  store: EditorStore
  sceneStore: SceneStore
  projectStore: ProjectStore
  /** Double-clicking a symbol instance enters edit-in-place for its symbol. */
  onEditSymbol?: (symbolId: string) => void
}

interface DragState {
  elementId: string
  startMouseX: number
  startMouseY: number
  startElementX: number
  startElementY: number
  startX2?: number
  startY2?: number
  // Axis-aligned bounds at drag start, for edge/grid snapping.
  startBoundsX: number
  startBoundsY: number
  startBoundsW: number
  startBoundsH: number
  /** Auto-key drag: the element's animated x/y offset at the playhead when the drag began. */
  autoKey?: { target: string; x: number; y: number; recorded: boolean }
  /** Stage → the element's own space (undoes its parent's change); identity without a parent. */
  toOwn: Affine
}

/** An auto-key gesture: the target, whether it took its undo snapshot, and rest values for new tracks. */
interface AutoKeyGesture {
  target: string
  recorded: boolean
  /** Values a new track starts from at time 0, where they are not the defaults (a base rotation). */
  rest?: Record<string, number>
}

interface ResizeState {
  elementId: string
  handle: ResizeHandle
  startMouseX: number
  startMouseY: number
  startX: number
  startY: number
  startWidth: number
  startHeight: number
  // For line/arrow endpoints
  startX2?: number
  startY2?: number
  /** The element's box and own pose (before its parent's change) when the resize began. */
  box: Box
  pose: Pose
  /** Stage → the element's own space (undoes its parent's change); identity without a parent. */
  toOwn: Affine
  /**
   * Auto-key resize: keys scales (and the x/y offset that keeps the opposite
   * handle in place) at the playhead. Holds the animated values when it began.
   */
  autoKey?: AutoKeyGesture & {
    hasUniformScale: boolean
    start: { x: number; y: number; scale: number; scaleX: number; scaleY: number }
    /** Offsets written once in this gesture keep being written, so they never go stale. */
    movesOffset: boolean
  }
}

interface RotateState {
  elementId: string
  centerX: number
  centerY: number
  startAngle: number
  startRotation: number
  /** Auto-key rotate: the drawn rotation at the playhead when the drag began. */
  autoKey?: AutoKeyGesture & { rotate: number }
  /** Stage → the element's own space; the centre and angles are measured there. */
  toOwn: Affine
}

interface PathPointDragState {
  elementId: string
  pointId: string
  startMouseX: number
  startMouseY: number
  startPointX: number
  startPointY: number
  commands: EditableCommand[]
  points: EditablePoint[]
  /** The own pose when the drag began: stage drags are turned back into the path's own units. */
  pose: Pose
  /** Stage → the element's own space (undoes its parent's change). */
  toOwn: Affine
}

export const PreviewPanel: Component<PreviewPanelProps> = (props) => {
  let containerRef: HTMLDivElement | undefined
  let canvasRef: HTMLDivElement | undefined
  let canvas2dRef: HTMLCanvasElement | undefined
  let svgRef: SVGSVGElement | undefined
  let adapter: DOMAdapter | undefined
  let canvasAdapter: CanvasAdapter | undefined
  let svgAdapter: SVGAdapter | undefined
  let animationFrameId: number | undefined
  let lastTime: number | undefined

  // Media (audio/video) elements: DOM refs and their MediaSync bindings.
  const mediaEls = new Map<string, HTMLMediaElement>()
  const mediaSyncs = new Map<string, MediaSync>()

  const registerMedia = (id: string, el: HTMLMediaElement) => {
    mediaEls.set(id, el)
    if (!mediaSyncs.has(id)) mediaSyncs.set(id, new MediaSync(el))
  }

  // Keep every audio/video element aligned with the timeline. Media starts at
  // its `startTime`; before that it stays silent at 0.
  const syncMedia = (timeMs: number, isPlaying: boolean) => {
    for (const element of props.sceneStore.elements()) {
      if (element.type !== 'audio' && element.type !== 'video') continue
      const media = element as AudioElement | VideoElement
      const el = mediaEls.get(media.id)
      if (!el) continue

      el.volume = Math.max(0, Math.min(1, media.volume))
      el.muted = media.muted
      el.loop = media.loop

      const sync = mediaSyncs.get(media.id)
      if (!sync) continue

      syncMediaElement(sync, el, timeMs, isPlaying, media.startTime)
    }
  }

  const pauseAllMedia = () => {
    for (const el of mediaEls.values()) {
      if (!el.paused) el.pause()
    }
  }

  // Renderer type
  const [rendererType, setRendererType] = createSignal<RendererType>('dom')

  // Tracks whether the last copy was keyframes or elements, so Ctrl+V pastes
  // the right thing.
  const [lastCopyKind, setLastCopyKind] = createSignal<'element' | 'keyframe'>('element')

  // The artboard matches the project canvas so any aspect ratio (e.g. a vertical
  // 9:16 promo) previews at its true proportions. The stage is fitted into the
  // available preview area; pointer handlers divide client-space deltas by the
  // resulting scale so dragging stays exact.
  const artboardW = () => props.projectStore.currentProject().canvas.width
  const artboardH = () => props.projectStore.currentProject().canvas.height
  /** Artboard background comes from the project, so preview matches export. */
  const artboardBg = () => props.projectStore.currentProject().canvas.background
  // Fit-to-window scale times the user's view zoom (editor-only, see view-zoom.ts).
  // Every pointer handler divides by previewScale(), so zoom keeps drags exact.
  const [fitScale, setFitScale] = createSignal(1)
  const [view, setView] = createSignal<ViewState>(FIT_VIEW)
  const previewScale = () => fitScale() * view().zoom

  // On-stage camera panning: when active, dragging the stage pans the camera
  // (writing x/y keyframes at the playhead) instead of selecting elements. Zoom
  // and rotate stay in the Property Panel's Camera inspector.
  const [cameraPanMode, setCameraPanMode] = createSignal(false)
  let cameraPanStart: { mx: number; my: number; x: number; y: number } | null = null

  // Onion skinning: faint ghost frames before/after the playhead in the Canvas
  // renderer. Editor-only visualization — not part of the animation JSON.
  const [onionSkin, setOnionSkin] = createSignal(false)
  const [onionFrames, setOnionFrames] = createSignal(3)
  const [onionStep, setOnionStep] = createSignal(120)
  const [onionTinted, setOnionTinted] = createSignal(false)
  // Scratch surface for tinting a ghost before it is composited (reused).
  let onionScratch: HTMLCanvasElement | undefined

  // Auto-key: with it on, moving or rotating an element on the stage keys its
  // x / y / rotate tracks at the playhead instead of changing its base pose
  // (see utils/auto-key.ts). Editor-only setting.
  const [autoKey, setAutoKey] = createSignal(false)

  // Motion trail: the selected element's travel over the whole timeline, with a
  // dot per keyframe. Drawn while paused; editor-only.
  const [showTrail, setShowTrail] = createSignal(true)
  const selectedPivot = createMemo(() => {
    props.store.timelineVersion()
    props.store.currentTime()
    const id = props.sceneStore.state.selectedElementId
    const element = id ? props.sceneStore.elements().find((el) => el.id === id) : undefined
    if (!element || props.store.isPlaying()) return null
    const values = valuesAtPlayhead()?.get(element.name)
    const ox = values?.get('originX')
    const oy = values?.get('originY')
    if (typeof ox !== 'number' && typeof oy !== 'number') return null
    const pivot = { x: typeof ox === 'number' ? ox : 50, y: typeof oy === 'number' ? oy : 50 }
    if (pivot.x === 50 && pivot.y === 50) return null
    const offset = { x: animatedOffset(valuesAtPlayhead(), element.name, 'x'), y: animatedOffset(valuesAtPlayhead(), element.name, 'y') }
    // The unrotated box: rotation happens about the pivot, so it does not move it.
    return pivotOnStage({ x: element.x, y: element.y, width: element.width, height: element.height }, pivot, offset)
  })
  const motionTrail = createMemo((): { d: string; keys: TrailPoint[] } | null => {
    props.store.timelineVersion()
    props.sceneStore.elements()
    const timeline = props.store.state.timeline
    const id = props.sceneStore.state.selectedElementId
    if (!showTrail() || !timeline || !id || props.store.isPlaying()) return null
    const element = props.sceneStore.elements().find((el) => el.id === id)
    if (!element) return null
    const travel = timeline.tracks.filter((t) => t.target === element.name && TRAVEL_PROPERTIES.has(t.property))
    if (travel.length === 0) return null
    const b = elementsBounds([element])
    const base = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    const at = (t: number) => centreAt(timeline.getStateAtTime(t)?.values, element.name, base)
    const points = trailTimes(timeline.duration).map(at)
    if (!trailMoves(points)) return null
    const keyTimes = new Set<number>()
    for (const track of travel) if ('keyframes' in track) for (const k of track.keyframes) keyTimes.add(k.time)
    return { d: trailPathData(points), keys: [...keyTimes].sort((a, b) => a - b).map(at) }
  })
  /** Animated values on the stage at the playhead. */
  const valuesAtPlayhead = () => props.store.state.timeline?.getStateAtTime(props.store.currentTime())?.values
  /** Auto-key applies to elements the timeline can target (not group children). */
  const canAutoKey = (element: SceneElement) => autoKey() && !!props.store.state.timeline && !isGroupChild(element.id)
  /**
   * The box an element turns and scales about, as the stage draws it: its own
   * box, or for a line or arrow the padded box around its two ends.
   */
  const transformBox = transformBoxOf
  /**
   * Boxes, base rotations and parent links of the top-level elements, by
   * name, as the adapters are given them (see adapters/parenting.ts).
   */
  const parentingRests = createMemo(() => {
    const elements = props.sceneStore.elements()
    const parents = parentNamesByName(elements)
    const rests = new Map<string, ParentingRest>()
    if (parents.size === 0) return rests
    for (const el of elements) rests.set(el.name, { box: transformBox(el), rotate: el.rotation || undefined, parent: parents.get(el.name) })
    return rests
  })
  /** The element's own pose at the playhead, before any parent's change: what gestures edit. */
  const ownPoseOf = (element: SceneElement): Pose => {
    props.store.timelineVersion()
    return poseAt(valuesAtPlayhead(), element.name, element.rotation)
  }
  /** Where an element is drawn at the playhead (offset, turn, scale, pivot); see utils/selection-pose.ts. */
  const poseOf = (element: SceneElement): Pose => {
    props.store.timelineVersion()
    const values = valuesAtPlayhead()
    const rests = parentingRests()
    const drawn = values && rests.size > 0 ? resolveParenting(values, rests) : values
    return poseAt(drawn, element.name, element.rotation)
  }
  /** Stage → the element's own space: its parent's change at the playhead, undone. */
  const toOwnSpaceOf = (element: SceneElement): Affine => {
    const rests = parentingRests()
    if (rests.size === 0) return IDENTITY
    return invertAffine(parentDelta(valuesAtPlayhead() ?? new Map(), rests, element.name))
  }
  /** Write auto-key values; the first write of a gesture takes the undo snapshot. */
  const writeAutoKeys = (state: AutoKeyGesture, values: Record<string, number>) => {
    const rounded = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, roundKeyValue(v, k)]))
    const leadIn = (property: string, time: number) => autoKeyLeadIn(property, time, state.rest?.[property])
    props.store.keyValuesAtPlayhead(state.target, rounded, leadIn, !state.recorded)
    state.recorded = true
    applyStateToRenderer()
  }

  // Grid + snapping (editor-only). Snap-to-grid, snap-to-element-edges and
  // snap-to-artboard-center during element drag, with live alignment guides.
  const GRID_SIZE = 20
  const SNAP_PX = 6
  const [showGrid, setShowGrid] = createSignal(false)
  const [snapEnabled, setSnapEnabled] = createSignal(true)
  const [guideX, setGuideX] = createSignal<number | null>(null)
  const [guideY, setGuideY] = createSignal<number | null>(null)

  // Rulers + persistent user guides. Guides are editor-only lines dragged out of
  // the rulers; elements snap to them. Positions are in artboard units.
  const [showRulers, setShowRulers] = createSignal(false)
  const [guidesX, setGuidesX] = createSignal<number[]>([])
  const [guidesY, setGuidesY] = createSignal<number[]>([])
  const [draggingGuide, setDraggingGuide] = createSignal<{ axis: 'x' | 'y'; index: number } | null>(null)

  // Map client (screen) coords to artboard coords via the canvas rect, so it's
  // correct at any preview scale / scroll position.
  const clientToStage = (cx: number, cy: number) => {
    const r = canvasRef?.getBoundingClientRect()
    const sc = previewScale()
    if (!r) return { x: 0, y: 0 }
    return { x: (cx - r.left) / sc, y: (cy - r.top) / sc }
  }

  // Pen tool: click to place anchors, click-drag for smooth bezier handles, click
  // the first point (or Enter/double-click) to finish. Nodes are in stage coords.
  const [penMode, setPenMode] = createSignal(false)
  const [penNodes, setPenNodes] = createSignal<PenNode[]>([])
  const [penCursor, setPenCursor] = createSignal<{ x: number; y: number } | null>(null)
  type PenDrag =
    | { kind: 'new'; index: number; ax: number; ay: number }
    | { kind: 'handle'; index: number; which: 'hIn' | 'hOut' }
    | { kind: 'anchor'; index: number; offx: number; offy: number }
  let penDrag: PenDrag | null = null
  const PEN_CLOSE_DIST = 12 // screen px to the first anchor that closes the path

  // True when the cursor is hovering the first anchor (so a click will close).
  const penNearFirst = createMemo(() => {
    const nodes = penNodes()
    const c = penCursor()
    if (nodes.length < 2 || !c) return false
    return Math.hypot(c.x - nodes[0].x, c.y - nodes[0].y) <= PEN_CLOSE_DIST / previewScale()
  })

  const finishPen = (closed: boolean) => {
    const nodes = penNodes()
    if (nodes.length >= 2) {
      const { x, y, width, height, d } = localizePenPath(nodes, closed)
      props.sceneStore.addElement('path', {
        x,
        y,
        width,
        height,
        d,
        closed,
        fill: closed ? '#4a9eff' : 'transparent',
        stroke: '#4a9eff',
        strokeWidth: 2,
        lineCap: 'round',
        lineJoin: 'round',
      } as Partial<import('../stores/scene-store').PathElement>)
    }
    setPenNodes([])
    setPenCursor(null)
    setPenMode(false)
    penDrag = null
    setGuideX(null)
    setGuideY(null)
  }

  // Freehand brush: drag to draw a stroke; on release it is simplified and
  // smoothed (utils/freehand.ts) into an ordinary path. Stays on for more
  // strokes; Esc (or the button) turns it off. Points are in stage coords.
  const [brushMode, setBrushMode] = createSignal(false)
  const [brushPoints, setBrushPoints] = createSignal<Point[]>([])
  let brushing = false

  const handleBrushMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    brushing = true
    setBrushPoints([clientToStage(e.clientX, e.clientY)])
  }
  const handleBrushMouseMove = (e: MouseEvent) => {
    if (!brushing) return
    const p = clientToStage(e.clientX, e.clientY)
    const last = brushPoints()[brushPoints().length - 1]
    // About a screen pixel apart is enough detail; the stroke is simplified anyway.
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 1 / previewScale()) setBrushPoints((ps) => [...ps, p])
  }
  const finishBrushStroke = () => {
    if (!brushing) return
    brushing = false
    // The tolerance is in screen px, so a stroke drawn zoomed in keeps its detail.
    const nodes = freehandNodes(brushPoints(), DEFAULT_FREEHAND_TOLERANCE / previewScale())
    setBrushPoints([])
    if (nodes.length < 2) return
    const { x, y, width, height, d } = localizePenPath(nodes, false)
    props.sceneStore.addElement('path', {
      x,
      y,
      width,
      height,
      d,
      closed: false,
      fill: 'transparent',
      stroke: '#4a9eff',
      strokeWidth: 3,
      lineCap: 'round',
      lineJoin: 'round',
    } as Partial<import('../stores/scene-store').PathElement>)
  }
  const stopBrush = () => {
    brushing = false
    setBrushPoints([])
    setBrushMode(false)
  }

  const cancelPen = () => {
    setPenNodes([])
    setPenCursor(null)
    penDrag = null
    setGuideX(null)
    setGuideY(null)
  }

  // Hit-test the existing pen nodes: a handle endpoint, or an anchor, within
  // HIT px of the cursor. Handles win over anchors so you can grab a handle that
  // sits on top of its anchor.
  const penHitThreshold = () => 8 / previewScale()
  const hitPenHandle = (p: { x: number; y: number }) => {
    const t = penHitThreshold()
    const nodes = penNodes()
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      if (n.hOut && Math.hypot(p.x - n.hOut.x, p.y - n.hOut.y) <= t) return { index: i, which: 'hOut' as const }
      if (n.hIn && Math.hypot(p.x - n.hIn.x, p.y - n.hIn.y) <= t) return { index: i, which: 'hIn' as const }
    }
    return null
  }
  const hitPenAnchor = (p: { x: number; y: number }) => {
    const t = penHitThreshold()
    const nodes = penNodes()
    for (let i = 0; i < nodes.length; i++) {
      if (Math.hypot(p.x - nodes[i].x, p.y - nodes[i].y) <= t) return i
    }
    return -1
  }

  // Snap a pen point to the grid / guides / element edges / artboard, publishing
  // the alignment guides that caught (same targets as element snapping).
  const snapPenPoint = (raw: { x: number; y: number }) => {
    if (!snapEnabled()) {
      setGuideX(null)
      setGuideY(null)
      return raw
    }
    const threshold = SNAP_PX / previewScale()
    const { xs, ys } = collectStaticSnapLines('')
    const gx = showGrid() ? gridLinesFor([raw.x], GRID_SIZE) : []
    const gy = showGrid() ? gridLinesFor([raw.y], GRID_SIZE) : []
    const sx = snapAxis([raw.x], [...xs, ...gx], threshold)
    const sy = snapAxis([raw.y], [...ys, ...gy], threshold)
    setGuideX(sx.line)
    setGuideY(sy.line)
    return { x: raw.x + sx.delta, y: raw.y + sy.delta }
  }

  const handlePenMouseDown = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const raw = clientToStage(e.clientX, e.clientY)
    const nodes = penNodes()

    // 1. Grab an existing handle endpoint to reshape a curve.
    const handle = hitPenHandle(raw)
    if (handle) {
      penDrag = { kind: 'handle', index: handle.index, which: handle.which }
      return
    }
    // 2. Click near the first anchor closes the path.
    if (nodes.length >= 2) {
      const first = nodes[0]
      if (Math.hypot(raw.x - first.x, raw.y - first.y) <= PEN_CLOSE_DIST / previewScale()) {
        finishPen(true)
        return
      }
    }
    // 3. Grab an existing anchor to move it (with its handles).
    const anchor = hitPenAnchor(raw)
    if (anchor >= 0) {
      penDrag = { kind: 'anchor', index: anchor, offx: raw.x - nodes[anchor].x, offy: raw.y - nodes[anchor].y }
      return
    }
    // 4. Otherwise place a new point (snapped); dragging pulls out its handles.
    const p = snapPenPoint(raw)
    const index = nodes.length
    setPenNodes([...nodes, { x: p.x, y: p.y }])
    penDrag = { kind: 'new', index, ax: p.x, ay: p.y }
  }

  const handlePenMouseMove = (e: MouseEvent) => {
    const p = clientToStage(e.clientX, e.clientY)
    setPenCursor(p)
    const drag = penDrag
    if (!drag) {
      setGuideX(null)
      setGuideY(null)
      return
    }
    // Alt breaks handle symmetry (a corner/cusp) while dragging handles.
    const cusp = e.altKey
    if (drag.kind === 'new') {
      // Handles aren't snapped, so the curve stays free.
      const hOut = { x: p.x, y: p.y }
      setPenNodes((ns) =>
        ns.map((n, i) =>
          i === drag.index ? { x: n.x, y: n.y, hOut, ...(cusp ? {} : { hIn: mirrorHandle(drag.ax, drag.ay, hOut) }) } : n
        )
      )
    } else if (drag.kind === 'handle') {
      setPenNodes((ns) =>
        ns.map((n, i) => {
          if (i !== drag.index) return n
          const moved = { x: p.x, y: p.y }
          if (cusp) {
            return drag.which === 'hOut' ? { ...n, hOut: moved } : { ...n, hIn: moved }
          }
          const other = mirrorHandle(n.x, n.y, moved)
          return drag.which === 'hOut' ? { ...n, hOut: moved, hIn: other } : { ...n, hIn: moved, hOut: other }
        })
      )
    } else {
      // Move the anchor (snapped) and shift its handles by the same delta.
      const snapped = snapPenPoint({ x: p.x - drag.offx, y: p.y - drag.offy })
      setPenNodes((ns) =>
        ns.map((n, i) => {
          if (i !== drag.index) return n
          const dx = snapped.x - n.x
          const dy = snapped.y - n.y
          return {
            x: snapped.x,
            y: snapped.y,
            ...(n.hIn && { hIn: { x: n.hIn.x + dx, y: n.hIn.y + dy } }),
            ...(n.hOut && { hOut: { x: n.hOut.x + dx, y: n.hOut.y + dy } }),
          }
        })
      )
    }
  }

  const handlePenMouseUp = () => {
    penDrag = null
    setGuideX(null)
    setGuideY(null)
  }

  const moveGuide = (e: MouseEvent) => {
    const d = draggingGuide()
    if (!d) return
    const p = clientToStage(e.clientX, e.clientY)
    if (d.axis === 'x') setGuidesX((g) => g.map((v, i) => (i === d.index ? Math.round(p.x) : v)))
    else setGuidesY((g) => g.map((v, i) => (i === d.index ? Math.round(p.y) : v)))
  }

  const endGuide = (e: MouseEvent) => {
    document.removeEventListener('mousemove', moveGuide)
    document.removeEventListener('mouseup', endGuide)
    const d = draggingGuide()
    if (d) {
      // Drop off the stage to delete the guide.
      const p = clientToStage(e.clientX, e.clientY)
      const off = d.axis === 'x' ? p.x < 0 || p.x > artboardW() : p.y < 0 || p.y > artboardH()
      if (off) {
        if (d.axis === 'x') setGuidesX((g) => g.filter((_, i) => i !== d.index))
        else setGuidesY((g) => g.filter((_, i) => i !== d.index))
      }
    }
    setDraggingGuide(null)
  }

  const startGuideDrag = (axis: 'x' | 'y', index: number, e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDraggingGuide({ axis, index })
    document.addEventListener('mousemove', moveGuide)
    document.addEventListener('mouseup', endGuide)
  }

  // Drag out of a ruler: create a guide at the press point and start moving it.
  const createGuideFromRuler = (axis: 'x' | 'y', e: MouseEvent) => {
    const p = clientToStage(e.clientX, e.clientY)
    if (axis === 'x') {
      const index = guidesX().length
      setGuidesX((g) => [...g, Math.round(p.x)])
      startGuideDrag('x', index, e)
    } else {
      const index = guidesY().length
      setGuidesY((g) => [...g, Math.round(p.y)])
      startGuideDrag('y', index, e)
    }
  }

  const handleCameraPanStart = (e: MouseEvent) => {
    if (!props.store.hasCamera()) return
    e.preventDefault()
    e.stopPropagation()
    cameraPanStart = {
      mx: e.clientX,
      my: e.clientY,
      x: props.store.getCameraValue('x'),
      y: props.store.getCameraValue('y'),
    }
    document.addEventListener('mousemove', handleCameraPanMove)
    document.addEventListener('mouseup', handleCameraPanEnd)
  }

  const handleCameraPanMove = (e: MouseEvent) => {
    if (!cameraPanStart) return
    // Screen delta → stage units (the camera's pan is added in stage space after
    // scale/rotate, so a screen drag translates the framing 1:1 at any zoom).
    const s = previewScale()
    props.store.setCameraValue('x', cameraPanStart.x + (e.clientX - cameraPanStart.mx) / s)
    props.store.setCameraValue('y', cameraPanStart.y + (e.clientY - cameraPanStart.my) / s)
  }

  const handleCameraPanEnd = () => {
    cameraPanStart = null
    document.removeEventListener('mousemove', handleCameraPanMove)
    document.removeEventListener('mouseup', handleCameraPanEnd)
  }

  /** SVG camera transform at the current playhead (undefined = no camera). */
  const svgCameraTransform = () => {
    const cam = cameraFromState(props.store.state.timeline?.getStateAtTime(props.store.currentTime()))
    return cam ? cameraSvgTransform(cam, artboardW() / 2, artboardH() / 2) : undefined
  }
  // Maximize expands the preview to fill the window so the stage can scale up.
  const [maximized, setMaximized] = createSignal(false)

  // Scroll-scrub preview. While it is on the timeline is driven by scroll
  // position alone, so ordinary playback is paused on entry.
  const [scrollPreview, setScrollPreview] = createSignal(false)

  const toggleScrollPreview = () => {
    const next = !scrollPreview()
    setScrollPreview(next)
    if (next) props.store.pause()
  }
  const recomputeScale = () => {
    if (!containerRef) return
    const availW = containerRef.clientWidth - 40 // container has 20px padding
    const availH = containerRef.clientHeight - 40
    if (availW <= 0 || availH <= 0) return
    const s = Math.min(availW / artboardW(), availH / artboardH())
    // Allow scaling down (tall canvases) as well as up, within sane bounds.
    setFitScale(Math.max(0.1, Math.min(8, s)))
  }
  // Refit whenever the canvas dimensions change (e.g. loading a sample that
  // declares its own aspect ratio).
  createEffect(() => {
    artboardW()
    artboardH()
    recomputeScale()
  })
  // ── View zoom & pan (editor-only) ────────────────────────────────────────
  // Ctrl/⌘ + wheel (or trackpad pinch) zooms at the cursor; the wheel alone
  // pans once zoomed in. Middle-drag or Space+drag pans. Ctrl/⌘ +/−/0 zoom
  // in, out and back to fit.
  const [isViewPanning, setIsViewPanning] = createSignal(false)
  const [spaceHeld, setSpaceHeld] = createSignal(false)
  let viewPanStart: { mx: number; my: number; panX: number; panY: number } | null = null

  /** Offset of a client point from the stage's scale origin (container centre). */
  const offsetFromStageOrigin = (cx: number, cy: number) => {
    const r = containerRef?.getBoundingClientRect()
    if (!r) return { x: 0, y: 0 }
    return { x: cx - (r.left + r.width / 2), y: cy - (r.top + r.height / 2) }
  }
  const zoomViewAt = (nextZoom: number, cx?: number, cy?: number) => {
    const o = cx === undefined || cy === undefined ? { x: 0, y: 0 } : offsetFromStageOrigin(cx, cy)
    setView((v) => zoomAt(v, nextZoom, o.x, o.y))
  }
  const fitView = () => setView(FIT_VIEW)
  const isViewFitted = () => view().zoom === 1 && view().panX === 0 && view().panY === 0

  const handleViewWheel = (e: WheelEvent) => {
    if (scrollPreview()) return
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      zoomViewAt(zoomForWheel(view().zoom, e.deltaY), e.clientX, e.clientY)
      return
    }
    // Leave the page's own scrolling alone until the user has zoomed or panned.
    if (isViewFitted()) return
    e.preventDefault()
    const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX
    const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY
    setView((v) => ({ ...v, panX: v.panX - dx, panY: v.panY - dy }))
  }

  // Runs in the capture phase so a middle-drag or Space+drag over an element
  // pans the view instead of moving the element.
  const handleViewPanStart = (e: MouseEvent) => {
    const wantsPan = e.button === 1 || (e.button === 0 && spaceHeld())
    if (!wantsPan) return
    e.preventDefault()
    e.stopPropagation()
    const v = view()
    viewPanStart = { mx: e.clientX, my: e.clientY, panX: v.panX, panY: v.panY }
    setIsViewPanning(true)
    document.addEventListener('mousemove', handleViewPanMove)
    document.addEventListener('mouseup', handleViewPanEnd)
  }
  const handleViewPanMove = (e: MouseEvent) => {
    if (!viewPanStart) return
    const start = viewPanStart
    setView((v) => ({ ...v, panX: start.panX + e.clientX - start.mx, panY: start.panY + e.clientY - start.my }))
  }
  const handleViewPanEnd = () => {
    viewPanStart = null
    setIsViewPanning(false)
    document.removeEventListener('mousemove', handleViewPanMove)
    document.removeEventListener('mouseup', handleViewPanEnd)
  }
  const isTypingTarget = (t: EventTarget | null) =>
    t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement ||
    !!(t as HTMLElement | null)?.isContentEditable
  const handleViewKeyDown = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return
    if (e.code === 'Space' && !e.repeat && !e.ctrlKey && !e.metaKey) {
      // Only claim Space while the pointer is over the stage area.
      if (containerRef?.matches(':hover')) {
        e.preventDefault()
        setSpaceHeld(true)
      }
      return
    }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    if (e.key === '=' || e.key === '+') {
      e.preventDefault()
      zoomViewAt(view().zoom * ZOOM_STEP)
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      zoomViewAt(view().zoom / ZOOM_STEP)
    } else if (e.key === '0') {
      e.preventDefault()
      fitView()
    } else if (e.key === '1') {
      // 100%: one artboard pixel per screen pixel.
      e.preventDefault()
      zoomViewAt(1 / fitScale())
    }
  }
  const handleViewKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') setSpaceHeld(false)
  }
  onMount(() => {
    document.addEventListener('keydown', handleViewKeyDown)
    document.addEventListener('keyup', handleViewKeyUp)
    containerRef?.addEventListener('mousedown', handleViewPanStart, { capture: true })
  })
  onCleanup(() => {
    document.removeEventListener('keydown', handleViewKeyDown)
    document.removeEventListener('keyup', handleViewKeyUp)
    containerRef?.removeEventListener('mousedown', handleViewPanStart, { capture: true })
    document.removeEventListener('mousemove', handleViewPanMove)
    document.removeEventListener('mouseup', handleViewPanEnd)
  })

  const toggleMaximized = () => {
    setMaximized((m) => !m)
    // The container resizes; recompute after the layout/class settles.
    setTimeout(recomputeScale, 0)
    setTimeout(recomputeScale, 60)
  }

  // Drag state
  const [dragState, setDragState] = createSignal<DragState | null>(null)
  const [isDragging, setIsDragging] = createSignal(false)

  // Resize state
  const [resizeState, setResizeState] = createSignal<ResizeState | null>(null)
  const [isResizing, setIsResizing] = createSignal(false)

  // Rotate state
  const [rotateState, setRotateState] = createSignal<RotateState | null>(null)
  const [isRotating, setIsRotating] = createSignal(false)

  // Path point editing state
  const [pathPointDragState, setPathPointDragState] = createSignal<PathPointDragState | null>(null)
  const [isDraggingPathPoint, setIsDraggingPathPoint] = createSignal(false)

  // Parse selected path element for editing
  const selectedPathData = createMemo(() => {
    const element = props.sceneStore.selectedElement()
    if (!element || element.type !== 'path') return null
    const pathEl = element as PathElement
    return parsePathForEditing(pathEl.d)
  })

  // Create adapters
  adapter = new DOMAdapter()
  canvasAdapter = new CanvasAdapter()
  svgAdapter = new SVGAdapter()

  // Function to register elements with DOM adapter
  const registerDOMElements = () => {
    if (!adapter || !canvasRef) return

    adapter.clearTargets()
    const elements = props.sceneStore.elements()
    const rests = parentingRests()

    elements.forEach((element) => {
      const el = canvasRef!.querySelector(`[data-element-id="${element.id}"]`) as HTMLElement
      if (el) {
        // The base rotation is drawn inline; the rest keeps it under animated transforms.
        const options = { rest: element.rotation ? { rotate: element.rotation } : undefined }
        // Parent links are drawn by the name the tracks target.
        adapter!.registerTarget(element.name, el, { rest: { ...options.rest, ...rests.get(element.name) } })
        adapter!.registerTarget(element.id, el, options)
      }
    })

    // The camera layer is animated by tracks targeting "Camera".
    const cam = canvasRef!.querySelector('[data-element-id="__camera__"]') as HTMLElement
    if (cam) adapter!.registerTarget('Camera', cam)
  }

  // --- Nested symbol playback (DOM preview) ---
  // Each symbol instance with its own timeline gets a private DOMAdapter bound to
  // its expanded inner elements, driven by the symbol's timeline synced to the
  // parent playhead (looped over the symbol's duration). Deterministic; all
  // instances of a symbol show the same nested frame at a given parent time.
  const instanceAdapters = new Map<string, { adapter: DOMAdapter; timeline: Timeline }>()

  const rebuildInstanceAdapters = () => {
    instanceAdapters.clear()
    if (!canvasRef) return
    for (const el of props.sceneStore.elements()) {
      if (el.type !== 'symbol') continue
      const sym = props.projectStore.getSymbol((el as SymbolInstanceElement).symbolId)
      if (!sym || !sym.timeline || sym.timeline.tracks.length === 0) continue
      const container = canvasRef.querySelector(
        `[data-element-id="${el.id}"] .symbol-instance-inner`
      ) as HTMLElement | null
      if (!container) continue
      const adapter = new DOMAdapter()
      container.querySelectorAll('[data-tinyfly]').forEach((node) => {
        const name = node.getAttribute('data-tinyfly')
        if (name) adapter.registerTarget(name, node as HTMLElement, { rest: transformRestFromElement(node) })
      })
      instanceAdapters.set(el.id, { adapter, timeline: deserializeTimeline(sym.timeline) })
    }
  }

  const applyInstanceStates = () => {
    if (rendererType() !== 'dom' || instanceAdapters.size === 0) return
    const t = props.store.currentTime()
    for (const { adapter, timeline } of instanceAdapters.values()) {
      const dur = timeline.duration
      adapter.applyState(timeline.getStateAtTime(dur > 0 ? t % dur : t))
    }
  }

  // Function to register elements with Canvas adapter
  const registerCanvasElements = () => {
    if (!canvasAdapter) return

    canvasAdapter.clearTargets()
    // Flatten symbol instances so the Canvas renderer draws them (static), and
    // groups so their children are drawn on the stage, following the group.
    const flat = flattenGroups(expandSymbolInstances(props.sceneStore.elements(), props.projectStore.getSymbol))
    const parents = parentNamesByName(props.sceneStore.elements())

    flat.elements.forEach((element) => {
      const target = sceneElementToCanvasTarget(element)
      if (target) {
        const group = flat.groupLinks.get(element.name)?.group
        const parent = group ?? parents.get(element.name)
        if (parent !== undefined) target.parent = parent
        if (group !== undefined) target.followParentOpacity = true
        // Register by name (primary) for rendering
        canvasAdapter!.registerTarget(element.name, target)
        // Register by ID as alias (for lookup only, won't render twice)
        canvasAdapter!.registerTarget(element.id, target, element.name)
      }
    })
  }

  // Function to register elements with SVG adapter
  const registerSVGElements = () => {
    if (!svgAdapter || !svgRef) return

    svgAdapter.clearTargets()
    // Group children are drawn on the stage (flatten-groups.ts) and follow their group.
    const flat = flattenGroups(props.sceneStore.elements())
    const rests = flatParentingRests(flat, parentNamesByName(props.sceneStore.elements()))

    flat.elements.forEach((element) => {
      const el = svgRef!.querySelector(`[data-element-id="${element.id}"]`) as SVGElement
      if (el) {
        // Shapes draw the base rotation in their style (svgStyle); the rest keeps
        // it under animated transforms.
        const options = { rest: element.rotation ? { rotate: element.rotation } : undefined }
        svgAdapter!.registerTarget(element.name, el, { rest: { ...options.rest, ...rests.get(element.name) } })
        svgAdapter!.registerTarget(element.id, el, options)
      }
    })
  }

  // Render canvas elements (call after registering or updating)
  const renderCanvas = () => {
    if (!canvasAdapter || !canvas2dRef) return
    const ctx = canvas2dRef.getContext('2d')
    if (!ctx) return
    const cx = canvas2dRef.width / 2
    const cy = canvas2dRef.height / 2
    const tl = props.store.state.timeline
    const now = props.store.currentTime()
    ctx.clearRect(0, 0, canvas2dRef.width, canvas2dRef.height)

    // Onion skin: draw faint ghosts at nearby times first (paused, timeline only).
    // Each ghost uses its own camera + state so it lands where it truly appears.
    if (onionSkin() && tl && !props.store.isPlaying()) {
      for (const ghost of onionGhostTimes(now, tl.duration, { frames: onionFrames(), step: onionStep() })) {
        const state = tl.getStateAtTime(ghost.time)
        canvasAdapter.applyState(state)
        const gcam = cameraFromState(state)
        const tint = onionTint(ghost, onionTinted())
        if (!tint) {
          ctx.save()
          ctx.globalAlpha = ghost.alpha
          if (gcam) applyCameraToCtx(ctx, gcam, cx, cy)
          canvasAdapter.render(ctx)
          ctx.restore()
          continue
        }
        // Tinted: draw the ghost alone, colour it, then lay it on the stage.
        onionScratch ??= document.createElement('canvas')
        const scratch = onionScratch
        if (scratch.width !== ctx.canvas.width || scratch.height !== ctx.canvas.height) {
          scratch.width = ctx.canvas.width
          scratch.height = ctx.canvas.height
        }
        const sctx = scratch.getContext('2d')
        if (!sctx) continue
        sctx.setTransform(1, 0, 0, 1, 0, 0)
        sctx.clearRect(0, 0, scratch.width, scratch.height)
        sctx.setTransform(ctx.getTransform())
        sctx.save()
        if (gcam) applyCameraToCtx(sctx, gcam, cx, cy)
        canvasAdapter.render(sctx)
        sctx.restore()
        sctx.setTransform(1, 0, 0, 1, 0, 0)
        sctx.globalCompositeOperation = 'source-atop'
        sctx.globalAlpha = 0.65
        sctx.fillStyle = tint
        sctx.fillRect(0, 0, scratch.width, scratch.height)
        sctx.globalCompositeOperation = 'source-over'
        sctx.globalAlpha = 1
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = ghost.alpha
        ctx.drawImage(scratch, 0, 0)
        ctx.restore()
      }
      // Restore the adapter to the current frame before the main draw.
      canvasAdapter.applyState(tl.getStateAtTime(now))
    }

    const cam = cameraFromState(tl?.getStateAtTime(now))
    ctx.save()
    ctx.globalAlpha = 1
    if (cam) applyCameraToCtx(ctx, cam, cx, cy)
    canvasAdapter.render(ctx)
    ctx.restore()
  }

  /**
   * Text elements a text track has written to. When a text track stops driving
   * one (it was removed, or the playhead left it), the element's own text is
   * put back once — otherwise the last animated string would linger in the
   * preview, since nothing else rewrites it.
   */
  const animatedTextNames = new Set<string>()
  const restoreUnanimatedText = (state: AnimationState, renderer: string) => {
    for (const element of props.sceneStore.elements()) {
      if (element.type !== 'text') continue
      if (state.values.get(element.name)?.has('text')) {
        animatedTextNames.add(element.name)
        continue
      }
      if (!animatedTextNames.delete(element.name)) continue

      const text = (element as TextElement).text
      if (renderer === 'dom') {
        const node = adapter?.getTarget(element.name)
        if (node) setTextContent(node, text)
      } else if (renderer === 'svg') {
        const node = svgAdapter?.getTarget(element.name)
        if (node) setTextContent(node, text)
      } else if (renderer === 'canvas') {
        const target = canvasAdapter?.getTarget(element.name) as { text?: string } | undefined
        if (target) target.text = text
      }
    }
  }

  /**
   * Characters and maps are drawn by code: in the DOM preview each one has a
   * canvas in its box, painted for the current time (its own values plus any
   * animated ones).
   */
  const paintDrawnElements = () => {
    if (rendererType() !== 'dom' || !canvasRef) return
    const time = props.store.currentTime()
    const state = props.store.state.timeline?.getStateAtTime(time) ?? null
    const ratio = window.devicePixelRatio || 1
    for (const element of props.sceneStore.elements()) {
      if (element.type !== 'character' && element.type !== 'map' && element.type !== 'scene3d' && element.type !== 'code' && element.type !== 'chart') continue
      const canvas = canvasRef.querySelector<HTMLCanvasElement>(`canvas[data-drawn-id="${element.id}"]`)
      if (!canvas) continue
      if (element.type === 'scene3d') {
        const scene = element as Scene3DElement
        paintScene3DCanvas(canvas, scene, scene3dValues(scene, state), time, ratio)
      } else if (element.type === 'character') {
        const character = element as CharacterElement
        paintCharacterCanvas(canvas, character, characterElementPose(character, state), time, ratio)
      } else if (element.type === 'code') {
        const code = element as CodeElement
        paintCodeCanvas(canvas, code, codeElementProps(code, state), time, ratio)
      } else if (element.type === 'chart') {
        const made = element as ChartElement
        let values: Record<string, number> = {}
        try {
          values = chartElementProps(made, state)
        } catch {
          values = {}
        }
        paintChartCanvas(canvas, made, values, time, ratio)
      } else {
        const map = element as MapElement
        paintMapCanvas(canvas, map, mapElementProps(map, state), time, ratio)
      }
    }
  }

  // Repaint characters and maps when one of them is edited (colour, pose, places…).
  createEffect(() => {
    const drawn = props.sceneStore.elements().filter((element) => element.type === 'character' || element.type === 'map' || element.type === 'scene3d' || element.type === 'code' || element.type === 'chart')
    JSON.stringify(drawn)
    rendererType()
    requestAnimationFrame(paintDrawnElements)
  })

  // Map tiles arrive in the background: repaint as each one lands.
  let tileFrame: number | undefined
  const stopTileRepaints = onMapTile(() => {
    if (tileFrame !== undefined) return
    tileFrame = requestAnimationFrame(() => {
      tileFrame = undefined
      applyStateToRenderer()
    })
  })
  onCleanup(stopTileRepaints)

  // Apply state based on current renderer
  const applyStateToRenderer = () => {
    const renderer = rendererType()
    if (renderer === 'dom') paintDrawnElements()

    if (props.store.state.timeline) {
      const state = props.store.state.timeline.getStateAtTime(props.store.currentTime())

      if (renderer === 'dom' && adapter) {
        adapter.applyState(state)
        restoreUnanimatedText(state, renderer)
        applyInstanceStates()
      } else if (renderer === 'canvas' && canvasAdapter) {
        canvasAdapter.applyState(state)
        restoreUnanimatedText(state, renderer)
        renderCanvas()
        // The hit layer's boxes move with the drawing.
        adapter?.applyState(state)
      } else if (renderer === 'svg' && svgAdapter) {
        svgAdapter.applyState(state)
        restoreUnanimatedText(state, renderer)
        adapter?.applyState(state)
      }
    } else if (renderer === 'canvas') {
      // No animation, but still render canvas elements
      renderCanvas()
    }
  }

  // Register elements after initial mount
  let resizeObserver: ResizeObserver | undefined

  onMount(() => {
    // Small delay to ensure DOM is fully rendered
    setTimeout(() => {
      registerDOMElements()
      rebuildInstanceAdapters()
      registerCanvasElements()
      registerSVGElements()
      recomputeScale()
    }, 0)

    // Keep the stage fitted as the preview area resizes.
    if (containerRef && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => recomputeScale())
      resizeObserver.observe(containerRef)
    }
  })

  // Re-register when elements change or renderer changes
  createEffect(() => {
    // Track elements, symbols (for nested playback) and renderer for reactivity
    props.sceneStore.elements()
    props.projectStore.getSymbols()
    const renderer = rendererType()

    // Canvas can render immediately for real-time property updates
    if (renderer === 'canvas') {
      registerCanvasElements()
      applyStateToRenderer()
    }
    // The DOM preview's elements, the SVG's nodes and the hit layer's boxes wait for the DOM to update before they are queried.
    requestAnimationFrame(() => {
      if (renderer === 'dom') {
        registerDOMElements()
        rebuildInstanceAdapters()
      } else {
        if (renderer === 'svg') registerSVGElements()
        registerDOMElements()
      }
      applyStateToRenderer()
    })
  })

  // Animation loop
  createEffect(() => {
    const isPlaying = props.store.isPlaying()

    if (isPlaying) {
      lastTime = performance.now()
      const animate = (currentTime: number) => {
        if (!props.store.isPlaying()) return

        const delta = currentTime - (lastTime ?? currentTime)
        lastTime = currentTime

        props.store.tick(delta)

        // Apply state to preview based on renderer type
        applyStateToRenderer()
        syncMedia(props.store.currentTime(), true)

        animationFrameId = requestAnimationFrame(animate)
      }

      animationFrameId = requestAnimationFrame(animate)
    } else {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId)
        animationFrameId = undefined
      }
      // Paused/stopped: hold the audio aligned to the current time, not playing.
      syncMedia(props.store.currentTime(), false)
    }
  })

  // Each element's classList (selected / dragging) and base style share one
  // binding, and Solid rewrites the whole style when it re-runs, wiping the
  // animated transform the adapter wrote. So when selection or a gesture
  // changes, put the frame at the playhead back once the DOM has updated.
  createEffect(
    on(
      () => [
        props.sceneStore.state.selectedElementId,
        props.sceneStore.state.selectedElementIds.length,
        isDragging(),
        isResizing(),
        isRotating(),
      ],
      () => {
        if (props.store.isPlaying() || !props.store.state.timeline) return
        requestAnimationFrame(() => applyStateToRenderer())
      },
      { defer: true }
    )
  )

  // Update preview when scrubbing
  createEffect(() => {
    // Track time changes to trigger effect
    const time = props.store.currentTime()
    onionSkin() // re-render the Canvas ghosts when the toggle flips
    onionFrames()
    onionStep()
    onionTinted()
    if (!props.store.isPlaying() && props.store.state.timeline) {
      applyStateToRenderer()
      syncMedia(time, false)
    }
  })

  const handleElementClick = (elementId: string, e: MouseEvent) => {
    e.stopPropagation()
    props.sceneStore.selectElement(elementId)
  }

  const handleCanvasClick = () => {
    if (!isDragging()) {
      props.sceneStore.selectElement(null)
    }
  }

  // Drag handlers
  const handleDragStart = (elementId: string, e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    const element = props.sceneStore.elements().find((el) => el.id === elementId)
    if (!element || element.locked) return

    // One undo step for the whole drag (snapshot taken on first move).
    props.sceneStore.beginInteraction()

    // Select the element
    props.sceneStore.selectElement(elementId)

    const b = elementsBounds([element])
    // Auto-key drags the animated offset, so snap from where the element is drawn.
    const autoKeyState = canAutoKey(element)
      ? {
          target: element.name,
          x: animatedOffset(valuesAtPlayhead(), element.name, 'x'),
          y: animatedOffset(valuesAtPlayhead(), element.name, 'y'),
          recorded: false,
        }
      : undefined
    const state: DragState = {
      elementId,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startElementX: element.x,
      startElementY: element.y,
      startBoundsX: b.x + (autoKeyState?.x ?? 0),
      startBoundsY: b.y + (autoKeyState?.y ?? 0),
      startBoundsW: b.width,
      startBoundsH: b.height,
      autoKey: autoKeyState,
      toOwn: toOwnSpaceOf(element),
    }

    // For line/arrow elements, also store x2, y2
    if (element.type === 'line' || element.type === 'arrow') {
      const lineEl = element as LineElement | ArrowElement
      state.startX2 = lineEl.x2
      state.startY2 = lineEl.y2
    }

    setDragState(state)
    setIsDragging(false)

    // Add global mouse listeners
    document.addEventListener('mousemove', handleDragMove)
    document.addEventListener('mouseup', handleDragEnd)
  }

  // Static snap lines on each axis: artboard edges/centre + every other element's
  // edges/centre. Grid lines are added per-move (they depend on the moving pos).
  const collectStaticSnapLines = (movingId: string) => {
    const xs = [0, artboardW() / 2, artboardW()]
    const ys = [0, artboardH() / 2, artboardH()]
    for (const el of props.sceneStore.elements()) {
      if (el.id === movingId || isGroupChild(el.id)) continue
      const b = elementsBounds([el])
      xs.push(b.x, b.x + b.width / 2, b.x + b.width)
      ys.push(b.y, b.y + b.height / 2, b.y + b.height)
    }
    // Snap to user guides while the rulers are shown.
    if (showRulers()) {
      xs.push(...guidesX())
      ys.push(...guidesY())
    }
    return { xs, ys }
  }

  // Adjust a drag delta so the moving element snaps to grid/edges/centre, and
  // publish the guide lines that caught. Returns the (possibly nudged) delta.
  const applySnap = (state: DragState, dx: number, dy: number) => {
    if (!snapEnabled()) {
      setGuideX(null)
      setGuideY(null)
      return { dx, dy }
    }
    const threshold = SNAP_PX / previewScale()
    const left = state.startBoundsX + dx
    const top = state.startBoundsY + dy
    const movingX = [left, left + state.startBoundsW / 2, left + state.startBoundsW]
    const movingY = [top, top + state.startBoundsH / 2, top + state.startBoundsH]
    const { xs, ys } = collectStaticSnapLines(state.elementId)
    const gridX = showGrid() ? gridLinesFor(movingX, GRID_SIZE) : []
    const gridY = showGrid() ? gridLinesFor(movingY, GRID_SIZE) : []
    const sx = snapAxis(movingX, [...xs, ...gridX], threshold)
    const sy = snapAxis(movingY, [...ys, ...gridY], threshold)
    setGuideX(sx.line)
    setGuideY(sy.line)
    return { dx: dx + sx.delta, dy: dy + sy.delta }
  }

  // Which box edge each resize handle drives per axis ('min' = left/top edge,
  // 'max' = right/bottom edge, null = no movement on that axis).
  const RESIZE_EDGE: Record<ResizeHandle, { x: 'min' | 'max' | null; y: 'min' | 'max' | null }> = {
    nw: { x: 'min', y: 'min' }, n: { x: null, y: 'min' }, ne: { x: 'max', y: 'min' },
    w: { x: 'min', y: null }, e: { x: 'max', y: null },
    sw: { x: 'min', y: 'max' }, s: { x: null, y: 'max' }, se: { x: 'max', y: 'max' },
  }

  // Snap the edge a resize handle drives to grid/element/artboard lines, nudging
  // the resize delta and publishing the guide that caught.
  const snapResizeDelta = (state: ResizeState, dx: number, dy: number) => {
    const threshold = SNAP_PX / previewScale()
    const { xs, ys } = collectStaticSnapLines(state.elementId)
    const edge = RESIZE_EDGE[state.handle]
    let outX = dx
    let outY = dy
    let lineX: number | null = null
    let lineY: number | null = null
    if (edge.x) {
      const pos = (edge.x === 'min' ? state.startX : state.startX + state.startWidth) + dx
      const grid = showGrid() ? gridLinesFor([pos], GRID_SIZE) : []
      const snap = snapAxis([pos], [...xs, ...grid], threshold)
      outX = dx + snap.delta
      lineX = snap.line
    }
    if (edge.y) {
      const pos = (edge.y === 'min' ? state.startY : state.startY + state.startHeight) + dy
      const grid = showGrid() ? gridLinesFor([pos], GRID_SIZE) : []
      const snap = snapAxis([pos], [...ys, ...grid], threshold)
      outY = dy + snap.delta
      lineY = snap.line
    }
    setGuideX(lineX)
    setGuideY(lineY)
    return { dx: outX, dy: outY }
  }

  const handleDragMove = (e: MouseEvent) => {
    const state = dragState()
    if (!state || !canvasRef) return

    const s = previewScale()
    const rawX = (e.clientX - state.startMouseX) / s
    const rawY = (e.clientY - state.startMouseY) / s

    // Only start dragging after a small threshold
    if (!isDragging() && (Math.abs(rawX) > 3 || Math.abs(rawY) > 3)) {
      setIsDragging(true)
    }

    if (!isDragging()) return

    // A parented element is drawn through its parent's change: snap on the stage
    // only when that is nothing, and move it in its own space.
    const snapped = isIdentityAffine(state.toOwn) ? applySnap(state, rawX, rawY) : { dx: rawX, dy: rawY }
    const { x: deltaX, y: deltaY } = applyAffineToVector(state.toOwn, snapped.dx, snapped.dy)
    if (state.autoKey) {
      writeAutoKeys(state.autoKey, { x: state.autoKey.x + deltaX, y: state.autoKey.y + deltaY })
      return
    }
    const newX = state.startElementX + deltaX
    const newY = state.startElementY + deltaY

    const element = props.sceneStore.elements().find((el) => el.id === state.elementId)
    if (!element) return

    // For line/arrow, update both endpoints
    if ((element.type === 'line' || element.type === 'arrow') && state.startX2 !== undefined && state.startY2 !== undefined) {
      props.sceneStore.updateElement(state.elementId, {
        x: newX,
        y: newY,
        x2: state.startX2 + deltaX,
        y2: state.startY2 + deltaY,
      })
    } else {
      props.sceneStore.updateElement(state.elementId, { x: newX, y: newY })
    }
  }

  const handleDragEnd = () => {
    // Clean up listeners
    document.removeEventListener('mousemove', handleDragMove)
    document.removeEventListener('mouseup', handleDragEnd)
    props.sceneStore.endInteraction()
    setGuideX(null)
    setGuideY(null)

    // Reset drag state after a small delay to prevent click firing
    setTimeout(() => {
      setDragState(null)
      setIsDragging(false)
    }, 10)
  }

  // Resize handlers
  const handleResizeStart = (elementId: string, handle: ResizeHandle, e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    const element = props.sceneStore.elements().find((el) => el.id === elementId)
    if (!element || element.locked) return

    props.sceneStore.beginInteraction()

    const isLine = element.type === 'line' || element.type === 'arrow'
    const values = valuesAtPlayhead()
    const hasUniformScale = !!props.store.state.timeline?.tracks.some((t) => t.target === element.name && t.property === 'scale')
    const state: ResizeState = {
      elementId,
      handle,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startX: element.x,
      startY: element.y,
      startWidth: element.width,
      startHeight: element.height,
      box: transformBox(element),
      pose: ownPoseOf(element),
      toOwn: toOwnSpaceOf(element),
      // Auto-key scales a box; a line's ends are still edited as they are.
      autoKey:
        canAutoKey(element) && !isLine
          ? {
              target: element.name,
              recorded: false,
              hasUniformScale,
              movesOffset: false,
              start: {
                x: animatedOffset(values, element.name, 'x'),
                y: animatedOffset(values, element.name, 'y'),
                scale: animatedOffset(values, element.name, 'scale'),
                scaleX: animatedOffset(values, element.name, 'scaleX'),
                scaleY: animatedOffset(values, element.name, 'scaleY'),
              },
            }
          : undefined,
    }

    // For line/arrow elements
    if (isLine) {
      const lineEl = element as LineElement | ArrowElement
      state.startX2 = lineEl.x2
      state.startY2 = lineEl.y2
    }

    setResizeState(state)
    setIsResizing(false)

    document.addEventListener('mousemove', handleResizeMove)
    document.addEventListener('mouseup', handleResizeEnd)
  }

  const handleResizeMove = (e: MouseEvent) => {
    const state = resizeState()
    if (!state) return

    const s = previewScale()
    const stageX = (e.clientX - state.startMouseX) / s
    const stageY = (e.clientY - state.startMouseY) / s

    if (!isResizing() && (Math.abs(stageX) > 2 || Math.abs(stageY) > 2)) {
      setIsResizing(true)
    }
    // The drag in the element's own space (its parent's change undone).
    const { x: rawX, y: rawY } = applyAffineToVector(state.toOwn, stageX, stageY)

    if (!isResizing()) return

    const element = props.sceneStore.elements().find((el) => el.id === state.elementId)
    if (!element) return

    // For line/arrow elements, resize means moving endpoints (no edge snapping).
    // The handles sit on the drawn line, so the drag is turned back into its own units.
    if ((element.type === 'line' || element.type === 'arrow') && state.startX2 !== undefined && state.startY2 !== undefined) {
      const local = stageDeltaToLocal(state.pose, rawX, rawY)
      // 'w' or 'nw' or 'sw' moves start point, 'e' or 'ne' or 'se' moves end point
      if (state.handle === 'w' || state.handle === 'nw' || state.handle === 'sw') {
        props.sceneStore.updateElement(state.elementId, {
          x: state.startX + local.x,
          y: state.startY + local.y,
        })
      } else {
        props.sceneStore.updateElement(state.elementId, {
          x2: state.startX2 + local.x,
          y2: state.startY2 + local.y,
        })
      }
      return
    }

    // Snap the driven edge, only when the base box is drawn as it is (edges
    // line up with the stage) and Shift is not locking the aspect ratio.
    const canSnap = snapEnabled() && !e.shiftKey && !state.autoKey && isIdentityPose(state.pose) && isIdentityAffine(state.toOwn)
    const { dx, dy } = canSnap
      ? snapResizeDelta(state, rawX, rawY)
      : ((): { dx: number; dy: number } => {
          setGuideX(null)
          setGuideY(null)
          return { dx: rawX, dy: rawY }
        })()

    // The drag in the box's own units: the drawn turn and scale taken back out.
    const local = stageDeltaToLocal(state.pose, dx, dy)
    const lockAspect = e.shiftKey || !!state.autoKey?.hasUniformScale
    const start = { x: state.startX, y: state.startY, width: state.startWidth, height: state.startHeight }
    const resized = resizeBox(start, state.handle, local.x, local.y, lockAspect)
    // Alt scales about the pivot; otherwise the opposite handle stays where it is drawn.
    const anchor = oppositeFraction(state.handle)

    if (state.autoKey) {
      const ak = state.autoKey
      const rx = resized.width / state.startWidth
      const ry = resized.height / state.startHeight
      const keys = scaleKeysFor(handleAxes(state.handle), { hasUniformScale: ak.hasUniformScale, lockAspect: e.shiftKey })
      const scalesX = keys.includes('scale') || keys.includes('scaleX')
      const scalesY = keys.includes('scale') || keys.includes('scaleY')
      const next = rescalePose(
        state.box,
        state.pose,
        state.pose.scaleX * (scalesX ? rx : 1),
        state.pose.scaleY * (scalesY ? ry : 1),
        e.altKey ? undefined : anchor
      )
      const values: Record<string, number> = {}
      if (keys.includes('scale')) values.scale = ak.start.scale * rx
      if (keys.includes('scaleX')) values.scaleX = ak.start.scaleX * rx
      if (keys.includes('scaleY')) values.scaleY = ak.start.scaleY * ry
      const shiftX = next.offsetX - state.pose.offsetX
      const shiftY = next.offsetY - state.pose.offsetY
      if (ak.movesOffset || Math.abs(shiftX) > 0.005 || Math.abs(shiftY) > 0.005) {
        ak.movesOffset = true
        values.x = ak.start.x + shiftX
        values.y = ak.start.y + shiftY
      }
      writeAutoKeys(ak, values)
      return
    }

    const kept = isIdentityPose(state.pose) ? resized : keepAnchorOnResize(start, resized, state.pose, anchor)
    props.sceneStore.updateElement(state.elementId, kept)
  }

  const handleResizeEnd = () => {
    document.removeEventListener('mousemove', handleResizeMove)
    document.removeEventListener('mouseup', handleResizeEnd)
    props.sceneStore.endInteraction()
    setGuideX(null)
    setGuideY(null)

    setTimeout(() => {
      setResizeState(null)
      setIsResizing(false)
    }, 10)
  }

  /**
   * Resize handles for the selected element, on its drawn pose at the playhead
   * (so they follow its animated offset, turn and scale). Lines and arrows get
   * their two ends; everything else the eight box handles.
   */
  const getResizeHandles = (element: SceneElement, pose: Pose) => {
    if (element.type === 'line' || element.type === 'arrow') {
      const lineEl = element as LineElement | ArrowElement
      const box = transformBox(element)
      const start = poseToStage(box, pose, { x: lineEl.x, y: lineEl.y })
      const end = poseToStage(box, pose, { x: lineEl.x2, y: lineEl.y2 })
      return [
        { handle: 'w' as ResizeHandle, x: start.x, y: start.y, cursor: 'move' },
        { handle: 'e' as ResizeHandle, x: end.x, y: end.y, cursor: 'move' },
      ]
    }

    const box = transformBox(element)
    return (Object.keys(HANDLE_FRACTIONS) as ResizeHandle[]).map((handle) => {
      const at = boxPointOnStage(box, pose, HANDLE_FRACTIONS[handle])
      return { handle, x: at.x, y: at.y, cursor: resizeCursor(handle, pose) as string }
    })
  }

  // Rotation handlers
  const handleRotateStart = (elementId: string, e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    const element = props.sceneStore.elements().find((el) => el.id === elementId)
    if (!element || element.locked) return

    props.sceneStore.beginInteraction()

    // Turn about the pivot where it is drawn. Auto-key keys the drawn angle:
    // an animated rotate replaces the base rotation, so a new track starts
    // from the base rotation at time 0.
    // Measured in the element's own space, so a parent's turn is not counted twice.
    const pose = ownPoseOf(element)
    const toOwn = toOwnSpaceOf(element)
    const autoKeyState = canAutoKey(element)
      ? { target: element.name, rotate: pose.rotate, recorded: false, rest: { rotate: element.rotation } }
      : undefined
    const pivot = pivotPoint(transformBox(element), pose)
    const centerX = pivot.x + pose.offsetX
    const centerY = pivot.y + pose.offsetY

    // Get canvas position for correct mouse offset calculation
    const canvasRect = canvasRef?.getBoundingClientRect()
    if (!canvasRect) return

    const s = previewScale()
    const { x: mouseX, y: mouseY } = applyAffine(toOwn, (e.clientX - canvasRect.left) / s, (e.clientY - canvasRect.top) / s)

    // Calculate starting angle from center to mouse
    const startAngle = Math.atan2(mouseY - centerY, mouseX - centerX) * (180 / Math.PI)

    setRotateState({
      elementId,
      centerX,
      centerY,
      startAngle,
      startRotation: element.rotation,
      autoKey: autoKeyState,
      toOwn,
    })
    setIsRotating(false)

    document.addEventListener('mousemove', handleRotateMove)
    document.addEventListener('mouseup', handleRotateEnd)
  }

  const handleRotateMove = (e: MouseEvent) => {
    const state = rotateState()
    if (!state || !canvasRef) return

    const canvasRect = canvasRef.getBoundingClientRect()
    const s = previewScale()
    const { x: mouseX, y: mouseY } = applyAffine(state.toOwn, (e.clientX - canvasRect.left) / s, (e.clientY - canvasRect.top) / s)

    // Calculate current angle from center to mouse
    const currentAngle = Math.atan2(mouseY - state.centerY, mouseX - state.centerX) * (180 / Math.PI)
    const deltaAngle = currentAngle - state.startAngle

    if (!isRotating() && Math.abs(deltaAngle) > 1) {
      setIsRotating(true)
    }

    if (!isRotating()) return

    if (state.autoKey) {
      // Shift snaps the drawn angle to 15° steps.
      let angle = state.autoKey.rotate + deltaAngle
      if (e.shiftKey) angle = Math.round(angle / 15) * 15
      writeAutoKeys(state.autoKey, { rotate: angle })
      return
    }

    // Calculate new rotation (snap to 15-degree increments if shift is held)
    let newRotation = state.startRotation + deltaAngle
    if (e.shiftKey) {
      newRotation = Math.round(newRotation / 15) * 15
    }

    // Normalize to 0-360
    newRotation = ((newRotation % 360) + 360) % 360

    props.sceneStore.updateElement(state.elementId, { rotation: newRotation })
  }

  const handleRotateEnd = () => {
    document.removeEventListener('mousemove', handleRotateMove)
    document.removeEventListener('mouseup', handleRotateEnd)
    props.sceneStore.endInteraction()

    setTimeout(() => {
      setRotateState(null)
      setIsRotating(false)
    }, 10)
  }

  // Path point drag handlers
  const handlePathPointDragStart = (
    elementId: string,
    pointId: string,
    point: EditablePoint,
    commands: EditableCommand[],
    points: EditablePoint[],
    e: MouseEvent
  ) => {
    e.preventDefault()
    e.stopPropagation()

    const element = props.sceneStore.elements().find((el) => el.id === elementId)
    if (!element || element.locked) return

    props.sceneStore.beginInteraction()

    setPathPointDragState({
      elementId,
      pointId,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startPointX: point.x,
      startPointY: point.y,
      commands,
      points,
      pose: ownPoseOf(element),
      toOwn: toOwnSpaceOf(element),
    })
    setIsDraggingPathPoint(false)

    document.addEventListener('mousemove', handlePathPointDragMove)
    document.addEventListener('mouseup', handlePathPointDragEnd)
  }

  const handlePathPointDragMove = (e: MouseEvent) => {
    const state = pathPointDragState()
    if (!state) return

    const element = props.sceneStore.elements().find((el) => el.id === state.elementId) as PathElement
    if (!element) return

    const s = previewScale()
    const deltaX = (e.clientX - state.startMouseX) / s
    const deltaY = (e.clientY - state.startMouseY) / s

    if (!isDraggingPathPoint() && (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2)) {
      setIsDraggingPathPoint(true)
    }

    if (!isDraggingPathPoint()) return

    // Calculate new point position (relative to element position), with the
    // drawn turn and scale taken out of the drag.
    const own = applyAffineToVector(state.toOwn, deltaX, deltaY)
    const local = stageDeltaToLocal(state.pose, own.x, own.y)
    const newX = state.startPointX + local.x
    const newY = state.startPointY + local.y

    // Update commands and rebuild path string
    const newCommands = updatePathPoint(state.commands, state.points, state.pointId, newX, newY)
    const newPathData = buildPathString(newCommands)

    props.sceneStore.updateElement(state.elementId, { d: newPathData })
  }

  const handlePathPointDragEnd = () => {
    document.removeEventListener('mousemove', handlePathPointDragMove)
    document.removeEventListener('mouseup', handlePathPointDragEnd)
    props.sceneStore.endInteraction()

    setTimeout(() => {
      setPathPointDragState(null)
      setIsDraggingPathPoint(false)
    }, 10)
  }

  // Rotation handle: 25 px out from the drawn top edge (none for line/arrow).
  const getRotationHandle = (element: SceneElement, pose: Pose) => {
    if (element.type === 'line' || element.type === 'arrow') return null
    return rotationHandleOnStage(transformBox(element), pose, 25)
  }

  // Keyboard shortcuts handler
  const handleKeyDown = (e: KeyboardEvent) => {
    // Ignore if typing in an input field
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return
    }

    // Pen tool: Enter finishes the open path, Backspace removes the last point,
    // Escape cancels.
    if (brushMode() && e.key === 'Escape') {
      e.preventDefault()
      stopBrush()
      return
    }
    if (penMode()) {
      if (e.key === 'Enter') {
        e.preventDefault()
        finishPen(false)
        return
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        setPenNodes((ns) => ns.slice(0, -1))
        penDrag = null
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        cancelPen()
        setPenMode(false)
        return
      }
    }

    // A selected step (timeline marker) owns Delete and Esc, so they never reach
    // the element that may still be selected on the stage.
    const selectedMarkerId = props.store.state.selectedMarkerId
    if (selectedMarkerId && !e.metaKey && !e.ctrlKey && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault()
      props.store.deleteMarker(selectedMarkerId)
      return
    }
    if (selectedMarkerId && e.key === 'Escape' && !maximized()) {
      e.preventDefault()
      props.store.selectMarker(null)
      return
    }

    // Esc exits the maximized preview.
    if (e.key === 'Escape' && maximized()) {
      e.preventDefault()
      toggleMaximized()
      return
    }

    const selectedId = props.sceneStore.state.selectedElementId
    const selectedIds = props.sceneStore.state.selectedElementIds
    const hasSelection = selectedId || selectedIds.length > 0
    const keyframesSelected = props.store.state.selectedKeyframes.length > 0

    // --- Keyframe shortcuts take precedence when keyframes are selected ---
    if (keyframesSelected && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault()
      props.store.deleteSelectedKeyframes()
      return
    }
    if (keyframesSelected && (e.ctrlKey || e.metaKey) && e.key === 'c') {
      e.preventDefault()
      props.store.copySelectedKeyframes()
      setLastCopyKind('keyframe')
      return
    }

    // Delete/Backspace - Delete selected element(s)
    if ((e.key === 'Delete' || e.key === 'Backspace') && hasSelection) {
      e.preventDefault()
      if (selectedIds.length > 0) {
        // Delete all selected elements
        selectedIds.forEach((id) => props.sceneStore.removeElement(id))
      } else if (selectedId) {
        props.sceneStore.removeElement(selectedId)
      }
      return
    }

    // Ctrl/Cmd + D - Duplicate selected element
    if ((e.ctrlKey || e.metaKey) && e.key === 'd' && selectedId) {
      e.preventDefault()
      props.sceneStore.duplicateElement(selectedId)
      return
    }

    // Ctrl/Cmd + C - Copy selected element(s)
    if ((e.ctrlKey || e.metaKey) && e.key === 'c' && hasSelection) {
      e.preventDefault()
      const idsToCopy = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
      props.sceneStore.copyElements(idsToCopy)
      setLastCopyKind('element')
      return
    }

    // Ctrl/Cmd + X - Cut selected element(s)
    if ((e.ctrlKey || e.metaKey) && e.key === 'x' && hasSelection) {
      e.preventDefault()
      const idsToCut = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
      props.sceneStore.cutElements(idsToCut)
      setLastCopyKind('element')
      return
    }

    // Ctrl/Cmd + V - Paste keyframes or elements, based on the last copy
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
      e.preventDefault()
      if (lastCopyKind() === 'keyframe' && props.store.hasKeyframeClipboard()) {
        props.store.pasteKeyframes(props.store.currentTime())
      } else {
        props.sceneStore.pasteElements()
      }
      return
    }

    // Ctrl/Cmd + G - Group selected elements
    if ((e.ctrlKey || e.metaKey) && e.key === 'g' && !e.shiftKey) {
      e.preventDefault()
      if (selectedIds.length >= 2) {
        props.sceneStore.groupElements(selectedIds)
      }
      return
    }

    // Ctrl/Cmd + Shift + G - Ungroup selected group
    if ((e.ctrlKey || e.metaKey) && e.key === 'g' && e.shiftKey) {
      e.preventDefault()
      const selected = props.sceneStore.selectedElement()
      if (selected?.type === 'group') {
        props.sceneStore.ungroupElement(selected.id)
      }
      return
    }

    // Ctrl/Cmd + A - Select all elements
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
      e.preventDefault()
      const allElementIds = props.sceneStore.elements().map((el) => el.id)
      if (allElementIds.length > 0) {
        props.sceneStore.selectElements(allElementIds)
      }
      return
    }

    // Arrow keys - Nudge selected element
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && hasSelection) {
      e.preventDefault()
      const nudgeAmount = e.shiftKey ? 10 : 1
      let deltaX = 0
      let deltaY = 0

      switch (e.key) {
        case 'ArrowUp':
          deltaY = -nudgeAmount
          break
        case 'ArrowDown':
          deltaY = nudgeAmount
          break
        case 'ArrowLeft':
          deltaX = -nudgeAmount
          break
        case 'ArrowRight':
          deltaX = nudgeAmount
          break
      }

      // Nudge all selected elements
      const idsToNudge = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
      idsToNudge.forEach((id) => {
        const element = props.sceneStore.elements().find((el) => el.id === id)
        if (element && !element.locked) {
          const updates: Record<string, number> = {
            x: element.x + deltaX,
            y: element.y + deltaY,
          }
          // For line/arrow, also update x2/y2
          if (element.type === 'line' || element.type === 'arrow') {
            const lineEl = element as LineElement | ArrowElement
            updates.x2 = lineEl.x2 + deltaX
            updates.y2 = lineEl.y2 + deltaY
          }
          props.sceneStore.updateElement(id, updates)
        }
      })
      return
    }
  }

  // Register keyboard listener
  onMount(() => {
    document.addEventListener('keydown', handleKeyDown)
  })

  // Cleanup on component unmount
  onCleanup(() => {
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId)
    }
    pauseAllMedia()
    resizeObserver?.disconnect()
    adapter?.clearTargets()
    document.removeEventListener('keydown', handleKeyDown)
    document.removeEventListener('mousemove', handleDragMove)
    document.removeEventListener('mouseup', handleDragEnd)
    document.removeEventListener('mousemove', handleResizeMove)
    document.removeEventListener('mouseup', handleResizeEnd)
    document.removeEventListener('mousemove', handleRotateMove)
    document.removeEventListener('mouseup', handleRotateEnd)
    document.removeEventListener('mousemove', handlePathPointDragMove)
    document.removeEventListener('mouseup', handlePathPointDragEnd)
  })

  /**
   * Bind an element wrapper's style in an effect of its own, writing only the
   * keys that changed. Solid writes a wrapper's class list and style in one
   * effect and sets every style key again whenever that effect runs: selecting
   * an element (a class change) would put its base `transform` back over the
   * one the adapter drew at the playhead, so it jumped from under the pointer
   * mid-click and the click landed on the stage.
   */
  const bindWrapperStyle = (el: HTMLElement, styleOf: () => Record<string, string>) => {
    let prev: Record<string, string> = {}
    createRenderEffect(() => {
      const next = styleOf()
      for (const key in prev) if (!(key in next)) el.style.removeProperty(key)
      for (const key in next) if (next[key] !== prev[key]) el.style.setProperty(key, next[key])
      prev = next
    })
  }

  const getElementStyle = (element: SceneElement) => {
    // Use left/top for base positioning, transform for animation effects
    // Animation x/y values are OFFSETS from the base position
    const base: Record<string, string> = {
      position: 'absolute',
      left: `${element.x}px`,
      top: `${element.y}px`,
      width: `${element.width}px`,
      height: `${element.height}px`,
      transform: `rotate(${element.rotation}deg)`,
      opacity: String(element.opacity),
      visibility: element.visible ? 'visible' : 'hidden',
      cursor: element.locked ? 'not-allowed' : 'pointer',
      'transform-origin': 'center center',
    }
    const blend = cssBlendFor(element.blendMode)
    if (blend) base['mix-blend-mode'] = blend

    switch (element.type) {
      case 'rect': {
        const rect = element as RectElement
        base.background = fillToCss(rect.fill)
        base.border = rect.strokeWidth > 0 ? `${rect.strokeWidth}px solid ${rect.stroke}` : 'none'
        base['border-radius'] = `${rect.borderRadius}px`
        break
      }
      case 'circle': {
        const circle = element as CircleElement
        base.background = fillToCss(circle.fill)
        base.border = circle.strokeWidth > 0 ? `${circle.strokeWidth}px solid ${circle.stroke}` : 'none'
        base['border-radius'] = '50%'
        break
      }
      case 'text': {
        const text = element as TextElement
        base.background = 'transparent'
        base.color = text.fill
        base['font-size'] = `${text.fontSize}px`
        base['font-family'] = text.fontFamily
        base['font-weight'] = String(text.fontWeight)
        base['text-align'] = text.textAlign
        base.display = 'flex'
        base['align-items'] = 'center'
        base['justify-content'] = text.textAlign === 'center' ? 'center' : text.textAlign === 'right' ? 'flex-end' : 'flex-start'
        break
      }
      case 'line': {
        // For line, we use the bounding box as the container
        const line = element as LineElement
        const minX = Math.min(line.x, line.x2)
        const minY = Math.min(line.y, line.y2)
        const maxX = Math.max(line.x, line.x2)
        const maxY = Math.max(line.y, line.y2)
        const padding = line.strokeWidth / 2
        base.left = `${minX - padding}px`
        base.top = `${minY - padding}px`
        base.width = `${maxX - minX + line.strokeWidth}px`
        base.height = `${Math.max(maxY - minY + line.strokeWidth, line.strokeWidth)}px`
        base.background = 'transparent'
        base.overflow = 'visible'
        break
      }
      case 'arrow': {
        // For arrow, similar to line but with extra padding for arrowheads
        const arrow = element as ArrowElement
        const minX = Math.min(arrow.x, arrow.x2)
        const minY = Math.min(arrow.y, arrow.y2)
        const maxX = Math.max(arrow.x, arrow.x2)
        const maxY = Math.max(arrow.y, arrow.y2)
        const padding = Math.max(arrow.strokeWidth / 2, arrow.headSize)
        base.left = `${minX - padding}px`
        base.top = `${minY - padding}px`
        base.width = `${maxX - minX + padding * 2}px`
        base.height = `${Math.max(maxY - minY + padding * 2, padding * 2)}px`
        base.background = 'transparent'
        base.overflow = 'visible'
        break
      }
      case 'image': {
        const img = element as ImageElement
        base.background = 'transparent'
        base.overflow = 'hidden'
        if (!img.src) {
          // Placeholder style when no image
          base.background = '#333'
          base.border = '2px dashed #666'
        }
        break
      }
      case 'group': {
        base.background = 'transparent'
        base.overflow = 'visible'
        break
      }
      case 'audio': {
        // Non-visual element shown as a speaker badge in the editor.
        base.background = 'rgba(74, 158, 255, 0.12)'
        base.border = '1px solid rgba(74, 158, 255, 0.5)'
        base['border-radius'] = '6px'
        base.display = 'flex'
        base['align-items'] = 'center'
        base['justify-content'] = 'center'
        base['font-size'] = '18px'
        break
      }
      case 'video': {
        const video = element as VideoElement
        base.background = 'transparent'
        base.overflow = 'hidden'
        if (video.borderRadius) {
          base['border-radius'] = `${video.borderRadius}px`
        }
        if (!video.src) {
          base.background = '#222'
          base.border = '2px dashed #666'
          base.display = 'flex'
          base['align-items'] = 'center'
          base['justify-content'] = 'center'
        }
        break
      }
    }

    return base
  }

  // Get child elements of a group
  const getGroupChildren = (group: GroupElement): SceneElement[] => {
    return props.sceneStore.elements().filter((el) => group.childIds.includes(el.id))
  }

  // Check if element is a child of any group (should not render at top level)
  const isGroupChild = (elementId: string): boolean => {
    return props.sceneStore.elements().some(
      (el) => el.type === 'group' && (el as GroupElement).childIds.includes(elementId)
    )
  }

  const getLineSvgPath = (element: LineElement) => {
    const minX = Math.min(element.x, element.x2)
    const minY = Math.min(element.y, element.y2)
    const padding = element.strokeWidth / 2
    // Coordinates relative to the container
    const x1 = element.x - minX + padding
    const y1 = element.y - minY + padding
    const x2 = element.x2 - minX + padding
    const y2 = element.y2 - minY + padding
    return { x1, y1, x2, y2 }
  }

  const getArrowSvgPath = (element: ArrowElement) => {
    const minX = Math.min(element.x, element.x2)
    const minY = Math.min(element.y, element.y2)
    const padding = Math.max(element.strokeWidth / 2, element.headSize)
    // Coordinates relative to the container
    const x1 = element.x - minX + padding
    const y1 = element.y - minY + padding
    const x2 = element.x2 - minX + padding
    const y2 = element.y2 - minY + padding
    return { x1, y1, x2, y2 }
  }

  /**
   * Lines, arrows and paths are picked by their drawn shape, not their box (see
   * utils/stroke-hit.ts): the box takes no pointer events, and an invisible copy
   * of the geometry with a stroke at least a few screen pixels wide does. Used
   * by the DOM preview and by the Canvas/SVG hit layer alike.
   */
  const strokeHitWrapperStyle = (element: SceneElement): Record<string, string> =>
    STROKE_HIT_TYPES.has(element.type) ? { 'pointer-events': 'none' } : {}
  const strokeHitShape = (element: SceneElement) => {
    if (!STROKE_HIT_TYPES.has(element.type)) return null
    const svgProps = {
      class: 'stroke-hit-shape',
      width: '100%',
      height: '100%',
      style: { position: 'absolute', top: '0', left: '0', overflow: 'visible', 'pointer-events': 'none' } as Record<string, string>,
    }
    if (element.type === 'line' || element.type === 'arrow') {
      const l = element as LineElement | ArrowElement
      const c = element.type === 'line' ? getLineSvgPath(l as LineElement) : getArrowSvgPath(l as ArrowElement)
      // An arrow's heads are wider than its shaft; pick them too.
      const drawn = element.type === 'arrow' ? Math.max(l.strokeWidth, (l as ArrowElement).headSize) : l.strokeWidth
      return (
        <svg {...svgProps}>
          <line
            x1={c.x1}
            y1={c.y1}
            x2={c.x2}
            y2={c.y2}
            stroke="transparent"
            stroke-width={hitStrokeWidth(drawn, previewScale())}
            stroke-linecap="round"
            pointer-events="stroke"
          />
        </svg>
      )
    }
    const path = element as PathElement
    const d = () => {
      props.store.tracks()
      const v = props.store.state.timeline?.getStateAtTime(props.store.currentTime()).values.get(element.name)?.get('d')
      return typeof v === 'string' ? v : path.d
    }
    return (
      <svg {...svgProps}>
        <path
          d={d()}
          fill="transparent"
          stroke="transparent"
          stroke-width={hitStrokeWidth(path.strokeWidth, previewScale())}
          stroke-linecap="round"
          stroke-linejoin="round"
          pointer-events={hitPointerEvents(path.fill)}
        />
      </svg>
    )
  }

  // Render SVG element for SVG renderer
  // Use transform-box and transform-origin CSS to make SVG transforms behave like CSS
  const svgTransformStyle = 'transform-box: fill-box; transform-origin: center;'
  /** SVG node style: the transform box, the base rotation, and the blend mode when set. */
  const svgStyle = (element: SceneElement) => {
    const blend = cssBlendFor(element.blendMode)
    const turn = element.rotation ? ` transform: rotate(${element.rotation}deg);` : ''
    return `${svgTransformStyle}${turn}${blend ? ` mix-blend-mode: ${blend};` : ''}`
  }

  /**
   * A path's style: it turns about the centre of the element's box, as the DOM
   * and Canvas renderers turn it, not about its outline's centre (a star's
   * outline is not centred in its box). Path coordinates start at the box's
   * corner, so the centre is half the box in the path's own units.
   */
  const svgPathStyle = (path: PathElement) =>
    svgStyle(path).replace(svgTransformStyle, `transform-box: view-box; transform-origin: ${path.width / 2}px ${path.height / 2}px;`)

  const renderSVGElement = (element: SceneElement) => {
    switch (element.type) {
      case 'group':
        // An invisible anchor: tracks animate it, and its children (drawn on
        // the stage after it) follow it through the adapter's parenting.
        return (
          <rect
            data-element-id={element.id}
            x={element.x}
            y={element.y}
            width={element.width}
            height={element.height}
            fill="none"
            stroke="none"
            pointer-events="none"
          />
        )
      case 'rect': {
        const rect = element as RectElement
        return (
          <rect
            data-element-id={element.id}
            x={rect.x}
            y={rect.y}
            width={rect.width}
            height={rect.height}
            rx={rect.borderRadius}
            fill={typeof rect.fill === 'string' ? rect.fill : 'none'}
            stroke={rect.stroke}
            stroke-width={rect.strokeWidth}
            opacity={rect.opacity}
            style={svgStyle(element)}
          />
        )
      }
      case 'circle': {
        const circle = element as CircleElement
        const cx = circle.x + circle.width / 2
        const cy = circle.y + circle.height / 2
        return (
          <ellipse
            data-element-id={element.id}
            cx={cx}
            cy={cy}
            rx={circle.width / 2}
            ry={circle.height / 2}
            fill={typeof circle.fill === 'string' ? circle.fill : 'none'}
            stroke={circle.stroke}
            stroke-width={circle.strokeWidth}
            opacity={circle.opacity}
            style={svgStyle(element)}
          />
        )
      }
      case 'text': {
        const text = element as TextElement
        return (
          <text
            data-element-id={element.id}
            x={text.x}
            y={text.y + text.fontSize * 0.8}
            font-size={`${text.fontSize}px`}
            font-family={text.fontFamily}
            font-weight={text.fontWeight}
            fill={typeof text.fill === 'string' ? text.fill : 'none'}
            opacity={text.opacity}
            style={svgStyle(element)}
          >
            {text.text}
          </text>
        )
      }
      case 'line': {
        const line = element as LineElement
        return (
          <line
            data-element-id={element.id}
            x1={line.x}
            y1={line.y}
            x2={line.x2}
            y2={line.y2}
            stroke={line.stroke}
            stroke-width={line.strokeWidth}
            stroke-linecap={line.lineCap}
            opacity={line.opacity}
            style={svgStyle(element)}
          />
        )
      }
      case 'path': {
        const path = element as PathElement
        // The group places the path; the path's own style holds its turn (about
        // its centre) and is what the adapter animates. On the path itself, an
        // animated style.transform would replace a position held in its
        // transform attribute, and the path would jump to the stage's corner.
        return (
          <g transform={`translate(${path.x}, ${path.y})`}>
            <path
              data-element-id={element.id}
              d={path.d}
              fill={typeof path.fill === 'string' ? path.fill : 'none'}
              stroke={path.stroke}
              stroke-width={path.strokeWidth}
              opacity={path.opacity}
              style={svgPathStyle(path)}
            />
          </g>
        )
      }
      default:
        return null
    }
  }

  /**
   * The selection chrome inside the camera layer: resize and rotation handles,
   * and a free path's control points. Shared by every renderer: the DOM
   * preview draws it among its elements, the Canvas and SVG previews in their
   * hit layer, so the same handles work whichever renderer is on.
   */
  const chromeInCamera = () => (
    <>
      {/* Resize handles for selected element (free paths use control points;
          parametric polygon/star paths get box handles). */}
      <Show when={props.sceneStore.selectedElement() && !props.sceneStore.selectedElement()?.locked && (props.sceneStore.selectedElement()?.type !== 'path' || !!(props.sceneStore.selectedElement() as PathElement | undefined)?.shape)}>
        {(() => {
          const element = props.sceneStore.selectedElement()!
          // Handles sit on the drawn pose at the playhead, not the base box.
          const pose = poseOf(element)
          const handles = getResizeHandles(element, pose)
          const rotationHandle = getRotationHandle(element, pose)
          return (
            <>
              <For each={handles}>
                {(h) => (
                  <div
                    class="resize-handle"
                    classList={{
                      'resize-handle-endpoint': element.type === 'line' || element.type === 'arrow',
                    }}
                    style={{
                      position: 'absolute',
                      left: `${h.x - 5}px`,
                      top: `${h.y - 5}px`,
                      width: '10px',
                      height: '10px',
                      cursor: h.cursor,
                    }}
                    onMouseDown={(e) => handleResizeStart(element.id, h.handle, e)}
                  />
                )}
              </For>
              {/* Rotation handle */}
              <Show when={rotationHandle}>
                {(() => {
                  const { edge, handle: rh } = rotationHandle!
                  // The line runs from the drawn top edge out to the handle,
                  // turned with the element (a div grows down, so 90° less).
                  const lineAngle = (Math.atan2(rh.y - edge.y, rh.x - edge.x) * 180) / Math.PI - 90
                  return (
                    <>
                      {/* Line from element to rotation handle */}
                      <div
                        class="rotation-line"
                        style={{
                          position: 'absolute',
                          left: `${edge.x}px`,
                          top: `${edge.y}px`,
                          width: '1px',
                          height: `${Math.max(0, Math.hypot(rh.x - edge.x, rh.y - edge.y) - 5)}px`,
                          background: '#4a9eff',
                          'transform-origin': '0 0',
                          transform: `rotate(${lineAngle}deg)`,
                        }}
                      />
                      {/* Rotation handle */}
                      <div
                        class="rotation-handle"
                        style={{
                          position: 'absolute',
                          left: `${rh.x - 6}px`,
                          top: `${rh.y - 6}px`,
                          width: '12px',
                          height: '12px',
                          cursor: 'crosshair',
                        }}
                        onMouseDown={(e) => handleRotateStart(element.id, e)}
                      />
                    </>
                  )
                })()}
              </Show>
            </>
          )
        })()}
      </Show>

      {/* Path control points — free paths only (polygon/star resize as boxes). */}
      <Show when={props.sceneStore.selectedElement()?.type === 'path' && !(props.sceneStore.selectedElement() as PathElement | undefined)?.shape && selectedPathData()}>
        {(() => {
          const element = props.sceneStore.selectedElement() as PathElement
          const pathData = selectedPathData()!
          const controlLines = getControlLines(pathData.commands, pathData.points)
          // Points are in the path's own units; draw them where the pose puts them.
          const pose = poseOf(element)
          const box = transformBox(element)
          const onStage = (x: number, y: number) => poseToStage(box, pose, { x: element.x + x, y: element.y + y })

          return (
            <svg
              class="path-control-overlay"
              style={{
                position: 'absolute',
                left: '0px',
                top: '0px',
                width: '1px',
                height: '1px',
                overflow: 'visible',
                'pointer-events': 'none',
              }}
            >
              {/* Control lines */}
              <For each={controlLines}>
                {(line) => (
                  <line
                    x1={onStage(line.x1, line.y1).x}
                    y1={onStage(line.x1, line.y1).y}
                    x2={onStage(line.x2, line.y2).x}
                    y2={onStage(line.x2, line.y2).y}
                    stroke="#4a9eff"
                    stroke-width="1"
                    stroke-dasharray="3,3"
                  />
                )}
              </For>

              {/* Control points */}
              <For each={pathData.points}>
                {(point) => (
                  <circle
                    cx={onStage(point.x, point.y).x}
                    cy={onStage(point.x, point.y).y}
                    r={point.type === 'anchor' ? 5 : 4}
                    fill={point.type === 'anchor' ? '#4a9eff' : '#fff'}
                    stroke={point.type === 'anchor' ? '#fff' : '#4a9eff'}
                    stroke-width="2"
                    style={{
                      cursor: 'move',
                      'pointer-events': 'all',
                    }}
                    onMouseDown={(e) =>
                      handlePathPointDragStart(
                        element.id,
                        point.id,
                        point,
                        pathData.commands,
                        pathData.points,
                        e
                      )
                    }
                  />
                )}
              </For>
            </svg>
          )
        })()}
      </Show>

    </>
  )

  /**
   * The stage overlays outside the camera layer: alignment guides, rulers and
   * user guides, the camera pan overlay and the pen tool. Shared by every
   * renderer, like the chrome.
   */
  const stageOverlays = () => (
    <>
      {/* Pivot crosshair of the selected element, when it is not the centre. */}
      <Show when={selectedPivot()}>
        {(pivot) => (
          <svg class="preview-motion-trail" width="100%" height="100%" aria-hidden="true">
            <g transform={svgCameraTransform()} stroke="#ff4fd8" stroke-width={1.5 / previewScale()} fill="none">
              <circle cx={pivot().x} cy={pivot().y} r={5 / previewScale()} />
              <line x1={pivot().x - 9 / previewScale()} y1={pivot().y} x2={pivot().x + 9 / previewScale()} y2={pivot().y} />
              <line x1={pivot().x} y1={pivot().y - 9 / previewScale()} x2={pivot().x} y2={pivot().y + 9 / previewScale()} />
            </g>
          </svg>
        )}
      </Show>
      {/* Motion trail of the selected element, in stage space under the camera. */}
      <Show when={motionTrail()}>
        {(trail) => (
          <svg class="preview-motion-trail" width="100%" height="100%" aria-hidden="true">
            <g transform={svgCameraTransform()}>
              <path d={trail().d} fill="none" stroke="#ff9f43" stroke-width={1.5 / previewScale()} stroke-dasharray={`${4 / previewScale()} ${3 / previewScale()}`} />
              <For each={trail().keys}>
                {(k) => <circle cx={k.x} cy={k.y} r={3.5 / previewScale()} fill="#ff9f43" stroke="#1e1e1e" stroke-width={1 / previewScale()} />}
              </For>
            </g>
          </svg>
        )}
      </Show>
      {/* Alignment guides shown while a snap catches during drag (artboard space). */}
      <Show when={guideX() !== null}>
        <div class="preview-guide preview-guide-v" style={{ left: `${guideX()}px` }} />
      </Show>
      <Show when={guideY() !== null}>
        <div class="preview-guide preview-guide-h" style={{ top: `${guideY()}px` }} />
      </Show>
      {/* Rulers + persistent user guides (drag out of a ruler; drop off-stage to remove). */}
      <Show when={showRulers()}>
        <div class="preview-ruler preview-ruler-h" onMouseDown={(e) => createGuideFromRuler('x', e)} title="Drag down for a vertical guide" />
        <div class="preview-ruler preview-ruler-v" onMouseDown={(e) => createGuideFromRuler('y', e)} title="Drag right for a horizontal guide" />
        <For each={guidesX()}>
          {(gx, i) => (
            <div
              class="preview-user-guide preview-user-guide-v"
              style={{ left: `${gx}px` }}
              onMouseDown={(e) => startGuideDrag('x', i(), e)}
            />
          )}
        </For>
        <For each={guidesY()}>
          {(gy, i) => (
            <div
              class="preview-user-guide preview-user-guide-h"
              style={{ top: `${gy}px` }}
              onMouseDown={(e) => startGuideDrag('y', i(), e)}
            />
          )}
        </For>
      </Show>
      {/* Camera pan overlay: covers the stage while "✋ Pan" is on, so dragging
          pans the camera instead of hitting elements. Zoom/rotate stay numeric. */}
      <Show when={cameraPanMode() && props.store.hasCamera()}>
        <div
          class="preview-camera-pan-overlay"
          onMouseDown={handleCameraPanStart}
          title="Drag to pan the camera"
        >
          <span class="preview-camera-pan-hint">✋ Drag to pan · keyframes at the playhead</span>
        </div>
      </Show>
      {/* Brush: capture drags and draw the stroke being drawn. */}
      <Show when={brushMode()}>
        <div
          class="preview-pen-overlay preview-brush-overlay"
          onMouseDown={handleBrushMouseDown}
          onMouseMove={handleBrushMouseMove}
          onMouseUp={finishBrushStroke}
          onMouseLeave={finishBrushStroke}
        >
          <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
            <polyline
              points={brushPoints().map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#4a9eff"
              stroke-width={3}
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </div>
      </Show>
      {/* Pen tool: capture clicks and draw the in-progress path + handles. */}
      <Show when={penMode()}>
        <div
          class="preview-pen-overlay"
          onMouseDown={handlePenMouseDown}
          onMouseMove={handlePenMouseMove}
          onMouseUp={handlePenMouseUp}
          onDblClick={() => finishPen(false)}
        >
          <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
            {/* Committed path + rubber-band to the cursor. */}
            <path
              d={buildPenPath(penCursor() ? [...penNodes(), penCursor()!] : penNodes(), false)}
              fill="none"
              stroke="#4a9eff"
              stroke-width={1.5}
            />
            {/* Bezier handle lines + dots. */}
            <For each={penNodes()}>
              {(n) => (
                <>
                  <Show when={n.hIn}>
                    <line x1={n.x} y1={n.y} x2={n.hIn!.x} y2={n.hIn!.y} stroke="#888" stroke-width={1} />
                    <circle cx={n.hIn!.x} cy={n.hIn!.y} r={2.5} fill="#888" />
                  </Show>
                  <Show when={n.hOut}>
                    <line x1={n.x} y1={n.y} x2={n.hOut!.x} y2={n.hOut!.y} stroke="#888" stroke-width={1} />
                    <circle cx={n.hOut!.x} cy={n.hOut!.y} r={2.5} fill="#888" />
                  </Show>
                </>
              )}
            </For>
            {/* Anchor dots; first one highlights when the cursor can close it. */}
            <For each={penNodes()}>
              {(n, i) => (
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={i() === 0 ? (penNearFirst() ? 6 : 4) : 3}
                  fill={i() === 0 ? (penNearFirst() ? '#22d3ee' : '#4a9eff') : '#fff'}
                  stroke="#4a9eff"
                  stroke-width={1.5}
                />
              )}
            </For>
          </svg>
          <span class="preview-pen-hint">
            {penNearFirst()
              ? '✒️ Click to close the path'
              : '✒️ Click to add points · drag for curves (Alt = corner) · drag points/handles to adjust · Enter finish · Backspace undo · Esc cancel'}
          </span>
        </div>
      </Show>
    </>
  )

  /**
   * The Canvas and SVG previews draw into one surface, so nothing in them takes
   * the pointer. This layer sits over the drawing with a transparent box per
   * element (and per group child), carrying the same handlers and `data-element-id`
   * as the DOM preview's elements. It is registered with the DOM adapter as the
   * stage, so the boxes follow the animation and the camera exactly as the
   * drawing does, and the chrome and overlays are the DOM preview's own.
   */
  const hitLayer = () => (
    <div
      class="preview-hit-layer"
      ref={(el) => {
        canvasRef = el
        // Register the boxes once mounted, and place them for the current frame.
        setTimeout(() => {
          registerDOMElements()
          applyStateToRenderer()
        }, 0)
      }}
      onClick={handleCanvasClick}
    >
      <Show when={showGrid()}>
        <div class="preview-grid" style={{ 'background-size': `${GRID_SIZE}px ${GRID_SIZE}px` }} />
      </Show>
      <div class="preview-camera-layer" data-element-id="__camera__" data-tinyfly="Camera">
        <For each={props.sceneStore.elements().filter((el) => !isGroupChild(el.id))}>
          {(element) => (
            <div
              class="preview-element preview-hit"
              classList={{
                selected: (element.type !== 'path' || !!(element as PathElement).shape) && (props.sceneStore.state.selectedElementId === element.id || props.sceneStore.state.selectedElementIds.includes(element.id)),
                locked: element.locked,
                dragging: isDragging() && dragState()?.elementId === element.id,
              }}
              data-element-id={element.id}
              data-element-type={element.type}
              data-tinyfly={element.name}
              ref={(el) => bindWrapperStyle(el, () => ({ ...getElementStyle(element), ...strokeHitWrapperStyle(element) }))}
              onMouseDown={(e) => !element.locked && handleDragStart(element.id, e)}
              onClick={(e) => !element.locked && !isDragging() && handleElementClick(element.id, e)}
              onDblClick={(e) => {
                if (element.type === 'symbol' && props.onEditSymbol) {
                  e.stopPropagation()
                  props.onEditSymbol((element as SymbolInstanceElement).symbolId)
                }
              }}
            >
              {strokeHitShape(element)}
              <Show when={element.type === 'group'}>
                <For each={getGroupChildren(element as GroupElement)}>
                  {(child) => (
                    <div
                      class="preview-element preview-hit group-child"
                      classList={{
                        selected: props.sceneStore.state.selectedElementId === child.id,
                        dragging: isDragging() && dragState()?.elementId === child.id,
                      }}
                      data-element-id={child.id}
                      data-tinyfly={child.name}
                      ref={(el) => bindWrapperStyle(el, () => getElementStyle(child))}
                      onMouseDown={(e) => {
                        e.stopPropagation()
                        if (!child.locked) handleDragStart(child.id, e)
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (!child.locked && !isDragging()) handleElementClick(child.id, e)
                      }}
                    />
                  )}
                </For>
              </Show>
            </div>
          )}
        </For>
        {chromeInCamera()}
      </div>
      {stageOverlays()}
    </div>
  )

  return (
    <div
      class="preview-panel"
      classList={{ maximized: maximized(), 'has-scroll-preview': scrollPreview() }}
    >
      <div class="preview-header">
        <span>Preview</span>
        <select
          class="renderer-select"
          value={rendererType()}
          onChange={(e) => setRendererType(e.currentTarget.value as RendererType)}
          title="Switch renderer"
        >
          <option value="dom">DOM</option>
          <option value="canvas">Canvas</option>
          <option value="svg">SVG</option>
        </select>
        <span class="preview-element-count">
          {props.sceneStore.elementCount()} elements
        </span>
        <button
          class="preview-scroll-btn"
          classList={{ active: scrollPreview() }}
          onClick={toggleScrollPreview}
          title="Preview this scene as a scroll-driven animation"
          disabled={!props.store.state.timeline}
        >
          ⇅ Scroll
        </button>
        <button
          class="preview-camera-btn"
          classList={{ active: props.store.hasCamera() }}
          onClick={() => (props.store.hasCamera() ? props.store.removeCamera() : props.store.addCamera())}
          title={props.store.hasCamera() ? 'Remove the camera' : 'Add a camera (pan / zoom / rotate the whole stage)'}
          disabled={!props.store.state.timeline}
        >
          🎥 Camera
        </button>
        <Show when={props.store.hasCamera()}>
          <button
            class="preview-camera-btn"
            classList={{ active: cameraPanMode() }}
            onClick={() => setCameraPanMode((m) => !m)}
            title="Drag the stage to pan the camera (keyframes at the playhead). Zoom/rotate in the Properties panel."
          >
            ✋ Pan
          </button>
        </Show>
        <button
          class="preview-camera-btn preview-autokey-btn"
          classList={{ active: autoKey() }}
          onClick={() => setAutoKey((a) => !a)}
          title="Auto-key: moving, rotating or resizing an element on the stage keys its x / y / rotate / scale at the playhead (Alt-resize scales about the pivot)"
          aria-pressed={autoKey()}
          disabled={!props.store.state.timeline}
        >
          ⏺ Auto-key
        </button>
        <button
          class="preview-camera-btn"
          classList={{ active: showTrail() }}
          onClick={() => setShowTrail((t) => !t)}
          title="Motion trail: show the selected element's path over the timeline, with a dot per keyframe"
          aria-pressed={showTrail()}
        >
          〰 Trail
        </button>
        <Show when={rendererType() === 'canvas'}>
          <button
            class="preview-camera-btn"
            classList={{ active: onionSkin() }}
            onClick={() => setOnionSkin((o) => !o)}
            title="Onion skin: show faint ghost frames before and after the playhead (Canvas renderer)"
          >
            🧅 Onion
          </button>
          <Show when={onionSkin()}>
            <span class="preview-onion-settings">
              <select
                value={onionFrames()}
                onChange={(e) => setOnionFrames(Number(e.currentTarget.value))}
                title="Ghost frames on each side of the playhead"
                aria-label="Onion skin frames"
              >
                <For each={ONION_FRAME_CHOICES}>{(n) => <option value={n}>{n}×</option>}</For>
              </select>
              <select
                value={onionStep()}
                onChange={(e) => setOnionStep(Number(e.currentTarget.value))}
                title="Time between ghost frames"
                aria-label="Onion skin spacing"
              >
                <For each={ONION_STEP_CHOICES}>{(ms) => <option value={ms}>{ms} ms</option>}</For>
              </select>
              <label title="Tint ghosts: red before the playhead, green after">
                <input type="checkbox" checked={onionTinted()} onChange={(e) => setOnionTinted(e.currentTarget.checked)} />
                Tint
              </label>
            </span>
          </Show>
        </Show>
        <Show when={true}>
          <button
            class="preview-camera-btn"
            classList={{ active: showGrid() }}
            onClick={() => setShowGrid((g) => !g)}
            title={`Toggle a ${GRID_SIZE}px grid overlay`}
          >
            ▦ Grid
          </button>
          <button
            class="preview-camera-btn"
            classList={{ active: snapEnabled() }}
            onClick={() => setSnapEnabled((s) => !s)}
            title="Snap dragged elements to the grid, other elements' edges/centre, and the artboard centre"
          >
            🧲 Snap
          </button>
          <button
            class="preview-camera-btn"
            classList={{ active: showRulers() }}
            onClick={() => setShowRulers((r) => !r)}
            title="Show rulers — drag out guide lines that elements snap to (drop off-stage to remove)"
          >
            📏 Rulers
          </button>
          <button
            class="preview-camera-btn"
            classList={{ active: penMode() }}
            onClick={() => (penMode() ? (cancelPen(), setPenMode(false)) : (stopBrush(), setPenMode(true)))}
            title="Pen tool — click to place points, click-drag for curves, click the first point (or Enter) to finish, Esc to cancel"
          >
            ✒️ Pen
          </button>
          <button
            class="preview-camera-btn preview-brush-btn"
            classList={{ active: brushMode() }}
            onClick={() => (brushMode() ? stopBrush() : (cancelPen(), setPenMode(false), setBrushMode(true)))}
            title="Brush — drag to draw a freehand stroke; it is smoothed into a path you can edit. Esc to stop"
          >
            🖌️ Brush
          </button>
        </Show>
        <span class="preview-zoom-controls" title="View zoom (editor only). Ctrl/⌘+wheel zooms at the cursor; middle-drag or Space+drag pans.">
          <button class="preview-zoom-btn" onClick={() => zoomViewAt(view().zoom / ZOOM_STEP)} title="Zoom out (Ctrl/⌘ −)" aria-label="Zoom out">−</button>
          <button class="preview-zoom-label" onClick={fitView} title="Fit the stage in the window (Ctrl/⌘ 0)" aria-label="Fit stage">
            {zoomLabel(previewScale())}
          </button>
          <button class="preview-zoom-btn" onClick={() => zoomViewAt(view().zoom * ZOOM_STEP)} title="Zoom in (Ctrl/⌘ +)" aria-label="Zoom in">+</button>
        </span>
        <button
          class="preview-maximize-btn"
          onClick={toggleMaximized}
          title={maximized() ? 'Restore preview (Esc)' : 'Maximize preview'}
        >
          {maximized() ? '🗗 Restore' : '⛶ Maximize'}
        </button>
      </div>
      <Show when={maximized()}>
        <div class="preview-maximized-controls">
          <button onClick={() => (props.store.isPlaying() ? props.store.pause() : props.store.play())} title="Play/Pause">
            {props.store.isPlaying() ? '❚❚' : '▶'}
          </button>
          <button onClick={() => props.store.stop()} title="Stop">■</button>
          <button onClick={toggleMaximized} title="Exit maximize (Esc)">✕</button>
        </div>
      </Show>
      <div
        class="preview-container"
        classList={{ 'is-panning': isViewPanning(), 'space-held': spaceHeld() }}
        ref={containerRef}
        style={{
          '--preview-scale': String(previewScale()),
          '--preview-pan-x': `${view().panX}px`,
          '--preview-pan-y': `${view().panY}px`,
        }}
        onWheel={handleViewWheel}
      >
        {/* DOM Renderer */}
        <Show when={rendererType() === 'dom'}>
          <div class="preview-canvas" ref={canvasRef} onClick={handleCanvasClick} style={{ width: `${artboardW()}px`, height: `${artboardH()}px`, background: artboardBg() }}>
          {/* Grid overlay (behind elements, in artboard space). */}
          <Show when={showGrid()}>
            <div
              class="preview-grid"
              style={{ 'background-size': `${GRID_SIZE}px ${GRID_SIZE}px` }}
            />
          </Show>
          {/* Camera layer: an animated "Camera" target transforms the whole stage.
              Identity (no transform) until camera tracks exist, so it's inert otherwise. */}
          <div class="preview-camera-layer" data-element-id="__camera__" data-tinyfly="Camera">
          <For each={props.sceneStore.elements().filter((el) => !isGroupChild(el.id))}>
            {(element) => (
              <div
                class="preview-element"
                classList={{
                  // Don't show selection box for free paths (they use control
                  // points); parametric polygon/star paths behave like boxes.
                  selected: (element.type !== 'path' || !!(element as PathElement).shape) && (props.sceneStore.state.selectedElementId === element.id ||
                           props.sceneStore.state.selectedElementIds.includes(element.id)),
                  locked: element.locked,
                  dragging: isDragging() && dragState()?.elementId === element.id,
                }}
                data-element-id={element.id}
                data-element-type={element.type}
                data-tinyfly={element.name}
                ref={(el) => bindWrapperStyle(el, () => ({ ...getElementStyle(element), ...strokeHitWrapperStyle(element) }))}
                onMouseDown={(e) => !element.locked && handleDragStart(element.id, e)}
                onClick={(e) => !element.locked && !isDragging() && handleElementClick(element.id, e)}
                onDblClick={(e) => {
                  if (element.type === 'symbol' && props.onEditSymbol) {
                    e.stopPropagation()
                    props.onEditSymbol((element as SymbolInstanceElement).symbolId)
                  }
                }}
              >
                {strokeHitShape(element)}
                <Show when={element.type === 'text'}>
                  {(element as TextElement).text}
                </Show>
                <Show when={element.type === 'map'}>
                  {/* Drawn by code, clipped to its box. */}
                  <canvas
                    class="map-canvas"
                    data-drawn-id={element.id}
                    style={{ position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', 'pointer-events': 'none' }}
                  />
                </Show>
                <Show when={element.type === 'chart'}>
                  {/* A chart, drawn by code into its box. */}
                  <canvas
                    class="chart-canvas"
                    data-drawn-id={element.id}
                    style={{ position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', 'pointer-events': 'none' }}
                  />
                </Show>
                <Show when={element.type === 'code'}>
                  {/* A code panel, drawn by code into its box. */}
                  <canvas
                    class="code-canvas"
                    data-drawn-id={element.id}
                    style={{ position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', 'pointer-events': 'none' }}
                  />
                </Show>
                <Show when={element.type === 'scene3d'}>
                  {/* A 3D scene, drawn through its camera into its box. */}
                  <canvas
                    class="scene3d-canvas"
                    data-drawn-id={element.id}
                    style={{ position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', 'pointer-events': 'none' }}
                  />
                </Show>
                <Show when={element.type === 'character'}>
                  {/* Drawn by code; the canvas reaches past the box for raised arms and lying down. */}
                  <canvas
                    class="character-canvas"
                    data-drawn-id={element.id}
                    style={{
                      position: 'absolute',
                      left: `${-element.height * CHARACTER_OVERFLOW.side}px`,
                      top: `${-element.height * CHARACTER_OVERFLOW.top}px`,
                      width: `${element.width + element.height * CHARACTER_OVERFLOW.side * 2}px`,
                      height: `${element.height * (1 + CHARACTER_OVERFLOW.top + CHARACTER_OVERFLOW.bottom)}px`,
                      'pointer-events': 'none',
                    }}
                  />
                </Show>
                <Show when={element.type === 'line'}>
                  {(() => {
                    const line = element as LineElement
                    const coords = getLineSvgPath(line)
                    return (
                      <svg
                        width="100%"
                        height="100%"
                        style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}
                      >
                        <line
                          x1={coords.x1}
                          y1={coords.y1}
                          x2={coords.x2}
                          y2={coords.y2}
                          stroke={line.stroke}
                          stroke-width={line.strokeWidth}
                          stroke-linecap={line.lineCap}
                        />
                      </svg>
                    )
                  })()}
                </Show>
                <Show when={element.type === 'arrow'}>
                  {(() => {
                    const arrow = element as ArrowElement
                    const coords = getArrowSvgPath(arrow)
                    const markerId = `arrow-${arrow.id}`
                    return (
                      <svg
                        width="100%"
                        height="100%"
                        style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}
                      >
                        <defs>
                          <marker
                            id={`${markerId}-end`}
                            markerWidth={arrow.headSize}
                            markerHeight={arrow.headSize}
                            refX={arrow.headSize - 1}
                            refY={arrow.headSize / 2}
                            orient="auto"
                            markerUnits="userSpaceOnUse"
                          >
                            <path
                              d={`M0,0 L0,${arrow.headSize} L${arrow.headSize},${arrow.headSize / 2} Z`}
                              fill={arrow.stroke}
                            />
                          </marker>
                          <marker
                            id={`${markerId}-start`}
                            markerWidth={arrow.headSize}
                            markerHeight={arrow.headSize}
                            refX={1}
                            refY={arrow.headSize / 2}
                            orient="auto"
                            markerUnits="userSpaceOnUse"
                          >
                            <path
                              d={`M${arrow.headSize},0 L${arrow.headSize},${arrow.headSize} L0,${arrow.headSize / 2} Z`}
                              fill={arrow.stroke}
                            />
                          </marker>
                        </defs>
                        <line
                          x1={coords.x1}
                          y1={coords.y1}
                          x2={coords.x2}
                          y2={coords.y2}
                          stroke={arrow.stroke}
                          stroke-width={arrow.strokeWidth}
                          marker-start={arrow.startHead ? `url(#${markerId}-start)` : undefined}
                          marker-end={arrow.endHead ? `url(#${markerId}-end)` : undefined}
                        />
                      </svg>
                    )
                  })()}
                </Show>
                <Show when={element.type === 'path'}>
                  {(() => {
                    const pathEl = element as PathElement
                    // For SVG paths, we need a string fill value
                    // If fill is a gradient object, fall back to 'transparent'
                    const svgFill = typeof pathEl.fill === 'string' ? pathEl.fill : 'transparent'
                    // Animated stroke dash (write-on): the DOM adapter styles the
                    // wrapping div, so the dash props are bound here on the <path>
                    // itself, read from the timeline at the current time.
                    const strokeDash = createMemo(() => {
                      props.store.tracks() // recompute when tracks are added/removed
                      const tl = props.store.state.timeline
                      const vals = tl?.getStateAtTime(props.store.currentTime()).values.get(element.name)
                      return {
                        dasharray: vals?.get('strokeDasharray') as number | undefined,
                        dashoffset: vals?.get('strokeDashoffset') as number | undefined,
                      }
                    })
                    // A `d` track (shape morph) drives the rendered path; otherwise
                    // fall back to the element's own path data.
                    const animatedD = createMemo(() => {
                      props.store.tracks()
                      const tl = props.store.state.timeline
                      const v = tl?.getStateAtTime(props.store.currentTime()).values.get(element.name)?.get('d')
                      return typeof v === 'string' ? v : pathEl.d
                    })
                    return (
                      <svg
                        width="100%"
                        height="100%"
                        style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}
                      >
                        <path
                          d={animatedD()}
                          fill={svgFill}
                          stroke={pathEl.stroke}
                          stroke-width={pathEl.strokeWidth}
                          stroke-linecap={pathEl.lineCap}
                          stroke-linejoin={pathEl.lineJoin}
                          stroke-dasharray={strokeDash().dasharray?.toString()}
                          stroke-dashoffset={strokeDash().dashoffset?.toString()}
                        />
                      </svg>
                    )
                  })()}
                </Show>
                <Show when={element.type === 'image'}>
                  {(() => {
                    const img = element as ImageElement
                    return img.src ? (
                      <img
                        src={img.src}
                        alt={img.name}
                        style={{
                          width: '100%',
                          height: '100%',
                          'object-fit': img.objectFit,
                          'pointer-events': 'none',
                        }}
                      />
                    ) : (
                      <div style={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        'align-items': 'center',
                        'justify-content': 'center',
                        color: '#666',
                        'font-size': '12px',
                      }}>
                        No image
                      </div>
                    )
                  })()}
                </Show>
                <Show when={element.type === 'audio'}>
                  {(() => {
                    const audio = element as AudioElement
                    return (
                      <>
                        <span style={{ 'pointer-events': 'none' }}>🔊</span>
                        <Show when={audio.src}>
                          <audio
                            preload="auto"
                            src={audio.src}
                            ref={(el) => registerMedia(audio.id, el)}
                            style={{ display: 'none' }}
                          />
                        </Show>
                      </>
                    )
                  })()}
                </Show>
                <Show when={element.type === 'video'}>
                  {(() => {
                    const video = element as VideoElement
                    return video.src ? (
                      <video
                        src={video.src}
                        preload="auto"
                        playsinline
                        ref={(el) => registerMedia(video.id, el)}
                        style={{
                          width: '100%',
                          height: '100%',
                          'object-fit': video.objectFit,
                          'pointer-events': 'none',
                        }}
                      />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', 'align-items': 'center', 'justify-content': 'center', color: '#666', 'font-size': '12px' }}>
                        🎬 No video
                      </div>
                    )
                  })()}
                </Show>
                <Show when={element.type === 'symbol'}>
                  {(() => {
                    const inst = element as SymbolInstanceElement
                    // Symbol-swap: with a swap set, the shown symbol follows the
                    // animated `swapIndex` at the playhead (reactive on currentTime
                    // only when a swap set exists, so plain instances stay static).
                    const shownId = () => {
                      if (!inst.swapSet || inst.swapSet.length === 0) return inst.symbolId
                      const tl = props.store.state.timeline
                      const idx = tl
                        ?.getStateAtTime(props.store.currentTime())
                        .values.get(inst.name)
                        ?.get('swapIndex')
                      return shownSymbolId(inst, typeof idx === 'number' ? idx : undefined)
                    }
                    const sym = () => props.projectStore.getSymbol(shownId())
                    const sx = () => {
                      const s = sym()
                      return s && s.width ? inst.width / s.width : 1
                    }
                    const sy = () => {
                      const s = sym()
                      return s && s.height ? inst.height / s.height : 1
                    }
                    const html = () => {
                      const s = sym()
                      if (!s) return ''
                      return s.elements
                        .filter((e) => e.visible)
                        .map((e) => generateElementHtml(e, ''))
                        .join('')
                    }
                    return (
                      <Show
                        when={sym()}
                        fallback={
                          <div class="symbol-missing" style={{ width: '100%', height: '100%', display: 'flex', 'align-items': 'center', 'justify-content': 'center', color: '#c0392b', 'font-size': '11px' }}>
                            ⚠ missing symbol
                          </div>
                        }
                      >
                        <div
                          class="symbol-instance-inner"
                          style={{
                            position: 'absolute',
                            left: '0',
                            top: '0',
                            width: `${sym()!.width}px`,
                            height: `${sym()!.height}px`,
                            'transform-origin': '0 0',
                            transform: `scale(${sx()}, ${sy()})`,
                            'pointer-events': 'none',
                          }}
                          innerHTML={html()}
                        />
                      </Show>
                    )
                  })()}
                </Show>
                <Show when={element.type === 'group'}>
                  {(() => {
                    const group = element as GroupElement
                    const children = getGroupChildren(group)
                    return (
                      <For each={children}>
                        {(child) => (
                          <div
                            class="preview-element group-child"
                            classList={{
                              selected: props.sceneStore.state.selectedElementId === child.id,
                              dragging: isDragging() && dragState()?.elementId === child.id,
                            }}
                            data-element-id={child.id}
                            data-tinyfly={child.name}
                            ref={(el) => bindWrapperStyle(el, () => getElementStyle(child))}
                            onMouseDown={(e) => {
                              e.stopPropagation()
                              if (!child.locked) handleDragStart(child.id, e)
                            }}
                            onClick={(e) => {
                              e.stopPropagation()
                              if (!child.locked && !isDragging()) handleElementClick(child.id, e)
                            }}
                          >
                            <Show when={child.type === 'text'}>
                              {(child as TextElement).text}
                            </Show>
                            <Show when={child.type === 'line'}>
                              {(() => {
                                const line = child as LineElement
                                const coords = getLineSvgPath(line)
                                return (
                                  <svg width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}>
                                    <line x1={coords.x1} y1={coords.y1} x2={coords.x2} y2={coords.y2} stroke={line.stroke} stroke-width={line.strokeWidth} stroke-linecap={line.lineCap} />
                                  </svg>
                                )
                              })()}
                            </Show>
                            <Show when={child.type === 'arrow'}>
                              {(() => {
                                const arrow = child as ArrowElement
                                const coords = getArrowSvgPath(arrow)
                                const markerId = `arrow-${arrow.id}`
                                return (
                                  <svg width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}>
                                    <defs>
                                      <marker id={`${markerId}-end`} markerWidth={arrow.headSize} markerHeight={arrow.headSize} refX={arrow.headSize - 1} refY={arrow.headSize / 2} orient="auto" markerUnits="userSpaceOnUse">
                                        <path d={`M0,0 L0,${arrow.headSize} L${arrow.headSize},${arrow.headSize / 2} Z`} fill={arrow.stroke} />
                                      </marker>
                                      <marker id={`${markerId}-start`} markerWidth={arrow.headSize} markerHeight={arrow.headSize} refX={1} refY={arrow.headSize / 2} orient="auto" markerUnits="userSpaceOnUse">
                                        <path d={`M${arrow.headSize},0 L${arrow.headSize},${arrow.headSize} L0,${arrow.headSize / 2} Z`} fill={arrow.stroke} />
                                      </marker>
                                    </defs>
                                    <line x1={coords.x1} y1={coords.y1} x2={coords.x2} y2={coords.y2} stroke={arrow.stroke} stroke-width={arrow.strokeWidth} marker-start={arrow.startHead ? `url(#${markerId}-start)` : undefined} marker-end={arrow.endHead ? `url(#${markerId}-end)` : undefined} />
                                  </svg>
                                )
                              })()}
                            </Show>
                            <Show when={child.type === 'image'}>
                              {(() => {
                                const img = child as ImageElement
                                return img.src ? (
                                  <img src={img.src} alt={img.name} style={{ width: '100%', height: '100%', 'object-fit': img.objectFit, 'pointer-events': 'none' }} />
                                ) : (
                                  <div style={{ width: '100%', height: '100%', display: 'flex', 'align-items': 'center', 'justify-content': 'center', color: '#666', 'font-size': '12px' }}>No image</div>
                                )
                              })()}
                            </Show>
                          </div>
                        )}
                      </For>
                    )
                  })()}
                </Show>
              </div>
            )}
          </For>

          {chromeInCamera()}

          {/* Show placeholder when no elements */}
          <Show when={props.sceneStore.elements().length === 0}>
            <div class="preview-placeholder">
              <p>No elements</p>
              <p class="hint">Add elements from the left panel</p>
            </div>
          </Show>
          </div>{/* /preview-camera-layer */}
          {stageOverlays()}
          </div>
        </Show>

        {/* Canvas Renderer */}
        <Show when={rendererType() === 'canvas'}>
          <div class="preview-canvas preview-canvas-renderer" style={{ width: `${artboardW()}px`, height: `${artboardH()}px`, background: artboardBg() }}>
            <canvas
              ref={(el) => {
                canvas2dRef = el
                // Render after canvas mounts
                setTimeout(() => {
                  registerCanvasElements()
                  // Apply animation state before rendering to position elements correctly
                  applyStateToRenderer()
                }, 0)
              }}
              width={artboardW()}
              height={artboardH()}
              style={{ width: '100%', height: '100%' }}
            />
            <Show when={props.sceneStore.elements().length === 0}>
              <div class="preview-placeholder">
                <p>No elements</p>
                <p class="hint">Add elements from the left panel</p>
              </div>
            </Show>
            <div class="renderer-badge">Canvas</div>
            {hitLayer()}
          </div>
        </Show>

        {/* SVG Renderer */}
        <Show when={rendererType() === 'svg'}>
          <div class="preview-canvas preview-svg-renderer" style={{ width: `${artboardW()}px`, height: `${artboardH()}px`, background: artboardBg() }}>
            <svg
              ref={(el) => {
                svgRef = el
                // Register elements after SVG mounts
                setTimeout(() => {
                  registerSVGElements()
                  applyStateToRenderer()
                }, 0)
              }}
              width="100%"
              height="100%"
              viewBox={`0 0 ${artboardW()} ${artboardH()}`}
              preserveAspectRatio="xMidYMid meet"
            >
              <g transform={svgCameraTransform()}>
                <For
                  each={flattenGroups(expandSymbolInstances(props.sceneStore.elements(), props.projectStore.getSymbol)).elements.filter(
                    (el) => el.type !== 'symbol'
                  )}
                >
                  {(element) => renderSVGElement(element)}
                </For>
              </g>
            </svg>
            <Show when={props.sceneStore.elements().length === 0}>
              <div class="preview-placeholder">
                <p>No elements</p>
                <p class="hint">Add elements from the left panel</p>
              </div>
            </Show>
            <div class="renderer-badge">SVG</div>
            {hitLayer()}
          </div>
        </Show>

        {/* Scroll-scrub preview: a real ScrollDriver against a real scroll
            container, so the triggers behave exactly as they will in
            production. It sits *beside* the stage rather than below it — the
            preview area is short (the timeline splitter owns most of the
            height), and a panel stacked underneath gets clipped away. */}
        <Show when={scrollPreview() && props.store.state.timeline}>
          <ScrollPreview store={props.store} />
        </Show>
      </div>
    </div>
  )
}

export default PreviewPanel
