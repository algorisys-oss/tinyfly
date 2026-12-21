/**
 * SVG export of one frame: the scene as it is drawn at a time, as a standalone
 * SVG document (vector, editable in other tools).
 *
 * Each element is drawn from its base properties with the frame's animated
 * values applied: the pose (offset or motion path, rotation, scale about the
 * pivot; see selection-pose.ts, the same rules the renderers follow), and the
 * animated fill, stroke, stroke width, opacity, text and path data.
 *
 * Parented elements move, turn and scale with their parents, as the renderers
 * draw them (adapters/parenting.ts).
 *
 * Rectangles, circles, text, lines, arrows, paths, images and groups of them
 * are drawn. Elements drawn by code (characters, maps, 3D scenes, code panels,
 * charts), video, audio and symbol instances are left out and counted, as are
 * filter effects (blur, glow, shadow).
 *
 * Pure: strings in, a string out. No DOM.
 */
import type { AnimatableValue } from '../../engine'
import type {
  SceneElement,
  RectElement,
  CircleElement,
  TextElement,
  LineElement,
  ArrowElement,
  PathElement,
  ImageElement,
  GroupElement,
  FillValue,
  Gradient,
} from '../stores/scene-store'
import { poseAt, pivotPoint, type Box, type Pose, type StateValues } from './selection-pose'
import { resolveParenting, type ParentingRest } from '../../adapters/parenting'
import { parentNamesByName } from './parent-links'

export interface SvgFrameCanvas {
  width: number
  height: number
  /** Artboard colour, drawn as a full-size rectangle; leave out for transparent. */
  background?: string
}

export interface SvgFrame {
  /** The SVG document. */
  svg: string
  /** Element types left out (not expressible as SVG here), with how many of each. */
  skipped: Record<string, number>
}

/** Properties that are filter effects, which this export leaves out. */
const FILTER_PROPERTIES = ['blur', 'brightness', 'glow', 'shadowX', 'shadowY', 'shadowBlur']

/**
 * The box an element turns and scales about: its own box, or for a line or
 * arrow the padded box around its two ends (as the stage draws it).
 */
export function transformBoxOf(element: SceneElement): Box {
  if (element.type === 'line' || element.type === 'arrow') {
    const l = element as LineElement | ArrowElement
    const pad = element.type === 'arrow' ? Math.max(l.strokeWidth / 2, (l as ArrowElement).headSize) : l.strokeWidth / 2
    const minX = Math.min(l.x, l.x2)
    const minY = Math.min(l.y, l.y2)
    return {
      x: minX - pad,
      y: minY - pad,
      width: Math.max(l.x, l.x2) - minX + pad * 2,
      height: Math.max(Math.max(l.y, l.y2) - minY + pad * 2, pad * 2),
    }
  }
  return { x: element.x, y: element.y, width: element.width, height: element.height }
}

/** Escape text for an XML attribute value or text node. */
export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

/** A number for SVG markup: rounded to 0.001, no "-0". */
function n(value: number): string {
  const r = Math.round(value * 1000) / 1000
  return Object.is(r, -0) ? '0' : String(r)
}

/** The SVG transform that draws a box under a pose (identity gives none). */
export function poseTransform(box: Box, pose: Pose): string {
  const turned = ((pose.rotate % 360) + 360) % 360 !== 0
  const scaled = pose.scaleX !== 1 || pose.scaleY !== 1
  const moved = pose.offsetX !== 0 || pose.offsetY !== 0
  if (!turned && !scaled && !moved) return ''
  if (!turned && !scaled) return `translate(${n(pose.offsetX)} ${n(pose.offsetY)})`
  const p = pivotPoint(box, pose)
  const parts = [`translate(${n(p.x + pose.offsetX)} ${n(p.y + pose.offsetY)})`]
  if (turned) parts.push(`rotate(${n(pose.rotate)})`)
  if (scaled) parts.push(`scale(${n(pose.scaleX)} ${n(pose.scaleY)})`)
  parts.push(`translate(${n(-p.x)} ${n(-p.y)})`)
  return parts.join(' ')
}

class SvgWriter {
  private defs: string[] = []
  private ids = 0
  readonly skipped: Record<string, number> = {}
  private readonly values: StateValues | undefined

  constructor(values: StateValues | undefined) {
    this.values = values
  }

  defsMarkup(): string {
    return this.defs.length ? `<defs>${this.defs.join('')}</defs>` : ''
  }

  private nextId(prefix: string): string {
    this.ids += 1
    return `${prefix}-${this.ids}`
  }

  private skip(type: string): void {
    this.skipped[type] = (this.skipped[type] ?? 0) + 1
  }

