/**
 * Stroke hit-testing for lines, arrows and paths on the editor's stage.
 *
 * A thin diagonal line has a large, mostly empty box. Picking by the box
 * selects the line from far away and hides what lies under it. Instead, these
 * elements take pointer events only on an invisible copy of their geometry
 * (a "hit shape") whose stroke is at least a few screen pixels wide, so a
 * click near the drawn stroke (or inside a filled path) picks them and a click
 * elsewhere in the box goes to what is underneath.
 *
 * Pure helpers; the preview panel draws the hit shapes.
 */

/** Element types picked by their drawn shape instead of their box. */
export const STROKE_HIT_TYPES: ReadonlySet<string> = new Set(['line', 'arrow', 'path'])

/** The narrowest hit stroke, in screen pixels, whatever the zoom. */
export const MIN_HIT_SCREEN_PX = 10

/**
 * The hit stroke width in stage units: the drawn width, or wider so it is at
 * least `minScreenPx` on screen at the preview's `scale` (stage px → screen px).
 * An arrow passes its head size too, so its heads can be picked.
 */
export function hitStrokeWidth(drawnWidth: number, scale: number, minScreenPx = MIN_HIT_SCREEN_PX): number {
  const drawn = Number.isFinite(drawnWidth) && drawnWidth > 0 ? drawnWidth : 0
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1
  return Math.max(drawn, minScreenPx / safeScale)
}

/**
 * SVG `pointer-events` for a hit shape: its stroke, plus its inside when the
 * path is filled (a gradient counts as filled). Hit shapes are drawn
 * transparent, so the values that ignore paint are used.
 */
export function hitPointerEvents(fill: unknown): 'stroke' | 'all' {
  if (fill === undefined || fill === null) return 'stroke'
  if (typeof fill === 'string') {
    const f = fill.trim().toLowerCase()
    if (f === '' || f === 'none' || f === 'transparent') return 'stroke'
  }
  return 'all'
}
