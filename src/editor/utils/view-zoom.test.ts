import { describe, it, expect } from 'vitest'
import { FIT_VIEW, MAX_VIEW_ZOOM, MIN_VIEW_ZOOM, clampZoom, zoomAt, zoomForWheel, zoomLabel } from './view-zoom'

/** Screen offset (from the scale origin) of a stage offset under a view. */
const toScreen = (v: { zoom: number; panX: number; panY: number }, sx: number, sy: number) => ({
  x: v.panX + sx * v.zoom,
  y: v.panY + sy * v.zoom,
})

describe('view-zoom', () => {
  it('clamps zoom into range and rejects non-finite values', () => {
    expect(clampZoom(100)).toBe(MAX_VIEW_ZOOM)
    expect(clampZoom(0)).toBe(MIN_VIEW_ZOOM)
    expect(clampZoom(Number.NaN)).toBe(1)
    expect(clampZoom(2)).toBe(2)
  })

  it('keeps the point under the cursor fixed while zooming', () => {
    const start = { zoom: 1.5, panX: 30, panY: -12 }
    const cursor = { x: 80, y: 40 }
    // The stage offset under the cursor before zooming.
    const sx = (cursor.x - start.panX) / start.zoom
    const sy = (cursor.y - start.panY) / start.zoom
    const next = zoomAt(start, 4, cursor.x, cursor.y)
    expect(next.zoom).toBe(4)
    const after = toScreen(next, sx, sy)
    expect(after.x).toBeCloseTo(cursor.x)
    expect(after.y).toBeCloseTo(cursor.y)
  })

  it('zooming at the centre from the fit view does not pan', () => {
    const next = zoomAt(FIT_VIEW, 2, 0, 0)
    expect(next).toEqual({ zoom: 2, panX: 0, panY: 0 })
  })

  it('wheel up zooms in, wheel down zooms out, deltas are capped', () => {
    expect(zoomForWheel(1, -100)).toBeCloseTo(1.2)
    expect(zoomForWheel(1, 100)).toBeCloseTo(1 / 1.2)
    expect(zoomForWheel(1, -10000)).toBeCloseTo(Math.pow(1.2, 3))
  })

  it('formats a percentage label', () => {
    expect(zoomLabel(1)).toBe('100%')
    expect(zoomLabel(1.2549)).toBe('125%')
  })
})