  private animated(element: SceneElement, property: string): AnimatableValue | undefined {
    return this.values?.get(element.name)?.get(property)
  }

  private num(element: SceneElement, property: string, base: number): number {
    const v = this.animated(element, property)
    return typeof v === 'number' && Number.isFinite(v) ? v : base
  }

  private str(element: SceneElement, property: string, base: string): string {
    const v = this.animated(element, property)
    return typeof v === 'string' ? v : base
  }

  /** A fill as a paint value: a colour, or a gradient written into defs. */
  private paint(element: SceneElement, base: FillValue | undefined): string {
    const animated = this.animated(element, 'fill')
    const fill = typeof animated === 'string' ? animated : base
    if (fill === undefined || fill === '') return 'none'
    if (typeof fill === 'string') return escapeXml(fill)
    return `url(#${this.gradient(fill)})`
  }

  private gradient(g: Gradient): string {
    const id = this.nextId('gradient')
    const stops = g.stops.map((s) => `<stop offset="${n(s.offset)}" stop-color="${escapeXml(s.color)}"/>`).join('')
    if (g.type === 'linear') {
      // 0° runs left to right, 90° top to bottom, across the element's box.
      const a = (g.angle * Math.PI) / 180
      const dx = Math.cos(a) / 2
      const dy = Math.sin(a) / 2
      this.defs.push(`<linearGradient id="${id}" x1="${n(0.5 - dx)}" y1="${n(0.5 - dy)}" x2="${n(0.5 + dx)}" y2="${n(0.5 + dy)}">${stops}</linearGradient>`)
    } else {
      this.defs.push(`<radialGradient id="${id}" cx="${n(g.centerX)}" cy="${n(g.centerY)}" r="${n(g.radius)}">${stops}</radialGradient>`)
    }
    return id
  }

  /** Attributes shared by every drawn element: opacity and blend mode. */
  private common(element: SceneElement): string {
    const opacity = this.num(element, 'opacity', element.opacity)
    const parts: string[] = []
    if (opacity !== 1) parts.push(` opacity="${n(opacity)}"`)
    if (element.blendMode && element.blendMode !== 'normal') parts.push(` style="mix-blend-mode:${element.blendMode}"`)
    return parts.join('')
  }

  private stroke(element: SceneElement, color: string, width: number): string {
    const c = this.str(element, 'stroke', color)
    const w = this.num(element, 'strokeWidth', width)
    return w > 0 && c ? ` stroke="${escapeXml(c)}" stroke-width="${n(w)}"` : ''
  }

