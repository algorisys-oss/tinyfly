// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import { escapeXml, poseTransform, sceneFrameToSvg, transformBoxOf } from './svg-frame'
import { poseToStage, type Pose } from './selection-pose'
import type { SceneElement } from '../stores/scene-store'

const base = { rotation: 0, opacity: 1, visible: true, locked: false }
const rect = (over: Partial<SceneElement> & Record<string, unknown> = {}) =>
  ({ ...base, id: 'r', name: 'Box', type: 'rect', x: 10, y: 20, width: 100, height: 50, fill: '#f00', stroke: '#000', strokeWidth: 0, borderRadius: 0, ...over }) as unknown as SceneElement
const values = (target: string, entries: Record<string, number | string>) => new Map([[target, new Map(Object.entries(entries))]])
const canvas = { width: 400, height: 300 }

/** Parse the output as XML; throws on a malformed document. */
function parse(svg: string): Document {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  if (doc.querySelector('parsererror')) throw new Error(`malformed: ${svg}`)
  return doc
}

/** Apply an SVG transform list (translate / rotate / scale) to a point. */
function applyTransform(transform: string, p: { x: number; y: number }) {
  const ops = [...transform.matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)].map((m) => ({ op: m[1], args: m[2].trim().split(/[\s,]+/).map(Number) }))
  // The rightmost function applies first.
  let { x, y } = p
  for (const { op, args } of ops.reverse()) {
    if (op === 'translate') { x += args[0]; y += args[1] ?? 0 }
    if (op === 'scale') { x *= args[0]; y *= args[1] ?? args[0] }
    if (op === 'rotate') {
      const a = (args[0] * Math.PI) / 180
      ;[x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
    }
  }
  return { x, y }
}

