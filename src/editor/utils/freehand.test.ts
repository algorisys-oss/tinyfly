import { describe, it, expect } from 'vitest'
import { freehandNodes, simplifyPoints, smoothNodes } from './freehand'
import { localizePenPath } from './pen-path'

/** A wobbly horizontal line: y jitters by ±0.5 px. */
const wobble = Array.from({ length: 101 }, (_, i) => ({ x: i, y: 50 + (i % 2 === 0 ? 0.5 : -0.5) }))
/** A quarter circle of radius 100 sampled every degree. */
const arc = Array.from({ length: 91 }, (_, i) => {
  const a = (i * Math.PI) / 180
  return { x: 100 * Math.cos(a), y: 100 * Math.sin(a) }
})

describe('simplifyPoints', () => {
  it('drops jitter within the tolerance and keeps the ends', () => {
    const kept = simplifyPoints(wobble, 1.5)
    expect(kept).toEqual([wobble[0], wobble[100]])
  })

  it('keeps every point that matters, and none of the curve strays further than the tolerance', () => {
    const kept = simplifyPoints(arc, 1)
    expect(kept.length).toBeGreaterThan(4)
    expect(kept.length).toBeLessThan(20)
    // Every original point lies within 1 px of the kept polyline.
    for (const p of arc) {
      let best = Infinity
      for (let i = 0; i < kept.length - 1; i++) {
        const a = kept[i]
        const b = kept[i + 1]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)))
        best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy))
      }
      expect(best).toBeLessThanOrEqual(1 + 1e-9)
    }
  })

  it('handles thousands of points without recursion', () => {
    const long = Array.from({ length: 20000 }, (_, i) => ({ x: i, y: Math.sin(i / 50) * 40 }))
    expect(simplifyPoints(long, 0.5).length).toBeGreaterThan(10)
  })
})

describe('smoothNodes', () => {
  it('gives inner points handles along their neighbours and the ends none', () => {
    const nodes = smoothNodes([{ x: 0, y: 0 }, { x: 60, y: 30 }, { x: 120, y: 0 }])
    expect(nodes[0].hIn).toBeUndefined()
    expect(nodes[0].hOut).toBeUndefined()
    expect(nodes[1].hIn).toEqual({ x: 40, y: 30 })
    expect(nodes[1].hOut).toEqual({ x: 80, y: 30 })
    expect(nodes[2].hIn).toBeUndefined()
  })
})

describe('freehandNodes', () => {
  it('is empty for a click and two points for a straight drag', () => {
    expect(freehandNodes([{ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 5.01, y: 5 }])).toEqual([])
    expect(freehandNodes(wobble)).toHaveLength(2)
  })

  it('makes a smooth arc that stays close to what was drawn, and the same every time', () => {
    const nodes = freehandNodes(arc, 1)
    expect(nodes.length).toBeLessThan(20)
    expect(nodes[0]).toEqual({ x: 100, y: 0 })
    expect(nodes[nodes.length - 1].x).toBeCloseTo(0, 9)
    // Sample the Bézier between each pair of nodes: all within ~2 px of the circle.
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i]
      const b = nodes[i + 1]
      const c1 = a.hOut ?? a
      const c2 = b.hIn ?? b
      for (let t = 0; t <= 1; t += 0.1) {
        const u = 1 - t
        const x = u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x
        const y = u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y
        expect(Math.abs(Math.hypot(x, y) - 100)).toBeLessThan(2)
      }
    }
    expect(freehandNodes(arc, 1)).toEqual(nodes)
  })

  it('becomes an ordinary path element', () => {
    const { x, y, width, height, d } = localizePenPath(freehandNodes(arc, 1), false)
    expect(x).toBeCloseTo(0, 6)
    expect(y).toBeCloseTo(0, 6)
    expect(width).toBeGreaterThan(99)
    expect(height).toBeGreaterThan(99)
    expect(d.startsWith('M')).toBe(true)
    expect(d).toContain('C')
  })
})
