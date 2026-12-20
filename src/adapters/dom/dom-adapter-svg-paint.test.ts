// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import { DOMAdapter } from './dom-adapter'
import type { AnimationState, AnimatableValue } from '../../engine/types'

function state(values: Record<string, Record<string, AnimatableValue>>): AnimationState {
  const map = new Map<string, Map<string, AnimatableValue>>()
  for (const [target, props] of Object.entries(values)) map.set(target, new Map(Object.entries(props)))
  return { time: 0, progress: 0, values: map } as unknown as AnimationState
}

/** The markup the editor's embeds and the Examples page write for a path. */
function pathWrapper(): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = '<svg data-tinyfly="Shape"><path d="M0 0 L10 10 Z" fill="#ef4565" stroke="#000000" stroke-width="2" /></svg>'
  return host.firstElementChild as unknown as HTMLElement
}

describe('DOMAdapter: paint on an <svg> wrapper', () => {
  it('reaches a child shape that sets its own fill and stroke', () => {
    const adapter = new DOMAdapter()
    const svg = pathWrapper()
    adapter.registerTarget('Shape', svg)

    adapter.applyState(state({ Shape: { fill: '#f9c74f', stroke: '#112233', strokeWidth: 5 } }))

    const path = svg.querySelector('path') as unknown as SVGElement
    expect(path.style.fill).toBe('#f9c74f')
    expect(path.style.stroke).toBe('#112233')
    expect(path.style.strokeWidth).toBe('5')
  })

  it('leaves children that do not set the property to inherit it', () => {
    const adapter = new DOMAdapter()
    const host = document.createElement('div')
    host.innerHTML = '<svg data-tinyfly="L"><line x1="0" y1="0" x2="5" y2="5" stroke="#000" /></svg>'
    const svg = host.firstElementChild as unknown as HTMLElement
    adapter.registerTarget('L', svg)

    adapter.applyState(state({ L: { fill: '#ff0000' } }))

    expect((svg.querySelector('line') as unknown as SVGElement).style.fill).toBe('')
    expect(svg.style.fill).toBe('#ff0000')
  })
})

describe('DOMAdapter: paint on an editor wrapper drawn by an <svg>', () => {
  it('recolours the path inside instead of painting the box', () => {
    const adapter = new DOMAdapter()
    const host = document.createElement('div')
    host.innerHTML = '<div data-element-type="path" data-tinyfly="Shape"><svg><path d="M0 0 L10 10 Z" fill="#ef4565" /></svg></div>'
    const wrapper = host.firstElementChild as HTMLElement
    adapter.registerTarget('Shape', wrapper)

    adapter.applyState(state({ Shape: { fill: '#f9c74f' } }))

    expect(wrapper.style.backgroundColor).toBe('')
    expect((wrapper.querySelector('path') as unknown as SVGElement).style.fill).toBe('#f9c74f')
  })

  it('still paints the box of a rectangle', () => {
    const adapter = new DOMAdapter()
    const box = document.createElement('div')
    box.dataset.elementType = 'rect'
    adapter.registerTarget('Box', box)

    adapter.applyState(state({ Box: { fill: '#f9c74f' } }))

    expect(box.style.backgroundColor).not.toBe('')
  })
})
