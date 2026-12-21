import { describe, it, expect } from 'vitest'
import { exportToLottie, exportToLottieJSON, lottieBlendMode, LOTTIE_BLEND_MODES } from './lottie'
import { Timeline } from '../core/timeline'
import { createTrack } from '../core/track'

describe('Lottie Export', () => {
  describe('exportToLottie', () => {
    it('should export basic timeline structure', () => {
      const timeline = new Timeline({
        id: 'test',
        name: 'Test Animation',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'opacity',
            keyframes: [
              { time: 0, value: 0 },
              { time: 1000, value: 1 },
            ],
          }),
        ],
      })

      const result = exportToLottie(timeline)

      expect(result.v).toBe('5.7.4')
      expect(result.nm).toBe('Test Animation')
      expect(result.fr).toBe(60) // Default frame rate
      expect(result.ip).toBe(0)
      expect(result.op).toBeGreaterThan(0)
      expect(result.ddd).toBe(0) // 2D
      expect(result.layers.length).toBe(1)
    })

    it('should use custom options', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'opacity',
            keyframes: [{ time: 0, value: 1 }],
          }),
        ],
      })

      const result = exportToLottie(timeline, {
        name: 'Custom Name',
        frameRate: 30,
        width: 800,
        height: 600,
      })

      expect(result.nm).toBe('Custom Name')
      expect(result.fr).toBe(30)
      expect(result.w).toBe(800)
      expect(result.h).toBe(600)
    })

    it('should create animated opacity', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'opacity',
            keyframes: [
              { time: 0, value: 0 },
              { time: 1000, value: 1 },
            ],
          }),
        ],
      })

      const result = exportToLottie(timeline)
      const layer = result.layers[0]

      expect(layer.ks.o).toBeDefined()
      expect(layer.ks.o!.a).toBe(1) // Animated
    })

    it('should create animated position from x and y tracks', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track-x',
            target: 'box',
            property: 'x',
            keyframes: [
              { time: 0, value: 0 },
              { time: 1000, value: 100 },
            ],
          }),
          createTrack({
            id: 'track-y',
            target: 'box',
            property: 'y',
            keyframes: [
              { time: 0, value: 0 },
              { time: 1000, value: 50 },
            ],
          }),
        ],
      })

      const result = exportToLottie(timeline)
      const layer = result.layers[0]

      expect(layer.ks.p).toBeDefined()
      expect(layer.ks.p!.a).toBe(1) // Animated
    })

    it('should create animated rotation', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'rotate',
            keyframes: [
              { time: 0, value: 0 },
              { time: 1000, value: 360 },
            ],
          }),
        ],
      })

      const result = exportToLottie(timeline)
      const layer = result.layers[0]

      expect(layer.ks.r).toBeDefined()
      expect(layer.ks.r!.a).toBe(1) // Animated
    })

    it('should create animated scale', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'scale',
            keyframes: [
              { time: 0, value: 0 },
              { time: 1000, value: 1 },
            ],
          }),
        ],
      })

      const result = exportToLottie(timeline)
      const layer = result.layers[0]

      expect(layer.ks.s).toBeDefined()
      expect(layer.ks.s!.a).toBe(1) // Animated
    })

    it('should handle multiple targets as separate layers', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box1',
            property: 'opacity',
            keyframes: [{ time: 0, value: 1 }],
          }),
          createTrack({
            id: 'track2',
            target: 'box2',
            property: 'opacity',
            keyframes: [{ time: 0, value: 0.5 }],
          }),
        ],
      })

      const result = exportToLottie(timeline)

      expect(result.layers.length).toBe(2)
      expect(result.layers[0].nm).toBe('box1')
      expect(result.layers[1].nm).toBe('box2')
    })

    it('should set static values for non-animated properties', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'opacity',
            keyframes: [{ time: 0, value: 0.5 }],
          }),
        ],
      })

      const result = exportToLottie(timeline)
      const layer = result.layers[0]

      // Single keyframe = not animated
      expect(layer.ks.o!.a).toBe(0)
    })

    it('should convert frame rate to frame numbers', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'opacity',
            keyframes: [{ time: 0, value: 1 }],
          }),
        ],
      })

      const result = exportToLottie(timeline, { frameRate: 30 })

      // 1000ms at 30fps = 30 frames
      expect(result.op).toBe(30)
    })
  })

  describe('exportToLottieJSON', () => {
    it('should return valid JSON string', () => {
      const timeline = new Timeline({
        id: 'test',
        config: { duration: 1000 },
        tracks: [
          createTrack({
            id: 'track1',
            target: 'box',
            property: 'opacity',
            keyframes: [{ time: 0, value: 1 }],
          }),
        ],
      })

      const json = exportToLottieJSON(timeline)

      expect(() => JSON.parse(json)).not.toThrow()
      const parsed = JSON.parse(json)
      expect(parsed.v).toBe('5.7.4')
    })
  })
})

