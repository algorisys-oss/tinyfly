/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect } from 'vitest'
import { TinyflyPlayer } from './player'
import { TinyflySequencer } from './sequencer'
import { validateEmbed } from '../embed/tools'
import type { TimelineDefinition } from '../engine'

const slide = {
  formatVersion: 3,
  id: 'slide',
  config: { duration: 1000 },
  tracks: [
    { id: 'x', target: 'card', property: 'x', keyframes: [{ time: 0, value: 0 }, { time: 1000, value: { $ref: 'distance', default: 100 } }] },
  ],
} as unknown as TimelineDefinition

function host() {
  const container = document.createElement('div')
  container.innerHTML = '<div data-tinyfly="card"></div>'
  document.body.appendChild(container)
  return container
}
const transformOf = (container: HTMLElement) => (container.querySelector('[data-tinyfly="card"]') as HTMLElement).style.transform

describe('load-time values in the player', () => {
  it('fills tokens from the values option, and plays defaults without it', async () => {
    const withValues = host()
    const player = new TinyflyPlayer(withValues, { values: { distance: 300 } })
    await player.load(slide)
    player.seek(1000)
    expect(transformOf(withValues)).toContain('translateX(300px)')

    const plain = host()
    const fallback = new TinyflyPlayer(plain)
    await fallback.load(slide)
    fallback.seek(1000)
    expect(transformOf(plain)).toContain('translateX(100px)')
  })

  it('fills tokens in a sequence\'s scenes', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const sequencer = new TinyflySequencer(container, { values: (name) => (name === 'distance' ? 40 : undefined) })
    await sequencer.load({
      id: 'seq',
      name: 'seq',
      canvas: { width: 300, height: 200, background: '#000' },
      scenes: [{ id: 's', name: 's', elements: [{ type: 'rect', name: 'card', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, html: '<div data-tinyfly="card"></div>' }], timeline: slide, transition: { type: 'none', duration: 0 } }],
    } as never)
    // The scene's timeline, as the sequencer built it (it has no seek of its own).
    const timeline = (sequencer as unknown as { timelineA: { getStateAtTime(t: number): { values: Map<string, Map<string, unknown>> } } }).timelineA
    expect(timeline.getStateAtTime(1000).values.get('card')?.get('x')).toBe(40)
    sequencer.destroy()
  })
})

describe('tokens in validateEmbed', () => {
  it('warns about a token with no default and a file that does not say version 3, and still checks timing', () => {
    const definition = {
      id: 'v',
      config: { duration: 500 },
      tracks: [{ id: 'f', target: 'card', property: 'fill', keyframes: [{ time: 0, value: { $ref: 'brand' } }, { time: 900, value: '#000' }] }],
    } as unknown as TimelineDefinition
    const messages = validateEmbed(definition).map((p) => `${p.level}: ${p.message}`)
    expect(messages).toContainEqual(expect.stringMatching(/^warning: "brand" \(tracks\[0\]\.keyframes\[0\]\.value\) has no default/))
    expect(messages).toContainEqual(expect.stringMatching(/^warning: .*set "formatVersion": 3/))
    expect(messages).toContainEqual(expect.stringMatching(/^error: track "f" has a keyframe at 900ms/))
    expect(validateEmbed(slide).filter((p) => p.level === 'error')).toEqual([])
  })
})
