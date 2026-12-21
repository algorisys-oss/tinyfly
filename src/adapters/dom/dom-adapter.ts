import type { AnimationState, AnimatableValue } from '../../engine/types'
import { quaternionCss } from '../transform-3d'
import { FILTER_PROPERTIES, composeFilter, type FilterValues } from '../filter-utils'
import { setTextContent } from '../text-content'
import { ensureSvgTransformBox } from '../svg-transform-box'
import { framesRotation, parentingRestOf, type TargetOptions, type TransformRest } from '../transform-rest'
import { resolveStateParenting, type ParentingRest } from '../parenting'

/** Properties that need px units when numeric */
const PX_PROPERTIES = new Set([
  'width',
  'height',
  'top',
  'right',
  'bottom',
  'left',
  'margin',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'padding',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderRadius',
  'borderWidth',
  'fontSize',
  'lineHeight',
  'letterSpacing',
  'outlineWidth',
  'gap',
  'rowGap',
  'columnGap',
])

/** Transform properties that need special handling */
const TRANSFORM_PROPERTIES = new Set([
  'x',
  'y',
  'z',
  'rotate',
  'rotateX',
  'rotateY',
  'rotateZ',
  'scale',
  'scaleX',
  'scaleY',
  'scaleZ',
  'skewX',
  'skewY',
  // A rotation as an [x, y, z, w] quaternion (a track with `interpolation: 'slerp'`)
  'quaternion',
  // Motion path properties
  'motionPathX',
  'motionPathY',
  'motionPathRotate',
])

/**
 * The order transform functions are written in, whatever order the tracks
 * were added in: translate, then rotate (z, then x, then y, then a
 * quaternion), then scale, then skew, as the SVG and Canvas adapters compose
 * them. `perspective()` goes before all of them. Motion-path values stand in
 * for x, y and rotate when present.
 */
const TRANSFORM_ORDER = [
  'x',
  'motionPathX',
  'y',
  'motionPathY',
  'z',
  'rotate',
  'rotateZ',
  'motionPathRotate',
  'rotateX',
  'rotateY',
  'quaternion',
  'scale',
  'scaleX',
  'scaleY',
  'scaleZ',
  'skewX',
  'skewY',
] as const

/**
 * Perspective for an element's children (CSS `perspective` and
 * `perspective-origin` on a parent), so a group of cards shares one vanishing
 * point. `perspective` itself is the element's own `perspective()` function.
 */
const CHILD_PERSPECTIVE_PROPERTIES = new Set(['childPerspective', 'perspectiveOriginX', 'perspectiveOriginY'])

/**
 * Transform-origin components, as percentages of the element's own box.
 * Kept as two numeric tracks rather than a CSS string so they interpolate.
 */
const ORIGIN_PROPERTIES = new Set(['originX', 'originY'])

/**
 * Clip-inset properties (percent 0-100 from each edge). They compose into a
 * single `clip-path: inset(...)`, which drives reveal/wipe "mask" animations.
 */
const CLIP_PROPERTIES = new Set(['clipTop', 'clipRight', 'clipBottom', 'clipLeft'])

/**
 * Properties only the Canvas renderer draws (`drawOn` draws a shape's outline
 * on), so a project animating them still plays here, without them.
 */
const CANVAS_ONLY_PROPERTIES = new Set(['drawOn'])

/**
 * How the adapter handles each property, looked up once per property per
 * frame. Anything not listed is a plain style write. This replaces a chain of
 * Set tests that every property walked in turn; with three properties on
 * each of thousands of elements, that chain was a measurable share of the
 * frame (see bench/README.md).
 */
type PropertyKind =
  | 'skip'
  | 'transform'
  | 'childPerspective'
  | 'origin'
  | 'clip'
  | 'filter'
  | 'perspective'
  | 'shine'
  | 'text'
  | 'd'
  | 'style'

const PROPERTY_KINDS = new Map<string, PropertyKind>()
for (const [kind, names] of [
  // First listed wins, matching the order the properties were once tested in.
  ['skip', CANVAS_ONLY_PROPERTIES],
  ['transform', TRANSFORM_PROPERTIES],
  ['childPerspective', CHILD_PERSPECTIVE_PROPERTIES],
  ['origin', ORIGIN_PROPERTIES],
  ['clip', CLIP_PROPERTIES],
  ['filter', FILTER_PROPERTIES],
  ['perspective', ['perspective']],
  ['shine', ['shine']],
  ['text', ['text']],
  ['d', ['d']],
] as const) {
  for (const name of names) if (!PROPERTY_KINDS.has(name)) PROPERTY_KINDS.set(name, kind)
}

/** Each transform property's place in TRANSFORM_ORDER. */
const TRANSFORM_SLOT = new Map<string, number>(TRANSFORM_ORDER.map((property, slot) => [property, slot]))

