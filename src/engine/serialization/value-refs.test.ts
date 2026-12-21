import { describe, it, expect } from 'vitest'
import { isValueRef, listValueRefs, resolveValueRefs } from './value-refs'
import { deserializeTimeline, fromJSON, serializeTimeline } from './json'
import type { TimelineDefinition } from '../types'

const definition = (): TimelineDefinition =>
  ({
    formatVersion: 3,
    id: 'slide',
    config: { duration: 1000 },
    tracks: [
      {
        id: 'x',
        target: 'card',
        property: 'x',
        keyframes: [
          { time: 0, value: 0 },
          { time: 1000, value: { $ref: 'viewportWidth', default: 400 } },
        ],
      },
      { id: 'fill', target: 'card', property: 'fill', keyframes: [{ time: 0, value: { $ref: 'brand' } }, { time: 1000, value: '#000000' }] },
      { id: 'pos', target: 'dot', property: 'position', keyframes: [{ time: 0, value: [0, { $ref: 'top', default: 10 }] }, { time: 1000, value: [5, 5] }] },
      { id: 'drop', target: 'dot', property: 'y', kind: 'spring', spring: { from: 0, to: { $ref: 'floor', default: 200 } } },
    ],
  }) as unknown as TimelineDefinition

describe('value refs', () => {
  it('lists every token with its default and place', () => {
    expect(listValueRefs(definition())).toEqual([
      { name: 'viewportWidth', default: 400, path: 'tracks[0].keyframes[1].value' },
      { name: 'brand', path: 'tracks[1].keyframes[0].value' },
      { name: 'top', default: 10, path: 'tracks[2].keyframes[0].value[1]' },
      { name: 'floor', default: 200, path: 'tracks[3].spring.to' },
    ])
    expect(isValueRef({ $ref: 'a' })).toBe(true)
    expect(isValueRef([1, 2])).toBe(false)
    expect(isValueRef('a')).toBe(false)
  })

  it('fills tokens from an object or a function, and falls back to defaults', () => {
    const input = definition()
    const out = resolveValueRefs(input, { viewportWidth: 1280, brand: '#ff0000' })
    const tracks = out.tracks as unknown as Array<{ keyframes?: Array<{ value: unknown }>; spring?: { to: unknown } }>
    expect(tracks[0].keyframes![1].value).toBe(1280)
    expect(tracks[1].keyframes![0].value).toBe('#ff0000')
    expect(tracks[2].keyframes![0].value).toEqual([0, 10])
    expect(tracks[3].spring!.to).toBe(200)
    // The input is left as it was.
    expect(listValueRefs(input)).toHaveLength(4)

    const byFunction = resolveValueRefs(input, (name) => (name === 'brand' ? '#00ff00' : name === 'floor' ? 150 : undefined))
    const t = byFunction.tracks as unknown as Array<{ keyframes?: Array<{ value: unknown }>; spring?: { to: unknown } }>
    expect(t[0].keyframes![1].value).toBe(400)
    expect(t[3].spring!.to).toBe(150)
  })

  it('returns the same definition when there are no tokens', () => {
    const plain = { id: 'p', config: { duration: 10 }, tracks: [{ id: 'a', target: 't', property: 'x', keyframes: [{ time: 0, value: 1 }] }] } as TimelineDefinition
    expect(resolveValueRefs(plain)).toBe(plain)
  })

  it('names a token with no value and no default, and a value of the wrong kind', () => {
    expect(() => resolveValueRefs(definition())).toThrow(/no value for "brand" \(tracks\[1\]\.keyframes\[0\]\.value\)/)
    expect(() => resolveValueRefs(definition(), { brand: '#fff', top: 'high' })).toThrow(/"top" \(tracks\[2\]\.keyframes\[0\]\.value\[1\]\) needs a number/)
    expect(() => resolveValueRefs(definition(), { brand: { nested: true } as never })).toThrow(/"brand".*needs a number, a string or an array/)
    // An inherited name is not a supplied value.
    expect(() => resolveValueRefs(definition(), Object.create({ brand: '#fff' }))).toThrow(/no value for "brand"/)
  })

  it('builds a timeline from the filled values; serializing writes them', () => {
    const timeline = deserializeTimeline(definition(), { resolve: { viewportWidth: 800, brand: '#ff0000' } })
    expect(timeline.getStateAtTime(500).values.get('card')?.get('x')).toBe(400)
    const saved = serializeTimeline(timeline)
    expect(listValueRefs(saved)).toEqual([])
    const again = fromJSON(JSON.stringify(definition()), { resolve: { brand: '#ff0000' } })
    expect(again.getStateAtTime(1000).values.get('card')?.get('x')).toBe(400)
  })

  it('is deterministic for the same values', () => {
    const a = deserializeTimeline(definition(), { resolve: { brand: '#123456', viewportWidth: 640 } })
    const b = deserializeTimeline(definition(), { resolve: { brand: '#123456', viewportWidth: 640 } })
    for (const time of [0, 250, 600, 1000]) {
      expect([...a.getStateAtTime(time).values.get('card')!]).toEqual([...b.getStateAtTime(time).values.get('card')!])
    }
  })
})