describe('sceneFrameToSvg', () => {
  it('writes a well-formed document the size of the canvas, with the background', () => {
    const { svg, skipped } = sceneFrameToSvg([rect()], undefined, { ...canvas, background: '#fafafa' })
    const doc = parse(svg)
    const root = doc.documentElement
    expect([root.getAttribute('width'), root.getAttribute('viewBox')]).toEqual(['400', '0 0 400 300'])
    expect(svg).toContain('<rect width="400" height="300" fill="#fafafa"/>')
    expect(svg).toContain('<rect x="10" y="20" width="100" height="50" fill="#f00"/>')
    expect(skipped).toEqual({})
  })

  it('draws an unanimated element without a transform', () => {
    expect(sceneFrameToSvg([rect()], undefined, canvas).svg).toContain('<g data-name="Box"><rect')
  })

  it('applies the frame: offset, fill, stroke, opacity', () => {
    const { svg } = sceneFrameToSvg([rect({ strokeWidth: 2 })], values('Box', { x: 30, y: -5, fill: '#00f', stroke: '#0f0', opacity: 0.5 }), canvas)
    expect(svg).toContain('transform="translate(30 -5)"')
    expect(svg).toContain('opacity="0.5"')
    expect(svg).toContain('fill="#00f" stroke="#0f0" stroke-width="2"')
  })

  it('turns and scales about the pivot exactly as the editor draws the pose', () => {
    const pose: Pose = { offsetX: 12, offsetY: -7, rotate: 37, scaleX: 1.5, scaleY: -0.5, pivotX: 20, pivotY: 90 }
    const box = { x: 10, y: 20, width: 100, height: 50 }
    const transform = poseTransform(box, pose)
    for (const p of [{ x: 10, y: 20 }, { x: 110, y: 70 }, { x: 47, y: 33 }]) {
      const viaSvg = applyTransform(transform, p)
      const viaPose = poseToStage(box, pose, p)
      expect(viaSvg.x).toBeCloseTo(viaPose.x, 2)
      expect(viaSvg.y).toBeCloseTo(viaPose.y, 2)
    }
  })

  it('lets an animated rotate replace the base rotation', () => {
    const turned = sceneFrameToSvg([rect({ rotation: 30 })], undefined, canvas).svg
    expect(turned).toContain('rotate(30)')
    const animated = sceneFrameToSvg([rect({ rotation: 30 })], values('Box', { rotate: 90 }), canvas).svg
    expect(animated).toContain('rotate(90)')
    expect(animated).not.toContain('rotate(30)')
  })

  it('escapes text and attribute values', () => {
    const text = { ...base, id: 't', name: 'A "B" <C>', type: 'text', x: 0, y: 0, width: 100, height: 20, text: 'x < y & z', fontSize: 16, fontFamily: 'Georgia, "Times"', fontWeight: 700, fill: '#111', textAlign: 'left' } as unknown as SceneElement
    const { svg } = sceneFrameToSvg([text], values('A "B" <C>', { text: 'a < b & "c"' }), canvas)
    parse(svg)
    expect(svg).toContain('>a &lt; b &amp; &quot;c&quot;</text>')
    expect(svg).toContain('text-anchor="start"')
    expect(svg).toContain('data-name="A &quot;B&quot; &lt;C&gt;"')
  })

  it('writes gradients and arrow heads into defs', () => {
    const grad = rect({ fill: { type: 'linear', angle: 90, stops: [{ offset: 0, color: '#fff' }, { offset: 1, color: '#000' }] } })
    const arrow = { ...base, id: 'a', name: 'Arrow', type: 'arrow', x: 0, y: 0, x2: 100, y2: 0, width: 100, height: 0, stroke: '#333', strokeWidth: 2, headSize: 10, startHead: true, endHead: true } as unknown as SceneElement
    const { svg } = sceneFrameToSvg([grad, arrow], undefined, canvas)
    const doc = parse(svg)
    expect(doc.querySelectorAll('defs linearGradient stop')).toHaveLength(2)
    expect(svg).toContain('x1="0.5" y1="0" x2="0.5" y2="1"')
    expect(doc.querySelectorAll('defs marker')).toHaveLength(2)
    expect(svg).toMatch(/marker-start="url\(#arrow-start-\d+\)" marker-end="url\(#arrow-end-\d+\)"/)
  })

  it('draws a path from its animated data, placed at its corner', () => {
    const path = { ...base, id: 'p', name: 'Wave', type: 'path', x: 5, y: 6, width: 50, height: 50, d: 'M0 0 L10 10', fill: 'none', stroke: '#000', strokeWidth: 1, lineCap: 'round', lineJoin: 'round', closed: false } as unknown as SceneElement
    const { svg } = sceneFrameToSvg([path], values('Wave', { d: 'M0 0 L20 20' }), canvas)
    expect(svg).toContain('<path transform="translate(5 6)" d="M0 0 L20 20" fill="none"')
  })

  it('nests group children once, under the group', () => {
    const group = { ...base, id: 'g', name: 'G', type: 'group', x: 100, y: 100, width: 50, height: 50, childIds: ['r'] } as unknown as SceneElement
    const { svg } = sceneFrameToSvg([group, rect({ x: 0, y: 0 })], undefined, canvas)
    expect(svg.match(/data-name="Box"/g)).toHaveLength(1)
    expect(svg).toContain('<g data-name="G"><g transform="translate(100 100)"><g data-name="Box"><rect x="0" y="0"')
  })

  it('leaves out hidden elements, and counts what it cannot draw', () => {
    const character = { ...base, id: 'c', name: 'Hero', type: 'character', x: 0, y: 0, width: 50, height: 100 } as unknown as SceneElement
    const map = { ...base, id: 'm', name: 'Map', type: 'map', x: 0, y: 0, width: 50, height: 50 } as unknown as SceneElement
    const { svg, skipped } = sceneFrameToSvg(
      [rect({ visible: false }), character, map, rect({ id: 'r2', name: 'Soft' })],
      values('Soft', { blur: 4 }),
      canvas
    )
    expect(svg).not.toContain('data-name="Box"')
    expect(skipped).toEqual({ character: 1, map: 1, effects: 1 })
  })

  it('keeps blend modes', () => {
    expect(sceneFrameToSvg([rect({ blendMode: 'screen' })], undefined, canvas).svg).toContain('style="mix-blend-mode:screen"')
  })
})

describe('svg-frame helpers', () => {
  it('pads a line\'s box as the stage draws it', () => {
    const line = { ...base, id: 'l', name: 'L', type: 'line', x: 10, y: 10, x2: 50, y2: 10, width: 40, height: 0, stroke: '#000', strokeWidth: 4, lineCap: 'butt' } as unknown as SceneElement
    expect(transformBoxOf(line)).toEqual({ x: 8, y: 8, width: 44, height: 4 })
  })

  it('escapes the five XML characters', () => {
    expect(escapeXml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;')
  })
})

describe('sceneFrameToSvg parenting', () => {
  it('moves a child with its animated parent', () => {
    const arm = rect({ id: 'a', name: 'Arm', x: 0, y: 0, width: 100, height: 20 })
    const hand = rect({ id: 'h', name: 'Hand', x: 100, y: 0, width: 20, height: 20, parentId: 'a' })
    const { svg } = sceneFrameToSvg([arm, hand], values('Arm', { x: 40 }), canvas)
    expect(svg).toContain('<g data-name="Hand" transform="translate(40 0)">')
    // Without the link the hand stays.
    const alone = sceneFrameToSvg([arm, { ...hand, parentId: undefined } as SceneElement], values('Arm', { x: 40 }), canvas).svg
    expect(alone).toContain('<g data-name="Hand"><rect')
  })
})
