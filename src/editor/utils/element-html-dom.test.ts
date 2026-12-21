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

describe('parent links in exported HTML', () => {
  const box = (id: string, name: string, x: number, parentId?: string) =>
    ({
      id, name, type: 'rect', x, y: 0, width: 20, height: 20, rotation: 0, opacity: 1, visible: true, locked: false,
      fill: '#f00', stroke: '#000', strokeWidth: 0, borderRadius: 0, ...(parentId ? { parentId } : {}),
    }) as never

  it('writes boxes on both ends and the parent on the child', async () => {
    const { htmlParentLinks } = await import('./element-html')
    const scene = [box('a', 'Arm', 0), box('h', 'Hand', 100, 'a'), box('o', 'Other', 200)]
    const links = htmlParentLinks(scene)
    expect(generateElementHtml(scene[0], '', links)).toContain('data-tinyfly="Arm" data-tinyfly-box="0 0 20 20" style')
    expect(generateElementHtml(scene[1], '', links)).toContain('data-tinyfly-box="100 0 20 20" data-tinyfly-parent="Arm"')
    expect(generateElementHtml(scene[2], '', links)).not.toContain('data-tinyfly-box')
  })

  it('plays the child along with its parent in the player', async () => {
    const { TinyflyPlayer } = await import('../../player/player')
    const { htmlParentLinks } = await import('./element-html')
    const scene = [box('a', 'Arm', 0), box('h', 'Hand', 100, 'a')]
    const links = htmlParentLinks(scene)
    const container = document.createElement('div')
    container.innerHTML = scene.map((el) => generateElementHtml(el, '', links)).join('')
    document.body.appendChild(container)
    const player = new TinyflyPlayer(container)
    await player.load({
      id: 'p', name: 'p', config: { duration: 1000 },
      tracks: [{ id: 'y', target: 'Arm', property: 'y', keyframes: [{ time: 0, value: 0 }, { time: 1000, value: 40 }] }],
    } as never)
    player.seek(500)
    const hand = container.querySelector('[data-tinyfly="Hand"]') as HTMLElement
    expect(hand.style.transform).toContain('translateY(20px)')
    container.remove()
  })
})

describe('groups in exported HTML', () => {
  const box = (id: string, x: number, y: number) =>
    ({
      id, name: id, type: 'rect', x, y, width: 20, height: 20, rotation: 0, opacity: 1, visible: true, locked: false,
      fill: '#f00', stroke: '#000', strokeWidth: 0, borderRadius: 0,
    }) as never
  const group = { id: 'G', name: 'G', type: 'group', x: 100, y: 50, width: 80, height: 40, rotation: 30, opacity: 0.5, visible: true, locked: false, childIds: ['A', 'B'] } as never

  it('writes a group as a box holding its children, which are listed once', async () => {
    const { groupChildrenOf, topLevelElements } = await import('./element-html')
    const scene = [group, box('A', 0, 0), box('B', 40, 10), box('C', 5, 5)]
    const html = generateElementHtml(group, '', undefined, groupChildrenOf(scene))
    const host = document.createElement('div')
    host.innerHTML = html
    const g = host.querySelector('[data-tinyfly="G"]') as HTMLElement
    expect(g.style.left).toBe('100px')
    expect(g.style.opacity).toBe('0.5')
    expect(g.getAttribute('data-tinyfly-rotate')).toBe('30')
    expect([...g.querySelectorAll('[data-tinyfly]')].map((el) => el.getAttribute('data-tinyfly'))).toEqual(['A', 'B'])
    expect((g.querySelector('[data-tinyfly="B"]') as HTMLElement).style.left).toBe('40px')
    expect(topLevelElements(scene).map((el) => (el as { id: string }).id)).toEqual(['G', 'C'])
    // Without the lookup a group writes nothing (callers that do not handle groups).
    expect(generateElementHtml(group, '')).toBe('')
  })

  it('plays the group\'s track on the box that holds the children', async () => {
    const { TinyflyPlayer } = await import('../../player/player')
    const { groupChildrenOf } = await import('./element-html')
    const scene = [group, box('A', 0, 0), box('B', 40, 10)]
    const container = document.createElement('div')
    container.innerHTML = generateElementHtml(group, '', undefined, groupChildrenOf(scene))
    document.body.appendChild(container)
    const player = new TinyflyPlayer(container)
    await player.load({
      id: 'p', name: 'p', config: { duration: 1000 },
      tracks: [{ id: 'x', target: 'G', property: 'x', keyframes: [{ time: 0, value: 0 }, { time: 1000, value: 40 }] }],
    } as never)
    player.seek(500)
    const g = container.querySelector('[data-tinyfly="G"]') as HTMLElement
    expect(g.style.transform).toContain('translateX(20px)')
    expect(g.style.transform).toContain('rotate(30deg)')
    expect(g.contains(container.querySelector('[data-tinyfly="A"]'))).toBe(true)
    container.remove()
  })
})
