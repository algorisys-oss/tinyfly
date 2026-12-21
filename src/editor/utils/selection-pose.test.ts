import { describe, it, expect } from 'vitest'
import {
  poseAt,
  isIdentityPose,
  poseToStage,
  boxPointOnStage,
  stageDeltaToLocal,
  rotationHandleOnStage,
  oppositeFraction,
  keepAnchorOnResize,
  rescalePose,
  resizeBox,
  handleAxes,
  resizeCursor,
  type Pose,
} from './selection-pose'

const box = { x: 100, y: 50, width: 200, height: 100 }
const identity: Pose = { offsetX: 0, offsetY: 0, rotate: 0, scaleX: 1, scaleY: 1, pivotX: 50, pivotY: 50 }
const state = (entries: Record<string, number | string>) => new Map([['Box', new Map(Object.entries(entries))]])
const close = (p: { x: number; y: number }, x: number, y: number) => {
  expect(p.x).toBeCloseTo(x, 6)
  expect(p.y).toBeCloseTo(y, 6)
}

describe('poseAt', () => {
  it('is the base pose when nothing is animated', () => {
    expect(poseAt(undefined, 'Box')).toEqual(identity)
    expect(poseAt(state({ x: 5 }), 'Other', 30)).toEqual({ ...identity, rotate: 30 })
  })

  it('reads offsets, scale and pivot', () => {
    const pose = poseAt(state({ x: -40, y: 12.5, scaleX: 2, scaleY: 0.5, originX: 0, originY: 100 }), 'Box')
    expect(pose).toEqual({ offsetX: -40, offsetY: 12.5, rotate: 0, scaleX: 2, scaleY: 0.5, pivotX: 0, pivotY: 100 })
  })

  it('replaces the base rotation with an animated one', () => {
    expect(poseAt(state({ rotate: 90 }), 'Box', 30).rotate).toBe(90)
    expect(poseAt(state({ rotateZ: -15 }), 'Box', 30).rotate).toBe(-15)
    expect(poseAt(state({ x: 10 }), 'Box', 30).rotate).toBe(30)
  })

  it('lets motion path values stand in for x, y and rotate', () => {
    const pose = poseAt(state({ x: 5, y: 6, rotate: 7, motionPathX: 500, motionPathY: -300, motionPathRotate: 45 }), 'Box')
    expect([pose.offsetX, pose.offsetY, pose.rotate]).toEqual([500, -300, 45])
  })

  it('multiplies scale into scaleX and scaleY', () => {
    const pose = poseAt(state({ scale: 3, scaleX: 0.5 }), 'Box')
    expect([pose.scaleX, pose.scaleY]).toEqual([1.5, 3])
  })

  it('ignores values that are not finite numbers', () => {
    expect(poseAt(state({ x: 'left', scale: Number.NaN }), 'Box')).toEqual(identity)
  })
})

describe('isIdentityPose', () => {
  it('is true only when the base box is drawn as is', () => {
    expect(isIdentityPose(identity)).toBe(true)
    expect(isIdentityPose({ ...identity, rotate: 360 })).toBe(true)
    expect(isIdentityPose({ ...identity, rotate: -720, pivotX: 0 })).toBe(true)
    expect(isIdentityPose({ ...identity, offsetX: 0.5 })).toBe(false)
    expect(isIdentityPose({ ...identity, rotate: 90 })).toBe(false)
    expect(isIdentityPose({ ...identity, scaleY: -1 })).toBe(false)
  })
})

describe('poseToStage', () => {
  it('leaves points alone under the identity pose', () => {
    close(poseToStage(box, identity, { x: 100, y: 50 }), 100, 50)
  })

  it('moves by the offset', () => {
    close(boxPointOnStage(box, { ...identity, offsetX: -1000, offsetY: 0.25 }, { x: 1, y: 1 }), -700, 150.25)
  })

  it('turns clockwise about the centre', () => {
    // Top-left corner, 90° about the centre (200, 100): (−100, −50) → (50, −100).
    close(boxPointOnStage(box, { ...identity, rotate: 90 }, { x: 0, y: 0 }), 250, 0)
  })

  it('scales about the pivot', () => {
    const pose = { ...identity, scaleX: 3, scaleY: 0.01, pivotX: 0, pivotY: 0 }
    close(boxPointOnStage(box, pose, { x: 0, y: 0 }), 100, 50)
    close(boxPointOnStage(box, pose, { x: 1, y: 1 }), 700, 51)
  })

  it('mirrors with a negative scale', () => {
    close(boxPointOnStage(box, { ...identity, scaleX: -1 }, { x: 0, y: 0.5 }), 300, 100)
  })
})

describe('stageDeltaToLocal', () => {
  it('takes the turn and scale back out of a drag', () => {
    const pose = { ...identity, rotate: 90, scaleX: 2, scaleY: 4, offsetX: 99 }
    // A drag straight down on a box turned 90° is along its own +x.
    close(stageDeltaToLocal(pose, 0, 10), 5, 0)
    close(stageDeltaToLocal(pose, -8, 0), 0, 2)
  })

  it('round-trips with poseToStage', () => {
    const pose = { ...identity, rotate: -37, scaleX: 0.3, scaleY: -2.5, pivotX: 10, pivotY: 80, offsetX: 4 }
    const a = poseToStage(box, pose, { x: 150, y: 70 })
    const local = stageDeltaToLocal(pose, 33, -12)
    const b = poseToStage(box, pose, { x: 150 + local.x, y: 70 + local.y })
    close(b, a.x + 33, a.y - 12)
  })

  it('does not divide by a zero scale', () => {
    const d = stageDeltaToLocal({ ...identity, scaleX: 0 }, 1, 0)
    expect(Number.isFinite(d.x)).toBe(true)
  })
})

