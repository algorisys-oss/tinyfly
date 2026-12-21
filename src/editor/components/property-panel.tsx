import { createMemo, createSignal, createEffect, on, untrack, Show, For } from 'solid-js'
import { PIVOT_PRESETS, pivotTracks } from '../utils/pivot'
import { BLEND_MODES, type BlendMode } from '../../adapters/blend-mode'
import { fitPathToBox } from '../utils/path-scale'
import type { Component } from 'solid-js'
import type { EditorStore } from '../stores/editor-store'
import type { ProjectStore } from '../stores/project-store'
import { isGradient, createLinearGradient, createRadialGradient, type SceneStore, type SceneElement, type RectElement, type CircleElement, type TextElement, type LineElement, type ArrowElement, type PathElement, type ImageElement, type AudioElement, type VideoElement, type SymbolInstanceElement, type CharacterElement, type MapElement, type Scene3DElement, type CodeElement, type ChartElement, type FillValue, type LinearGradient, type RadialGradient } from '../stores/scene-store'
import type { EasingType, BuiltInEasingType, CubicBezierPoints, ParametricEasing, EaseMode } from '../../engine'
import {
  isCubicBezierEasing,
  isParametricEasing,
  hasKeyframes,
  isSpringTrack,
  isTextTrack,
  isInertiaTrack,
  springDuration,
  isUnderdamped,
  SPRING_PRESETS,
} from '../../engine'
import type { SpringConfig } from '../../engine'
import { HelpIcon } from './tooltip'
import { presetsByCategory, type AnimationPreset } from '../presets'
import { CurveEditor } from './curve-editor'
import { polyStarPath, type PolyStarKind } from '../utils/poly-star'
import { TextAnimationCreator, TextTrackInspector } from './text-animation-panel'
import { InertiaInspector } from './inertia-inspector'
import { MarkerInspector } from './marker-inspector'
import type { SketchStyle } from '../../adapters/canvas'
import { HUMAN_POSES, HUMAN_EXPRESSIONS, HUMAN_REST } from '../../characters/species/human'
import { BODY_SHAPE_LABELS, bodyShapeChoice, withBodyShape, CHARACTER_BUILDS, buildName, characterControlValues, characterColorFields, castElementFields, isCharacterField, type CharacterBuildName } from '../utils/character-element'
import { codeElementHeight } from '../utils/code-element'
import { chartElementProblem } from '../utils/chart-element'
import { CharacterActingPanel, keyActedPose } from './character-acting-panel'
import { CHARACTER_DANCES, characterDanceTracks, characterFlipTracks, danceLength, facingOf, mergeKeyframes, type CharacterDanceName } from '../utils/character-dance'
import { beatGridOf, detectAudioTempo, tapTempo } from '../utils/beat-grid'
import { nearestBeat, nextBeat } from '../../engine'
import { CHART_KINDS, CODE_LANGUAGES, FLIPS, CHARACTER_CAST, HELD_ITEMS, FACIAL_HAIR_STYLES, GLASSES_STYLES, HAIR_STYLES, HAT_STYLES, resolveHair, type CastName, type FlipName, FOOT_SHAPES } from '../../characters'
import { outfitPreset, type OutfitCategory } from '../../characters'
import { fitPlaces, mapElementProps, placeId, tripTracks } from '../utils/map-element'
import { WORLD_CITIES } from '../../maps'
import { Scene3DProperties } from './scene3d-properties'
import { parentCandidates } from '../utils/parent-links'
import './property-panel.css'

interface PropertyPanelProps {
  store: EditorStore
  sceneStore: SceneStore
  projectStore: ProjectStore
}

const BUILTIN_EASING_OPTIONS: BuiltInEasingType[] = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'ease-in-quad',
  'ease-out-quad',
  'ease-in-out-quad',
  'ease-in-cubic',
  'ease-out-cubic',
  'ease-in-out-cubic',
]

/** Eases with settings, and what each starts with when chosen. */
const PARAMETRIC_EASING_DEFAULTS: Record<ParametricEasing['type'], ParametricEasing> = {
  elastic: { type: 'elastic', mode: 'out', amplitude: 1, period: 0.3 },
  bounce: { type: 'bounce', mode: 'out' },
  back: { type: 'back', mode: 'out', overshoot: 1.70158 },
  steps: { type: 'steps', count: 5, position: 'end' },
}

/** Default control points for custom cubic-bezier */
const DEFAULT_CUBIC_BEZIER: CubicBezierPoints = [0.25, 0.1, 0.25, 1.0]

const TEXT_ALIGN_OPTIONS = ['left', 'center', 'right'] as const
const LINE_CAP_OPTIONS = ['butt', 'round', 'square'] as const
const LINE_JOIN_OPTIONS = ['miter', 'round', 'bevel'] as const
const OBJECT_FIT_OPTIONS = ['contain', 'cover', 'fill'] as const
const FILL_TYPE_OPTIONS = ['solid', 'linear', 'radial'] as const

