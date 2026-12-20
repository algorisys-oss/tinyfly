/**
 * SVG import: turn an SVG document into editable path elements.
 *
 * Every drawable shape (path, rect, circle, ellipse, line, polyline, polygon)
 * becomes one path. Its `d` goes through the engine's path parser, which turns
 * every command into absolute lines and cubic curves; cubics stay exact under
 * any affine transform, so `transform` attributes (translate, scale, rotate,
 * skew, matrix), nested through groups, are folded into the coordinates.
 *
 * Fill, stroke, stroke width and opacity are read from attributes and from the
 * `style` attribute, inherited through groups. Gradient and pattern fills
 * (`url(#…)`) fall back to a flat grey. Text, images, `<use>` and anything in
 * `<defs>`, masks and clip paths are skipped and counted.
 *
 * The geometry functions are pure. `importSvg` needs a `DOMParser`
 * (the browser's, or one from a test DOM).
 */
import { parsePath } from '../../engine/path/path-utils'

/** A 2D affine matrix [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = [number, number, number, number, number, number]

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

/** `m` then `n`: the matrix that applies `n` first, then `m` (parent · child). */
export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ]
}

const NUMBER_RE = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g
const numbers = (s: string) => (s.match(NUMBER_RE) ?? []).map(Number)

/** Parse an SVG `transform` attribute into one matrix. Unknown functions are ignored. */
export function parseTransform(value: string | null | undefined): Matrix {
  if (!value) return IDENTITY
  let result: Matrix = IDENTITY
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(value))) {
    const [, fn, argText] = match
    const a = numbers(argText)
    let m: Matrix = IDENTITY
    if (fn === 'matrix' && a.length === 6) m = a as Matrix
    else if (fn === 'translate') m = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0]
    else if (fn === 'scale') m = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0]
    else if (fn === 'rotate') {
      const r = ((a[0] ?? 0) * Math.PI) / 180
      const cos = Math.cos(r)
      const sin = Math.sin(r)
      m = [cos, sin, -sin, cos, 0, 0]
      if (a.length >= 3) m = multiply(multiply([1, 0, 0, 1, a[1], a[2]], m), [1, 0, 0, 1, -a[1], -a[2]])
    } else if (fn === 'skewX') m = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0]
    else if (fn === 'skewY') m = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0]
    result = multiply(result, m)
  }
  return result
}

const fmt = (n: number) => String(Math.round(n * 100) / 100)

/** Path data for a basic shape's attributes, or null when it draws nothing. */
export function shapeToPathData(tag: string, attr: (name: string) => number | null, points?: string | null): string | null {
  const v = (name: string, fallback = 0) => attr(name) ?? fallback
  switch (tag) {
    case 'rect': {
      const x = v('x')
      const y = v('y')
      const w = v('width')
      const h = v('height')
      if (w <= 0 || h <= 0) return null
      let rx = attr('rx')
      let ry = attr('ry')
      rx = Math.min(w / 2, Math.max(0, rx ?? ry ?? 0))
      ry = Math.min(h / 2, Math.max(0, ry ?? rx))
      if (rx === 0 || ry === 0) return `M ${fmt(x)} ${fmt(y)} H ${fmt(x + w)} V ${fmt(y + h)} H ${fmt(x)} Z`
      return [
        `M ${fmt(x + rx)} ${fmt(y)}`,
        `H ${fmt(x + w - rx)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x + w)} ${fmt(y + ry)}`,
        `V ${fmt(y + h - ry)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x + w - rx)} ${fmt(y + h)}`,
        `H ${fmt(x + rx)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x)} ${fmt(y + h - ry)}`,
        `V ${fmt(y + ry)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x + rx)} ${fmt(y)}`,
        'Z',
      ].join(' ')
    }
    case 'circle':
    case 'ellipse': {
      const cx = v('cx')
      const cy = v('cy')
      const rx = tag === 'circle' ? v('r') : v('rx')
      const ry = tag === 'circle' ? v('r') : v('ry')
      if (rx <= 0 || ry <= 0) return null
      return `M ${fmt(cx - rx)} ${fmt(cy)} A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + rx)} ${fmt(cy)} A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx - rx)} ${fmt(cy)} Z`
    }
    case 'line':
      return `M ${fmt(v('x1'))} ${fmt(v('y1'))} L ${fmt(v('x2'))} ${fmt(v('y2'))}`
    case 'polyline':
    case 'polygon': {
      const p = numbers(points ?? '')
      if (p.length < 4) return null
      const pairs: string[] = []
      for (let i = 0; i + 1 < p.length; i += 2) pairs.push(`${fmt(p[i])} ${fmt(p[i + 1])}`)
      return `M ${pairs[0]} L ${pairs.slice(1).join(' L ')}${tag === 'polygon' ? ' Z' : ''}`
    }
    default:
      return null
  }
}

