import { describe, it, expect } from 'vitest'
import {
  affineToParts,
  applyAffine,
  invertAffine,
  isIdentityAffine,
  multiplyAffine,
  parentDelta,
  partsToAffine,
  resolveParenting,
  transformPartsOf,
  type Affine,
  type Box,
  type ParentingRest,
} from './parenting'
import type { AnimatableValue } from '../engine/types'

type Values = Map<string, Map<string, AnimatableValue>>
const frame = (entries: Record<string, Record<string, AnimatableValue>>): Values =>
  new Map(Object.entries(entries).map(([target, props]) => [target, new Map(Object.entries(props))]))
const rests = (entries: Record<string, ParentingRest>) => new Map(Object.entries(entries))

const arm: Box = { x: 100, y: 100, width: 100, height: 20 } // pivot (150, 110)
const hand: Box = { x: 200, y: 100, width: 20, height: 20 } // pivot (210, 110)

/** Where a resolved target draws a point of its base box. */
function drawn(values: ReadonlyMap<string, ReadonlyMap<string, AnimatableValue>>, target: string, box: Box, baseRotation: number, x: number, y: number) {
  return applyAffine(partsToAffine(box, transformPartsOf(values.get(target), baseRotation)), x, y)
}

function expectPoint(actual: { x: number; y: number }, x: number, y: number) {
  expect(actual.x).toBeCloseTo(x, 6)
  expect(actual.y).toBeCloseTo(y, 6)
}

describe('affine helpers', () => {
  it('inverts and multiplies', () => {
    const m: Affine = [2, 1, -1, 3, 5, 7]
    expect(isIdentityAffine(multiplyAffine(m, invertAffine(m)))).toBe(true)
  })

  it('round-trips transform parts through a matrix', () => {
    const parts = { offsetX: 12, offsetY: -5, rotate: 30, scaleX: 2, scaleY: 0.5, pivotX: 50, pivotY: 50 }
    const back = affineToParts(partsToAffine(arm, parts), arm, 50, 50, 30)
    for (const key of Object.keys(parts) as (keyof typeof parts)[]) expect(back[key]).toBeCloseTo(parts[key], 9)
  })

  it('keeps the rotation nearest the hint', () => {
    const m = partsToAffine(arm, { offsetX: 0, offsetY: 0, rotate: 370, scaleX: 1, scaleY: 1, pivotX: 50, pivotY: 50 })
    expect(affineToParts(m, arm, 50, 50, 365).rotate).toBeCloseTo(370, 9)
    expect(affineToParts(m, arm, 50, 50, 0).rotate).toBeCloseTo(10, 9)
  })
})

