import { describe, it, expect } from 'vitest'
import { generateElementHtml } from './element-html'
import type { AudioElement, VideoElement } from '../stores/scene-store'

const base = {
  id: 'x',
  name: 'Clip',
  x: 10,
  y: 20,
  width: 180,
  height: 120,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
}

function audio(overrides: Partial<AudioElement> = {}): AudioElement {
  return { ...base, type: 'audio', src: 'a.mp3', volume: 0.8, muted: false, loop: false, startTime: 500, ...overrides }
}

function video(overrides: Partial<VideoElement> = {}): VideoElement {
  return { ...base, type: 'video', src: 'v.mp4', objectFit: 'cover', borderRadius: 0, volume: 1, muted: true, loop: true, startTime: 0, ...overrides }
}

describe('generateElementHtml — media', () => {
  it('emits a hidden, syncable <audio> tag', () => {
    const html = generateElementHtml(audio())
    expect(html).toContain('<audio')
    expect(html).toContain('data-tinyfly-media')
    expect(html).toContain('data-tinyfly-start="500"')
    expect(html).toContain('src="a.mp3"')
    expect(html).toContain('data-volume="0.8"')
    expect(html).toContain('display: none')
  })

  it('emits a positioned, syncable <video> with fit and loop/mute', () => {
    const html = generateElementHtml(video())
    expect(html).toContain('<video')
    expect(html).toContain('data-tinyfly="Clip"') // also a timeline target
    expect(html).toContain('data-tinyfly-media')
    expect(html).toContain('object-fit: cover')
    expect(html).toContain('muted')
    expect(html).toContain('loop')
    expect(html).toContain('src="v.mp4"')
  })

  it('omits audio with no source', () => {
    expect(generateElementHtml(audio({ src: '' }))).toBe('')
  })

  it('renders a placeholder div for a sourceless video', () => {
    const html = generateElementHtml(video({ src: '' }))
    expect(html).toContain('<div')
    expect(html).not.toContain('<video')
  })
})

describe('generateElementHtml — blend mode', () => {
  const rect = { ...base, type: 'rect', fill: '#f00', stroke: '#000', strokeWidth: 0, borderRadius: 0 } as const
  const path = { ...base, type: 'path', d: 'M 0 0 L 10 10', fill: '#f00', stroke: '#000', strokeWidth: 1, lineCap: 'round', lineJoin: 'round', closed: false } as const

  it('writes mix-blend-mode on boxes and on SVG-drawn shapes', () => {
    expect(generateElementHtml({ ...rect, blendMode: 'screen' })).toContain('mix-blend-mode: screen')
    expect(generateElementHtml({ ...path, blendMode: 'multiply' })).toContain('mix-blend-mode: multiply')
  })

  it('writes nothing for normal or no blend mode', () => {
    expect(generateElementHtml({ ...rect, blendMode: 'normal' })).not.toContain('mix-blend-mode')
    expect(generateElementHtml(path)).not.toContain('mix-blend-mode')
  })
})
