import { describe, it, expect } from 'vitest'
import { validParentIds, parentNamesByName, canLinkParent, parentCandidates, childrenOf } from './parent-links'
import type { SceneElement } from '../stores/scene-store'

const el = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, name: id.toUpperCase(), type: 'rect', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, visible: true, locked: false, ...over }) as unknown as SceneElement

describe('parent links', () => {
  it('keeps links between top-level elements, by id and by name', () => {
    const scene = [el('a'), el('b', { parentId: 'a' }), el('c', { parentId: 'b' })]
    expect([...validParentIds(scene)]).toEqual([['b', 'a'], ['c', 'b']])
    expect([...parentNamesByName(scene)]).toEqual([['B', 'A'], ['C', 'B']])
    expect(childrenOf(scene, 'a').map((e) => e.id)).toEqual(['b'])
  })

  it('ignores missing parents, self links, loops, groups and group children', () => {
    const scene = [
      el('a', { parentId: 'b' }),
      el('b', { parentId: 'a' }),
      el('self', { parentId: 'self' }),
      el('lost', { parentId: 'nobody' }),
      el('g', { type: 'group', childIds: ['inside'] }),
      el('inside', { parentId: 'top' }),
      el('top', { parentId: 'g' }),
      el('ok', { parentId: 'top' }),
    ]
    expect([...validParentIds(scene)]).toEqual([['ok', 'top']])
  })

  it('offers only parents that would make no loop', () => {
    const scene = [el('a'), el('b', { parentId: 'a' }), el('c', { parentId: 'b' }), el('g', { type: 'group', childIds: [] })]
    expect(canLinkParent(scene, 'a', 'c')).toBe(false) // c is under a
    expect(canLinkParent(scene, 'a', 'a')).toBe(false)
    expect(canLinkParent(scene, 'c', 'a')).toBe(true)
    expect(parentCandidates(scene, 'a').map((e) => e.id)).toEqual([])
    expect(parentCandidates(scene, 'c').map((e) => e.id)).toEqual(['a', 'b'])
  })
})