describe('resolveParenting', () => {
  it('passes the frame through when nothing is parented', () => {
    const values = frame({ Arm: { x: 10 } })
    expect(resolveParenting(values, rests({ Arm: { box: arm } }))).toBe(values)
  })

  it('draws a child where it is when nothing in its chain is animated', () => {
    const values = frame({ Other: { x: 5 } })
    expect(resolveParenting(values, rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm' } }))).toBe(values)
  })

  it('moves a child with its parent, adding the child\'s own move', () => {
    const r = rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm' } })
    const out = resolveParenting(frame({ Arm: { x: 30, y: 10 }, Hand: { y: 5, opacity: 0.5 } }), r)
    expect(out.get('Hand')?.get('x')).toBeCloseTo(30, 9)
    expect(out.get('Hand')?.get('y')).toBeCloseTo(15, 9)
    expect(out.get('Hand')?.get('opacity')).toBe(0.5) // not inherited, kept
    expect(out.get('Arm')?.get('x')).toBe(30) // the parent is untouched
  })

  it('swings a child about the parent\'s pivot when the parent turns', () => {
    const r = rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm' } })
    const out = resolveParenting(frame({ Arm: { rotate: 90 } }), r)
    // The hand's centre (210, 110) is 60 px right of the arm's pivot (150, 110): turned 90° it is 60 px below.
    expectPoint(drawn(out, 'Hand', hand, 0, 210, 110), 150, 170)
    expect(out.get('Hand')?.get('rotate')).toBeCloseTo(90, 9)
  })

  it('follows the parent\'s change from its base rotation, not the rotation itself', () => {
    const r = rests({ Arm: { box: arm, rotate: 30 }, Hand: { box: hand, parent: 'Arm' } })
    // Animated to its own base rotation: no change, so the hand stays put.
    const still = resolveParenting(frame({ Arm: { rotate: 30 } }), r)
    expectPoint(drawn(still, 'Hand', hand, 0, 210, 110), 210, 110)
    // Moved but not turned: the base rotation is no change either.
    const moved = resolveParenting(frame({ Arm: { x: 10 } }), r)
    expectPoint(drawn(moved, 'Hand', hand, 0, 210, 110), 220, 110)
  })

  it('scales a child about the parent\'s pivot', () => {
    const r = rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm' } })
    const out = resolveParenting(frame({ Arm: { scale: 2 } }), r)
    expectPoint(drawn(out, 'Hand', hand, 0, 210, 110), 270, 110)
    expect(out.get('Hand')?.get('scaleX')).toBeCloseTo(2, 9)
    expect(out.get('Hand')?.has('scale')).toBe(false)
  })

  it('composes chains: a finger on a hand on an arm', () => {
    const finger: Box = { x: 220, y: 105, width: 10, height: 10 } // centre (225, 110)
    const r = rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm' }, Finger: { box: finger, parent: 'Hand' } })
    const out = resolveParenting(frame({ Arm: { rotate: 90 }, Hand: { rotate: 90 } }), r)
    // Arm turns 90° about (150,110): the hand's pivot goes to (150,170), and the hand turns 180°.
    // The finger is 15 px right of the hand's pivot; turned 180° in all it is 15 px left of (150,170).
    expectPoint(drawn(out, 'Finger', finger, 0, 225, 110), 135, 170)
    expect(out.get('Finger')?.get('rotate')).toBeCloseTo(180, 9)
  })

  it('uses motion paths and keeps a child\'s own turn about its own pivot', () => {
    const r = rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm', rotate: 45 } })
    const out = resolveParenting(frame({ Arm: { motionPathX: 50, motionPathY: 0 }, Hand: { originX: 0, originY: 0 } }), r)
    const props = out.get('Hand')!
    expect(props.has('motionPathX')).toBe(false)
    expect(props.get('rotate')).toBeCloseTo(45, 9) // its base rotation, made explicit
    expectPoint(drawn(out, 'Hand', hand, 45, 200, 100), 250, 100) // its own pivot (top-left) moved with the arm
  })

  it('ignores loops and parents that are not registered', () => {
    const r = rests({ A: { box: arm, parent: 'B' }, B: { box: hand, parent: 'A' }, C: { box: hand, parent: 'Nobody' } })
    const out = resolveParenting(frame({ A: { x: 10 }, B: { x: 5 }, C: { x: 1 } }), r)
    expect(out.get('C')?.get('x')).toBe(1)
    expect(Number.isFinite(out.get('A')?.get('x') as number)).toBe(true)
    expect(Number.isFinite(out.get('B')?.get('x') as number)).toBe(true)
  })

  it('is deterministic and leaves its input alone', () => {
    const r = rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm' } })
    const values = frame({ Arm: { rotate: 33, x: 4 }, Hand: { x: 2 } })
    const a = resolveParenting(values, r)
    const b = resolveParenting(values, r)
    expect([...a.get('Hand')!]).toEqual([...b.get('Hand')!])
    expect(values.get('Hand')?.get('x')).toBe(2)
  })
})

describe('parentDelta', () => {
  it('is the identity without a parent, and the parent\'s change with one', () => {
    const r = rests({ Arm: { box: arm }, Hand: { box: hand, parent: 'Arm' } })
    const values = frame({ Arm: { x: 7 } })
    expect(isIdentityAffine(parentDelta(values, r, 'Arm'))).toBe(true)
    expectPoint(applyAffine(parentDelta(values, r, 'Hand'), 0, 0), 7, 0)
  })
})

describe('following a parent\'s opacity', () => {
  it('draws a follower at its own opacity times its parent\'s, animated or not', () => {
    const r = rests({ Group: { box: arm, opacity: 0.5 }, Child: { box: hand, parent: 'Group', opacity: 0.8, followOpacity: true } })
    expect(resolveParenting(frame({}), r).get('Child')?.get('opacity')).toBeCloseTo(0.4, 9)
    expect(resolveParenting(frame({ Group: { opacity: 0.25 } }), r).get('Child')?.get('opacity')).toBeCloseTo(0.2, 9)
    expect(resolveParenting(frame({ Group: { opacity: 0.25 }, Child: { opacity: 0.5 } }), r).get('Child')?.get('opacity')).toBeCloseTo(0.125, 9)
  })

  it('multiplies down a chain, and a plain link keeps its own opacity', () => {
    const r = rests({
      Outer: { box: arm, opacity: 0.5 },
      Inner: { box: arm, parent: 'Outer', followOpacity: true },
      Leaf: { box: hand, parent: 'Inner', opacity: 0.5, followOpacity: true },
      Linked: { box: hand, parent: 'Outer', opacity: 0.9 },
    })
    const out = resolveParenting(frame({ Outer: { x: 10 } }), r)
    expect(out.get('Leaf')?.get('opacity')).toBeCloseTo(0.25, 9)
    expect(out.get('Linked')?.has('opacity')).toBe(false)
    expect(out.get('Linked')?.get('x')).toBeCloseTo(10, 9)
  })

  it('follows the transform and the opacity together', () => {
    const r = rests({ Group: { box: arm }, Child: { box: hand, parent: 'Group', followOpacity: true } })
    const out = resolveParenting(frame({ Group: { x: 30, opacity: 0.5 } }), r)
    expect(out.get('Child')?.get('opacity')).toBeCloseTo(0.5, 9)
    expect(out.get('Child')?.get('x')).toBeCloseTo(30, 9)
  })
})