describe('rotationHandleOnStage', () => {
  it('sits above the top-centre, along the drawn up', () => {
    const r = rotationHandleOnStage(box, identity, 25)
    close(r.edge, 200, 50)
    close(r.handle, 200, 25)
    const turned = rotationHandleOnStage(box, { ...identity, rotate: 90 }, 25)
    close(turned.edge, 250, 100)
    close(turned.handle, 275, 100)
  })

  it('points outward when the box is flipped upside down', () => {
    const r = rotationHandleOnStage(box, { ...identity, scaleY: -1 }, 25)
    close(r.edge, 200, 150)
    close(r.handle, 200, 175)
  })
})

describe('resizing under a pose', () => {
  it('names the opposite handle as the anchor', () => {
    expect(oppositeFraction('nw')).toEqual({ x: 1, y: 1 })
    expect(oppositeFraction('e')).toEqual({ x: 0, y: 0.5 })
  })

  it('keeps the anchor where it is drawn when a turned box grows', () => {
    const pose = { ...identity, rotate: 30, offsetX: 7 }
    const anchor = oppositeFraction('e')
    const grown = { ...box, width: 260 }
    const kept = keepAnchorOnResize(box, grown, pose, anchor)
    expect(kept.width).toBe(260)
    const was = boxPointOnStage(box, pose, anchor)
    close(boxPointOnStage(kept, pose, anchor), was.x, was.y)
  })

  it('does not move an unposed box whose anchor stayed put', () => {
    expect(keepAnchorOnResize(box, { ...box, width: 260 }, identity, oppositeFraction('e'))).toEqual({ ...box, width: 260 })
  })

  it('rescales about the pivot without an anchor', () => {
    const next = rescalePose(box, identity, 2, 1)
    expect(next).toEqual({ ...identity, scaleX: 2 })
  })

  it('rescales keeping the anchor drawn in place', () => {
    const pose = { ...identity, rotate: -60, scaleX: 1.5, pivotX: 20 }
    const anchor = oppositeFraction('se')
    const next = rescalePose(box, pose, 0.25, -2, anchor)
    expect([next.scaleX, next.scaleY]).toEqual([0.25, -2])
    const was = boxPointOnStage(box, pose, anchor)
    close(boxPointOnStage(box, next, anchor), was.x, was.y)
  })
})

describe('resizeBox', () => {
  const start = { x: 0, y: 0, width: 100, height: 50 }

  it('moves the dragged edges and keeps the opposite ones', () => {
    expect(resizeBox(start, 'se', 20, 10, false)).toEqual({ x: 0, y: 0, width: 120, height: 60 })
    expect(resizeBox(start, 'nw', 20, 10, false)).toEqual({ x: 20, y: 10, width: 80, height: 40 })
    expect(resizeBox(start, 'e', 30, 999, false)).toEqual({ x: 0, y: 0, width: 130, height: 50 })
    expect(resizeBox(start, 'n', 999, -25, false)).toEqual({ x: 0, y: -25, width: 100, height: 75 })
  })

  it('never goes below the minimum size', () => {
    expect(resizeBox(start, 'se', -1000, -1000, false)).toEqual({ x: 0, y: 0, width: 10, height: 10 })
    expect(resizeBox(start, 'w', 1000, 0, false)).toEqual({ x: 90, y: 0, width: 10, height: 50 })
  })

  it('keeps the aspect on a corner with the smaller change', () => {
    const near = (b: ReturnType<typeof resizeBox>, x: number, y: number, width: number, height: number) => {
      close(b, x, y)
      close({ x: b.width, y: b.height }, width, height)
    }
    near(resizeBox(start, 'se', 100, 5, true), 0, 0, 110, 55)
    near(resizeBox(start, 'ne', 100, -5, true), 0, -5, 110, 55)
  })

  it('keeps the aspect on an edge about the middle of the other axis', () => {
    expect(resizeBox(start, 'e', 100, 0, true)).toEqual({ x: 0, y: -25, width: 200, height: 100 })
    expect(resizeBox(start, 's', 0, 50, true)).toEqual({ x: -50, y: 0, width: 200, height: 100 })
  })

  it('names the axes a handle drives', () => {
    expect(handleAxes('n')).toEqual({ x: false, y: true })
    expect(handleAxes('sw')).toEqual({ x: true, y: true })
  })
})

describe('resizeCursor', () => {
  it('matches the handle on an unturned box', () => {
    expect(resizeCursor('e', identity)).toBe('ew-resize')
    expect(resizeCursor('n', identity)).toBe('ns-resize')
    expect(resizeCursor('se', identity)).toBe('nwse-resize')
    expect(resizeCursor('ne', identity)).toBe('nesw-resize')
  })

  it('turns with the box', () => {
    expect(resizeCursor('e', { ...identity, rotate: 90 })).toBe('ns-resize')
    expect(resizeCursor('e', { ...identity, rotate: 45 })).toBe('nwse-resize')
    expect(resizeCursor('n', { ...identity, rotate: -450 })).toBe('ew-resize')
  })
})
