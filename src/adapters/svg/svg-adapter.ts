import type { AnimationState, AnimatableValue } from '../../engine/types'
import { FILTER_PROPERTIES, composeFilter, type FilterValues } from '../filter-utils'
import { shineStops } from '../shine-utils'
import { setTextContent } from '../text-content'
import { ensureSvgTransformBox } from '../svg-transform-box'
import { quaternionCss } from '../transform-3d'
import { framesRotation, parentingRestOf, type TargetOptions, type TransformRest } from '../transform-rest'
import { resolveStateParenting, type ParentingRest } from '../parenting'

const SVG_NS = 'http://www.w3.org/2000/svg'

/** SVG attributes that should be set directly */
const SVG_ATTRIBUTES = new Set([
  'fill',
  'stroke',
  'd',
  'points',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'viewBox',
  'preserveAspectRatio',
])

/** Properties that map to hyphenated SVG attributes */
const ATTRIBUTE_MAP: Record<string, string> = {
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeDashoffset: 'stroke-dashoffset',
  fillRule: 'fill-rule',
  fillOpacity: 'fill-opacity',
  strokeOpacity: 'stroke-opacity',
  borderRadius: 'rx', // Map CSS borderRadius to SVG rx
}

/** Transform properties */
const TRANSFORM_PROPERTIES = new Set([
  'x', // Position x treated as translateX
  'y', // Position y treated as translateY
  'translateX',
  'translateY',
  'rotate',
  'rotateZ',
  'rotateX',
  'rotateY',
  'z',
  'scale',
  'scaleX',
  'scaleY',
  'skewX',
  'skewY',
  // Motion path properties (treated like x/y/rotate)
  'motionPathX',
  'motionPathY',
  'motionPathRotate',
])

/** Clip-inset properties (percent 0-100), composed into clip-path: inset(...). */
const CLIP_PROPERTIES = new Set(['clipTop', 'clipRight', 'clipBottom', 'clipLeft'])

/**
 * SVGAdapter applies animation state to SVG elements.
 * It maps animation properties to SVG attributes and handles
 * transform composition.
 */
export class SVGAdapter {
  private targets = new Map<string, SVGElement>()
  /** Rest transforms by target id (see transform-rest.ts); most targets have none. */
  private rests = new Map<string, TransformRest>()
  /** Boxes and parent links of targets that have, or are, a parent (see parenting.ts). */
  private parenting = new Map<string, ParentingRest>()

  /**
   * Register an SVG element as an animation target. `options.rest` is the
   * transform drawn where a frame animates none of it: an element's own base
   * rotation, kept when other transform properties are animated. With a
   * `box`, and a `parent` name, the target moves, turns and scales with its
   * parent (see parenting.ts); a parent needs its `box` too.
   */
  registerTarget(id: string, element: SVGElement, options?: TargetOptions): void {
    this.targets.set(id, element)
    const rest = options?.rest
    if (rest?.rotate !== undefined) this.rests.set(id, rest)
    else this.rests.delete(id)
    const parenting = parentingRestOf(rest)
    if (parenting) this.parenting.set(id, parenting)
    else this.parenting.delete(id)
  }

  /**
   * Unregister a target by its ID.
   */
  unregisterTarget(id: string): void {
    this.targets.delete(id)
    this.rests.delete(id)
    this.parenting.delete(id)
  }

  /**
   * Get a registered target element.
   */
  getTarget(id: string): SVGElement | undefined {
    return this.targets.get(id)
  }

  /**
   * Clear all registered targets.
   */
  clearTargets(): void {
    this.targets.clear()
    this.rests.clear()
    this.parenting.clear()
  }

  /**
   * Apply animation state to all registered targets.
   */
  applyState(state: AnimationState): void {
    const values = this.parenting.size > 0 ? resolveStateParenting(state, this.parenting).values : state.values
    for (const [targetId, properties] of values) {
      const element = this.targets.get(targetId)
      if (!element) continue

      this.applyProperties(element, properties, this.rests.get(targetId))
    }
  }