/** Point on a cubic at t. */
function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
}

export interface TransformedPath {
  /** Absolute M / L / C / Z path data with the matrix applied. */
  d: string
  /** Tight bounds of the drawn path (curves sampled). */
  bounds: { x: number; y: number; width: number; height: number }
  /** Every subpath is closed. */
  closed: boolean
}

/** Apply `m` to path data. Null when the path draws nothing. */
export function transformPathData(d: string, m: Matrix): TransformedPath | null {
  const parsed = parsePath(d)
  if (parsed.segments.length === 0) return null
  const tx = (x: number, y: number) => m[0] * x + m[2] * y + m[4]
  const ty = (x: number, y: number) => m[1] * x + m[3] * y + m[5]
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const grow = (x: number, y: number) => {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  const parts: string[] = []
  for (const sub of parsed.subpaths) {
    const first = parsed.segments[sub.start]
    const sx = tx(first.startX, first.startY)
    const sy = ty(first.startX, first.startY)
    parts.push(`M ${fmt(sx)} ${fmt(sy)}`)
    grow(sx, sy)
    let px = sx
    let py = sy
    for (let i = sub.start; i < sub.end; i++) {
      const seg = parsed.segments[i]
      const ex = tx(seg.endX, seg.endY)
      const ey = ty(seg.endX, seg.endY)
      if (seg.type === 'L') {
        parts.push(`L ${fmt(ex)} ${fmt(ey)}`)
      } else {
        const [c1x, c1y, c2x, c2y] = seg.points
        const ax = tx(c1x, c1y)
        const ay = ty(c1x, c1y)
        const bx = tx(c2x, c2y)
        const by = ty(c2x, c2y)
        parts.push(`C ${fmt(ax)} ${fmt(ay)} ${fmt(bx)} ${fmt(by)} ${fmt(ex)} ${fmt(ey)}`)
        for (let k = 1; k < 16; k++) {
          const t = k / 16
          grow(cubicAt(px, ax, bx, ex, t), cubicAt(py, ay, by, ey, t))
        }
      }
      grow(ex, ey)
      px = ex
      py = ey
    }
    if (sub.closed) parts.push('Z')
  }
  if (!Number.isFinite(minX)) return null
  return {
    d: parts.join(' '),
    bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
    closed: parsed.subpaths.length > 0 && parsed.subpaths.every((s) => s.closed),
  }
}

/** Style that cascades from groups to shapes. */
export interface InheritedStyle {
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
}

const DEFAULT_STYLE: InheritedStyle = { fill: '#000000', stroke: 'none', strokeWidth: 1, opacity: 1 }

/** One imported shape, in document coordinates. */
export interface ImportedShape {
  name: string
  d: string
  bounds: { x: number; y: number; width: number; height: number }
  closed: boolean
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
}

export interface SvgImport {
  shapes: ImportedShape[]
  /** Elements that could not be imported (text, images, <use>, …). */
  skipped: number
}

const SHAPE_TAGS = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'])
const IGNORED_TAGS = new Set(['defs', 'clipPath', 'mask', 'symbol', 'marker', 'pattern', 'linearGradient', 'radialGradient', 'filter', 'style', 'title', 'desc', 'metadata'])
const CONTAINER_TAGS = new Set(['svg', 'g', 'a', 'switch'])

/** A style property from the `style` attribute, else the presentation attribute. */
function styleValue(el: Element, name: string): string | null {
  const style = el.getAttribute('style')
  if (style) {
    for (const decl of style.split(';')) {
      const [key, ...rest] = decl.split(':')
      if (key?.trim() === name) return rest.join(':').trim()
    }
  }
  return el.getAttribute(name)
}

/** A paint value usable in the editor: a colour, 'none', or grey for gradients/patterns. */
function paint(value: string | null, inherited: string): string {
  if (value === null || value === '' || value === 'inherit') return inherited
  if (value.startsWith('url(')) return '#888888'
  if (value === 'currentColor') return inherited === 'none' ? '#000000' : inherited
  return value
}

function cascade(el: Element, parent: InheritedStyle): InheritedStyle {
  const sw = styleValue(el, 'stroke-width')
  const op = styleValue(el, 'opacity')
  const fillOpacity = styleValue(el, 'fill-opacity')
  const parsedSw = sw === null ? NaN : parseFloat(sw)
  const parsedOp = op === null ? NaN : parseFloat(op)
  const parsedFillOp = fillOpacity === null ? NaN : parseFloat(fillOpacity)
  let opacity = parent.opacity * (Number.isFinite(parsedOp) ? parsedOp : 1)
  // A fill opacity alone (common in exports) reads best as element opacity.
  if (Number.isFinite(parsedFillOp) && styleValue(el, 'stroke') === null) opacity *= parsedFillOp
  return {
    fill: paint(styleValue(el, 'fill'), parent.fill),
    stroke: paint(styleValue(el, 'stroke'), parent.stroke),
    strokeWidth: Number.isFinite(parsedSw) ? parsedSw : parent.strokeWidth,
    opacity,
  }
}

/** Parse SVG text into shapes in document coordinates (viewBox units, transforms applied). */
export function importSvg(text: string, parser: DOMParser): SvgImport {
  const doc = parser.parseFromString(text, 'image/svg+xml')
  const root = doc.documentElement
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Not an SVG file')
  }
  const shapes: ImportedShape[] = []
  let skipped = 0
  const counts = new Map<string, number>()

  const walk = (el: Element, matrix: Matrix, style: InheritedStyle) => {
    const tag = el.localName
    if (IGNORED_TAGS.has(tag)) return
    if (styleValue(el, 'display') === 'none' || styleValue(el, 'visibility') === 'hidden') return
    // The root's own transform (rare) applies like a group's.
    const m = multiply(matrix, parseTransform(el.getAttribute('transform')))
    const s = cascade(el, style)
    if (CONTAINER_TAGS.has(tag)) {
      for (const child of Array.from(el.children)) walk(child, m, s)
      return
    }
    if (!SHAPE_TAGS.has(tag)) {
      skipped++
      return
    }
    const attr = (name: string) => {
      const raw = el.getAttribute(name)
      if (raw === null) return null
      const n = parseFloat(raw)
      return Number.isFinite(n) ? n : null
    }
    const d = tag === 'path' ? el.getAttribute('d') : shapeToPathData(tag, attr, el.getAttribute('points'))
    const transformed = d ? transformPathData(d, m) : null
    if (!transformed) {
      skipped++
      return
    }
    // Stroke width scales with the transform (the mean axis scale).
    const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1
    const n = (counts.get(tag) ?? 0) + 1
    counts.set(tag, n)
    shapes.push({
      name: el.getAttribute('id') || el.getAttribute('inkscape:label') || `${tag} ${n}`,
      d: transformed.d,
      bounds: transformed.bounds,
      closed: transformed.closed,
      // Lines and polylines have no fill area.
      fill: tag === 'line' || tag === 'polyline' || !transformed.closed ? 'transparent' : s.fill === 'none' ? 'transparent' : s.fill,
      stroke: s.stroke === 'none' ? 'transparent' : s.stroke,
      strokeWidth: s.stroke === 'none' ? 0 : Math.round(s.strokeWidth * scale * 100) / 100,
      opacity: Math.max(0, Math.min(1, s.opacity)),
    })
  }

  walk(root, IDENTITY, DEFAULT_STYLE)
  return { shapes, skipped }
}

