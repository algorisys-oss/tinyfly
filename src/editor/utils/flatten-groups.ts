/**
 * Groups for renderers that draw a flat list (Canvas, SVG, video export).
 *
 * The scene stores a group's children relative to the group's corner, and the
 * DOM preview nests them inside the group's box, so the group's base rotation,
 * opacity and animation reach them. A flat renderer gets the same drawing from
 * this module: each child is placed on the stage where the group draws it at
 * rest, and is linked to its group (adapters/parenting.ts) so it follows the
 * group's animated move, turn, scale and opacity.
 *
 * The group itself stays in the list as an anchor: tracks target it by name,
 * and the resolver needs its box. Renderers draw nothing for it.
 */
import type { SceneElement, GroupElement, LineElement, ArrowElement } from '../stores/scene-store'
import type { ParentingRest } from '../../adapters/parenting'
import { transformBoxOf } from './svg-frame'

/** A child's link to the group that holds it. */
export interface GroupLink {
  /** The group's name (what its tracks target). */
  group: string
}

export interface FlatScene {
  /** Elements in drawing order, on the stage; groups come before their children. */
  elements: SceneElement[]
  /** Group links by child name. */
  groupLinks: Map<string, GroupLink>
}

function hasEnds(element: SceneElement): element is LineElement | ArrowElement {
  return element.type === 'line' || element.type === 'arrow'
}

/** The element moved by (dx, dy), line and arrow ends included. */
export function moveElement<T extends SceneElement>(element: T, dx: number, dy: number): T {
  if (dx === 0 && dy === 0) return element
  const moved = { ...element, x: element.x + dx, y: element.y + dy }
  if (hasEnds(element)) {
    const ends = moved as unknown as LineElement
    ends.x2 = element.x2 + dx
    ends.y2 = element.y2 + dy
  }
  return moved
}

/** The centre an element turns about, on the stage. */
function centreOf(element: SceneElement): { x: number; y: number } {
  if (hasEnds(element)) return { x: (element.x + element.x2) / 2, y: (element.y + element.y2) / 2 }
  return { x: element.x + element.width / 2, y: element.y + element.height / 2 }
}

/**
 * A child of a placed group, on the stage: shifted by the group's corner, then
 * turned with the group's base rotation about the group's centre.
 */
function placeChild(child: SceneElement, group: GroupElement): SceneElement {
  const shifted = moveElement(child, group.x, group.y)
  const turn = group.rotation || 0
  if (turn === 0) return shifted
  const pivot = { x: group.x + group.width / 2, y: group.y + group.height / 2 }
  const c = centreOf(shifted)
  const r = (turn * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  const nx = pivot.x + (c.x - pivot.x) * cos - (c.y - pivot.y) * sin
  const ny = pivot.y + (c.x - pivot.x) * sin + (c.y - pivot.y) * cos
  const moved = moveElement(shifted, nx - c.x, ny - c.y)
  return { ...moved, rotation: (shifted.rotation || 0) + turn }
}

/**
 * The scene as a flat list. Children of hidden groups are left out; groups may
 * nest. Elements that are not in a group are passed through unchanged.
 */
export function flattenGroups(elements: readonly SceneElement[]): FlatScene {
  const byId = new Map(elements.map((el) => [el.id, el]))
  const childIds = new Set<string>()
  for (const el of elements) if (el.type === 'group') for (const id of (el as GroupElement).childIds) childIds.add(id)

  const out: SceneElement[] = []
  const groupLinks = new Map<string, GroupLink>()
  const visiting = new Set<string>()

  const emitGroup = (group: GroupElement) => {
    if (visiting.has(group.id)) return
    visiting.add(group.id)
    out.push(group)
    // Children draw in scene order, as the DOM preview nests them.
    for (const child of elements.filter((el) => group.childIds.includes(el.id))) {
      if (!byId.has(child.id)) continue
      const placed = placeChild(child, group)
      groupLinks.set(placed.name, { group: group.name })
      if (placed.type === 'group') {
        if (placed.visible) emitGroup(placed as GroupElement)
      } else {
        out.push(placed)
      }
    }
    visiting.delete(group.id)
  }

  for (const el of elements) {
    if (childIds.has(el.id)) continue
    if (el.type === 'group') {
      if (el.visible) emitGroup(el as GroupElement)
    } else {
      out.push(el)
    }
  }
  return { elements: out, groupLinks }
}

/** Whether the scene has any group, so callers can skip the work. */
export function hasGroups(elements: readonly SceneElement[]): boolean {
  return elements.some((el) => el.type === 'group')
}

/**
 * The parenting rests for a flat scene: every element's box, base rotation
 * and opacity, its group (following its opacity too) or its parent link.
 * Empty when nothing is linked.
 */
export function flatParentingRests(flat: FlatScene, parents: ReadonlyMap<string, string>): Map<string, ParentingRest> {
  const rests = new Map<string, ParentingRest>()
  if (flat.groupLinks.size === 0 && parents.size === 0) return rests
  for (const el of flat.elements) {
    const link = flat.groupLinks.get(el.name)
    rests.set(el.name, {
      box: transformBoxOf(el),
      rotate: el.rotation || undefined,
      parent: link?.group ?? parents.get(el.name),
      opacity: el.opacity,
      followOpacity: link ? true : undefined,
    })
  }
  return rests
}