  /** The element's own shape, in base (unposed) stage coordinates. */
  private shape(element: SceneElement, children: (group: GroupElement) => SceneElement[]): string | null {
    switch (element.type) {
      case 'rect': {
        const r = element as RectElement
        const rx = r.borderRadius > 0 ? ` rx="${n(r.borderRadius)}"` : ''
        return `<rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.width)}" height="${n(r.height)}"${rx} fill="${this.paint(r, r.fill)}"${this.stroke(r, r.stroke, r.strokeWidth)}/>`
      }
      case 'circle': {
        const c = element as CircleElement
        return `<ellipse cx="${n(c.x + c.width / 2)}" cy="${n(c.y + c.height / 2)}" rx="${n(c.width / 2)}" ry="${n(c.height / 2)}" fill="${this.paint(c, c.fill)}"${this.stroke(c, c.stroke, c.strokeWidth)}/>`
      }
      case 'text': {
        const t = element as TextElement
        const anchor = t.textAlign === 'left' ? 'start' : t.textAlign === 'right' ? 'end' : 'middle'
        const x = t.textAlign === 'left' ? t.x : t.textAlign === 'right' ? t.x + t.width : t.x + t.width / 2
        const text = this.str(t, 'text', t.text)
        return `<text x="${n(x)}" y="${n(t.y + t.height / 2)}" font-size="${n(t.fontSize)}" font-family="${escapeXml(t.fontFamily)}" font-weight="${t.fontWeight}" fill="${this.paint(t, t.fill)}" text-anchor="${anchor}" dominant-baseline="central">${escapeXml(text)}</text>`
      }
      case 'line': {
        const l = element as LineElement
        return `<line x1="${n(l.x)}" y1="${n(l.y)}" x2="${n(l.x2)}" y2="${n(l.y2)}"${this.stroke(l, l.stroke, l.strokeWidth)} stroke-linecap="${l.lineCap}"/>`
      }
      case 'arrow': {
        const a = element as ArrowElement
        const color = escapeXml(this.str(a, 'stroke', a.stroke))
        const h = a.headSize
        const marker = (which: 'start' | 'end') => {
          const id = this.nextId(`arrow-${which}`)
          const d = which === 'end' ? `M0,0 L0,${n(h)} L${n(h)},${n(h / 2)} Z` : `M${n(h)},0 L${n(h)},${n(h)} L0,${n(h / 2)} Z`
          const refX = which === 'end' ? h - 1 : 1
          this.defs.push(`<marker id="${id}" markerWidth="${n(h)}" markerHeight="${n(h)}" refX="${n(refX)}" refY="${n(h / 2)}" orient="auto" markerUnits="userSpaceOnUse"><path d="${d}" fill="${color}"/></marker>`)
          return id
        }
        const start = a.startHead ? ` marker-start="url(#${marker('start')})"` : ''
        const end = a.endHead ? ` marker-end="url(#${marker('end')})"` : ''
        return `<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(a.x2)}" y2="${n(a.y2)}"${this.stroke(a, a.stroke, a.strokeWidth)}${start}${end}/>`
      }
      case 'path': {
        const p = element as PathElement
        const d = this.str(p, 'd', p.d)
        return `<path transform="translate(${n(p.x)} ${n(p.y)})" d="${escapeXml(d)}" fill="${this.paint(p, p.fill)}"${this.stroke(p, p.stroke, p.strokeWidth)} stroke-linecap="${p.lineCap}" stroke-linejoin="${p.lineJoin}"/>`
      }
      case 'image': {
        const img = element as ImageElement
        if (!img.src) return null
        const aspect = img.objectFit === 'cover' ? 'xMidYMid slice' : img.objectFit === 'fill' ? 'none' : 'xMidYMid meet'
        return `<image href="${escapeXml(img.src)}" x="${n(img.x)}" y="${n(img.y)}" width="${n(img.width)}" height="${n(img.height)}" preserveAspectRatio="${aspect}"/>`
      }
      case 'group': {
        const g = element as GroupElement
        // Children are stored relative to the group's corner.
        const inner = children(g).map((child) => this.element(child, children)).filter(Boolean).join('')
        return `<g transform="translate(${n(g.x)} ${n(g.y)})">${inner}</g>`
      }
      default:
        return null
    }
  }

  /** One element, posed, or '' when it is hidden or left out. */
  element(element: SceneElement, children: (group: GroupElement) => SceneElement[]): string {
    if (!element.visible) return ''
    const shape = this.shape(element, children)
    if (shape === null) {
      this.skip(element.type)
      return ''
    }
    if (FILTER_PROPERTIES.some((p) => this.animated(element, p) !== undefined)) this.skip('effects')
    const transform = poseTransform(transformBoxOf(element), poseAt(this.values, element.name, element.rotation))
    const attrs = `${transform ? ` transform="${transform}"` : ''}${this.common(element)}`
    return `<g data-name="${escapeXml(element.name)}"${attrs}>${shape}</g>`
  }
}

/** The frame's values with parented elements moved, turned and scaled with their parents. */
function withParenting(elements: ReadonlyArray<SceneElement>, values: StateValues | undefined): StateValues | undefined {
  const parents = parentNamesByName(elements)
  if (parents.size === 0 || !values) return values
  const rests = new Map<string, ParentingRest>()
  for (const el of elements) rests.set(el.name, { box: transformBoxOf(el), rotate: el.rotation || undefined, parent: parents.get(el.name) })
  return resolveParenting(values, rests)
}

/** The scene drawn at one frame, as a standalone SVG document. */
export function sceneFrameToSvg(elements: ReadonlyArray<SceneElement>, values: StateValues | undefined, canvas: SvgFrameCanvas): SvgFrame {
  const byId = new Map(elements.map((el) => [el.id, el]))
  const childIds = new Set<string>()
  for (const el of elements) if (el.type === 'group') for (const id of (el as GroupElement).childIds) childIds.add(id)
  const children = (group: GroupElement) => group.childIds.map((id) => byId.get(id)).filter((el): el is SceneElement => !!el)

  const writer = new SvgWriter(withParenting(elements, values))
  const body = elements
    .filter((el) => !childIds.has(el.id))
    .map((el) => writer.element(el, children))
    .join('')
  const background = canvas.background ? `<rect width="${n(canvas.width)}" height="${n(canvas.height)}" fill="${escapeXml(canvas.background)}"/>` : ''
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(canvas.width)}" height="${n(canvas.height)}" viewBox="0 0 ${n(canvas.width)} ${n(canvas.height)}">` +
    `${writer.defsMarkup()}${background}${body}</svg>`
  return { svg, skipped: writer.skipped }
}