/**
 * Place imported shapes on an artboard: scale them down (never up) to fit with
 * a margin, centre them, and give each a local path in its own box.
 */
export function placeOnArtboard(
  shapes: ReadonlyArray<ImportedShape>,
  artboard: { width: number; height: number },
  margin = 0.9
): Array<ImportedShape & { x: number; y: number; width: number; height: number }> {
  if (shapes.length === 0) return []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const s of shapes) {
    minX = Math.min(minX, s.bounds.x)
    minY = Math.min(minY, s.bounds.y)
    maxX = Math.max(maxX, s.bounds.x + s.bounds.width)
    maxY = Math.max(maxY, s.bounds.y + s.bounds.height)
  }
  const w = Math.max(1e-6, maxX - minX)
  const h = Math.max(1e-6, maxY - minY)
  const k = Math.min(1, (artboard.width * margin) / w, (artboard.height * margin) / h)
  const ox = (artboard.width - w * k) / 2 - minX * k
  const oy = (artboard.height - h * k) / 2 - minY * k
  const fit: Matrix = [k, 0, 0, k, ox, oy]
  return shapes.map((s) => {
    const placed = transformPathData(s.d, fit)!
    const b = placed.bounds
    const local = transformPathData(placed.d, [1, 0, 0, 1, -b.x, -b.y])!
    return {
      ...s,
      d: local.d,
      strokeWidth: Math.round(s.strokeWidth * k * 100) / 100,
      x: Math.round(b.x * 100) / 100,
      y: Math.round(b.y * 100) / 100,
      width: Math.max(1, Math.round(b.width * 100) / 100),
      height: Math.max(1, Math.round(b.height * 100) / 100),
    }
  })
}

/**
 * A name not in `taken` (element names are animation targets, so they must be
 * unique in a scene): `name`, else `name 2`, `name 3`, … The result is added
 * to `taken`.
 */
export function uniqueName(name: string, taken: Set<string>): string {
  const base = name.trim() || 'Path'
  let candidate = base
  for (let n = 2; taken.has(candidate); n++) candidate = `${base} ${n}`
  taken.add(candidate)
  return candidate
}
