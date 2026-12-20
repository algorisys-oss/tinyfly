// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import { uniqueName, importSvg, multiply, parseTransform, placeOnArtboard, shapeToPathData, transformPathData, IDENTITY } from './svg-import'

const attrs = (values: Record<string, number>) => (name: string) => values[name] ?? null

describe('parseTransform', () => {
  it('reads translate, scale and a chain of functions', () => {
    expect(parseTransform('translate(10, 20)')).toEqual([1, 0, 0, 1, 10, 20])
    expect(parseTransform('scale(2)')).toEqual([2, 0, 0, 2, 0, 0])
    expect(parseTransform('translate(10 0) scale(2 3)')).toEqual([2, 0, 0, 3, 10, 0])
    expect(parseTransform(null)).toEqual(IDENTITY)
  })

  it('rotates about a centre', () => {
    const m = parseTransform('rotate(90 10 10)')
    // (20, 10) turns a quarter about (10, 10) onto (10, 20).
    expect(m[0] * 20 + m[2] * 10 + m[4]).toBeCloseTo(10)
    expect(m[1] * 20 + m[3] * 10 + m[5]).toBeCloseTo(20)
  })

  it('multiplies parent by child', () => {
    expect(multiply([1, 0, 0, 1, 5, 5], [2, 0, 0, 2, 0, 0])).toEqual([2, 0, 0, 2, 5, 5])
  })
})

describe('shapeToPathData', () => {
  it('converts basic shapes', () => {
    expect(shapeToPathData('rect', attrs({ x: 1, y: 2, width: 10, height: 5 }))).toBe('M 1 2 H 11 V 7 H 1 Z')
    expect(shapeToPathData('line', attrs({ x1: 0, y1: 0, x2: 5, y2: 5 }))).toBe('M 0 0 L 5 5')
    expect(shapeToPathData('polygon', attrs({}), '0,0 10,0 10,10')).toBe('M 0 0 L 10 0 L 10 10 Z')
    expect(shapeToPathData('circle', attrs({ cx: 5, cy: 5, r: 5 }))).toContain('A 5 5')
    expect(shapeToPathData('rect', attrs({ width: 0, height: 5 }))).toBeNull()
  })
})

describe('transformPathData', () => {
  it('applies a matrix and measures the result', () => {
    const t = transformPathData('M 0 0 L 10 0 L 10 10 Z', [2, 0, 0, 2, 5, 5])!
    expect(t.d).toBe('M 5 5 L 25 5 L 25 25 L 5 5 Z')
    expect(t.bounds).toEqual({ x: 5, y: 5, width: 20, height: 20 })
    expect(t.closed).toBe(true)
  })

  it('bounds a curve tightly, not by its control points', () => {
    const t = transformPathData('M 0 0 C 0 100 100 100 100 0', IDENTITY)!
    expect(t.bounds.height).toBeCloseTo(75, 0)
  })
})

describe('importSvg', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <defs><linearGradient id="g"/></defs>
    <g transform="translate(10 10)" fill="#ff0000">
      <rect id="box" width="20" height="20"/>
      <circle cx="50" cy="50" r="10" style="fill: url(#g); stroke: #00f; stroke-width: 2"/>
    </g>
    <line x1="0" y1="0" x2="10" y2="0" stroke="black"/>
    <text x="0" y="0">hi</text>
  </svg>`

  it('imports shapes with inherited style and transforms, and skips what it cannot', () => {
    const { shapes, skipped } = importSvg(svg, new DOMParser())
    expect(shapes.map((s) => s.name)).toEqual(['box', 'circle 1', 'line 1'])
    expect(shapes[0].fill).toBe('#ff0000')
    expect(shapes[0].bounds).toEqual({ x: 10, y: 10, width: 20, height: 20 })
    expect(shapes[1].fill).toBe('#888888')
    expect(shapes[1].stroke).toBe('#00f')
    expect(shapes[1].strokeWidth).toBe(2)
    expect(shapes[2].fill).toBe('transparent')
    expect(skipped).toBe(1)
  })

  it('rejects text that is not SVG', () => {
    expect(() => importSvg('<html></html>', new DOMParser())).toThrow()
  })

  it('places shapes on the artboard: fitted, centred, with local paths', () => {
    const { shapes } = importSvg(svg, new DOMParser())
    const placed = placeOnArtboard(shapes, { width: 300, height: 200 })
    const box = placed[0]
    expect(box.d.startsWith('M 0 0')).toBe(true)
    // Everything fits within the artboard.
    for (const p of placed) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.y + p.height).toBeLessThanOrEqual(200)
    }
  })
})

describe('uniqueName', () => {
  it('numbers a name already in use', () => {
    const taken = new Set(['box', 'box 2'])
    expect(uniqueName('box', taken)).toBe('box 3')
    expect(uniqueName('star', taken)).toBe('star')
    expect(uniqueName('star', taken)).toBe('star 2')
    expect(uniqueName('  ', taken)).toBe('Path')
  })
})
