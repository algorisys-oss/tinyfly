/**
 * Editor view zoom and pan for the preview stage.
 *
 * Editor-only: the view never touches the animation JSON. The stage is drawn
 * at `fitScale * zoom` and shifted by `pan` (screen pixels), with the scale's
 * origin at the centre of the stage's layout box.
 *
 * Pure functions, so the zoom-at-cursor math is testable without a DOM.
 */

export interface ViewState {
  /** User zoom on top of the fit-to-window scale. 1 = fit. */
  zoom: number
  /** Screen-pixel offset of the stage from its centred position. */
  panX: number
  panY: number
}

export const MIN_VIEW_ZOOM = 0.1
export const MAX_VIEW_ZOOM = 16

/** The view that fits the whole stage in the preview area. */
export const FIT_VIEW: ViewState = { zoom: 1, panX: 0, panY: 0 }

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1
  return Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, zoom))
}

/**
 * Zoom to `nextZoom`, keeping the stage point under the screen point
 * (`offsetX`, `offsetY`) fixed. The offsets are measured from the centre of
 * the stage's layout box (the scale origin), in screen pixels.
 */
export function zoomAt(view: ViewState, nextZoom: number, offsetX: number, offsetY: number): ViewState {
  const zoom = clampZoom(nextZoom)
  const k = zoom / view.zoom
  return {
    zoom,
    panX: offsetX * (1 - k) + view.panX * k,
    panY: offsetY * (1 - k) + view.panY * k,
  }
}

/** One wheel notch (or button press) zooms by this factor. */
export const ZOOM_STEP = 1.2

/** Next zoom level for a wheel delta (negative deltaY = zoom in). */
export function zoomForWheel(zoom: number, deltaY: number): number {
  // Trackpads send many small deltas; scale the step with the delta so
  // a pinch feels smooth and a mouse notch (about 100) is one step.
  const steps = Math.max(-3, Math.min(3, -deltaY / 100))
  return clampZoom(zoom * Math.pow(ZOOM_STEP, steps))
}

/** "125%" style label for the zoom shown to the user. */
export function zoomLabel(zoom: number): string {
  return `${Math.round(zoom * 100)}%`
}
