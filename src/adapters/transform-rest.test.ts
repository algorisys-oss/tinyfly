import { describe, it, expect } from 'vitest'
import { REST_ROTATE_ATTRIBUTE, framesRotation, transformRestFromElement } from './transform-rest'

const withAttribute = (value: string | null) => ({ getAttribute: (name: string) => (name === REST_ROTATE_ATTRIBUTE ? value : null) })

describe('transformRestFromElement', () => {
  it('reads the rest rotation, in degrees', () => {
    expect(transformRestFromElement(withAttribute('30'))).toEqual({ rotate: 30 })
    expect(transformRestFromElement(withAttribute('-12.5'))).toEqual({ rotate: -12.5 })
    expect(transformRestFromElement(withAttribute('720'))).toEqual({ rotate: 720 })
  })

  it('has no rest for a missing, empty, zero or unreadable value', () => {
    for (const value of [null, '', '  ', '0', 'abc', 'NaN', 'Infinity']) {
      expect(transformRestFromElement(withAttribute(value))).toBeUndefined()
    }
  })
})

describe('framesRotation', () => {
  it('is true when the frame animates any rotation', () => {
    for (const property of ['rotate', 'rotateZ', 'motionPathRotate']) {
      expect(framesRotation((p) => p === property)).toBe(true)
    }
    expect(framesRotation((p) => p === 'x' || p === 'rotateX')).toBe(false)
  })
})