describe('Lottie blend modes', () => {
  const twoBoxes = () =>
    new Timeline({
      id: 'blend',
      name: 'Blend',
      config: { duration: 500 },
      tracks: ['Light', 'Shade'].map((target) =>
        createTrack({ id: target, target, property: 'opacity', keyframes: [{ time: 0, value: 0 }, { time: 500, value: 1 }] })
      ),
    })

  it('writes each layer\'s blend mode as its bm code', () => {
    const result = exportToLottie(twoBoxes(), { blendModes: { Light: 'screen', Shade: 'multiply' } })
    expect(result.layers.map((l) => [l.nm, l.bm])).toEqual([['Light', 2], ['Shade', 1]])
  })

  it('is normal (0) when no mode is given, and for unknown names', () => {
    expect(exportToLottie(twoBoxes()).layers.map((l) => l.bm)).toEqual([0, 0])
    expect(exportToLottie(twoBoxes(), { blendModes: { Light: 'add', Shade: 'toString' } }).layers.map((l) => l.bm)).toEqual([0, 0])
  })

  it('numbers the sixteen CSS modes in Lottie order', () => {
    expect(Object.keys(LOTTIE_BLEND_MODES)).toHaveLength(16)
    expect(Object.values(LOTTIE_BLEND_MODES)).toEqual([...Array(16).keys()])
    expect(lottieBlendMode('color-dodge')).toBe(6)
    expect(lottieBlendMode('luminosity')).toBe(15)
    expect(lottieBlendMode(undefined)).toBe(0)
  })
})

describe('Lottie parents', () => {
  const boxes = (...names: string[]) =>
    new Timeline({
      id: 'parents',
      name: 'Parents',
      config: { duration: 500 },
      tracks: names.map((target) =>
        createTrack({ id: target, target, property: 'x', keyframes: [{ time: 0, value: 0 }, { time: 500, value: 10 }] })
      ),
    })
  const parentsOf = (result: ReturnType<typeof exportToLottie>) =>
    Object.fromEntries(result.layers.map((l) => [l.nm, l.parent === undefined ? null : result.layers.find((p) => p.ind === l.parent)!.nm]))

  it('links each child layer to its parent layer', () => {
    const result = exportToLottie(boxes('Arm', 'Hand', 'Finger'), { parents: { Hand: 'Arm', Finger: 'Hand' } })
    expect(parentsOf(result)).toEqual({ Arm: null, Hand: 'Arm', Finger: 'Hand' })
  })

  it('leaves out links to targets with no layer, and loops', () => {
    expect(parentsOf(exportToLottie(boxes('Hand'), { parents: { Hand: 'Arm' } }))).toEqual({ Hand: null })
    expect(parentsOf(exportToLottie(boxes('A', 'B'), { parents: { A: 'B', B: 'A' } }))).toEqual({ A: null, B: null })
    expect(exportToLottie(boxes('A')).layers[0]).not.toHaveProperty('parent')
  })
})