  /**
   * Apply properties to a single SVG element.
   */
  private applyProperties(
    element: SVGElement,
    properties: Map<string, AnimatableValue>,
    rest?: TransformRest
  ): void {
    const transforms: Record<string, number> = {}
    let quaternion: string | null = null
    const origin: Record<string, number> = {}
    const clip: Record<string, number> = {}
    const filter: FilterValues = {}
    let hasFilter = false

    for (const [property, value] of properties) {
      // `drawOn` is drawn by the Canvas renderer only; SVG draws strokes on with dashes.
      if (property === 'drawOn') continue
      if (TRANSFORM_PROPERTIES.has(property)) {
        transforms[property] = value as number
      } else if (property === 'quaternion') {
        quaternion = quaternionCss(value)
      } else if (property === 'originX' || property === 'originY') {
        if (typeof value === 'number') origin[property] = value
      } else if (property === 'perspective') {
        if (typeof value === 'number') transforms.perspective = value
      } else if (CLIP_PROPERTIES.has(property)) {
        if (typeof value === 'number') clip[property] = value
      } else if (FILTER_PROPERTIES.has(property)) {
        ;(filter as Record<string, AnimatableValue>)[property] = value
        hasFilter = true
      } else if (property === 'text') {
        if (typeof value === 'string') setTextContent(element, value)
      } else if (property === 'shine') {
        if (typeof value === 'number') this.applyShine(element, value)
      } else if (property === 'opacity') {
        // Apply opacity to both fill and stroke
        element.setAttribute('fill-opacity', String(value))
        element.setAttribute('stroke-opacity', String(value))
      } else {
        this.applyAttribute(element, property, value)
      }
    }

    // A frame that writes a transform but no rotation keeps the rest rotation;
    // without it the written transform would replace the element's own.
    const writesTransform = Object.keys(transforms).length > 0 || quaternion !== null
    if (writesTransform && rest?.rotate !== undefined && !framesRotation((p) => properties.has(p))) {
      transforms.rotate = rest.rotate
    }

    // Apply composed transform via CSS style (works with transform-origin)
    if (writesTransform) {
      const transformString = this.buildCssTransformString(transforms, quaternion)
      ;(element as SVGElement & { style: CSSStyleDeclaration }).style.transform = transformString
      ensureSvgTransformBox(element)
    }

    // Apply transform-origin. SVG defaults its origin to the user-space origin
    // rather than the element's own box, so `transform-box: fill-box` is set
    // alongside it to make percentages mean "of this element".
    if (Object.keys(origin).length > 0) {
      const style = (element as SVGElement & { style: CSSStyleDeclaration }).style
      style.transformBox = 'fill-box'
      style.transformOrigin = `${origin.originX ?? 50}% ${origin.originY ?? 50}%`
    }

    // Apply composed clip-path (reveal/wipe mask). Missing sides default to 0.
    if (Object.keys(clip).length > 0) {
      const t = clip.clipTop ?? 0
      const r = clip.clipRight ?? 0
      const b = clip.clipBottom ?? 0
      const l = clip.clipLeft ?? 0
      ;(element as SVGElement & { style: CSSStyleDeclaration }).style.clipPath = `inset(${t}% ${r}% ${b}% ${l}%)`
    }

    // Apply composed filter (blur / glow / drop-shadow).
    if (hasFilter) {
      const composed = composeFilter(filter)
      if (composed) {
        ;(element as SVGElement & { style: CSSStyleDeclaration }).style.filter = composed
      }
    }
  }

