/**
 * Parent links between scene elements: a child moves, turns and scales with
 * its parent (the adapters do the drawing; see adapters/parenting.ts).
 *
 * A link is stored as the child's `parentId`. It counts only when both ends
 * are top-level elements (not groups, not inside a group), the parent exists,
 * and following parents from the child never comes back to it. Anything else
 * is ignored here, so every renderer and export reads links the same way.
 *
 * Pure: element lists in, answers out.
 */
import type { SceneElement, GroupElement } from '../stores/scene-store'

/** Ids of elements inside a group. */
function groupedIds(elements: readonly SceneElement[]): Set<string> {
  const ids = new Set<string>()
  for (const el of elements) if (el.type === 'group') for (const id of (el as GroupElement).childIds) ids.add(id)
  return ids
}

/** Whether an element can be either end of a link: top-level and not a group. */
function linkable(element: SceneElement, grouped: Set<string>): boolean {
  return element.type !== 'group' && !grouped.has(element.id)
}

/** Each element's parent, by id, for the links that count. */
export function validParentIds(elements: readonly SceneElement[]): Map<string, string> {
  const byId = new Map(elements.map((el) => [el.id, el]))
  const grouped = groupedIds(elements)
  const raw = new Map<string, string>()
  for (const el of elements) {
    const parent = el.parentId !== undefined ? byId.get(el.parentId) : undefined
    if (parent && parent.id !== el.id && linkable(el, grouped) && linkable(parent, grouped)) raw.set(el.id, parent.id)
  }
  // Drop every link on a loop: walking up from such a child comes back to it.
  const links = new Map<string, string>()
  for (const [child, parent] of raw) {
    const seen = new Set([child])
    let current: string | undefined = parent
    while (current !== undefined && !seen.has(current)) {
      seen.add(current)
      current = raw.get(current)
    }
    if (current === undefined) links.set(child, parent)
  }
  return links
}

/** Each child's parent, by name: what the adapters and exports are given. */
export function parentNamesByName(elements: readonly SceneElement[]): Map<string, string> {
  const byId = new Map(elements.map((el) => [el.id, el]))
  const names = new Map<string, string>()
  for (const [child, parent] of validParentIds(elements)) names.set(byId.get(child)!.name, byId.get(parent)!.name)
  return names
}

/** Whether linking `childId` to `parentId` would count (and make no loop). */
export function canLinkParent(elements: readonly SceneElement[], childId: string, parentId: string): boolean {
  if (childId === parentId) return false
  const trial = elements.map((el) => (el.id === childId ? ({ ...el, parentId } as SceneElement) : el))
  return validParentIds(trial).get(childId) === parentId
}

/** The elements `childId` can be linked to, in scene order. */
export function parentCandidates(elements: readonly SceneElement[], childId: string): SceneElement[] {
  return elements.filter((el) => canLinkParent(elements, childId, el.id))
}

/** The elements whose parent is `parentId` (valid links only). */
export function childrenOf(elements: readonly SceneElement[], parentId: string): SceneElement[] {
  const links = validParentIds(elements)
  return elements.filter((el) => links.get(el.id) === parentId)
}
