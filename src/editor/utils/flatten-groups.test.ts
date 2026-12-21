import { describe, it, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { flattenGroups, flatParentingRests, moveElement } from './flatten-groups'
import { buildExportComposite } from './export-composite'
import type { SceneElement, GroupElement, LineElement } from '../stores/scene-store'
import type { AnimatableValue, AnimationState } from '../../engine/types'

const base = { rotation: 0, opacity: 1, visible: true, locked: false }
const rect = (id: string, over: Record<string, unknown> = {}) =>
  ({ ...base, id, name: id, type: 'rect', x: 0, y: 0, width: 20, height: 20, fill: '#ff0000', stroke: '#000', strokeWidth: 0, borderRadius: 0, ...over }) as unknown as SceneElement
const group = (id: string, childIds: string[], over: Record<string, unknown> = {}) =>
  ({ ...base, id, name: id, type: 'group', x: 100, y: 100, width: 100, height: 40, childIds, ...over }) as unknown as GroupElement
const line = (id: string, over: Record<string, unknown> = {}) =>
  ({ ...base, id, name: id, type: 'line', x: 0, y: 0, x2: 30, y2: 10, width: 30, height: 10, stroke: '#000', strokeWidth: 2, lineCap: 'round', ...over }) as unknown as SceneElement

const byName = (elements: SceneElement[], name: string) => elements.find((el) => el.name === name)!

describe('flattenGroups', () => {
  it('places children on the stage after their group, linked to it', () => {
    const scene = [rect('Free', { x: 5 }), group('G', ['A', 'B']), rect('A', { x: 10, y: 5 }), rect('B', { x: 60 })]
    const flat = flattenGroups(scene)
    expect(flat.elements.map((el) => el.name)).toEqual(['Free', 'G', 'A', 'B'])
    expect(byName(flat.elements, 'A')).toMatchObject({ x: 110, y: 105 })
    expect(byName(flat.elements, 'Free')).toBe(scene[0])
    expect(flat.groupLinks.get('A')).toEqual({ group: 'G' })
    expect(flat.groupLinks.has('Free')).toBe(false)
  })

  it('turns children with the group\'s base rotation about its centre', () => {
    // Group centre (150, 120); child centre (110, 110) relative → stage (210, 110) before turning.
    const flat = flattenGroups([group('G', ['A'], { rotation: 90 }), rect('A', { x: 100, y: 0, rotation: 10 })])
    const a = byName(flat.elements, 'A')
    // (210,110) turned 90° about (150,120): (160, 180); the box keeps its size.
    expect(a.x + a.width / 2).toBeCloseTo(160, 9)
    expect(a.y + a.height / 2).toBeCloseTo(180, 9)
    expect(a.rotation).toBe(100)
  })

  it('moves a line\'s end with it', () => {
    const flat = flattenGroups([group('G', ['L']), line('L', { x: 5, y: 5, x2: 35, y2: 15 })])
    expect(byName(flat.elements, 'L')).toMatchObject({ x: 105, y: 105, x2: 135, y2: 115 })
  })

  it('nests groups and leaves hidden groups out', () => {
    const flat = flattenGroups([
      group('Outer', ['Inner'], { x: 10, y: 10 }),
      group('Inner', ['A'], { x: 5, y: 5, width: 20, height: 20 }),
      rect('A', { x: 1, y: 2 }),
      group('Hidden', ['B'], { visible: false }),
      rect('B'),
    ])
    expect(flat.elements.map((el) => el.name)).toEqual(['Outer', 'Inner', 'A'])
    expect(byName(flat.elements, 'A')).toMatchObject({ x: 16, y: 17 })
    expect(flat.groupLinks.get('Inner')).toEqual({ group: 'Outer' })
    expect(flat.groupLinks.get('A')).toEqual({ group: 'Inner' })
  })

  it('gives group children rests that follow the group\'s opacity, and keeps plain links', () => {
    const flat = flattenGroups([group('G', ['A'], { opacity: 0.5 }), rect('A', { opacity: 0.8 }), rect('Hand')])
    const rests = flatParentingRests(flat, new Map([['Hand', 'G']]))
    expect(rests.get('A')).toMatchObject({ parent: 'G', opacity: 0.8, followOpacity: true })
    expect(rests.get('G')).toMatchObject({ box: { x: 100, y: 100, width: 100, height: 40 }, opacity: 0.5 })
    expect(rests.get('Hand')).toMatchObject({ parent: 'G' })
    expect(rests.get('Hand')?.followOpacity).toBeUndefined()
    expect(flatParentingRests(flattenGroups([rect('A')]), new Map()).size).toBe(0)
  })

  it('moveElement leaves an element alone for no move', () => {
    const l = line('L') as LineElement
    expect(moveElement(l, 0, 0)).toBe(l)
    expect(moveElement(l, 1, 2)).toMatchObject({ x: 1, y: 2, x2: 31, y2: 12 })
  })
})

describe('groups in the Canvas export', () => {
  const state = (values: Record<string, Record<string, AnimatableValue>>): AnimationState => ({
    values: new Map(Object.entries(values).map(([t, p]) => [t, new Map(Object.entries(p))])),
    currentTime: 0,
    playbackState: 'idle',
    direction: 'forward',
    loopIteration: 0,
  })
  const red = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data
    return r > 200 && g < 60 && b < 60 && a > 200
  }
  const alpha = (ctx: CanvasRenderingContext2D, x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3]

  async function draw(elements: SceneElement[], frame: AnimationState) {
    const composite = await buildExportComposite(elements)
    const ctx = createCanvas(400, 300).getContext('2d') as unknown as CanvasRenderingContext2D
    composite.adapter.applyState(frame)
    composite.adapter.render(ctx)
    return ctx
  }

  it('draws a child where the group puts it, and moves it with the group\'s track', async () => {
    const scene = [group('G', ['A']), rect('A', { x: 10, y: 10 })]
    const still = await draw(scene, state({}))
    expect(red(still, 120, 120)).toBe(true) // stage (110..130, 110..130)
    expect(red(still, 15, 15)).toBe(false) // not at its stored, relative place
    const moved = await draw(scene, state({ G: { x: 50 } }))
    expect(red(moved, 170, 120)).toBe(true)
    expect(red(moved, 120, 120)).toBe(false)
  })

  it('turns children about the group\'s centre and takes the group\'s opacity', async () => {
    const scene = [group('G', ['A'], { opacity: 0.5 }), rect('A', { x: 80, y: 10 })]
    // Child centre (190, 120); a half turn about the group centre (150, 120) puts it at (110, 120).
    const turned = await draw(scene, state({ G: { rotate: 180 } }))
    expect(alpha(turned, 110, 120)).toBeGreaterThan(100)
    expect(alpha(turned, 110, 120)).toBeLessThan(160)
    expect(alpha(turned, 190, 120)).toBe(0)
  })
})