  /**
   * Build a CSS transform string (for use with transform-origin).
   */
  private buildCssTransformString(transforms: Record<string, number>, quaternion: string | null = null): string {
    // `perspective()` only affects the 3D functions that follow it, so it is
    // emitted first (see the push order below).
    const parts: string[] = []

    // 0 (or less) is no perspective, as on Canvas and WebGL; CSS would clamp it to 1px.
    if (transforms.perspective !== undefined && transforms.perspective > 0) {
      parts.push(`perspective(${transforms.perspective}px)`)
    }

    // Translation - motion path takes precedence over regular x/y
    const tx = transforms.motionPathX ?? transforms.x ?? transforms.translateX
    const ty = transforms.motionPathY ?? transforms.y ?? transforms.translateY
    if (transforms.z !== undefined) {
      parts.push(`translate3d(${tx ?? 0}px, ${ty ?? 0}px, ${transforms.z}px)`)
    } else if (tx !== undefined || ty !== undefined) {
      parts.push(`translate(${tx ?? 0}px, ${ty ?? 0}px)`)
    }

    // Rotation - motion path takes precedence
    const rotation = transforms.motionPathRotate ?? transforms.rotate ?? transforms.rotateZ
    if (rotation !== undefined) {
      parts.push(`rotate(${rotation}deg)`)
    }

    // 3D Rotations (rotateX, rotateY)
    if (transforms.rotateX !== undefined) {
      parts.push(`rotateX(${transforms.rotateX}deg)`)
    }
    if (transforms.rotateY !== undefined) {
      parts.push(`rotateY(${transforms.rotateY}deg)`)
    }
    // A quaternion (a slerp track) turns after the Euler angles, as in the DOM adapter.
    if (quaternion) parts.push(quaternion)

    // Scale
    if (transforms.scale !== undefined) {
      parts.push(`scale(${transforms.scale})`)
    } else if (transforms.scaleX !== undefined || transforms.scaleY !== undefined) {
      const sx = transforms.scaleX ?? 1
      const sy = transforms.scaleY ?? 1
      parts.push(`scale(${sx}, ${sy})`)
    }

    // Skew
    if (transforms.skewX !== undefined) {
      parts.push(`skewX(${transforms.skewX}deg)`)
    }
    if (transforms.skewY !== undefined) {
      parts.push(`skewY(${transforms.skewY}deg)`)
    }

    return parts.join(' ')
  }

  /**
   * Apply a single attribute to an SVG element.
   */
  /**
   * Apply a shine sweep to an SVG (text) element by filling it with an injected
   * linear gradient whose highlight band moves with `progress` (0..1). The
   * gradient lives in the owner SVG's <defs> and is reused across frames.
   */
  private applyShine(element: SVGElement, progress: number): void {
    const svg = element.ownerSVGElement
    const doc = element.ownerDocument
    if (!svg || !doc) return

    // Capture the base fill colour once, before we swap to the gradient.
    const el = element as SVGElement & { dataset: DOMStringMap }
    if (!el.dataset.shineBase) {
      el.dataset.shineBase = element.getAttribute('fill') || '#000000'
    }
    const base = el.dataset.shineBase

    // Ensure a <defs> and a gradient element for this target.
    let defs = svg.querySelector('defs')
    if (!defs) {
      defs = doc.createElementNS(SVG_NS, 'defs')
      svg.insertBefore(defs, svg.firstChild)
    }
    let gradId = el.dataset.shineGrad
    let gradient = gradId ? (defs.querySelector(`#${gradId}`) as SVGElement | null) : null
    if (!gradient) {
      gradId = `tinyfly-shine-${Math.random().toString(36).slice(2, 9)}`
      el.dataset.shineGrad = gradId
      gradient = doc.createElementNS(SVG_NS, 'linearGradient')
      gradient.setAttribute('id', gradId)
      defs.appendChild(gradient)
    }

    // Rebuild the stops for this frame.
    while (gradient.firstChild) gradient.removeChild(gradient.firstChild)
    for (const stop of shineStops(progress, base)) {
      const s = doc.createElementNS(SVG_NS, 'stop')
      s.setAttribute('offset', String(stop.offset))
      s.setAttribute('stop-color', stop.color)
      gradient.appendChild(s)
    }

    element.setAttribute('fill', `url(#${gradId})`)
  }

  private applyAttribute(
    element: SVGElement,
    property: string,
    value: AnimatableValue
  ): void {
    // Map property name to SVG attribute name
    let attrName = property

    if (ATTRIBUTE_MAP[property]) {
      attrName = ATTRIBUTE_MAP[property]
    } else if (SVG_ATTRIBUTES.has(property)) {
      attrName = property
    }

    // Convert value to string
    const attrValue = Array.isArray(value) ? value.join(' ') : String(value)

    element.setAttribute(attrName, attrValue)
  }
}
