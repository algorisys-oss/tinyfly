// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import { generateElementHtml } from './element-html'

describe('text element HTML and animated fill', () => {
  it('marks text elements so an animated fill colours the text, not the background', async () => {
    const { DOMAdapter } = await import('../../adapters/dom')
    const html = generateElementHtml({
      id: 't', name: 'Title', type: 'text', x: 0, y: 0, width: 100, height: 30, rotation: 0, opacity: 1,
      visible: true, locked: false, text: 'Hi', fontSize: 16, fontFamily: 'sans-serif', fontWeight: 400, fill: '#ffffff', textAlign: 'center',
    } as never)
    expect(html).toContain('data-element-type="text"')

    const host = document.createElement('div')
    host.innerHTML = html
    const el = host.firstElementChild as HTMLElement
    const adapter = new DOMAdapter()
    adapter.registerTarget('Title', el)
    adapter.applyState({ values: new Map([['Title', new Map([['fill', '#3ecf7a']])]]), currentTime: 0, playbackState: 'playing', direction: 'forward', loopIteration: 0 })
    expect(el.style.color).toMatch(/3ecf7a|62, 207, 122/)
    expect(el.style.backgroundColor).not.toMatch(/3ecf7a|62, 207, 122/)
  })
})

describe('a base rotation in exported HTML', () => {
  const rect = (rotation: number) =>
    ({
      id: 'r', name: 'Card', type: 'rect', x: 0, y: 0, width: 60, height: 60, rotation, opacity: 1,
      visible: true, locked: false, fill: '#f00', stroke: '#000', strokeWidth: 0, borderRadius: 0,
    }) as never

  it('is written as data next to the inline rotate, and only when turned', () => {
    expect(generateElementHtml(rect(30))).toContain('data-tinyfly="Card" data-tinyfly-rotate="30"')
    expect(generateElementHtml(rect(30))).toContain('transform: rotate(30deg)')
    expect(generateElementHtml(rect(0))).not.toContain('data-tinyfly-rotate')
  })

  it('survives an animated x in the player', async () => {
    const { TinyflyPlayer } = await import('../../player/player')
    const container = document.createElement('div')
    container.innerHTML = generateElementHtml(rect(30))
    document.body.appendChild(container)
    const player = new TinyflyPlayer(container)
    await player.load({
      id: 'a', name: 'a', config: { duration: 1000 },
      tracks: [{ id: 'x', target: 'Card', property: 'x', keyframes: [{ time: 0, value: 0 }, { time: 1000, value: 60 }] }],
    } as never)
    player.seek(500)
    const card = container.querySelector('[data-tinyfly="Card"]') as HTMLElement
    expect(card.style.transform).toContain('rotate(30deg)')
    expect(card.style.transform).toContain('translateX(30px)')
    container.remove()
  })
})