export const PropertyPanel: Component<PropertyPanelProps> = (props) => {
  const selectedTrack = createMemo(() => props.store.selectedTrack())
  const selectedKeyframeIndex = createMemo(() => props.store.state.selectedKeyframeIndex)

  const selectedKeyframe = createMemo(() => {
    const track = selectedTrack()
    const index = selectedKeyframeIndex()
    if (!track || index === null || index < 0) return null
    if (!hasKeyframes(track)) return null
    return track.keyframes[index] ?? null
  })

  /** The selected track, when it is a text track. */
  const selectedTextTrack = createMemo(() => {
    props.store.timelineVersion() // the track object is replaced on every edit
    const track = selectedTrack()
    return track && isTextTrack(track) ? track : null
  })

  /** The selected track, when it is an inertia track. */
  const selectedInertiaTrack = createMemo(() => {
    props.store.timelineVersion()
    const track = selectedTrack()
    return track && isInertiaTrack(track) ? track : null
  })

  /** The selected track, when it is a spring. */
  const selectedSpring = createMemo(() => {
    const track = selectedTrack()
    return track && isSpringTrack(track) ? track : null
  })

  /** The engine's named springs, capitalised for the preset buttons. */
  const SPRING_PRESET_BUTTONS: Array<{ name: string; spring: Partial<SpringConfig> }> = Object.entries(SPRING_PRESETS).map(
    ([name, spring]) => ({ name: name[0].toUpperCase() + name.slice(1), spring })
  )

  const updateSpringParam = (changes: Partial<SpringConfig> & { delay?: number }) => {
    const track = selectedSpring()
    if (!track) return
    props.store.updateSpring(track.id, changes)
  }

  /** Settle time of the selected spring, in ms — its natural duration. */
  const springSettleMs = createMemo(() => {
    const track = selectedSpring()
    if (!track) return 0
    props.store.timelineVersion() // recompute after a parameter edit
    return Math.round(springDuration(track.spring))
  })

  /** Whether the spring passes its target before settling. */
  const springOvershoots = createMemo(() => {
    const track = selectedSpring()
    return track ? isUnderdamped(track.spring) : false
  })

  // A selected step (marker) takes the panel; picking an element on the stage gives it back.
  const selectedElement = createMemo(() => (props.store.selectedMarker() ? null : props.sceneStore.selectedElement()))
  createEffect(
    on(
      () => props.sceneStore.selectedElement(),
      (element) => {
        if (element && props.store.state.selectedMarkerId) props.store.selectMarker(null)
      },
      { defer: true }
    )
  )

  /**
   * Identity of the selected element for the type-specific section: it is
   * rebuilt only when this changes (another element, or a different type).
   */
  const selectedElementKey = createMemo(() => {
    const element = selectedElement()
    return element ? `${element.id}:${element.type}` : null
  })

  /**
   * A read-through view of the selected element, handed to the type-specific
   * render functions. Every property read goes to the current
   * `selectedElement()`, so `value={element.fill}` in their JSX tracks the store
   * and updates the field in place.
   *
   * Every edit replaces the element object in the scene store. Passing that
   * object directly made the whole section re-render on each edit, which
   * destroyed the focused input — typing into Content stopped after one
   * character (github.com/algorisys-oss/tinyfly/issues/1).
   */
  const liveElement = new Proxy({} as SceneElement, {
    get: (_target, key) => (selectedElement() as Record<PropertyKey, unknown> | null)?.[key],
  })

  // Camera inspector: pan/zoom/rotate at the playhead. Reading timelineVersion +
  // currentTime keeps the shown value live as the playhead moves or tracks change.
  const hasCamera = createMemo(() => {
    props.store.timelineVersion()
    return props.store.hasCamera()
  })
  const camVal = (prop: 'x' | 'y' | 'scale' | 'rotate') => {
    props.store.timelineVersion()
    props.store.currentTime()
    return props.store.getCameraValue(prop)
  }
  const setCam = (prop: 'x' | 'y' | 'scale' | 'rotate', v: number) => {
    if (Number.isFinite(v)) props.store.setCameraValue(prop, v)
  }
  const resetCamera = () => {
    setCam('x', 0)
    setCam('y', 0)
    setCam('scale', 1)
    setCam('rotate', 0)
  }

  // 3D: tilt, turn, depth and perspective at the playhead. They have no static
  // value on the element; typing one keys it at the playhead (a track per
  // property), so a card flip is two keys on Turn Y.
  const THREE_D_FIELDS = [
    { property: 'rotateX', label: 'Tilt X°', step: 1, hint: 'Turn about the horizontal axis (top away, bottom toward you)' },
    { property: 'rotateY', label: 'Turn Y°', step: 1, hint: 'Turn about the vertical axis (a card flip is 0 → 180)' },
    { property: 'z', label: 'Depth', step: 1, hint: 'Toward the viewer, px; shows with perspective' },
    { property: 'perspective', label: 'Perspective', step: 10, hint: 'Distance from the viewer, px: smaller is stronger. Empty: none (flat)' },
  ] as const
  const value3d = (element: SceneElement, property: string): number | undefined => {
    props.store.timelineVersion()
    const value = props.store.state.timeline?.getStateAtTime(props.store.currentTime())?.values.get(element.name)?.get(property)
    return typeof value === 'number' ? value : undefined
  }
  const key3d = (element: SceneElement, property: string, raw: string) => {
    const value = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(value)) return
    props.store.keyValuesAtPlayhead(element.name, { [property]: value })
  }

  // Effects: blur / brightness / glow / drop shadow. Like 3D, they have no
  // static value on the element: setting one keys it at the playhead, and the
  // shared filter pipeline (adapters/filter-utils.ts) draws it in every renderer.
  const EFFECT_NUMBER_FIELDS = [
    { property: 'blur', label: 'Blur', step: 1, placeholder: '0', hint: 'Gaussian blur radius, px' },
    { property: 'brightness', label: 'Brightness', step: 0.1, placeholder: '1', hint: 'Multiplier: 1 is unchanged, 0 is black, 2 is twice as bright' },
    { property: 'glow', label: 'Glow', step: 1, placeholder: '0', hint: 'Glow radius, px' },
    { property: 'shadowX', label: 'Shadow X', step: 1, placeholder: '0', hint: 'Drop shadow offset across, px' },
    { property: 'shadowY', label: 'Shadow Y', step: 1, placeholder: '0', hint: 'Drop shadow offset down, px' },
    { property: 'shadowBlur', label: 'Shadow blur', step: 1, placeholder: '0', hint: 'Drop shadow softness, px' },
  ] as const
  const EFFECT_COLOR_FIELDS = [
    { property: 'glowColor', label: 'Glow colour', fallback: '#ffffff' },
    { property: 'shadowColor', label: 'Shadow colour', fallback: '#000000' },
  ] as const
  const textAtPlayhead = (element: SceneElement, property: string): string | undefined => {
    props.store.timelineVersion()
    const value = props.store.state.timeline?.getStateAtTime(props.store.currentTime())?.values.get(element.name)?.get(property)
    return typeof value === 'string' ? value : undefined
  }
  const keyColor = (element: SceneElement, property: string, value: string) => {
    if (value) props.store.keyValuesAtPlayhead(element.name, { [property]: value })
  }

  // Pivot: the point the element rotates and scales about (constant originX/Y tracks).
  const pivotOf = (element: SceneElement) => ({
    x: value3d(element, 'originX') ?? 50,
    y: value3d(element, 'originY') ?? 50,
  })
  const setPivot = (element: SceneElement, pivot: { x: number; y: number }) => {
    if (!Number.isFinite(pivot.x) || !Number.isFinite(pivot.y)) return
    props.store.replaceTracks(element.name, pivotTracks(pivot))
  }

  // Shape-morph target (the end shape a path tweens into).
  const [morphKind, setMorphKind] = createSignal<PolyStarKind>('star')
  const [morphPoints, setMorphPoints] = createSignal(5)
  const [morphInner, setMorphInner] = createSignal(0.5)
  // Morph into another path element's shape (optionally fitted to this box).
  const [morphFromPath, setMorphFromPath] = createSignal(false)
  const [morphPathId, setMorphPathId] = createSignal<string | null>(null)
  const [morphFit, setMorphFit] = createSignal(true)
  const otherPaths = (element: PathElement) =>
    props.sceneStore.elements().filter((el): el is PathElement => el.type === 'path' && el.id !== element.id && !!(el as PathElement).d)
  const morphTargetPath = (element: PathElement) => {
    const paths = otherPaths(element)
    return paths.find((p) => p.id === morphPathId()) ?? paths[0]
  }
  const createShapeMorph = (element: PathElement) => {
    if (morphFromPath()) {
      const target = morphTargetPath(element)
      if (!target) return
      const toD = morphFit() ? fitPathToBox(target.d, target, element) : target.d
      props.store.addShapeMorph(element.name, element.d, toD)
      return
    }
    const toD = polyStarPath(
      { kind: morphKind(), points: morphPoints(), innerRatio: morphInner() },
      element.width,
      element.height
    )
    props.store.addShapeMorph(element.name, element.d, toD)
  }
  const hasMorph = (element: PathElement) => {
    props.store.timelineVersion()
    return !!props.store.state.timeline?.tracks.some((t) => t.target === element.name && t.property === 'd')
  }

  // Text effect applied message
  const [textEffectMessage, setTextEffectMessage] = createSignal<string | null>(null)

  // Handle applying text animation preset
  const handleApplyTextPreset = (preset: AnimationPreset) => {
    const element = selectedElement()
    if (!element) return

    const trackIds = props.store.applyPreset(preset, element.name)
    if (trackIds.length > 0) {
      setTextEffectMessage(`Applied "${preset.name}"`)
      setTimeout(() => setTextEffectMessage(null), 2000)
    }
  }

  // Motion path state
  const [motionPathTarget, setMotionPathTarget] = createSignal('')
  const [motionPathDuration, setMotionPathDuration] = createSignal(2000)
  const [motionPathAutoRotate, setMotionPathAutoRotate] = createSignal(false)
  const [motionPathRotateOffset, setMotionPathRotateOffset] = createSignal(0)

  // Get animatable elements (not paths, not the selected path itself)
  const animatableElements = createMemo(() => {
    const elements = props.sceneStore.state.elements
    const selected = selectedElement()
    return elements.filter(el => el.type !== 'path' && el.type !== 'group' && el.id !== selected?.id)
  })

  // Keyframe handlers
  const handleTimeChange = (e: Event) => {
    const input = e.target as HTMLInputElement
    const time = parseFloat(input.value)
    const track = selectedTrack()
    const index = selectedKeyframeIndex()
    if (!track || index === null || isNaN(time)) return

    props.store.updateKeyframe(track.id, index, { time })
  }

  const handleValueChange = (e: Event) => {
    const input = e.target as HTMLInputElement
    const track = selectedTrack()
    const index = selectedKeyframeIndex()
    if (!track || index === null) return

    const currentValue = selectedKeyframe()?.value
    let newValue: number | string = input.value

    if (typeof currentValue === 'number') {
      newValue = parseFloat(input.value)
      if (isNaN(newValue)) return
    }

    props.store.updateKeyframe(track.id, index, { value: newValue })
  }

  const handleEasingChange = (e: Event) => {
    const select = e.target as HTMLSelectElement
    const value = select.value
    const track = selectedTrack()
    const index = selectedKeyframeIndex()
    if (!track || index === null) return

    if (value === 'custom') {
      // Switch to custom cubic-bezier with default points
      const currentEasing = selectedKeyframe()?.easing
      const points = isCubicBezierEasing(currentEasing) ? currentEasing.points : DEFAULT_CUBIC_BEZIER
      props.store.updateKeyframe(track.id, index, { easing: { type: 'cubic-bezier', points } })
    } else if (value in PARAMETRIC_EASING_DEFAULTS) {
      props.store.updateKeyframe(track.id, index, { easing: { ...PARAMETRIC_EASING_DEFAULTS[value as ParametricEasing['type']] } })
    } else {
      // Use built-in easing
      props.store.updateKeyframe(track.id, index, { easing: value as BuiltInEasingType })
    }
  }

  const handleCubicBezierChange = (points: CubicBezierPoints) => {
    const track = selectedTrack()
    const index = selectedKeyframeIndex()
    if (!track || index === null) return

    props.store.updateKeyframe(track.id, index, { easing: { type: 'cubic-bezier', points } })
  }

  /** Change one setting of the selected keyframe's parametric ease. */
  const updateParametricEasing = (changes: Partial<Record<string, unknown>>) => {
    const track = selectedTrack()
    const index = selectedKeyframeIndex()
    const easing = selectedKeyframe()?.easing
    if (!track || index === null || !isParametricEasing(easing)) return
    props.store.updateKeyframe(track.id, index, { easing: { ...easing, ...changes } as ParametricEasing })
  }

  /** A numeric input's value, or undefined while it is being cleared. */
  const numberFrom = (e: Event): number | undefined => {
    const value = Number.parseFloat((e.target as HTMLInputElement).value)
    return Number.isFinite(value) ? value : undefined
  }

  // Helper to get easing value for the select dropdown
  const getEasingSelectValue = (easing: EasingType | undefined): string => {
    if (easing === undefined) return 'linear'
    if (isCubicBezierEasing(easing)) return 'custom'
    if (isParametricEasing(easing)) return easing.type
    return easing
  }

  // Helper to get cubic bezier points from current easing
  const getCurrentBezierPoints = (): CubicBezierPoints => {
    const easing = selectedKeyframe()?.easing
    if (isCubicBezierEasing(easing)) return easing.points
    return DEFAULT_CUBIC_BEZIER
  }

  const handleDeleteKeyframe = () => {
    const track = selectedTrack()
    const index = selectedKeyframeIndex()
    if (!track || index === null) return

    props.store.removeKeyframe(track.id, index)
  }

  // Element handlers
  const updateElement = (updates: Record<string, unknown>) => {
    const element = selectedElement()
    if (element) {
      props.sceneStore.updateElement(element.id, updates)
    }
  }

  const handleElementNameChange = (e: Event) => {
    const input = e.target as HTMLInputElement
    updateElement({ name: input.value })
  }

  const handleNumberChange = (field: string) => (e: Event) => {
    const input = e.target as HTMLInputElement
    const value = parseFloat(input.value)
    if (!isNaN(value)) {
      updateElement({ [field]: value })
    }
  }

  const handleColorChange = (field: string) => (e: Event) => {
    const input = e.target as HTMLInputElement
    updateElement({ [field]: input.value })
  }

  const handleTextAlignChange = (e: Event) => {
    const select = e.target as HTMLSelectElement
    updateElement({ textAlign: select.value })
  }

  const handleLineCapChange = (e: Event) => {
    const select = e.target as HTMLSelectElement
    updateElement({ lineCap: select.value })
  }

  const handleLineJoinChange = (e: Event) => {
    const select = e.target as HTMLSelectElement
    updateElement({ lineJoin: select.value })
  }

  const handlePathDataChange = (e: Event) => {
    const input = e.target as HTMLInputElement
    updateElement({ d: input.value })
  }

  const handleObjectFitChange = (e: Event) => {
    const select = e.target as HTMLSelectElement
    updateElement({ objectFit: select.value })
  }

  const handleSrcChange = (e: Event) => {
    const input = e.target as HTMLInputElement
    updateElement({ src: input.value })
  }

  const handleAudioFileSelect = (e: Event) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return

    if (!file.type.startsWith('audio/')) {
      alert('Please select an audio file')
      return
    }

    const reader = new FileReader()
    reader.onload = () => updateElement({ src: reader.result as string })
    reader.onerror = () => alert('Failed to read audio file')
    reader.readAsDataURL(file)
    input.value = ''
  }

  const handleVideoFileSelect = (e: Event) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return

    if (!file.type.startsWith('video/')) {
      alert('Please select a video file')
      return
    }

    const reader = new FileReader()
    reader.onload = () => updateElement({ src: reader.result as string })
    reader.onerror = () => alert('Failed to read video file')
    reader.readAsDataURL(file)
    input.value = ''
  }

  const handleImageFileSelect = (e: Event) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return

    // Check if it's an image file
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file')
      return
    }

    // Convert to data URL for embedding
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      updateElement({ src: dataUrl })
    }
    reader.onerror = () => {
      alert('Failed to read image file')
    }
    reader.readAsDataURL(file)

    // Reset input so the same file can be selected again
    input.value = ''
  }

  /** Turn the pencil sketch style on (with defaults) or off. */
  const handleSketchToggle = (e: Event) => {
    const on = (e.target as HTMLInputElement).checked
    updateElement({ sketch: on ? { roughness: 2, boil: 8, passes: 2, seed: 1 } : undefined })
  }

  const handleSketchChange = (field: keyof SketchStyle) => (e: Event) => {
    const value = parseFloat((e.target as HTMLInputElement).value)
    const sketch = (selectedElement() as { sketch?: SketchStyle } | undefined)?.sketch
    if (!isNaN(value) && sketch) updateElement({ sketch: { ...sketch, [field]: value } })
  }

  const handleCheckboxChange = (field: string) => (e: Event) => {
    const input = e.target as HTMLInputElement
    updateElement({ [field]: input.checked })
  }

  const handleDeleteElement = () => {
    const element = selectedElement()
    if (element) {
      props.sceneStore.removeElement(element.id)
    }
  }

  // Gradient handlers
  const getFillType = (fill: FillValue): 'solid' | 'linear' | 'radial' => {
    if (typeof fill === 'string') return 'solid'
    return fill.type
  }

  const handleFillTypeChange = (e: Event) => {
    const select = e.target as HTMLSelectElement
    const fillType = select.value as 'solid' | 'linear' | 'radial'
    const element = selectedElement()
    if (!element) return

    const currentFill = (element as RectElement | CircleElement | PathElement).fill

    if (fillType === 'solid') {
      // Convert to solid color - use first gradient stop or default
      if (isGradient(currentFill)) {
        updateElement({ fill: currentFill.stops[0]?.color ?? '#4a9eff' })
      }
    } else if (fillType === 'linear') {
      // Convert to linear gradient
      if (typeof currentFill === 'string') {
        updateElement({ fill: createLinearGradient(currentFill, '#2ecc71') })
      } else if (currentFill.type === 'radial') {
        updateElement({ fill: { ...currentFill, type: 'linear', angle: 90 } as LinearGradient })
      }
    } else if (fillType === 'radial') {
      // Convert to radial gradient
      if (typeof currentFill === 'string') {
        updateElement({ fill: createRadialGradient(currentFill, '#2ecc71') })
      } else if (currentFill.type === 'linear') {
        updateElement({ fill: { ...currentFill, type: 'radial', centerX: 0.5, centerY: 0.5, radius: 0.5 } as RadialGradient })
      }
    }
  }

  const handleGradientAngleChange = (e: Event) => {
    const input = e.target as HTMLInputElement
    const angle = parseFloat(input.value)
    const element = selectedElement()
    if (!element || isNaN(angle)) return

    const currentFill = (element as RectElement | CircleElement | PathElement).fill
    if (isGradient(currentFill) && currentFill.type === 'linear') {
      updateElement({ fill: { ...currentFill, angle } })
    }
  }

  const handleGradientStopColorChange = (stopIndex: number) => (e: Event) => {
    const input = e.target as HTMLInputElement
    const element = selectedElement()
    if (!element) return

    const currentFill = (element as RectElement | CircleElement | PathElement).fill
    if (isGradient(currentFill)) {
      const newStops = [...currentFill.stops]
      newStops[stopIndex] = { ...newStops[stopIndex], color: input.value }
      updateElement({ fill: { ...currentFill, stops: newStops } })
    }
  }

  const handleGradientStopOffsetChange = (stopIndex: number) => (e: Event) => {
    const input = e.target as HTMLInputElement
    const offset = parseFloat(input.value) / 100
    const element = selectedElement()
    if (!element || isNaN(offset)) return

    const currentFill = (element as RectElement | CircleElement | PathElement).fill
    if (isGradient(currentFill)) {
      const newStops = [...currentFill.stops]
      newStops[stopIndex] = { ...newStops[stopIndex], offset: Math.max(0, Math.min(1, offset)) }
      updateElement({ fill: { ...currentFill, stops: newStops } })
    }
  }

  const handleAddGradientStop = () => {
    const element = selectedElement()
    if (!element) return

    const currentFill = (element as RectElement | CircleElement | PathElement).fill
    if (isGradient(currentFill)) {
      const lastStop = currentFill.stops[currentFill.stops.length - 1]
      const newStops = [...currentFill.stops, { offset: 1, color: lastStop?.color ?? '#ffffff' }]
      updateElement({ fill: { ...currentFill, stops: newStops } })
    }
  }

  const handleRemoveGradientStop = (stopIndex: number) => () => {
    const element = selectedElement()
    if (!element) return

    const currentFill = (element as RectElement | CircleElement | PathElement).fill
    if (isGradient(currentFill) && currentFill.stops.length > 2) {
      const newStops = currentFill.stops.filter((_, i) => i !== stopIndex)
      updateElement({ fill: { ...currentFill, stops: newStops } })
    }
  }

  // Motion path handler
  const handleApplyMotionPath = () => {
    const element = selectedElement() as PathElement
    const targetName = motionPathTarget()

    if (!element || element.type !== 'path' || !targetName) return

    props.store.createMotionPathAnimation(targetName, element.d, {
      duration: motionPathDuration(),
      autoRotate: motionPathAutoRotate(),
      rotateOffset: motionPathRotateOffset(),
    })

    // Reset selection
    setMotionPathTarget('')
  }

  // Render gradient controls
  const renderGradientControls = (fill: FillValue) => {
    if (!isGradient(fill)) return null

    return (
      <>
        <Show when={fill.type === 'linear'}>
          <div class="property-row">
            <label>Angle</label>
            <input
              type="number"
              value={(fill as LinearGradient).angle}
              onInput={handleGradientAngleChange}
              min="0"
              max="360"
              step="15"
            />
          </div>
        </Show>
        <div class="gradient-stops">
          <label class="gradient-stops-label">Color Stops</label>
          {fill.stops.map((stop, index) => (
            <div class="gradient-stop-row">
              <input
                type="color"
                value={stop.color}
                onChange={handleGradientStopColorChange(index)}
              />
              <input
                type="number"
                value={Math.round(stop.offset * 100)}
                onInput={handleGradientStopOffsetChange(index)}
                min="0"
                max="100"
                step="5"
                class="offset-input"
              />
              <span class="offset-unit">%</span>
              <Show when={fill.stops.length > 2}>
                <button
                  class="gradient-stop-remove"
                  onClick={handleRemoveGradientStop(index)}
                  title="Remove stop"
                >
                  ×
                </button>
              </Show>
            </div>
          ))}
          <button class="gradient-add-stop" onClick={handleAddGradientStop}>
            + Add Stop
          </button>
        </div>
      </>
    )
  }

  // Render element-specific properties
  const renderRectProperties = (element: RectElement) => (
    <div class="property-section">
      <h4>Appearance</h4>
      <div class="property-row">
        <label>Fill Type</label>
        <select value={getFillType(element.fill)} onChange={handleFillTypeChange}>
          {FILL_TYPE_OPTIONS.map((type) => (
            <option value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>
          ))}
        </select>
      </div>
      <Show when={!isGradient(element.fill)}>
        <div class="property-row">
          <label>Fill</label>
          <input
            type="color"
            value={element.fill as string}
            onChange={handleColorChange('fill')}
          />
          <input
            type="text"
            value={element.fill as string}
            onInput={handleColorChange('fill')}
            class="color-text"
          />
        </div>
      </Show>
      {renderGradientControls(element.fill)}
      <div class="property-row">
        <label>Stroke</label>
        <input
          type="color"
          value={element.stroke === 'transparent' ? '#000000' : element.stroke}
          onChange={handleColorChange('stroke')}
        />
        <input
          type="text"
          value={element.stroke}
          onInput={handleColorChange('stroke')}
          class="color-text"
        />
      </div>
      <div class="property-row">
        <label>Stroke Width</label>
        <input
          type="number"
          value={element.strokeWidth}
          onInput={handleNumberChange('strokeWidth')}
          min="0"
          step="1"
        />
      </div>
      <div class="property-row">
        <label>Radius</label>
        <input
          type="number"
          value={element.borderRadius}
          onInput={handleNumberChange('borderRadius')}
          min="0"
          step="1"
        />
      </div>
    </div>
  )

  const renderCircleProperties = (element: CircleElement) => (
    <div class="property-section">
      <h4>Appearance</h4>
      <div class="property-row">
        <label>Fill Type</label>
        <select value={getFillType(element.fill)} onChange={handleFillTypeChange}>
          {FILL_TYPE_OPTIONS.map((type) => (
            <option value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>
          ))}
        </select>
      </div>
      <Show when={!isGradient(element.fill)}>
        <div class="property-row">
          <label>Fill</label>
          <input
            type="color"
            value={element.fill as string}
            onChange={handleColorChange('fill')}
          />
          <input
            type="text"
            value={element.fill as string}
            onInput={handleColorChange('fill')}
            class="color-text"
          />
        </div>
      </Show>
      {renderGradientControls(element.fill)}
      <div class="property-row">
        <label>Stroke</label>
        <input
          type="color"
          value={element.stroke === 'transparent' ? '#000000' : element.stroke}
          onChange={handleColorChange('stroke')}
        />
        <input
          type="text"
          value={element.stroke}
          onInput={handleColorChange('stroke')}
          class="color-text"
        />
      </div>
      <div class="property-row">
        <label>Stroke Width</label>
        <input
          type="number"
          value={element.strokeWidth}
          onInput={handleNumberChange('strokeWidth')}
          min="0"
          step="1"
        />
      </div>
    </div>
  )

  // Text input component that maintains local state to prevent focus loss
  // Uses debounced updates so preview updates while typing without losing focus
  const TextContentInput: Component<{ element: TextElement }> = (props) => {
    const [localText, setLocalText] = createSignal(props.element.text)
    let debounceTimer: number | undefined

    // Sync local text when the element changes externally (undo/redo, another
    // selection). Only the element's text is tracked: if `localText` were a
    // dependency too, every keystroke would re-run this before the debounced
    // store update landed, see the old text, and undo the keystroke.
    createEffect(
      on(
        () => props.element.text,
        (elementText) => {
          if (elementText !== untrack(localText)) setLocalText(elementText)
        }
      )
    )

    const handleInput = (e: InputEvent & { currentTarget: HTMLInputElement }) => {
      const value = e.currentTarget.value
      setLocalText(value)

      // Debounce store update - updates preview after 150ms of no typing
      clearTimeout(debounceTimer)
      debounceTimer = window.setTimeout(() => {
        updateElement({ text: value })
      }, 150)
    }

    return (
      <input
        type="text"
        value={localText()}
        onInput={handleInput}
        onBlur={(e) => {
          // Immediately sync on blur
          clearTimeout(debounceTimer)
          updateElement({ text: e.currentTarget.value })
        }}
      />
    )
  }

  // Font family input with local state and debounced updates
  const FontFamilyInput: Component<{ element: TextElement }> = (props) => {
    const [localFont, setLocalFont] = createSignal(props.element.fontFamily)
    let debounceTimer: number | undefined

    // Track only the element's font, for the same reason as TextContentInput.
    createEffect(
      on(
        () => props.element.fontFamily,
        (elementFont) => {
          if (elementFont !== untrack(localFont)) setLocalFont(elementFont)
        }
      )
    )

    const handleInput = (e: InputEvent & { currentTarget: HTMLInputElement }) => {
      const value = e.currentTarget.value
      setLocalFont(value)

      clearTimeout(debounceTimer)
      debounceTimer = window.setTimeout(() => {
        updateElement({ fontFamily: value })
      }, 150)
    }

    return (
      <input
        type="text"
        value={localFont()}
        onInput={handleInput}
        onBlur={(e) => {
          clearTimeout(debounceTimer)
          updateElement({ fontFamily: e.currentTarget.value })
        }}
      />
    )
  }

  const renderTextProperties = (element: TextElement) => (
    <>
      <div class="property-section">
        <h4>Text</h4>
        <div class="property-row">
          <label>Content</label>
          <TextContentInput element={element} />
        </div>
        <div class="property-row">
          <label>Color</label>
          <input
            type="color"
            value={element.fill}
            onChange={handleColorChange('fill')}
          />
          <input
            type="text"
            value={element.fill}
            onInput={handleColorChange('fill')}
            class="color-text"
          />
        </div>
        <div class="property-row">
          <label>Font Size</label>
          <input
            type="number"
            value={element.fontSize}
            onInput={handleNumberChange('fontSize')}
            min="8"
            max="200"
            step="1"
          />
        </div>
        <div class="property-row">
          <label>Font</label>
          <FontFamilyInput element={element} />
        </div>
        <div class="property-row">
          <label>Weight</label>
          <input
            type="number"
            value={element.fontWeight}
            onInput={handleNumberChange('fontWeight')}
            min="100"
            max="900"
            step="100"
          />
        </div>
        <div class="property-row">
          <label>Align</label>
          <select value={element.textAlign} onChange={handleTextAlignChange}>
            {TEXT_ALIGN_OPTIONS.map((align) => (
              <option value={align}>{align}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Text Effects Section */}
      <div class="property-section">
        <h4>
          Text Effects
          <HelpIcon
            content="Click an effect to apply it to this text element. Effects add animation tracks automatically."
            position="left"
          />
        </h4>
        <div class="text-effects-grid">
          <For each={presetsByCategory.text}>
            {(preset) => (
              <button
                class="text-effect-btn"
                onClick={() => handleApplyTextPreset(preset)}
                title={preset.description}
              >
                {preset.name}
              </button>
            )}
          </For>
        </div>
        <Show when={textEffectMessage()}>
          <div class="text-effect-applied">{textEffectMessage()}</div>
        </Show>
      </div>
      <TextAnimationCreator store={props.store} element={element} />
    </>
  )

  const renderLineProperties = (element: LineElement) => (
    <>
      <div class="property-section">
        <h4>Line Points</h4>
        <div class="property-row">
          <label>X1</label>
          <input
            type="number"
            value={element.x}
            onInput={handleNumberChange('x')}
            step="1"
          />
        </div>
        <div class="property-row">
          <label>Y1</label>
          <input
            type="number"
            value={element.y}
            onInput={handleNumberChange('y')}
            step="1"
          />
        </div>
        <div class="property-row">
          <label>X2</label>
          <input
            type="number"
            value={element.x2}
            onInput={handleNumberChange('x2')}
            step="1"
          />
        </div>
        <div class="property-row">
          <label>Y2</label>
          <input
            type="number"
            value={element.y2}
            onInput={handleNumberChange('y2')}
            step="1"
          />
        </div>
      </div>
      <div class="property-section">
        <h4>Stroke</h4>
        <div class="property-row">
          <label>Color</label>
          <input
            type="color"
            value={element.stroke}
            onChange={handleColorChange('stroke')}
          />
          <input
            type="text"
            value={element.stroke}
            onInput={handleColorChange('stroke')}
            class="color-text"
          />
        </div>
        <div class="property-row">
          <label>Width</label>
          <input
            type="number"
            value={element.strokeWidth}
            onInput={handleNumberChange('strokeWidth')}
            min="1"
            step="1"
          />
        </div>
        <div class="property-row">
          <label>Cap</label>
          <select value={element.lineCap} onChange={handleLineCapChange}>
            {LINE_CAP_OPTIONS.map((cap) => (
              <option value={cap}>{cap}</option>
            ))}
          </select>
        </div>
      </div>
    </>
  )

  const renderArrowProperties = (element: ArrowElement) => (
    <>
      <div class="property-section">
        <h4>Arrow Points</h4>
        <div class="property-row">
          <label>X1</label>
          <input
            type="number"
            value={element.x}
            onInput={handleNumberChange('x')}
            step="1"
          />
        </div>
        <div class="property-row">
          <label>Y1</label>
          <input
            type="number"
            value={element.y}
            onInput={handleNumberChange('y')}
            step="1"
          />
        </div>
        <div class="property-row">
          <label>X2</label>
          <input
            type="number"
            value={element.x2}
            onInput={handleNumberChange('x2')}
            step="1"
          />
        </div>
        <div class="property-row">
          <label>Y2</label>
          <input
            type="number"
            value={element.y2}
            onInput={handleNumberChange('y2')}
            step="1"
          />
        </div>
      </div>
      <div class="property-section">
        <h4>Stroke</h4>
        <div class="property-row">
          <label>Color</label>
          <input
            type="color"
            value={element.stroke}
            onChange={handleColorChange('stroke')}
          />
          <input
            type="text"
            value={element.stroke}
            onInput={handleColorChange('stroke')}
            class="color-text"
          />
        </div>
        <div class="property-row">
          <label>Width</label>
          <input
            type="number"
            value={element.strokeWidth}
            onInput={handleNumberChange('strokeWidth')}
            min="1"
            step="1"
          />
        </div>
      </div>
      <div class="property-section">
        <h4>Arrowheads</h4>
        <div class="property-row">
          <label>Head Size</label>
          <input
            type="number"
            value={element.headSize}
            onInput={handleNumberChange('headSize')}
            min="4"
            max="50"
            step="1"
          />
        </div>
        <div class="property-row checkbox-row">
          <label>Start Head</label>
          <input
            type="checkbox"
            checked={element.startHead}
            onChange={handleCheckboxChange('startHead')}
          />
        </div>
        <div class="property-row checkbox-row">
          <label>End Head</label>
          <input
            type="checkbox"
            checked={element.endHead}
            onChange={handleCheckboxChange('endHead')}
          />
        </div>
      </div>
    </>
  )

  const renderImageProperties = (element: ImageElement) => {
    let fileInputRef: HTMLInputElement | undefined

    return (
      <div class="property-section">
        <h4>Image</h4>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageFileSelect}
          style={{ display: 'none' }}
        />
        <div class="property-row">
          <label>Source</label>
          <button
            class="image-upload-btn"
            onClick={() => fileInputRef?.click()}
          >
            Choose File
          </button>
        </div>
        <div class="property-row">
          <label>URL</label>
          <input
            type="text"
            value={element.src.startsWith('data:') ? '(embedded)' : element.src}
            onInput={handleSrcChange}
            placeholder="https://..."
            disabled={element.src.startsWith('data:')}
          />
        </div>
        <Show when={element.src.startsWith('data:')}>
          <div class="property-row">
            <label></label>
            <button
              class="image-clear-btn"
              onClick={() => updateElement({ src: '' })}
            >
              Clear Image
            </button>
          </div>
        </Show>
        <div class="property-row">
          <label>Fit</label>
          <select value={element.objectFit} onChange={handleObjectFitChange}>
            {OBJECT_FIT_OPTIONS.map((fit) => (
              <option value={fit}>{fit}</option>
            ))}
          </select>
        </div>
      </div>
    )
  }

  // The beat: detected from the audio, typed, or tapped.
  const [beatStatus, setBeatStatus] = createSignal('')
  const [taps, setTaps] = createSignal<number[]>([])

  const detectBeat = async (element: AudioElement) => {
    if (!element.src) return
    setBeatStatus('Listening…')
    try {
      const found = await detectAudioTempo(element.src)
      updateElement({ bpm: found.bpm, beatOffset: found.offset })
      const sure = found.confidence > 0.35 ? '' : ' (not sure: check it against the music, or tap it)'
      setBeatStatus(`Found ${found.bpm} bpm, first beat at ${found.offset} ms${sure}`)
    } catch (error) {
      setBeatStatus(`Could not read the audio: ${(error as Error).message}`)
    }
  }

  const tapBeat = () => {
    const now = performance.now()
    const recent = [...taps().filter((t) => now - t < 8000), now]
    setTaps(recent)
    const bpm = tapTempo(recent)
    if (bpm) {
      updateElement({ bpm })
      setBeatStatus(`Tapped ${bpm} bpm`)
    } else {
      setBeatStatus('Keep tapping with the music…')
    }
  }

  const renderAudioProperties = (element: AudioElement) => {
    let fileInputRef: HTMLInputElement | undefined

    return (
      <div class="property-section">
        <h4>Audio</h4>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={handleAudioFileSelect}
          style={{ display: 'none' }}
        />
        <div class="property-row">
          <label>Source</label>
          <button class="image-upload-btn" onClick={() => fileInputRef?.click()}>
            Choose File
          </button>
        </div>
        <div class="property-row">
          <label>URL</label>
          <input
            type="text"
            value={element.src.startsWith('data:') ? '(embedded)' : element.src}
            onInput={handleSrcChange}
            placeholder="https://..."
            disabled={element.src.startsWith('data:')}
          />
        </div>
        <Show when={element.src.startsWith('data:')}>
          <div class="property-row">
            <label></label>
            <button class="image-clear-btn" onClick={() => updateElement({ src: '' })}>
              Clear Audio
            </button>
          </div>
        </Show>
        <div class="property-row">
          <label>Start (ms)</label>
          <input
            type="number"
            min="0"
            step="50"
            value={element.startTime}
            onInput={(e) => updateElement({ startTime: Math.max(0, Number(e.currentTarget.value) || 0) })}
          />
        </div>
        <div class="property-row">
          <label>Volume</label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={element.volume}
            onInput={(e) => updateElement({ volume: Number(e.currentTarget.value) })}
          />
        </div>
        <div class="property-row">
          <label>Muted</label>
          <input type="checkbox" checked={element.muted} onChange={handleCheckboxChange('muted')} />
        </div>
        <div class="property-row">
          <label>Loop</label>
          <input type="checkbox" checked={element.loop} onChange={handleCheckboxChange('loop')} />
        </div>

        <h4>Beat</h4>
        <div class="property-row">
          <label></label>
          <button class="character-key-btn" disabled={!element.src} onClick={() => detectBeat(element)}>
            🎵 Detect tempo
          </button>
        </div>
        <div class="property-row">
          <label>Tempo (bpm)</label>
          <input
            type="number"
            min="0"
            max="300"
            step="0.1"
            value={element.bpm ?? ''}
            placeholder="none"
            onInput={(e) => {
              const bpm = Number(e.currentTarget.value)
              updateElement({ bpm: bpm > 0 ? bpm : undefined })
            }}
          />
        </div>
        <div class="property-row">
          <label>First beat (ms)</label>
          <input
            type="number"
            min="0"
            step="5"
            value={element.beatOffset ?? 0}
            onInput={(e) => updateElement({ beatOffset: Math.max(0, Number(e.currentTarget.value) || 0) })}
          />
        </div>
        <div class="property-row">
          <label>Beats per bar</label>
          <input
            type="number"
            min="1"
            max="16"
            step="1"
            value={element.beatsPerBar ?? 4}
            onInput={(e) => updateElement({ beatsPerBar: Math.max(1, Math.round(Number(e.currentTarget.value) || 4)) })}
          />
        </div>
        <div class="property-row">
          <label></label>
          <button class="character-key-btn" onClick={tapBeat}>
            👆 Tap the beat
          </button>
        </div>
        <Show when={beatStatus()}>
          <p class="property-hint">{beatStatus()}</p>
        </Show>
        <p class="property-hint">
          With a tempo the timeline shows the beats (bars numbered), dragged keyframes snap to them, and a Character's
          dances can follow the music. Detect reads the audio; or play it and tap along.
        </p>
      </div>
    )
  }

  const renderVideoProperties = (element: VideoElement) => {
    let fileInputRef: HTMLInputElement | undefined

    return (
      <div class="property-section">
        <h4>Video</h4>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          onChange={handleVideoFileSelect}
          style={{ display: 'none' }}
        />
        <div class="property-row">
          <label>Source</label>
          <button class="image-upload-btn" onClick={() => fileInputRef?.click()}>
            Choose File
          </button>
        </div>
        <div class="property-row">
          <label>URL</label>
          <input
            type="text"
            value={element.src.startsWith('data:') ? '(embedded)' : element.src}
            onInput={handleSrcChange}
            placeholder="https://..."
            disabled={element.src.startsWith('data:')}
          />
        </div>
        <Show when={element.src.startsWith('data:')}>
          <div class="property-row">
            <label></label>
            <button class="image-clear-btn" onClick={() => updateElement({ src: '' })}>
              Clear Video
            </button>
          </div>
        </Show>
        <div class="property-row">
          <label>Fit</label>
          <select value={element.objectFit} onChange={handleObjectFitChange}>
            {OBJECT_FIT_OPTIONS.map((fit) => (
              <option value={fit}>{fit}</option>
            ))}
          </select>
        </div>
        <div class="property-row">
          <label>Start (ms)</label>
          <input
            type="number"
            min="0"
            step="50"
            value={element.startTime}
            onInput={(e) => updateElement({ startTime: Math.max(0, Number(e.currentTarget.value) || 0) })}
          />
        </div>
        <div class="property-row">
          <label>Volume</label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={element.volume}
            onInput={(e) => updateElement({ volume: Number(e.currentTarget.value) })}
          />
        </div>
        <div class="property-row">
          <label>Muted</label>
          <input type="checkbox" checked={element.muted} onChange={handleCheckboxChange('muted')} />
        </div>
        <div class="property-row">
          <label>Loop</label>
          <input type="checkbox" checked={element.loop} onChange={handleCheckboxChange('loop')} />
        </div>
      </div>
    )
  }

  // --- Symbol instance (swap / lip-sync) ---
  const symbolName = (id: string) => props.projectStore.getSymbol(id)?.name ?? '(missing)'

  const setSwapSet = (inst: SymbolInstanceElement, set: string[]) => {
    props.sceneStore.updateElement(inst.id, { swapSet: set.length ? set : undefined })
  }

  const addToSwapSet = (inst: SymbolInstanceElement, symbolId: string) => {
    if (!symbolId) return
    const set = [...(inst.swapSet ?? [])]
    // Seed with the base symbol as index 0 if the set is empty.
    if (set.length === 0 && inst.symbolId !== symbolId) set.push(inst.symbolId)
    set.push(symbolId)
    setSwapSet(inst, set)
  }

  const removeFromSwapSet = (inst: SymbolInstanceElement, index: number) => {
    const set = [...(inst.swapSet ?? [])]
    set.splice(index, 1)
    setSwapSet(inst, set)
  }

  const moveInSwapSet = (inst: SymbolInstanceElement, index: number, dir: -1 | 1) => {
    const set = [...(inst.swapSet ?? [])]
    const j = index + dir
    if (j < 0 || j >= set.length) return
    ;[set[index], set[j]] = [set[j], set[index]]
    setSwapSet(inst, set)
  }

  const addSwapTrack = (inst: SymbolInstanceElement) => {
    const count = inst.swapSet?.length ?? 0
    const dur = props.store.duration() || 1000
    // Step through each swap-set entry across the timeline.
    const keyframes = Array.from({ length: Math.max(2, count) }, (_, i) => ({
      time: Math.round((dur * i) / Math.max(1, count)),
      value: i,
    }))
    props.store.addTrack({
      id: `${inst.name}-swapIndex-${Date.now()}`,
      target: inst.name,
      property: 'swapIndex',
      keyframes,
    })
  }

  const renderSymbolProperties = (element: SymbolInstanceElement) => {
    const set = () => element.swapSet ?? []
    const available = () => props.projectStore.getSymbols().filter((s) => s.id !== element.symbolId)
    return (
      <div class="property-section">
        <h4>Symbol Swap (lip-sync)</h4>
        <p class="property-hint">
          Build an ordered set of symbols, add a <code>swapIndex</code> track, and animate it —
          the instance shows <code>set[floor(swapIndex)]</code> at each moment.
        </p>

        <Show
          when={set().length > 0}
          fallback={<div class="property-hint">Base symbol: <strong>{symbolName(element.symbolId)}</strong></div>}
        >
          <div class="swap-set-list">
            <For each={set()}>
              {(id, i) => (
                <div class="swap-set-item">
                  <span class="swap-set-index">{i()}</span>
                  <span class="swap-set-name">{symbolName(id)}</span>
                  <button class="swap-mini-btn" title="Move up" onClick={() => moveInSwapSet(element, i(), -1)}>↑</button>
                  <button class="swap-mini-btn" title="Move down" onClick={() => moveInSwapSet(element, i(), 1)}>↓</button>
                  <button class="swap-mini-btn" title="Remove" onClick={() => removeFromSwapSet(element, i())}>×</button>
                </div>
              )}
            </For>
          </div>
        </Show>

        <div class="property-row">
          <label>Add symbol</label>
          <select
            onChange={(e) => {
              addToSwapSet(element, e.currentTarget.value)
              e.currentTarget.value = ''
            }}
          >
            <option value="">Choose…</option>
            <For each={available()}>{(s) => <option value={s.id}>{s.name}</option>}</For>
          </select>
        </div>

        <Show when={set().length >= 2}>
          <button class="swap-add-track-btn" onClick={() => addSwapTrack(element)}>
            + Add swap track (steps through the set)
          </button>
        </Show>
      </div>
    )
  }

  /** Pencil sketch style for shapes: on/off, then roughness, boil, passes and seed. */
  const renderSketchProperties = (element: RectElement | CircleElement | LineElement | PathElement) => (
    <div class="property-section">
      <h4>Pencil Sketch</h4>
      <div class="property-row checkbox-row">
        <label>Sketched</label>
        <input type="checkbox" checked={element.sketch !== undefined} onChange={handleSketchToggle} />
      </div>
      <Show when={element.sketch !== undefined}>
        <div class="property-row">
          <label>Roughness</label>
          <input type="number" value={element.sketch?.roughness ?? 2} onInput={handleSketchChange('roughness')} min="0" step="0.5" />
        </div>
        <div class="property-row">
          <label>Boil / sec</label>
          <input type="number" value={element.sketch?.boil ?? 8} onInput={handleSketchChange('boil')} min="0" step="1" />
        </div>
        <div class="property-row">
          <label>Passes</label>
          <input type="number" value={element.sketch?.passes ?? 2} onInput={handleSketchChange('passes')} min="1" max="4" step="1" />
        </div>
        <div class="property-row">
          <label>Seed</label>
          <input type="number" value={element.sketch?.seed ?? 1} onInput={handleSketchChange('seed')} step="1" />
        </div>
      </Show>
      <p class="property-hint">Hand-drawn outline that boils. Shows in the Canvas preview and in GIF / MP4 export.</p>
    </div>
  )

  /** Named poses, in the order a newcomer reaches for them. */
  const CHARACTER_POSES: Array<[keyof typeof HUMAN_POSES, string]> = [
    ['rest', 'Standing'],
    ['wave', 'Waving'],
    ['point', 'Pointing'],
    ['cheer', 'Cheering'],
    ['handsOnHips', 'Hands on hips'],
    ['think', 'Thinking'],
    ['shrug', 'Shrugging'],
    ['sit', 'Sitting'],
    ['kneel', 'Kneeling'],
    ['crouch', 'Crouching'],
    ['crawl', 'Crawling'],
    ['lieDown', 'Lying down'],
    ['sleep', 'Sleeping'],
    ['stretch', 'Stretching'],
    ['sitFloor', 'Sitting cross-legged'],
    ['carry', 'Carrying (arms down)'],
    ['cane', 'Standing with a cane'],
    ['lift', 'Lifting (at the chest)'],
    ['push', 'Pushing'],
    ['pull', 'Pulling'],
    ['drink', 'Drinking'],
    ['phone', 'On the phone'],
    ['read', 'Reading'],
    ['type', 'Typing (seated)'],
  ]
  /** Views along the turn: 0 front, 1 side (facing right), 2 back, 3 other side. */
  const CHARACTER_VIEWS: Array<[number, string]> = [
    [0, 'Front'],
    [0.5, '¾'],
    [1, 'Side'],
    [1.5, '¾ back'],
    [2, 'Back'],
    [3, 'Side (left)'],
  ]
  const FACE_FIELDS = Object.keys(HUMAN_EXPRESSIONS.neutral)

  /** Only the fields that differ from rest are stored, so the element stays small. */
  const changedFromRest = (pose: Record<string, number>) =>
    Object.fromEntries(Object.entries(pose).filter(([field, value]) => HUMAN_REST[field] !== value))

  const characterPose = (element: CharacterElement) => ({ ...HUMAN_REST, ...element.pose })

  const setCharacterPose = (element: CharacterElement, name: keyof typeof HUMAN_POSES) => {
    const current = characterPose(element)
    // A new body pose keeps the view and the face.
    const face = Object.fromEntries(FACE_FIELDS.map((field) => [field, current[field]]))
    const next = { ...HUMAN_POSES[name], turn: current.turn, ...(element.faceName ? face : {}) }
    updateElement({ pose: changedFromRest(next), poseName: name })
  }

  const setCharacterFace = (element: CharacterElement, name: string) => {
    const face = name ? HUMAN_EXPRESSIONS[name as keyof typeof HUMAN_EXPRESSIONS] : HUMAN_POSES[(element.poseName as keyof typeof HUMAN_POSES) ?? 'rest']
    const keep = Object.fromEntries(FACE_FIELDS.map((field) => [field, face[field] ?? HUMAN_REST[field]]))
    updateElement({ pose: changedFromRest({ ...characterPose(element), ...keep }), faceName: name || undefined })
  }

  const setCharacterView = (element: CharacterElement, turn: number) => {
    updateElement({ pose: changedFromRest({ ...characterPose(element), turn }) })
  }

  /**
   * Key the character's pose at the playhead: every field that differs from
   * rest, and every field already animated (so moving back to rest is keyed too).
   */
  const keyCharacterPose = (element: CharacterElement) => {
    const pose = characterPose(element)
    // With acting on, the key goes into its key poses and the performance is re-acted.
    if (element.acting) return keyActedPose(props.store, props.sceneStore, element, pose)
    const animated = (props.store.state.timeline?.tracks ?? [])
      .filter((track) => (track.target === element.name || track.target === element.id) && isCharacterField(track.property))
      .map((track) => track.property)
    const fields = new Set([...Object.keys(changedFromRest(pose)), ...animated])
    if (fields.size === 0) fields.add('turn')
    // The times this character's pose was keyed before. A field animated for
    // the first time was at rest at those keys (every key records each field
    // that leaves rest), so its new track starts with rest there.
    const keyedTimes = [
      ...new Set(
        (props.store.state.timeline?.tracks ?? [])
          .filter((track) => (track.target === element.name || track.target === element.id) && isCharacterField(track.property))
          .flatMap((track) => ('keyframes' in track ? track.keyframes.map((k) => k.time) : []))
      ),
    ].sort((a, b) => a - b)
    props.store.keyValuesAtPlayhead(
      element.name,
      Object.fromEntries([...fields].map((field) => [field, pose[field]])),
      (field, time) => keyedTimes.filter((t) => t < time).map((t) => ({ time: t, value: HUMAN_REST[field] }))
    )
  }

  const [danceStyle, setDanceStyle] = createSignal<CharacterDanceName>('disco')
  const [danceMove, setDanceMove] = createSignal('')
  const [danceBpm, setDanceBpm] = createSignal(CHARACTER_DANCES.disco.bpm)
  const [flipName, setFlipName] = createSignal<FlipName>('backFlip')
  const [followMusic, setFollowMusic] = createSignal(true)
  /** The music's beat grid, when an audio element has a tempo. */
  const beatGrid = createMemo(() => beatGridOf(props.sceneStore.state.elements))
  /** Dancing to the music: its tempo, and starting on a beat. */
  const onBeat = () => (followMusic() ? beatGrid() : null)
  /** The playhead, moved to the nearest beat when following the music (never before 0). */
  const startTime = () => {
    const playhead = Math.round(props.store.currentTime())
    const grid = onBeat()
    if (!grid) return playhead
    const near = nearestBeat(grid, playhead)
    return Math.round(near >= 0 ? near : nextBeat(grid, 0))
  }
  const danceTempo = () => onBeat()?.bpm ?? danceBpm()

  const pickDanceStyle = (name: CharacterDanceName) => {
    setDanceStyle(name)
    setDanceMove('')
    setDanceBpm(CHARACTER_DANCES[name].bpm)
  }

  /** Write tracks from the playhead on, keeping the character's keys before and after them. */
  const writeCharacterTracks = (element: CharacterElement, tracks: ReturnType<typeof characterDanceTracks>) => {
    // A dance or flip is written as it is: acting (generated from key poses) would wipe it, so it is turned off.
    const acted = element.acting !== undefined
    if (acted) props.sceneStore.updateElement(element.id, { acting: undefined })
    const existing = props.store.state.timeline?.tracks ?? []
    // One undo step: when the element changed, it took the snapshot.
    props.store.replaceTracks(element.name, mergeKeyframes(existing, element.name, tracks), !acted)
  }

  /** The character's `x` offset at a time: where a dance or flip travels from. */
  const xAt = (element: CharacterElement, time: number) => {
    const x = props.store.state.timeline?.getStateAtTime(time)?.values.get(element.name)?.get('x')
    return typeof x === 'number' ? x : 0
  }

  /** The way the character faces at a time (-1 screen-left, as the Side (left) view): dances and flips go that way. */
  const facingAt = (element: CharacterElement, time: number) => {
    const turn = props.store.state.timeline?.getStateAtTime(time)?.values.get(element.name)?.get('turn')
    return facingOf(typeof turn === 'number' ? turn : (characterPose(element).turn ?? 0))
  }

  const danceFromPlayhead = (element: CharacterElement) => {
    const start = startTime()
    const hands = characterControlValues(element).hands !== 'dot'
    // Glides and the moonwalk travel from where the character is; facing left, it dances the mirror image.
    writeCharacterTracks(
      element,
      characterDanceTracks({
        style: danceStyle(),
        move: danceMove() || undefined,
        bpm: danceTempo(),
        start,
        hands,
        height: element.height,
        x: xAt(element, start),
        facing: facingAt(element, start),
        pose: characterPose(element),
      })
    )
  }

  const flipAtPlayhead = (element: CharacterElement) => {
    const start = startTime()
    // Travel from wherever the character is at the playhead, the way it faces (side left is turn 3).
    const x = xAt(element, start)
    writeCharacterTracks(
      element,
      characterFlipTracks(flipName(), { start, height: element.height, x, facing: facingAt(element, start) })
    )
  }

  const renderCharacterProperties = (element: CharacterElement) => {
    const values = createMemo(() => characterControlValues(element))
    return (
    <div class="property-section">
      <h4>Character</h4>
      <div class="property-row">
        <label>Figure</label>
        <select value={element.figure} onChange={(e) => {
          const figure = (e.target as HTMLSelectElement).value
          updateElement({ figure, ...(figure !== 'organic' && element.outfit === 'leaves' ? { outfit: 'basic' } : {}) })
        }}>
          <option value="fluid">Fluid</option>
          <option value="stick">Stick</option>
          <option value="organic">Organic cartoon</option>
          <option value="bean">Bean (white outlined)</option>
        </select>
      </div>
      <Show when={element.figure === 'bean'}>
        <div class="property-row">
          <label>Limbs</label>
          <select value={element.bean?.limbs ?? 'tube'} onChange={(e) => updateElement({ bean: { ...element.bean, limbs: e.currentTarget.value as 'tube' | 'line' } })}>
            <option value="tube">Outlined tubes</option>
            <option value="line">Bare lines</option>
          </select>
        </div>
        <div class="property-row"><label>Body fullness</label><input type="range" min="0.6" max="1.6" step="0.05" value={element.bean?.torso ?? 1} onInput={(e) => updateElement({ bean: { ...element.bean, torso: Number(e.currentTarget.value) } })} /></div>
      </Show>
      <Show when={element.figure === 'organic'}>
        <div class="property-row">
          <label>Body shape</label>
          <select value={bodyShapeChoice(element.body)} onChange={(e) => updateElement({ body: withBodyShape(element.body, (e.target as HTMLSelectElement).value) })}>
            <option value="">Standard</option>
            <For each={Object.entries(BODY_SHAPE_LABELS)}>{([name, label]) => <option value={name}>{label}</option>}</For>
            <Show when={bodyShapeChoice(element.body) === 'custom'}><option value="custom">Custom measurements</option></Show>
          </select>
        </div>
      </Show>
      <div class="property-row">
        <label>Look</label>
        <select value={element.look} onChange={(e) => updateElement({ look: (e.target as HTMLSelectElement).value })}>
          <option value="clean">Clean</option>
          <option value="pencil">Pencil</option>
          <option value="silhouette">Silhouette</option>
        </select>
      </div>
      <div class="property-row">
        <label>Build</label>
        <select
          value={buildName(element.build) ?? ''}
          onChange={(e) => {
            const name = (e.target as HTMLSelectElement).value as CharacterBuildName
            if (name) updateElement({ build: { ...CHARACTER_BUILDS[name].build } })
          }}
        >
          <Show when={!buildName(element.build)}>
            <option value="">Custom</option>
          </Show>
          <For each={Object.entries(CHARACTER_BUILDS)}>{([name, entry]) => <option value={name}>{entry.label}</option>}</For>
        </select>
      </div>
      <For
        each={
          (element.figure === 'stick' ? ['headSize', 'legLength', 'armLength'] : ['headSize', 'shoulderWidth', 'hipWidth', 'legLength', 'armLength']) as Array<
            'headSize' | 'shoulderWidth' | 'hipWidth' | 'legLength' | 'armLength'
          >
        }
      >
        {(field) => {
          const range = { headSize: [0.18, 0.46], shoulderWidth: [0, 0.14], hipWidth: [0, 0.08], legLength: [0.7, 1.2], armLength: [0.7, 1.2] }[field]
          return (
            <div class="property-row">
              <label>{{ headSize: 'Head', shoulderWidth: 'Shoulders', hipWidth: 'Hips', legLength: 'Legs', armLength: 'Arms' }[field]}</label>
              <input
                type="range"
                min={range[0]}
                max={range[1]}
                step="0.005"
                value={values()[field]}
                // One undo step per drag, not one per tick.
                onPointerDown={() => props.sceneStore.beginInteraction()}
                onPointerUp={() => props.sceneStore.endInteraction()}
                onChange={() => props.sceneStore.endInteraction()}
                onInput={(e) => updateElement({ build: { ...element.build, [field]: parseFloat((e.target as HTMLInputElement).value) } })}
              />
            </div>
          )
        }}
      </For>
      <div class="property-row">
        <label>Line</label>
        <input type="color" value={values().ink} onInput={(e) => updateElement(characterColorFields(element, 'ink', e.currentTarget.value))} />
      </div>
      <div class="property-row">
        <label>Skin</label>
        <input type="color" value={values().skin === 'none' ? '#ffffff' : values().skin} onInput={(e) => updateElement(characterColorFields(element, 'skin', e.currentTarget.value))} />
      </div>
      <div class="property-row">
        <label>Clothes</label>
        <select value={element.outfit} onChange={(e) => updateElement({ outfit: (e.target as HTMLSelectElement).value })}>
          <option value="basic">Editable outfit</option>
          <option value="none">None</option>
          <Show when={element.figure === 'organic'}><option value="leaves">Leaf garments</option></Show>
        </select>
      </div>
      <div class="property-row">
        <label>Hands</label>
        <select value={values().hands} onChange={(e) => updateElement({ hands: (e.target as HTMLSelectElement).value })}>
          <option value="dot">Round</option>
          <option value="cartoon">Cartoon gloves</option>
          <option value="natural">Natural (five fingers, for mudras)</option>
          <option value="mitten">Mittens</option>
        </select>
      </div>
      <Show when={element.outfit === 'basic'}>
        <div class="property-row">
          <label>Outfit preset</label>
          <select value="" onChange={(e) => {
            const category = e.currentTarget.value as OutfitCategory
            if (category) {
              const outfit = outfitPreset(category)
              updateElement({ top: outfit.top, trouserStyle: outfit.trouserStyle, shirt: outfit.shirt, trousers: outfit.trousers, sleeves: outfit.sleeves, bottom: outfit.bottom, collar: outfit.collar, tie: outfit.tie ?? undefined, over: undefined })
            }
            e.currentTarget.value = ''
          }}>
            <option value="">Start from…</option>
            <option value="everyday">Everyday</option><option value="formal">Formal</option><option value="casual">Casual</option>
          </select>
        </div>
        <div class="property-row">
          <label>Top cut</label>
          <select value={element.top ?? 'tshirt'} onChange={(e) => updateElement({ top: e.currentTarget.value, collar: e.currentTarget.value === 'shirt', tie: undefined })}>
            <option value="tshirt">T-shirt</option><option value="shirt">Shirt</option><option value="blouse">Blouse</option><option value="dress">Dress</option>
          </select>
        </div>
        <div class="property-row">
          <label>Top colour</label>
          <input type="color" value={element.shirt} onInput={handleColorChange('shirt')} />
        </div>
        <div class="property-row">
          <label>Bottom colour</label>
          <input type="color" disabled={element.top === 'dress'} value={element.top === 'dress' ? element.shirt : element.trousers} onInput={handleColorChange('trousers')} />
        </div>
        <div class="property-row">
          <label>Sleeves</label>
          <select value={element.sleeves ?? 'short'} onChange={(e) => updateElement({ sleeves: (e.target as HTMLSelectElement).value })}>
            <option value="short">Short</option>
            <option value="long">Long</option>
            <option value="none">None</option>
          </select>
        </div>
        <div class="property-row">
          <label>Below</label>
          <select disabled={element.top === 'dress'} value={element.top === 'dress' ? 'skirt' : element.bottom ?? 'trousers'} onChange={(e) => updateElement({ bottom: (e.target as HTMLSelectElement).value })}>
            <option value="trousers">Trousers</option>
            <option value="shorts">Shorts</option>
            <option value="skirt">Skirt</option>
          </select>
        </div>
        <div class="property-row">
          <label>Trouser style</label>
          <select disabled={element.top === 'dress' || element.bottom === 'skirt'} value={element.trouserStyle ?? 'plain'} onChange={(e) => updateElement({ trouserStyle: e.currentTarget.value })}>
            <option value="plain">Plain</option><option value="jeans">Jeans</option><option value="cargo">Cargo</option>
          </select>
        </div>
        <div class="property-row">
          <label>Over</label>
          <select value={element.over ?? ''} onChange={(e) => updateElement({ over: (e.target as HTMLSelectElement).value || undefined })}>
            <option value="">Nothing</option>
            <option value="apron">Apron</option>
            <option value="labCoat">Lab coat</option>
            <option value="hoodie">Hoodie</option>
            <option value="cardigan">Cardigan</option>
            <option value="overalls">Overalls</option>
            <option value="sari">Sari</option>
          </select>
        </div>
        <div class="property-row">
          <label>Shoes</label>
          <select value={element.shoes ?? 'none'} onChange={(e) => updateElement({ shoes: (e.target as HTMLSelectElement).value })}>
            <option value="none">None</option>
            <option value="boots">Boots</option>
          </select>
        </div>
        <div class="property-row">
          <label>Collar</label>
          <input type="checkbox" checked={element.collar ?? element.top === 'shirt'} onChange={(e) => updateElement({ collar: (e.target as HTMLInputElement).checked })} />
        </div>
        <div class="property-row">
          <label>Tie</label>
          <input type="checkbox" checked={Boolean(element.tie)} onChange={(e) => updateElement({ tie: (e.target as HTMLInputElement).checked ? '#2b4f8c' : undefined })} />
          <Show when={element.tie}>
            <input type="color" value={element.tie} onInput={handleColorChange('tie')} />
          </Show>
        </div>
      </Show>

      <h4>Head</h4>
      <div class="property-row"><label>Line width</label><input type="number" min="0" step="0.1" value={values().lineWidth} onChange={(e) => {
        const width = Math.max(0, Number(e.currentTarget.value))
        updateElement({ lineWidth: width, ...(element.body?.outline?.width !== undefined ? { body: { ...element.body, outline: { ...element.body.outline, width } } } : {}) })
      }} /></div>
      <div class="property-row">
        <label>Face style</label>
        <select value={values().faceStyle} onChange={(e) => updateElement({ faceStyle: e.currentTarget.value as CharacterElement['faceStyle'] })}>
          <option value="simple">Simple</option>
          <option value="anime">Colour anime</option>
          <option value="oval">Big oval eyes</option>
        </select>
      </div>
      <div class="property-row">
        <label>Face shape</label>
        <select value={values().faceShape} onChange={(e) => updateElement({ faceShape: e.currentTarget.value as CharacterElement['faceShape'] })}>
          <option value="round">Round</option><option value="angular">Angular jaw</option>
        </select>
      </div>
      <Show when={values().faceShape === 'angular'}>
        <div class="property-row"><label>Jaw width</label><input type="range" min="0.55" max="0.95" step="0.01" value={values().jawWidth} onInput={(e) => updateElement({ jawWidth: Number(e.currentTarget.value) })} /></div>
        <div class="property-row"><label>Chin width</label><input type="range" min="0.03" max="0.35" step="0.01" value={values().chinWidth} onInput={(e) => updateElement({ chinWidth: Number(e.currentTarget.value) })} /></div>
      </Show>
      <Show when={values().faceStyle === 'anime'}>
        <div class="property-row"><label>Eye size</label><input type="range" min="0.5" max="1.2" step="0.01" value={values().eyeScale} onInput={(e) => updateElement({ eyeScale: Number(e.currentTarget.value) })} /></div>
        <div class="property-row"><label>Eye height</label><input type="range" min="0.45" max="1.2" step="0.01" value={values().eyeAspect} onInput={(e) => updateElement({ eyeAspect: Number(e.currentTarget.value) })} /></div>
        <div class="property-row">
          <label>Iris colour</label>
          <input type="color" value={values().irisColor} onInput={handleColorChange('irisColor')} />
        </div>
        <div class="property-row">
          <label>Eyelashes</label>
          <input type="checkbox" checked={values().eyeLashes} onChange={(e) => updateElement({ eyeLashes: e.currentTarget.checked })} />
        </div>
      </Show>
      <div class="property-row">
        <label>Age creases</label>
        <input type="range" min="0" max="1" step="0.05" value={values().ageLines} onInput={(e) => updateElement({ ageLines: Number(e.currentTarget.value) })} />
      </div>
      <div class="property-row">
        <label>Cast</label>
        <select
          value=""
          title="Dress this character as one of the ready-made cast: build, hair, facial hair, glasses and clothes"
          onChange={(e) => {
            const name = (e.target as HTMLSelectElement).value as CastName
            if (name) updateElement(castElementFields(name))
            ;(e.target as HTMLSelectElement).value = ''
          }}
        >
          <option value="">Dress as…</option>
          <For each={Object.entries(CHARACTER_CAST)}>{([name, member]) => <option value={name}>{member.label}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label>Hair</label>
        <select value={element.hair ?? ''} onChange={(e) => updateElement({ hair: (e.target as HTMLSelectElement).value || undefined, hairDetails: undefined })}>
          <option value="">None</option>
          <For each={Object.keys(HAIR_STYLES)}>{(name) => <option value={name}>{name}</option>}</For>
        </select>
      </div>
      <Show when={element.hair || element.facialHair}>
        <div class="property-row">
          <label>Hair colour</label>
          <input type="color" value={element.hairColor ?? resolveHair('short').color} onInput={handleColorChange('hairColor')} />
        </div>
      </Show>
      <div class="property-row">
        <label>Facial hair</label>
        <select value={element.facialHair ?? ''} onChange={(e) => updateElement({ facialHair: (e.target as HTMLSelectElement).value || undefined })}>
          <option value="">None</option>
          <For each={Object.keys(FACIAL_HAIR_STYLES)}>{(name) => <option value={name}>{name}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label>Glasses</label>
        <select value={element.glasses ?? ''} onChange={(e) => updateElement({ glasses: (e.target as HTMLSelectElement).value || undefined })}>
          <option value="">None</option>
          <For each={Object.keys(GLASSES_STYLES)}>{(name) => <option value={name}>{name}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label>Hat</label>
        <select value={element.hat ?? ''} onChange={(e) => updateElement({ hat: (e.target as HTMLSelectElement).value || undefined })}>
          <option value="">None</option>
          <For each={Object.keys(HAT_STYLES)}>{(name) => <option value={name}>{name}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label>Ears</label>
        <input type="checkbox" checked={element.ears ?? false} onChange={(e) => updateElement({ ears: (e.target as HTMLInputElement).checked })} />
      </div>
      <div class="property-row"><label>Nose</label><input type="checkbox" checked={element.faceNose ?? false} onChange={(e) => updateElement({ faceNose: e.currentTarget.checked })} /></div>
      <div class="property-row">
        <label>Teeth</label>
        <input type="checkbox" checked={element.teeth ?? false} title="A row of upper teeth when the mouth opens" onChange={(e) => updateElement({ teeth: (e.target as HTMLInputElement).checked || undefined })} />
      </div>
      <div class="property-row">
        <label>Tongue</label>
        <input type="checkbox" checked={element.tongue ?? false} title="A tongue when the mouth opens" onChange={(e) => updateElement({ tongue: (e.target as HTMLInputElement).checked || undefined })} />
      </div>
      <div class="property-row">
        <label>Feet</label>
        <select value={element.feet ?? 'round'} onChange={(e) => updateElement({ feet: (e.target as HTMLSelectElement).value === 'round' ? undefined : (e.target as HTMLSelectElement).value })}>
          <For each={FOOT_SHAPES}>{(name) => <option value={name}>{name}</option>}</For>
        </select>
      </div>
      <For each={[['right', 'Right hand'], ['left', 'Left hand'], ['both', 'Both hands']] as const}>
        {([side, label]) => (
          <div class="property-row">
            <label>{label}</label>
            <select
              value={element.holding?.[side] ?? ''}
              title="What this hand holds; a held.* track lets go of it"
              onChange={(e) => {
                const item = (e.target as HTMLSelectElement).value
                const holding = { ...element.holding, [side]: item || undefined }
                updateElement({ holding: Object.values(holding).some(Boolean) ? holding : undefined })
              }}
            >
              <option value="">Nothing</option>
              <For each={Object.entries(HELD_ITEMS).filter(([, info]) => (side === 'both' ? info.hands !== 'one' : info.hands !== 'both'))}>
                {([name]) => <option value={name}>{name}</option>}
              </For>
            </select>
          </div>
        )}
      </For>

      <h4>Pose</h4>
      <div class="property-row">
        <label>View</label>
        <div class="character-views">
          <For each={CHARACTER_VIEWS}>
            {([turn, label]) => (
              <button
                classList={{ active: Math.abs((characterPose(element).turn ?? 0) - turn) < 0.01 }}
                onClick={() => setCharacterView(element, turn)}
              >
                {label}
              </button>
            )}
          </For>
        </div>
      </div>
      <div class="property-row">
        <label>Turn</label>
        <input
          type="range"
          min="0"
          max="4"
          step="0.05"
          value={characterPose(element).turn ?? 0}
          onInput={(e) => setCharacterView(element, parseFloat((e.target as HTMLInputElement).value))}
        />
      </div>
      <div class="property-row">
        <label>Body</label>
        <select value={element.poseName ?? 'rest'} onChange={(e) => setCharacterPose(element, (e.target as HTMLSelectElement).value as keyof typeof HUMAN_POSES)}>
          <For each={CHARACTER_POSES}>{([name, label]) => <option value={name}>{label}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label>Face</label>
        <select value={element.faceName ?? ''} onChange={(e) => setCharacterFace(element, (e.target as HTMLSelectElement).value)}>
          <option value="">From the pose</option>
          <For each={Object.keys(HUMAN_EXPRESSIONS)}>{(name) => <option value={name}>{name}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label></label>
        <button class="character-key-btn" onClick={() => keyCharacterPose(element)}>
          ◆ Keyframe pose at playhead
        </button>
      </div>
      <p class="property-hint">
        To animate: pick a view, a pose and a face, then keyframe it. Move the playhead, pick the next pose, and keyframe
        again. The character moves between them.
      </p>

      <h4>Dance</h4>
      <div class="property-row">
        <label>Style</label>
        <select value={danceStyle()} onChange={(e) => pickDanceStyle((e.target as HTMLSelectElement).value as CharacterDanceName)}>
          <For each={Object.entries(CHARACTER_DANCES)}>{([name, style]) => <option value={name}>{style.label}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label>Move</label>
        <select value={danceMove()} onChange={(e) => setDanceMove((e.target as HTMLSelectElement).value)}>
          <option value="">Whole routine</option>
          <For each={Object.entries(('moves' in CHARACTER_DANCES[danceStyle()] ? (CHARACTER_DANCES[danceStyle()] as typeof CHARACTER_DANCES.disco).moves : {}))}>{([name, move]) => <option value={name}>{move.label}</option>}</For>
        </select>
      </div>
      <Show when={beatGrid()}>
        <div class="property-row">
          <label>Follow beat ({beatGrid()!.bpm} bpm)</label>
          <input type="checkbox" checked={followMusic()} onChange={(e) => setFollowMusic(e.currentTarget.checked)} />
        </div>
      </Show>
      <Show when={!onBeat()}>
        <div class="property-row">
          <label>Tempo (bpm)</label>
          <input
            type="number"
            min="40"
            max="220"
            value={danceBpm()}
            onInput={(e) => setDanceBpm(Math.min(220, Math.max(40, parseFloat((e.target as HTMLInputElement).value) || 120)))}
          />
        </div>
      </Show>
      <div class="property-row">
        <label></label>
        <button class="character-key-btn" onClick={() => danceFromPlayhead(element)}>
          🕺 Dance from playhead ({(danceLength(danceStyle(), danceTempo(), danceMove() || undefined) / 1000).toFixed(1)} s)
        </button>
      </div>
      <div class="property-row">
        <label>Flip</label>
        <select value={flipName()} onChange={(e) => setFlipName((e.target as HTMLSelectElement).value as FlipName)}>
          <For each={Object.entries(FLIPS)}>{([name, flip]) => <option value={name}>{flip.label}</option>}</For>
        </select>
      </div>
      <div class="property-row">
        <label></label>
        <button class="character-key-btn" onClick={() => flipAtPlayhead(element)}>
          🤸 Flip at playhead ({(FLIPS[flipName()].duration / 1000).toFixed(1)} s)
        </button>
      </div>
      <p class="property-hint">
        Writes the dance or flip as keyframes from the playhead (a few a beat), keeping the character's keys before and
        after it. Every key can then be edited like any other. Following the beat, it takes the music's tempo (an audio
        element's Beat) and starts on the beat nearest the playhead. Flips travel the way the character faces (pick Side
        or Side (left) first). With gloves or natural hands the dance keys the hand shapes and mudras too.
      </p>
      <CharacterActingPanel element={element} store={props.store} sceneStore={props.sceneStore} />
    </div>
    )
  }

  const [mapCity, setMapCity] = createSignal('')
  const [mapCustom, setMapCustom] = createSignal({ name: '', lat: '', lon: '' })
  const [tripSeconds, setTripSeconds] = createSignal(6)

  const addMapPlace = (element: MapElement, name: string, lon: number, lat: number) => {
    if (!name.trim() || !Number.isFinite(lon) || !Number.isFinite(lat)) return
    const id = placeId(name, element.places.map((p) => p.id))
    updateElement({ places: [...element.places, { id, name: name.trim(), lon, lat }] })
  }

  const moveMapPlace = (element: MapElement, index: number, by: number) => {
    const places = [...element.places]
    const [place] = places.splice(index, 1)
    places.splice(Math.max(0, Math.min(places.length, index + by)), 0, place)
    updateElement({ places })
  }

  const mapViewAnimated = (element: MapElement) =>
    (props.store.state.timeline?.tracks ?? []).some(
      (track) => (track.target === element.name || track.target === element.id) && track.property.startsWith('view.')
    )

  /**
   * Change the map's view. Once the view is animated, the change is keyed at
   * the playhead (as the camera is), so the preview always shows what is set.
   */
  const setMapView = (element: MapElement, view: { lon: number; lat: number; zoom: number }) => {
    updateElement({ view })
    if (mapViewAnimated(element)) props.store.keyValuesAtPlayhead(element.name, { 'view.lon': view.lon, 'view.lat': view.lat, 'view.zoom': view.zoom })
  }

  /** Key the map's view at the playhead: how a camera move starts. */
  const keyMapView = (element: MapElement) => {
    // The view on show now: animated values if any, else the element's own.
    const state = props.store.state.timeline?.getStateAtTime(props.store.currentTime()) ?? null
    const shown = mapElementProps(element, state)
    props.store.keyValuesAtPlayhead(element.name, { 'view.lon': shown['view.lon'], 'view.lat': shown['view.lat'], 'view.zoom': shown['view.zoom'] })
  }

  const animateTrip = (element: MapElement) => {
    const start = Math.round(props.store.currentTime())
    const duration = Math.max(500, tripSeconds() * 1000)
    updateElement({ view: fitPlaces(element) })
    props.store.replaceTracks(element.name, tripTracks(element, start, duration))
  }

  /** A chart: its kind, data and series as JSON, and its titles and scale. */
  const renderChartProperties = (element: ChartElement) => {
    const problem = chartElementProblem(element)
    const json = (value: unknown) => JSON.stringify(value ?? [], null, 1)
    const parsed = (text: string): unknown[] | null => {
      try {
        const value = JSON.parse(text)
        return Array.isArray(value) ? value : null
      } catch {
        return null
      }
    }
    return (
      <div class="property-section">
        <h4>Chart</h4>
        <div class="property-row">
          <label>Kind</label>
          <select value={element.chartKind} onChange={(e) => updateElement({ chartKind: (e.target as HTMLSelectElement).value })}>
            <For each={CHART_KINDS}>{(kind) => <option value={kind}>{kind}</option>}</For>
          </select>
        </div>
        <div class="property-row">
          <label>Title</label>
          <input type="text" value={element.title ?? ''} onChange={(e) => updateElement({ title: (e.target as HTMLInputElement).value })} />
        </div>
        <div class="property-row">
          <label>Theme</label>
          <select value={element.theme} onChange={(e) => updateElement({ theme: (e.target as HTMLSelectElement).value })}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>
        <div class="property-row">
          <label>Max</label>
          <input type="number" placeholder="auto" value={element.max ?? ''} onChange={(e) => { const v = parseFloat((e.target as HTMLInputElement).value); updateElement({ max: Number.isFinite(v) && v > 0 ? v : undefined }) }} />
        </div>
        <div class="property-row">
          <label>Value labels</label>
          <input type="text" placeholder="prefix" style={{ width: '30%' }} value={element.prefix ?? ''} onChange={(e) => updateElement({ prefix: (e.target as HTMLInputElement).value })} />
          <input type="text" placeholder="suffix" style={{ width: '30%' }} value={element.suffix ?? ''} onChange={(e) => updateElement({ suffix: (e.target as HTMLInputElement).value })} />
          <input type="number" min="0" max="4" title="Decimal places" style={{ width: '20%' }} value={element.decimals ?? 0} onChange={(e) => updateElement({ decimals: Math.max(0, Math.min(4, parseInt((e.target as HTMLInputElement).value, 10) || 0)) })} />
          <input type="checkbox" title="Show the values" checked={element.values !== false} onChange={(e) => updateElement({ values: (e.target as HTMLInputElement).checked })} />
        </div>
        <div class="property-row">
          <label>Axis titles</label>
          <input type="text" placeholder="x" style={{ width: '45%' }} value={element.axis?.x ?? ''} onChange={(e) => updateElement({ axis: { ...element.axis, x: (e.target as HTMLInputElement).value || undefined } })} />
          <input type="text" placeholder="y" style={{ width: '45%' }} value={element.axis?.y ?? ''} onChange={(e) => updateElement({ axis: { ...element.axis, y: (e.target as HTMLInputElement).value || undefined } })} />
        </div>
        <div class="property-row property-row-stacked">
          <label>Data</label>
          <textarea rows="6" spellcheck={false} style={{ 'font-family': 'ui-monospace, Menlo, monospace', width: '100%' }} value={json(element.data)} onChange={(e) => { const value = parsed((e.target as HTMLTextAreaElement).value); if (value) updateElement({ data: value }) }} />
        </div>
        <div class="property-row property-row-stacked">
          <label>Series</label>
          <textarea rows="3" spellcheck={false} placeholder='[{ "id": "plan", "label": "Plan" }, …]; each datum then has "values": { "plan": 40, … }' style={{ 'font-family': 'ui-monospace, Menlo, monospace', width: '100%' }} value={element.series?.length ? json(element.series) : ''} onChange={(e) => { const text = (e.target as HTMLTextAreaElement).value.trim(); const value = text ? parsed(text) : []; if (value) updateElement({ series: value.length ? value : undefined }) }} />
        </div>
        <Show when={problem}>
          <p class="property-hint" style={{ color: '#f87171' }}>{problem}</p>
        </Show>
        <p class="property-hint">
          Data is a list of <code>{'{ "id", "label", "value" }'}</code> (a slice, a bar or a point each; <code>"hidden": true</code> starts one out of sight). Its bars, points and slices are
          places a Character's beats aim at (<code>{`{ "surface": "${element.name}", "anchor": "bar:q2" }`}</code>) and change (<code>{'"then": { "edit": "set", "value": 80 }'}</code>, <code>show</code>, <code>highlight</code>, <code>pull</code>);
          the edits become tracks on this element, and a figure that leaps onto a bar rides it as it grows.
        </p>
      </div>
    )
  }

  /** A code panel: its listing, language and type; its height follows its lines. */
  const renderCodeProperties = (element: CodeElement) => {
    const resize = (changes: Partial<CodeElement>) => updateElement({ ...changes, height: codeElementHeight({ ...element, ...changes }) })
    return (
      <div class="property-section">
        <h4>Code</h4>
        <div class="property-row">
          <label>Language</label>
          <select value={element.language} onChange={(e) => updateElement({ language: (e.target as HTMLSelectElement).value })}>
            <For each={CODE_LANGUAGES}>{(language) => <option value={language}>{language}</option>}</For>
          </select>
        </div>
        <div class="property-row">
          <label>Font size</label>
          <input type="number" min="8" max="64" value={element.fontSize} onChange={(e) => resize({ fontSize: Math.max(8, Math.min(64, parseFloat((e.target as HTMLInputElement).value) || 16)) })} />
        </div>
        <div class="property-row">
          <label>Line numbers</label>
          <input type="checkbox" checked={element.lineNumbers} onChange={(e) => updateElement({ lineNumbers: (e.target as HTMLInputElement).checked })} />
        </div>
        <div class="property-row">
          <label>Hidden lines</label>
          <input
            type="text"
            placeholder="e.g. 3, 4 (typed in later)"
            value={(element.hidden ?? []).join(', ')}
            onChange={(e) => updateElement({ hidden: (e.target as HTMLInputElement).value.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isFinite(n) && n > 0) })}
          />
        </div>
        <div class="property-row property-row-stacked">
          <label>Listing</label>
          <textarea rows="8" spellcheck={false} style={{ 'font-family': 'ui-monospace, Menlo, monospace', width: '100%' }} value={element.code} onChange={(e) => resize({ code: (e.target as HTMLTextAreaElement).value })} />
        </div>
        <p class="property-hint">
          Its lines are places a Character's beats aim at: in a Character's Beats, write{' '}
          <code>{`{ "do": "point", "target": { "surface": "${element.name}", "anchor": "line:2" }, "then": { "surface": "${element.name}", "edit": "highlight", "anchor": "line:2" } }`}</code>.
          Edits (highlight, strike, remove, type, fling…) become tracks on this element.
        </p>
      </div>
    )
  }

  const renderMapProperties = (element: MapElement) => (
    <div class="property-section">
      <h4>Map</h4>
      <div class="property-row">
        <label>Map</label>
        <select value={element.base} onChange={(e) => updateElement({ base: (e.target as HTMLSelectElement).value })}>
          <option value="tiles">Street map (OpenStreetMap)</option>
          <option value="outline">World outline (offline)</option>
          <option value="pencil">Pencil outline</option>
        </select>
      </div>

      <h4>Places</h4>
      <For each={element.places}>
        {(place, index) => (
          <div class="property-row map-place">
            <label>{index() + 1}.</label>
            <span class="map-place-name" title={`${place.lat.toFixed(2)}, ${place.lon.toFixed(2)}`}>{place.name}</span>
            <button title="Earlier" disabled={index() === 0} onClick={() => moveMapPlace(element, index(), -1)}>↑</button>
            <button title="Later" disabled={index() === element.places.length - 1} onClick={() => moveMapPlace(element, index(), 1)}>↓</button>
            <button title="Remove" onClick={() => updateElement({ places: element.places.filter((p) => p.id !== place.id) })}>✕</button>
          </div>
        )}
      </For>
      <div class="property-row">
        <label>City</label>
        <select value={mapCity()} onChange={(e) => setMapCity((e.target as HTMLSelectElement).value)}>
          <option value="">Pick a city…</option>
          <For each={WORLD_CITIES}>{(city) => <option value={city.name}>{city.name}, {city.country}</option>}</For>
        </select>
        <button
          disabled={!mapCity()}
          onClick={() => {
            const city = WORLD_CITIES.find((c) => c.name === mapCity())
            if (city) addMapPlace(element, city.name, city.lon, city.lat)
            setMapCity('')
          }}
        >
          Add
        </button>
      </div>
      <div class="property-row map-custom">
        <label>Other</label>
        <input type="text" placeholder="Name" value={mapCustom().name} onInput={(e) => setMapCustom({ ...mapCustom(), name: (e.target as HTMLInputElement).value })} />
        <input type="number" placeholder="Lat" step="0.01" value={mapCustom().lat} onInput={(e) => setMapCustom({ ...mapCustom(), lat: (e.target as HTMLInputElement).value })} />
        <input type="number" placeholder="Lon" step="0.01" value={mapCustom().lon} onInput={(e) => setMapCustom({ ...mapCustom(), lon: (e.target as HTMLInputElement).value })} />
        <button
          onClick={() => {
            const { name, lat, lon } = mapCustom()
            addMapPlace(element, name, parseFloat(lon), parseFloat(lat))
            setMapCustom({ name: '', lat: '', lon: '' })
          }}
        >
          Add
        </button>
      </div>
      <div class="property-row">
        <label>Pins</label>
        <input type="color" value={element.pinColor} onInput={handleColorChange('pinColor')} />
      </div>

      <h4>Route</h4>
      <div class="property-row checkbox-row">
        <label>Connect places</label>
        <input type="checkbox" checked={element.route.show} onChange={(e) => updateElement({ route: { ...element.route, show: (e.target as HTMLInputElement).checked } })} />
      </div>
      <Show when={element.route.show}>
        <div class="property-row">
          <label>Shape</label>
          <select value={element.route.shape} onChange={(e) => updateElement({ route: { ...element.route, shape: (e.target as HTMLSelectElement).value } })}>
            <option value="arc">Flight arc</option>
            <option value="great-circle">Great circle</option>
            <option value="straight">Straight</option>
          </select>
        </div>
        <div class="property-row">
          <label>Colour</label>
          <input type="color" value={element.route.color} onInput={(e) => updateElement({ route: { ...element.route, color: (e.target as HTMLInputElement).value } })} />
        </div>
        <div class="property-row checkbox-row">
          <label>Dashed</label>
          <input type="checkbox" checked={element.route.dashed} onChange={(e) => updateElement({ route: { ...element.route, dashed: (e.target as HTMLInputElement).checked } })} />
        </div>
        <div class="property-row">
          <label>Marker</label>
          <select value={element.route.marker} onChange={(e) => updateElement({ route: { ...element.route, marker: (e.target as HTMLSelectElement).value } })}>
            <option value="arrow">Arrow</option>
            <option value="dot">Dot</option>
          </select>
        </div>
      </Show>

      <h4>View</h4>
      <div class="property-row">
        <label></label>
        <div class="character-views">
          <button onClick={() => setMapView(element, fitPlaces(element))} disabled={element.places.length === 0}>Fit to places</button>
          <button onClick={() => setMapView(element, fitPlaces({ ...element, places: [] }))}>Whole world</button>
        </div>
      </div>
      <div class="property-row">
        <label>Zoom</label>
        <input
          type="range"
          min="0"
          max="14"
          step="0.1"
          value={element.view.zoom}
          onInput={(e) => setMapView(element, { ...element.view, zoom: parseFloat((e.target as HTMLInputElement).value) })}
        />
      </div>
      <div class="property-row">
        <label></label>
        <button class="character-key-btn" onClick={() => keyMapView(element)}>◆ Keyframe view at playhead</button>
      </div>

      <h4>Animate</h4>
      <div class="property-row">
        <label>Trip (s)</label>
        <input type="number" min="0.5" step="0.5" value={tripSeconds()} onInput={(e) => setTripSeconds(parseFloat((e.target as HTMLInputElement).value) || 6)} />
      </div>
      <div class="property-row">
        <label></label>
        <button class="character-key-btn" disabled={element.places.length === 0} onClick={() => animateTrip(element)}>
          ✨ Animate trip from playhead
        </button>
      </div>
      <p class="property-hint">
        Add places in the order of the trip, then animate it: from the playhead, the first pin drops, the route draws
        itself with a marker travelling it, and each pin drops as the line arrives. To move the camera, keyframe the
        view, move the playhead and change it: once the view is animated, changes are keyed at the playhead.
      </p>
      <Show when={element.base === 'tiles'}>
        <p class="property-hint">
          Street map © OpenStreetMap contributors. Its tile servers are for light use; the world outline needs no network.
        </p>
      </Show>
    </div>
  )

  /** Properties for the selected element's type, bound to the live element view. */
  const renderTypeSpecificProperties = () => {
    switch (liveElement.type) {
      case 'rect': return [renderRectProperties(liveElement as RectElement), renderSketchProperties(liveElement as RectElement)]
      case 'circle': return [renderCircleProperties(liveElement as CircleElement), renderSketchProperties(liveElement as CircleElement)]
      case 'text': return renderTextProperties(liveElement as TextElement)
      case 'line': return [renderLineProperties(liveElement as LineElement), renderSketchProperties(liveElement as LineElement)]
      case 'arrow': return renderArrowProperties(liveElement as ArrowElement)
      case 'path': return [renderPathProperties(liveElement as PathElement), renderSketchProperties(liveElement as PathElement)]
      case 'image': return renderImageProperties(liveElement as ImageElement)
      case 'audio': return renderAudioProperties(liveElement as AudioElement)
      case 'video': return renderVideoProperties(liveElement as VideoElement)
      case 'symbol': return renderSymbolProperties(liveElement as SymbolInstanceElement)
      case 'character': return renderCharacterProperties(liveElement as CharacterElement)
      case 'map': return renderMapProperties(liveElement as MapElement)
      case 'code': return renderCodeProperties(liveElement as CodeElement)
      case 'chart': return renderChartProperties(liveElement as ChartElement)
      case 'scene3d': return <Scene3DProperties element={liveElement as Scene3DElement} store={props.store} update={(changes) => updateElement(changes)} />
      default: return null
    }
  }

  // Path segment helpers
  const addPathSegment = (segmentType: 'L' | 'Q' | 'C') => {
    const element = selectedElement() as PathElement
    if (!element || element.type !== 'path') return

    // Parse current path to find last point
    const d = element.d.trim()
    const lastPoint = getLastPathPoint(d)

    let newSegment = ''
    switch (segmentType) {
      case 'L':
        // Line: add 50px to the right
        newSegment = ` L ${lastPoint.x + 50} ${lastPoint.y}`
        break
      case 'Q':
        // Quadratic curve: control point above, end point to the right
        newSegment = ` Q ${lastPoint.x + 25} ${lastPoint.y - 40} ${lastPoint.x + 50} ${lastPoint.y}`
        break
      case 'C':
        // Cubic curve: two control points for S-curve
        newSegment = ` C ${lastPoint.x + 20} ${lastPoint.y - 40} ${lastPoint.x + 30} ${lastPoint.y + 40} ${lastPoint.x + 50} ${lastPoint.y}`
        break
    }

    updateElement({ d: d + newSegment })
  }

  // Helper to get last point from path data
  const getLastPathPoint = (d: string): { x: number; y: number } => {
    const numbers = d.match(/-?[\d.]+/g)
    if (!numbers || numbers.length < 2) return { x: 50, y: 50 }
    const x = parseFloat(numbers[numbers.length - 2])
    const y = parseFloat(numbers[numbers.length - 1])
    return { x: isNaN(x) ? 50 : x, y: isNaN(y) ? 50 : y }
  }

  const renderPathProperties = (element: PathElement) => {
    // For SVG paths, we only support string fill values (not gradients)
    const fillStr = () => (typeof element.fill === 'string' ? element.fill : 'transparent')

    return (
    <>
      <Show when={element.shape}>
        {(shape) => (
          <div class="property-section">
            <h4>{shape().kind === 'star' ? '★ Star' : '⬡ Polygon'}</h4>
            <div class="property-row">
              <label>{shape().kind === 'star' ? 'Points' : 'Sides'}</label>
              <input
                type="number"
                min={shape().kind === 'star' ? 2 : 3}
                max="20"
                step="1"
                value={shape().points}
                onInput={(e) =>
                  props.sceneStore.updateShape(element.id, { points: Number(e.currentTarget.value) })
                }
              />
            </div>
            <Show when={shape().kind === 'star'}>
              <div class="property-row">
                <label>Inner %</label>
                <input
                  type="number"
                  min="5"
                  max="100"
                  step="5"
                  value={Math.round((shape().innerRatio ?? 0.5) * 100)}
                  onInput={(e) =>
                    props.sceneStore.updateShape(element.id, {
                      innerRatio: Math.min(1, Math.max(0.05, Number(e.currentTarget.value) / 100)),
                    })
                  }
                />
              </div>
            </Show>
            <p class="property-hint">Resize the shape on the stage; sides/points stay parametric.</p>
          </div>
        )}
      </Show>

      {/* Shape morph: tween this path into a target polygon/star over the timeline. */}
      <div class="property-section">
        <h4>🌀 Shape Morph</h4>
        <Show
          when={!hasMorph(element)}
          fallback={
            <p class="property-hint">
              A shape-morph track is on this element. Edit or remove it from the timeline
              (the <code>d</code> track).
            </p>
          }
        >
          <div class="property-row">
            <label>Morph to</label>
            <select
              value={morphFromPath() ? 'path' : morphKind()}
              onChange={(e) => {
                const value = e.currentTarget.value
                setMorphFromPath(value === 'path')
                if (value !== 'path') setMorphKind(value as PolyStarKind)
              }}
            >
              <option value="polygon">Polygon</option>
              <option value="star">Star</option>
              <option value="path" disabled={otherPaths(element).length === 0}>Another path…</option>
            </select>
          </div>
          <Show when={morphFromPath()}>
            <div class="property-row">
              <label>Path</label>
              <select value={morphTargetPath(element)?.id ?? ''} onChange={(e) => setMorphPathId(e.currentTarget.value)}>
                <For each={otherPaths(element)}>{(p) => <option value={p.id}>{p.name}</option>}</For>
              </select>
            </div>
            <div class="property-row">
              <label title="Scale the target into this shape's box; off keeps its drawn size">Fit box</label>
              <input type="checkbox" checked={morphFit()} onChange={(e) => setMorphFit(e.currentTarget.checked)} />
            </div>
          </Show>
          <Show when={!morphFromPath()}>
          <div class="property-row">
            <label>{morphKind() === 'star' ? 'Points' : 'Sides'}</label>
            <input
              type="number"
              min={morphKind() === 'star' ? 2 : 3}
              max="20"
              step="1"
              value={morphPoints()}
              onInput={(e) => setMorphPoints(Math.max(2, Number(e.currentTarget.value)))}
            />
          </div>
          <Show when={morphKind() === 'star'}>
            <div class="property-row">
              <label>Inner %</label>
              <input
                type="number"
                min="5"
                max="100"
                step="5"
                value={Math.round(morphInner() * 100)}
                onInput={(e) => setMorphInner(Math.min(1, Math.max(0.05, Number(e.currentTarget.value) / 100)))}
              />
            </div>
          </Show>
          </Show>
          <div class="property-actions">
            <button type="button" class="secondary-button" onClick={() => createShapeMorph(element)}>
              Create shape morph →
            </button>
          </div>
          <p class="property-hint">
            Tweens the current shape into the target across the timeline. Play to see it. Draw the target
            with the ✒️ Pen, then hide it.
          </p>
        </Show>
      </div>

      <div class="property-section">
        <h4>Path Data</h4>
        <div class="property-row">
          <label>SVG Path</label>
          <input
            type="text"
            value={element.d}
            onInput={handlePathDataChange}
            placeholder="M 0 0 L 100 100"
          />
        </div>
        <div class="path-segment-buttons">
          <button class="path-segment-btn" onClick={() => addPathSegment('L')} title="Add straight line">
            + Line
          </button>
          <button class="path-segment-btn" onClick={() => addPathSegment('Q')} title="Add quadratic curve">
            + Curve
          </button>
          <button class="path-segment-btn" onClick={() => addPathSegment('C')} title="Add cubic bezier">
            + S-Curve
          </button>
        </div>
        <p class="path-hint">
          Drag control points on canvas to shape curves
        </p>
      </div>
      <div class="property-section">
        <h4>Appearance</h4>
        <div class="property-row">
          <label>Fill</label>
          <input
            type="color"
            value={fillStr() === 'transparent' ? '#000000' : fillStr()}
            onChange={handleColorChange('fill')}
          />
          <input
            type="text"
            value={fillStr()}
            onInput={handleColorChange('fill')}
            class="color-text"
          />
        </div>
        <div class="property-row">
          <label>Stroke</label>
          <input
            type="color"
            value={element.stroke}
            onChange={handleColorChange('stroke')}
          />
          <input
            type="text"
            value={element.stroke}
            onInput={handleColorChange('stroke')}
            class="color-text"
          />
        </div>
        <div class="property-row">
          <label>Stroke Width</label>
          <input
            type="number"
            value={element.strokeWidth}
            onInput={handleNumberChange('strokeWidth')}
            min="1"
            step="1"
          />
        </div>
        <div class="property-row">
          <label>Line Cap</label>
          <select value={element.lineCap} onChange={handleLineCapChange}>
            {LINE_CAP_OPTIONS.map((cap) => (
              <option value={cap}>{cap}</option>
            ))}
          </select>
        </div>
        <div class="property-row">
          <label>Line Join</label>
          <select value={element.lineJoin} onChange={handleLineJoinChange}>
            {LINE_JOIN_OPTIONS.map((join) => (
              <option value={join}>{join}</option>
            ))}
          </select>
        </div>
        <div class="property-row checkbox-row">
          <label>Closed Path</label>
          <input
            type="checkbox"
            checked={element.closed}
            onChange={handleCheckboxChange('closed')}
          />
        </div>
      </div>

      {/* Motion Path section */}
      <Show when={animatableElements().length > 0}>
        <div class="property-section">
          <h4>
            Motion Path
            <HelpIcon
              content="Animate an element along this path. Select an element and click Apply to create the animation."
              position="left"
            />
          </h4>
          <div class="property-row">
            <label>Element</label>
            <select
              value={motionPathTarget()}
              onChange={(e) => setMotionPathTarget(e.currentTarget.value)}
            >
              <option value="">Select element...</option>
              <For each={animatableElements()}>
                {(el) => <option value={el.name}>{el.name}</option>}
              </For>
            </select>
          </div>
          <div class="property-row">
            <label>Duration</label>
            <input
              type="number"
              value={motionPathDuration()}
              onInput={(e) => setMotionPathDuration(parseInt(e.currentTarget.value) || 2000)}
              min="100"
              step="100"
            />
            <span class="unit">ms</span>
          </div>
          <div class="property-row checkbox-row">
            <label>Auto-Rotate</label>
            <input
              type="checkbox"
              checked={motionPathAutoRotate()}
              onChange={(e) => setMotionPathAutoRotate(e.currentTarget.checked)}
            />
          </div>
          <Show when={motionPathAutoRotate()}>
            <div class="property-row">
              <label>Rotation Offset</label>
              <input
                type="number"
                value={motionPathRotateOffset()}
                onInput={(e) => setMotionPathRotateOffset(parseInt(e.currentTarget.value) || 0)}
                step="15"
              />
              <span class="unit">deg</span>
            </div>
          </Show>
          <div class="property-row">
            <button
              class="apply-motion-path-btn"
              onClick={handleApplyMotionPath}
              disabled={!motionPathTarget()}
            >
              Apply Motion Path
            </button>
          </div>
        </div>
      </Show>
    </>
  )}

  return (
    <div class="property-panel">
      <div class="panel-header">
        <span>Properties</span>
        <HelpIcon
          content="Edit the selected element or keyframe. Change position, size, colors, and animation values here."
          position="left"
        />
      </div>

      <div class="panel-content">
        <Show when={props.store.selectedMarker()}>{(marker) => <MarkerInspector store={props.store} marker={marker()} />}</Show>

        {/* Spring tracks are authored as parameters, not keyframes — the engine
            derives the motion — so they get their own inspector rather than a
            keyframe row. */}
        <Show when={selectedSpring()}>
          {(spring) => (
            <>
              <div class="property-section">
                <h4>Spring Track</h4>
                <div class="property-row">
                  <label>Target</label>
                  <span class="property-value">{spring().target}</span>
                </div>
                <div class="property-row">
                  <label>Property</label>
                  <span class="property-value">{spring().property}</span>
                </div>
                <div class="property-row">
                  <label>Settles in</label>
                  <span class="property-value">
                    {springSettleMs()} ms
                    <Show when={springOvershoots()}>
                      <span class="spring-flag" title="Underdamped: the spring passes its target before settling">
                        overshoots
                      </span>
                    </Show>
                  </span>
                </div>
              </div>

              <div class="property-section">
                <h4>Feel</h4>
                <div class="spring-presets">
                  {SPRING_PRESET_BUTTONS.map((preset) => (
                    <button
                      class="spring-preset-btn"
                      onClick={() => updateSpringParam(preset.spring)}
                      title={`stiffness ${preset.spring.stiffness}, damping ${preset.spring.damping}`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
                <p class="property-hint">
                  Stiffness and damping interact — presets are pairs that work. Tune
                  from there below.
                </p>
              </div>

              <div class="property-section">
                <h4>Values</h4>
                <div class="property-row">
                  <label>From</label>
                  <input
                    type="number"
                    value={spring().spring.from}
                    step="0.1"
                    onInput={(e) => updateSpringParam({ from: Number(e.currentTarget.value) })}
                  />
                </div>
                <div class="property-row">
                  <label>To</label>
                  <input
                    type="number"
                    value={spring().spring.to}
                    step="0.1"
                    onInput={(e) => updateSpringParam({ to: Number(e.currentTarget.value) })}
                  />
                </div>
                <div class="property-row">
                  <label>Delay (ms)</label>
                  <input
                    type="number"
                    value={spring().delay ?? 0}
                    min="0"
                    step="10"
                    onInput={(e) => updateSpringParam({ delay: Number(e.currentTarget.value) })}
                  />
                </div>
              </div>

              <div class="property-section">
                <h4>Physics</h4>
                <div class="property-row">
                  <label title="Higher is snappier">Stiffness</label>
                  <input
                    type="range"
                    min="20"
                    max="500"
                    step="5"
                    value={spring().spring.stiffness ?? 180}
                    onInput={(e) => updateSpringParam({ stiffness: Number(e.currentTarget.value) })}
                  />
                  <span class="property-value num">{spring().spring.stiffness ?? 180}</span>
                </div>
                <div class="property-row">
                  <label title="Higher settles sooner; 0 oscillates forever">Damping</label>
                  <input
                    type="range"
                    min="0"
                    max="60"
                    step="1"
                    value={spring().spring.damping ?? 12}
                    onInput={(e) => updateSpringParam({ damping: Number(e.currentTarget.value) })}
                  />
                  <span class="property-value num">{spring().spring.damping ?? 12}</span>
                </div>
                <div class="property-row">
                  <label title="Higher is more sluggish">Mass</label>
                  <input
                    type="range"
                    min="0.2"
                    max="5"
                    step="0.1"
                    value={spring().spring.mass ?? 1}
                    onInput={(e) => updateSpringParam({ mass: Number(e.currentTarget.value) })}
                  />
                  <span class="property-value num">{spring().spring.mass ?? 1}</span>
                </div>
                <div class="property-row">
                  <label title="Initial velocity in units per second — a flick at the start">
                    Velocity
                  </label>
                  <input
                    type="number"
                    value={spring().spring.velocity ?? 0}
                    step="10"
                    onInput={(e) => updateSpringParam({ velocity: Number(e.currentTarget.value) })}
                  />
                </div>
                <p class="property-hint">
                  The scene extends automatically to fit the spring's settle time.
                </p>
              </div>
            </>
          )}
        </Show>

        {/* Text tracks are authored as words and options; their keyframes are
            only progress, so they get their own inspector too. */}
        {/* Not keyed: every edit replaces the track object, and remounting would
            drop a slider mid-drag. The accessor updates props in place. */}
        <Show when={selectedTextTrack()}>
          {(track) => <TextTrackInspector store={props.store} track={track()} />}
        </Show>

        <Show when={selectedInertiaTrack()}>
          {(track) => <InertiaInspector store={props.store} track={track()} />}
        </Show>

        {/* Show keyframe properties when keyframe is selected */}
        <Show when={selectedKeyframe()}>
          {(keyframe) => (
            <>
              <div class="property-section">
                <h4>Track</h4>
                <div class="property-row">
                  <label>Target</label>
                  <span class="property-value">{selectedTrack()?.target}</span>
                </div>
                <div class="property-row">
                  <label>Property</label>
                  <span class="property-value">{selectedTrack()?.property}</span>
                </div>
              </div>

              <div class="property-section">
                <h4>Keyframe</h4>
                <div class="property-row">
                  <label>Time (ms)</label>
                  <input
                    type="number"
                    value={keyframe().time}
                    onInput={handleTimeChange}
                    min="0"
                    step="10"
                  />
                </div>
                <div class="property-row">
                  <label>Value</label>
                  <input
                    type={typeof keyframe().value === 'number' ? 'number' : 'text'}
                    value={String(keyframe().value)}
                    onInput={handleValueChange}
                    step="0.1"
                  />
                </div>
                <div class="property-row">
                  <label>Easing</label>
                  <select value={getEasingSelectValue(keyframe().easing)} onChange={handleEasingChange}>
                    {BUILTIN_EASING_OPTIONS.map((easing) => (
                      <option value={easing}>{easing}</option>
                    ))}
                    <option value="elastic">elastic</option>
                    <option value="bounce">bounce</option>
                    <option value="back">back (overshoot)</option>
                    <option value="steps">steps</option>
                    <option value="custom">Custom Curve...</option>
                  </select>
                </div>
                <Show when={(() => { const easing = keyframe().easing; return isParametricEasing(easing) ? easing : undefined })()}>
                  {(easing) => (
                    <>
                      <Show when={easing().type !== 'steps'}>
                        <div class="property-row">
                          <label>Ease mode</label>
                          <select
                            value={(easing() as { mode?: EaseMode }).mode ?? 'out'}
                            onChange={(e) => updateParametricEasing({ mode: (e.target as HTMLSelectElement).value as EaseMode })}
                          >
                            <option value="in">in</option>
                            <option value="out">out</option>
                            <option value="in-out">in-out</option>
                          </select>
                        </div>
                      </Show>
                      <Show when={easing().type === 'elastic'}>
                        <div class="property-row">
                          <label>Amplitude</label>
                          <input type="number" min="1" step="0.1" value={(easing() as { amplitude?: number }).amplitude ?? 1} onInput={(e) => { const v = numberFrom(e); if (v !== undefined) updateParametricEasing({ amplitude: Math.max(1, v) }) }} />
                        </div>
                        <div class="property-row">
                          <label>Period</label>
                          <input type="number" min="0.05" step="0.05" value={(easing() as { period?: number }).period ?? 0.3} onInput={(e) => { const v = numberFrom(e); if (v !== undefined) updateParametricEasing({ period: Math.max(0.05, v) }) }} />
                        </div>
                      </Show>
                      <Show when={easing().type === 'back'}>
                        <div class="property-row">
                          <label>Overshoot</label>
                          <input type="number" min="0" step="0.1" value={(easing() as { overshoot?: number }).overshoot ?? 1.70158} onInput={(e) => { const v = numberFrom(e); if (v !== undefined) updateParametricEasing({ overshoot: Math.max(0, v) }) }} />
                        </div>
                      </Show>
                      <Show when={easing().type === 'steps'}>
                        <div class="property-row">
                          <label>Steps</label>
                          <input type="number" min="1" step="1" value={(easing() as { count: number }).count} onInput={(e) => { const v = numberFrom(e); if (v !== undefined) updateParametricEasing({ count: Math.max(1, Math.round(v)) }) }} />
                        </div>
                        <div class="property-row">
                          <label>Jump</label>
                          <select
                            value={(easing() as { position?: string }).position ?? 'end'}
                            onChange={(e) => updateParametricEasing({ position: (e.target as HTMLSelectElement).value })}
                          >
                            <option value="end">at end of each step</option>
                            <option value="start">at start of each step</option>
                            <option value="none">hold both ends</option>
                            <option value="both">at both ends</option>
                          </select>
                        </div>
                      </Show>
                    </>
                  )}
                </Show>
                <Show when={isCubicBezierEasing(keyframe().easing)}>
                  <div class="curve-editor-section">
                    <CurveEditor
                      points={getCurrentBezierPoints()}
                      onChange={handleCubicBezierChange}
                      width={180}
                      height={180}
                    />
                  </div>
                </Show>
              </div>

              <div class="property-actions">
                <button class="delete-btn" onClick={handleDeleteKeyframe}>
                  Delete Keyframe
                </button>
              </div>
            </>
          )}
        </Show>

        {/* Show element properties when element is selected (and no keyframe selected) */}
        <Show when={!selectedKeyframe() && selectedElement()}>
          {(element) => (
            <>
              <div class="property-section">
                <h4>Element</h4>
                <div class="property-row">
                  <label>Name</label>
                  <input
                    type="text"
                    value={element().name}
                    onInput={handleElementNameChange}
                  />
                </div>
                <div class="property-row">
                  <label>Type</label>
                  <span class="property-value">{element().type}</span>
                </div>
              </div>

              <Show when={element().type !== 'line' && element().type !== 'arrow'}>
                <div class="property-section">
                  <h4>Transform</h4>
                  <div class="property-row">
                    <label>X</label>
                    <input
                      type="number"
                      value={element().x}
                      onInput={handleNumberChange('x')}
                      step="1"
                    />
                  </div>
                  <div class="property-row">
                    <label>Y</label>
                    <input
                      type="number"
                      value={element().y}
                      onInput={handleNumberChange('y')}
                      step="1"
                    />
                  </div>
                  <div class="property-row">
                    <label>Width</label>
                    <input
                      type="number"
                      value={element().width}
                      onInput={handleNumberChange('width')}
                      min="1"
                      step="1"
                    />
                  </div>
                  <div class="property-row">
                    <label>Height</label>
                    <input
                      type="number"
                      value={element().height}
                      onInput={handleNumberChange('height')}
                      min="1"
                      step="1"
                    />
                  </div>
                  <div class="property-row">
                    <label>Rotation</label>
                    <input
                      type="number"
                      value={element().rotation}
                      onInput={handleNumberChange('rotation')}
                      step="1"
                    />
                  </div>
                  <div class="property-row">
                    <label>Opacity</label>
                    <input
                      type="number"
                      value={element().opacity}
                      onInput={handleNumberChange('opacity')}
                      min="0"
                      max="1"
                      step="0.1"
                    />
                  </div>
                </div>
                <div class="property-section">
                  <h4>3D</h4>
                  <For each={THREE_D_FIELDS}>
                    {(field) => (
                      <div class="property-row" title={field.hint}>
                        <label>{field.label}</label>
                        <input
                          type="number"
                          step={field.step}
                          placeholder={field.property === 'perspective' ? 'none' : '0'}
                          value={value3d(element(), field.property) ?? ''}
                          onChange={(e) => key3d(element(), field.property, e.currentTarget.value)}
                        />
                      </div>
                    )}
                  </For>
                  <p class="property-hint">Typing a value keys it at the playhead. Move the playhead and type another to animate it.</p>
                </div>
                <div class="property-section">
                  <h4>Pivot</h4>
                  <div class="property-row" title="The point this element rotates and scales about">
                    <label>Point</label>
                    <div class="pivot-grid" role="group" aria-label="Pivot point">
                      <For each={PIVOT_PRESETS}>
                        {(preset) => (
                          <button
                            type="button"
                            class="pivot-cell"
                            classList={{ active: pivotOf(element()).x === preset.x && pivotOf(element()).y === preset.y }}
                            onClick={() => setPivot(element(), preset)}
                            title={`Pivot at ${preset.x}% / ${preset.y}%`}
                            aria-label={`Pivot at ${preset.x}% across, ${preset.y}% down`}
                          />
                        )}
                      </For>
                    </div>
                  </div>
                  <div class="property-row">
                    <label>Pivot X %</label>
                    <input
                      type="number"
                      step="5"
                      value={pivotOf(element()).x}
                      onChange={(e) => setPivot(element(), { x: Number(e.currentTarget.value), y: pivotOf(element()).y })}
                    />
                  </div>
                  <div class="property-row">
                    <label>Pivot Y %</label>
                    <input
                      type="number"
                      step="5"
                      value={pivotOf(element()).y}
                      onChange={(e) => setPivot(element(), { x: pivotOf(element()).x, y: Number(e.currentTarget.value) })}
                    />
                  </div>
                  <p class="property-hint">Rotation and scale turn about this point (shown as a crosshair on the stage). Centre is the default.</p>
                </div>
              </Show>

              {/* Line and arrow elements have opacity at bottom of their properties */}
              <Show when={element().type === 'line' || element().type === 'arrow'}>
                <div class="property-section">
                  <h4>Display</h4>
                  <div class="property-row">
                    <label>Opacity</label>
                    <input
                      type="number"
                      value={element().opacity}
                      onInput={handleNumberChange('opacity')}
                      min="0"
                      max="1"
                      step="0.1"
                    />
                  </div>
                </div>
              </Show>

              {/* Parent link: the element moves, turns and scales with another one (top-level elements only). */}
              <Show when={element().type !== 'group' && !props.sceneStore.getParentGroup(element().id)}>
                <div class="property-section">
                  <h4>Parent</h4>
                  <div class="property-row" title="Move, turn and scale with another element (not its opacity). At rest it stays where it is.">
                    <label>Follows</label>
                    <select
                      class="property-parent-select"
                      value={element().parentId ?? ''}
                      onChange={(e) => props.sceneStore.setParent(element().id, e.currentTarget.value || null)}
                    >
                      <option value="">None</option>
                      <For each={parentCandidates(props.sceneStore.elements(), element().id)}>
                        {(candidate) => <option value={candidate.id}>{candidate.name}</option>}
                      </For>
                    </select>
                  </div>
                </div>
              </Show>

              {/* Blend mode (static) and effects (keyed at the playhead), for every element type. */}
              <div class="property-section">
                <h4>Blend &amp; Effects</h4>
                <div class="property-row" title="How this element's colours mix with what is beneath it">
                  <label>Blend</label>
                  <select
                    value={element().blendMode ?? 'normal'}
                    onChange={(e) => {
                      const mode = e.currentTarget.value as BlendMode
                      props.sceneStore.updateElement(element().id, { blendMode: mode === 'normal' ? undefined : mode })
                    }}
                  >
                    <For each={BLEND_MODES}>{(mode) => <option value={mode}>{mode}</option>}</For>
                  </select>
                </div>
                <For each={EFFECT_NUMBER_FIELDS}>
                  {(field) => (
                    <div class="property-row" title={field.hint}>
                      <label>{field.label}</label>
                      <input
                        type="number"
                        step={field.step}
                        min={field.property === 'shadowX' || field.property === 'shadowY' ? undefined : 0}
                        placeholder={field.placeholder}
                        value={value3d(element(), field.property) ?? ''}
                        onChange={(e) => key3d(element(), field.property, e.currentTarget.value)}
                      />
                    </div>
                  )}
                </For>
                <For each={EFFECT_COLOR_FIELDS}>
                  {(field) => (
                    <div class="property-row">
                      <label>{field.label}</label>
                      <input
                        type="color"
                        value={textAtPlayhead(element(), field.property) ?? field.fallback}
                        onChange={(e) => keyColor(element(), field.property, e.currentTarget.value)}
                      />
                    </div>
                  )}
                </For>
                <p class="property-hint">
                  Blend applies all the time. Effects key at the playhead, like 3D: move the playhead and set another
                  value to animate them.
                </p>
              </div>

              {/* Type-specific properties */}
              {/* Keyed on id + type and rendered untracked: fields update in place (see liveElement) */}
              <Show when={selectedElementKey()} keyed>
                {(_key) => renderTypeSpecificProperties()}
              </Show>

              <div class="property-actions">
                <button class="delete-btn" onClick={handleDeleteElement}>
                  Delete Element
                </button>
              </div>
            </>
          )}
        </Show>

        {/* Camera inspector: shown when a camera exists and nothing else is selected */}
        <Show when={!props.store.selectedMarker() && !selectedKeyframe() && !selectedElement() && hasCamera()}>
          <div class="property-section">
            <h4>🎥 Camera</h4>
            <p class="property-hint">
              Pan, zoom, and rotate the whole stage. Changes set a keyframe at the playhead.
            </p>
            <div class="property-row">
              <label>Pan X</label>
              <input
                type="number"
                step="1"
                value={Math.round(camVal('x'))}
                onInput={(e) => setCam('x', Number(e.currentTarget.value))}
              />
            </div>
            <div class="property-row">
              <label>Pan Y</label>
              <input
                type="number"
                step="1"
                value={Math.round(camVal('y'))}
                onInput={(e) => setCam('y', Number(e.currentTarget.value))}
              />
            </div>
            <div class="property-row">
              <label>Zoom</label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                value={Math.round(camVal('scale') * 100) / 100}
                onInput={(e) => setCam('scale', Math.max(0.05, Number(e.currentTarget.value)))}
              />
            </div>
            <div class="property-row">
              <label>Rotation°</label>
              <input
                type="number"
                step="1"
                value={Math.round(camVal('rotate'))}
                onInput={(e) => setCam('rotate', Number(e.currentTarget.value))}
              />
            </div>
            <div class="property-actions">
              <button type="button" class="secondary-button" onClick={resetCamera}>
                Reset to identity
              </button>
              <button type="button" class="secondary-button" onClick={() => props.store.removeCamera()}>
                Remove camera
              </button>
            </div>
          </div>
        </Show>

        {/* Show no selection message */}
        <Show when={!props.store.selectedMarker() && !selectedKeyframe() && !selectedElement() && !hasCamera()}>
          <div class="no-selection">
            <p>Select an element or keyframe to edit properties</p>
          </div>
        </Show>
      </div>
    </div>
  )
}

export default PropertyPanel
