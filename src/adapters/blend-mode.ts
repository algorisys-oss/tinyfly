/**
 * Blend modes: how an element's colours mix with what is drawn beneath it.
 *
 * The names are the CSS `mix-blend-mode` keywords. Canvas 2D uses the same
 * names for `globalCompositeOperation`, except `normal`, which is
 * `source-over` there. So one value drives the DOM, SVG and Canvas renderers
 * alike. Pure and DOM-free.
 */

export const BLEND_MODES = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const

export type BlendMode = (typeof BLEND_MODES)[number]

const BLEND_MODE_SET: ReadonlySet<string> = new Set(BLEND_MODES)

/** True for a supported blend mode name. */
export function isBlendMode(value: unknown): value is BlendMode {
  return typeof value === 'string' && BLEND_MODE_SET.has(value)
}

/**
 * The Canvas 2D `globalCompositeOperation` for a blend mode, or undefined for
 * `normal`, a missing value, or an unknown name (which all draw normally).
 */
export function canvasCompositeFor(mode: string | undefined): GlobalCompositeOperation | undefined {
  if (!isBlendMode(mode) || mode === 'normal') return undefined
  return mode
}

/** The CSS `mix-blend-mode` value, or undefined when it draws normally. */
export function cssBlendFor(mode: string | undefined): BlendMode | undefined {
  if (!isBlendMode(mode) || mode === 'normal') return undefined
  return mode
}