/**
 * Motion-path values stand in for x, y and rotate: slot → the slot that
 * replaces it when both are present. The replacing slot always comes later in
 * TRANSFORM_ORDER.
 */
const REPLACED_BY: ReadonlyMap<number, number> = new Map([
  [TRANSFORM_SLOT.get('x')!, TRANSFORM_SLOT.get('motionPathX')!],
  [TRANSFORM_SLOT.get('y')!, TRANSFORM_SLOT.get('motionPathY')!],
  [TRANSFORM_SLOT.get('rotate')!, TRANSFORM_SLOT.get('motionPathRotate')!],
  [TRANSFORM_SLOT.get('rotateZ')!, TRANSFORM_SLOT.get('motionPathRotate')!],
])

/** Map animation property names to CSS property names */
const PROPERTY_MAP: Record<string, string> = {
  fill: 'backgroundColor',
  stroke: 'borderColor',
  strokeWidth: 'borderWidth',
  color: 'color',
  backgroundColor: 'backgroundColor',
  borderColor: 'borderColor',
}

/**
 * On SVG elements, paint properties are SVG presentation styles, not box styles:
 * `fill` colours the shape (on HTML it is the background).
 */
const SVG_PROPERTY_MAP: Record<string, string> = {
  fill: 'fill',
  stroke: 'stroke',
  strokeWidth: 'strokeWidth',
  strokeDasharray: 'strokeDasharray',
  strokeDashoffset: 'strokeDashoffset',
  fillOpacity: 'fillOpacity',
  strokeOpacity: 'strokeOpacity',
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

/**
 * Editor element types drawn by an <svg> inside an HTML wrapper
 * (`<div data-element-type="path"><svg><path …/></svg></div>`). Paint
 * properties on such a wrapper belong to its drawing, not to the box: a fill
 * track on a path recolours the shape instead of painting a background.
 */
const SVG_DRAWN_TYPES = new Set(['path', 'line', 'arrow'])

/**
 * Shape morph: drive the child <path>'s geometry (the registered target is the
 * element wrapper; the actual path is inside its <svg>). Avoids
 * `instanceof SVGPathElement` so this is safe in non-DOM environments.
 */
function setPathData(element: HTMLElement, d: string): void {
  const el = element as unknown as {
    tagName?: string
    setAttribute?: (n: string, v: string) => void
    querySelector?: (s: string) => { setAttribute?: (n: string, v: string) => void } | null
  }
  const path = el.tagName?.toLowerCase() === 'path' ? el : el.querySelector?.('path')
  path?.setAttribute?.('d', d)
}

/**
 * DOMAdapter applies animation state to HTML elements.
 * It maps animation properties to CSS styles and handles
 * transform composition.
 */
export class DOMAdapter {
  private targets = new Map<string, HTMLElement>()
  /** Rest transforms by target id (see transform-rest.ts); most targets have none. */
  private rests = new Map<string, TransformRest>()
  /** Boxes and parent links of targets that have, or are, a parent (see parenting.ts). */
  private parenting = new Map<string, ParentingRest>()
  /**
   * One element's transform values by TRANSFORM_ORDER slot, while its
   * transform is composed. Reused for every element (cleared first) rather
   * than allocated per element per frame.
   */
  private transformSlots: (AnimatableValue | undefined)[] = new Array(TRANSFORM_ORDER.length).fill(undefined)

  /**
   * Register an HTML element as an animation target. `options.rest` is the
   * transform drawn where a frame animates none of it: an element's own base
   * rotation, kept when other transform properties are animated. With a
   * `box`, and a `parent` name, the target moves, turns and scales with its
   * parent (see parenting.ts); a parent needs its `box` too.
   */
  registerTarget(id: string, element: HTMLElement, options?: TargetOptions): void {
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
  getTarget(id: string): HTMLElement | undefined {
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
    const hasRests = this.rests.size > 0
    const values = this.parenting.size > 0 ? resolveStateParenting(state, this.parenting).values : state.values
    for (const [targetId, properties] of values) {
      const element = this.targets.get(targetId)
      if (!element) continue

      this.applyProperties(element, properties, hasRests ? this.rests.get(targetId) : undefined)
    }
  }

  /**
   * Apply properties to a single element.
   */
  private applyProperties(
    element: HTMLElement,
    properties: Map<string, AnimatableValue>,
    rest?: TransformRest
  ): void {
    // Transform values by slot, written in TRANSFORM_ORDER after the loop.
    const slots = this.transformSlots
    slots.fill(undefined)
    let hasTransform = false
    let perspective: AnimatableValue | undefined
    let shine: AnimatableValue | undefined
    let childPerspective: Record<string, number> | null = null

    // Lazily allocated. These three were previously created for every element on
    // every frame, whether or not the element used origins, clipping or filters
    // — which is most elements, most of the time. At 4,000 elements that was on
    // the order of a million throwaway objects a second, and the DOM adapter
    // measured as ~75% of tinyfly's per-frame cost.
    let origin: Record<string, number> | null = null
    let clip: Record<string, number> | null = null
    let filter: FilterValues | null = null

    for (const [property, value] of properties) {
      switch (PROPERTY_KINDS.get(property) ?? 'style') {
        case 'skip':
          break
        case 'transform':
          slots[TRANSFORM_SLOT.get(property)!] = value
          hasTransform = true
          break
        case 'childPerspective':
          if (typeof value === 'number') (childPerspective ??= {})[property] = value
          break
        case 'origin':
          if (typeof value === 'number') (origin ??= {})[property] = value
          break
        case 'clip':
          if (typeof value === 'number') (clip ??= {})[property] = value
          break
        case 'filter':
          ;((filter ??= {}) as Record<string, AnimatableValue>)[property] = value
          break
        case 'perspective':
          // Written below, as the first function of the composed transform.
          perspective = value
          break
        case 'shine':
          // Written after the loop (needs the composed base colour).
          shine = value
          break
        case 'text':
          if (typeof value === 'string') setTextContent(element, value)
          else this.applyStyleProperty(element, property, value)
          break
        case 'd':
          if (typeof value === 'string') setPathData(element, value)
          else this.applyStyleProperty(element, property, value)
          break
        default:
          this.applyStyleProperty(element, property, value)
      }
    }

    // Shine sweep: a highlight band travels across the text, clipped to the
    // glyphs via background-clip:text, while the base colour stays visible.
    if (typeof shine === 'number') {
      this.applyShine(element, shine)
    }

    // A frame that writes a transform but no rotation keeps the rest rotation;
    // without it the written transform would replace the element's own.
    if (hasTransform && rest?.rotate !== undefined && !framesRotation((p) => properties.has(p))) {
      slots[TRANSFORM_SLOT.get('rotate')!] = rest.rotate
    }

    // Compose the transform in TRANSFORM_ORDER. `perspective` must come first
    // in the function list to affect the 3D transforms that follow it.
    // 0 (or less) is no perspective, as on Canvas and WebGL; CSS would clamp it to 1px.
    let transform = typeof perspective === 'number' && perspective > 0 ? `perspective(${perspective}px)` : ''
    if (hasTransform) {
      for (let slot = 0; slot < slots.length; slot++) {
        const value = slots[slot]
        if (value === undefined) continue
        // A motion-path value present for the same axis wins.
        const replacement = REPLACED_BY.get(slot)
        if (replacement !== undefined && slots[replacement] !== undefined) continue
        const part = this.buildTransformPart(TRANSFORM_ORDER[slot], value)
        if (part) transform = transform ? `${transform} ${part}` : part
      }
    }

    if (transform) {
      // Deliberately written unconditionally.
      //
      // Caching the last string to skip an unchanged write was tried and made
      // things *slower* (bench/split-bench.html: 2.40ms -> 2.80ms at 1,000
      // elements). In a running animation every transform changes every frame,
      // so the cache never hits and each element pays an extra WeakMap get and
      // set for nothing. It would only pay off for tracks that have settled,
      // which is not the case worth optimising for.
      element.style.transform = transform
      ensureSvgTransformBox(element)
    }

    // Perspective for the children: the parent's distance and vanishing point.
    if (childPerspective) {
      if (childPerspective.childPerspective !== undefined) element.style.perspective = `${childPerspective.childPerspective}px`
      if (childPerspective.perspectiveOriginX !== undefined || childPerspective.perspectiveOriginY !== undefined) {
        element.style.perspectiveOrigin = `${childPerspective.perspectiveOriginX ?? 50}% ${childPerspective.perspectiveOriginY ?? 50}%`
      }
    }

    // Apply transform-origin. A missing axis defaults to 50% (the CSS default),
    // so animating one axis alone behaves as expected.
    if (origin) {
      const ox = origin.originX ?? 50
      const oy = origin.originY ?? 50
      element.style.transformOrigin = `${ox}% ${oy}%`
    }

    // Apply composed clip-path (reveal/wipe mask). Missing sides default to 0.
    if (clip) {
      const t = clip.clipTop ?? 0
      const r = clip.clipRight ?? 0
      const b = clip.clipBottom ?? 0
      const l = clip.clipLeft ?? 0
      element.style.clipPath = `inset(${t}% ${r}% ${b}% ${l}%)`
    }

    // Apply composed filter (blur / glow / drop-shadow).
    if (filter) {
      const composed = composeFilter(filter)
      if (composed) element.style.filter = composed
    }
  }

  /**
   * Build a transform function string for a property.
   */
  private buildTransformPart(
    property: string,
    value: AnimatableValue
  ): string | null {
    if (property === 'quaternion') return quaternionCss(value)
    if (typeof value !== 'number') return null

    switch (property) {
      case 'x':
      case 'motionPathX':
        return `translateX(${value}px)`
      case 'y':
      case 'motionPathY':
        return `translateY(${value}px)`
      case 'z':
        return `translateZ(${value}px)`
      case 'rotate':
      case 'rotateZ':
      case 'motionPathRotate':
        return `rotate(${value}deg)`
      case 'rotateX':
        return `rotateX(${value}deg)`
      case 'rotateY':
        return `rotateY(${value}deg)`
      case 'scale':
        return `scale(${value})`
      case 'scaleX':
        return `scaleX(${value})`
      case 'scaleY':
        return `scaleY(${value})`
      case 'scaleZ':
        return `scaleZ(${value})`
      case 'skewX':
        return `skewX(${value}deg)`
      case 'skewY':
        return `skewY(${value}deg)`
      default:
        return null
    }
  }

  /**
   * Apply a shine sweep to a (text) element.
   *
   * `progress` runs 0..1 as the highlight travels from just off the left edge to
   * just off the right. Two layered, text-clipped gradients are used: a moving
   * white highlight band on top of a solid layer of the element's base colour,
   * so the text stays visible while the sheen passes over the glyphs.
   */
  private applyShine(element: HTMLElement, progress: number): void {
    // Capture the base colour once, before we switch the text to transparent.
    if (!element.dataset.shineBase) {
      element.dataset.shineBase = element.style.color || 'currentColor'
    }
    const base = element.dataset.shineBase
    const position = -20 + progress * 140 // -20% (off left) .. 120% (off right)

    const style = element.style as CSSStyleDeclaration & { webkitBackgroundClip?: string }
    style.color = 'transparent'
    style.backgroundImage =
      `linear-gradient(105deg, transparent 40%, rgba(255, 255, 255, 0.9) 50%, transparent 60%), ` +
      `linear-gradient(${base}, ${base})`
    style.backgroundSize = '250% 100%, 100% 100%'
    style.backgroundPosition = `${position}% 0, 0 0`
    style.backgroundRepeat = 'no-repeat'
    style.webkitBackgroundClip = 'text'
    style.backgroundClip = 'text'
  }

  /**
   * Apply a single style property to an element.
   */
  private applyStyleProperty(
    target: HTMLElement,
    property: string,
    value: AnimatableValue
  ): void {
    let element = target
    if (property in SVG_PROPERTY_MAP && SVG_DRAWN_TYPES.has(target.dataset?.elementType ?? '')) {
      const drawing = (target as Element).querySelector?.(':scope > svg')
      if (drawing) element = drawing as unknown as HTMLElement
    }
    // Map property name to CSS equivalent
    // For text elements, 'fill' should map to 'color' (text color), not 'backgroundColor'
    let cssProperty: string
    const svg = (element as Element).namespaceURI === SVG_NAMESPACE
    if (svg && property in SVG_PROPERTY_MAP) {
      // SVG user units: no px suffix; dash patterns as a list.
      const svgValue = Array.isArray(value) ? value.join(', ') : String(value)
      const styleKey = SVG_PROPERTY_MAP[property]
      ;(element.style as unknown as Record<string, string>)[styleKey] = svgValue
      // An <svg> wrapper's children inherit this, except a child that sets the
      // same attribute itself (`<path fill="…">`): its attribute would hide the
      // animated value, so set it on that child too. Arrow heads live inside
      // <marker>, not as direct children, and are left alone.
      const attribute = styleKey.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
      const children = (element as Element).querySelectorAll?.(`:scope > [${attribute}]`) ?? []
      for (const child of Array.from(children)) {
        ;((child as SVGElement).style as unknown as Record<string, string>)[styleKey] = svgValue
      }
      return
    } else if (property === 'fill' && element.dataset?.elementType === 'text') {
      cssProperty = 'color'
    } else {
      cssProperty = PROPERTY_MAP[property] ?? property
    }

    let cssValue: string

    if (typeof value === 'number') {
      if (PX_PROPERTIES.has(property) || PX_PROPERTIES.has(cssProperty)) {
        cssValue = `${value}px`
      } else {
        cssValue = String(value)
      }
    } else if (Array.isArray(value)) {
      // Arrays are typically used for things like rgb values
      cssValue = value.join(', ')
    } else {
      cssValue = value
    }

    // Apply to element style
    // TypeScript doesn't know all CSS properties, so we use index access.
    // (style.setProperty with cached hyphenated names was tried instead and
    // measured no faster; see bench/README.md.)
    ;(element.style as unknown as Record<string, string>)[cssProperty] = cssValue
  }
}
