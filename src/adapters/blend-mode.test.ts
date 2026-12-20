import { describe, it, expect } from 'vitest'
import { BLEND_MODES, canvasCompositeFor, cssBlendFor, isBlendMode } from './blend-mode'

describe('blend modes', () => {
  it('knows the sixteen CSS blend modes', () => {
    expect(BLEND_MODES).toHaveLength(16)
    expect(isBlendMode('multiply')).toBe(true)
    expect(isBlendMode('lighter')).toBe(false)
    expect(isBlendMode(3)).toBe(false)
  })

  it('maps to canvas composite operations, leaving normal and unknown names alone', () => {
    expect(canvasCompositeFor('screen')).toBe('screen')
    expect(canvasCompositeFor('normal')).toBeUndefined()
    expect(canvasCompositeFor(undefined)).toBeUndefined()
    expect(canvasCompositeFor('nonsense')).toBeUndefined()
  })

  it('maps to CSS mix-blend-mode the same way', () => {
    expect(cssBlendFor('difference')).toBe('difference')
    expect(cssBlendFor('normal')).toBeUndefined()
  })
})
