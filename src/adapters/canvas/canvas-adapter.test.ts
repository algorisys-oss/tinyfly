import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CanvasAdapter, isGradient } from './canvas-adapter'
import type { CanvasTarget, LinearGradient, RadialGradient } from './canvas-adapter'
import type { AnimationState, AnimatableValue } from '../../engine/types'

// Mock Path2D for Node.js environment
class MockPath2D {
  d?: string
  constructor(d?: string) {
    this.d = d
  }
}
;(globalThis as unknown as { Path2D: typeof MockPath2D }).Path2D = MockPath2D

describe('CanvasAdapter', () => {
  let adapter: CanvasAdapter
  let mockCtx: CanvasRenderingContext2D
  let mockGradient: CanvasGradient

  beforeEach(() => {
    adapter = new CanvasAdapter()
    mockGradient = {
      addColorStop: vi.fn(),
    } as unknown as CanvasGradient
    mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      arc: vi.fn(),
      arcTo: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      closePath: vi.fn(),
      clearRect: vi.fn(),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      measureText: vi.fn(() => ({ width: 80 })),
      drawImage: vi.fn(),
      createLinearGradient: vi.fn(() => mockGradient),
      createRadialGradient: vi.fn(() => mockGradient),
    } as unknown as CanvasRenderingContext2D
  })

  describe('registerTarget', () => {
    it('should register a canvas target', () => {
      const target: CanvasTarget = {
        type: 'rect',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
      }

      adapter.registerTarget('box', target)
      expect(adapter.getTarget('box')).toEqual(target)
    })

    it('should allow unregistering a target', () => {
      adapter.registerTarget('box', { type: 'rect', x: 0, y: 0, width: 50, height: 50 })
      adapter.unregisterTarget('box')
      expect(adapter.getTarget('box')).toBeUndefined()
    })
  })

  describe('applyState', () => {
    it('should update target properties from state', () => {
      const target: CanvasTarget = {
        type: 'rect',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
      }

      adapter.registerTarget('box', target)

      const state = createMockState({
        box: { x: 50, y: 25, opacity: 0.5 },
      })

      adapter.applyState(state)

      // x/y are stored as animation offsets (like CSS transforms), not on target directly
      const offset = adapter.getAnimationOffset('box')!
      expect(offset.x).toBe(50)
      expect(offset.y).toBe(25)
      // Other properties are stored on target
      expect(adapter.getTarget('box')!.opacity).toBe(0.5)
    })

    it('should handle multiple targets', () => {
      adapter.registerTarget('box1', { type: 'rect', x: 0, y: 0, width: 50, height: 50 })
      adapter.registerTarget('box2', { type: 'circle', x: 100, y: 100, radius: 25 })

      const state = createMockState({
        box1: { x: 10 },
        box2: { x: 200 },
      })

      adapter.applyState(state)

      // x/y values are stored as animation offsets (applied via ctx.translate during render)
      expect(adapter.getAnimationOffset('box1')!.x).toBe(10)
      expect(adapter.getAnimationOffset('box2')!.x).toBe(200)
    })

    it('should preserve unmodified properties', () => {
      const target: CanvasTarget = {
        type: 'rect',
        x: 50,
        y: 50,
        width: 100,
        height: 100,
        fillStyle: '#ff0000',
      }

      adapter.registerTarget('box', target)

      const state = createMockState({
        box: { x: 10 },
      })

      adapter.applyState(state)

      const updated = adapter.getTarget('box')! as CanvasTarget & { width: number }
      // Original position is preserved; x offset is stored separately
      expect(updated.x).toBe(50)
      expect(updated.width).toBe(100)
      expect(updated.fillStyle).toBe('#ff0000')
      // Animation offset is stored separately
      expect(adapter.getAnimationOffset('box')!.x).toBe(10)
    })
  })

  describe('render', () => {
    it('should render a rect target', () => {
      adapter.registerTarget('box', {
        type: 'rect',
        x: 10,
        y: 20,
        width: 100,
        height: 50,
        fillStyle: '#ff0000',
      })

      adapter.render(mockCtx)

      expect(mockCtx.save).toHaveBeenCalled()
      expect(mockCtx.fillStyle).toBe('#ff0000')
      expect(mockCtx.beginPath).toHaveBeenCalled()
      expect(mockCtx.rect).toHaveBeenCalledWith(10, 20, 100, 50)
      expect(mockCtx.fill).toHaveBeenCalled()
      expect(mockCtx.restore).toHaveBeenCalled()
    })

    it('should clip a rect target by its clip-inset (reveal mask)', () => {
      adapter.registerTarget('box', { type: 'rect', x: 10, y: 20, width: 100, height: 50 })
      // Reveal wipe: half the element clipped from the right.
      adapter.applyState({
        values: new Map([['box', new Map([['clipRight', 50]])]]),
        currentTime: 0,
        playbackState: 'playing',
        direction: 'forward',
        loopIteration: 0,
      })

      adapter.render(mockCtx)

      // Visible region: x 10..(10+100-50) = 10..60, full height.
      expect(mockCtx.rect).toHaveBeenCalledWith(10, 20, 50, 50)
      expect(mockCtx.clip).toHaveBeenCalled()
    })

    it('should not clip when no clip-inset is set', () => {
      adapter.registerTarget('box', { type: 'rect', x: 0, y: 0, width: 50, height: 50 })
      adapter.render(mockCtx)
      expect(mockCtx.clip).not.toHaveBeenCalled()
    })

    it('should set ctx.filter from filter properties', () => {
      adapter.registerTarget('box', { type: 'rect', x: 0, y: 0, width: 50, height: 50 })
      adapter.applyState({
        values: new Map([['box', new Map<string, AnimatableValue>([['blur', 5]])]]),
        currentTime: 0,
        playbackState: 'playing',
        direction: 'forward',
        loopIteration: 0,
      })
      adapter.render(mockCtx)
      expect(mockCtx.filter).toBe('blur(5px)')
    })

    it('should fill text with a shine gradient when shine is set', () => {
      adapter.registerTarget('label', {
        type: 'text',
        x: 0,
        y: 0,
        text: 'HI',
        fillStyle: '#123456',
      })
      adapter.applyState({
        values: new Map([['label', new Map<string, AnimatableValue>([['shine', 0.5]])]]),
        currentTime: 0,
        playbackState: 'playing',
        direction: 'forward',
        loopIteration: 0,
      })
      adapter.render(mockCtx)
      // A gradient fill (clipped to glyphs by fillText) is built from the base colour.
      expect(mockCtx.createLinearGradient).toHaveBeenCalled()
      expect(mockGradient.addColorStop).toHaveBeenCalledWith(0, '#123456')
      expect(mockCtx.fillText).toHaveBeenCalledWith('HI', 0, 0)
    })

    it('should render a circle target', () => {
      adapter.registerTarget('circle', {
        type: 'circle',
        x: 50,
        y: 50,
        radius: 25,
        fillStyle: '#00ff00',
      })

      adapter.render(mockCtx)

      expect(mockCtx.beginPath).toHaveBeenCalled()
      expect(mockCtx.arc).toHaveBeenCalledWith(50, 50, 25, 0, Math.PI * 2)
      expect(mockCtx.fill).toHaveBeenCalled()
    })

    it('should apply opacity', () => {
      adapter.registerTarget('box', {
        type: 'rect',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        opacity: 0.5,
      })

      adapter.render(mockCtx)

      expect(mockCtx.globalAlpha).toBe(0.5)
    })

    it('should apply a blend mode as the composite operation, and leave normal alone', () => {
      const ops: string[] = []
      ;(mockCtx as unknown as { fill: () => void }).fill = vi.fn(() => {
        ops.push((mockCtx as unknown as { globalCompositeOperation?: string }).globalCompositeOperation ?? 'unset')
      })
      adapter.registerTarget('a', { type: 'rect', x: 0, y: 0, width: 10, height: 10, fillStyle: '#f00', blendMode: 'multiply' })
      adapter.render(mockCtx)
      expect(ops).toEqual(['multiply'])

      ops.length = 0
      const plain = new CanvasAdapter()
      ;(mockCtx as unknown as { globalCompositeOperation?: string }).globalCompositeOperation = undefined
      plain.registerTarget('b', { type: 'rect', x: 0, y: 0, width: 10, height: 10, fillStyle: '#f00', blendMode: 'normal' })
      plain.render(mockCtx)
      expect(ops).toEqual(['unset'])
    })

    it('should apply transforms', () => {
      adapter.registerTarget('box', {
        type: 'rect',
        x: 50,
        y: 50,
        width: 100,
        height: 100,
        rotate: 45,
        scale: 1.5,
      })

      adapter.render(mockCtx)

      expect(mockCtx.translate).toHaveBeenCalled()
      expect(mockCtx.rotate).toHaveBeenCalled()
      expect(mockCtx.scale).toHaveBeenCalled()
    })

    it('should render stroke when strokeStyle is set', () => {
      adapter.registerTarget('box', {
        type: 'rect',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        strokeStyle: '#000000',
        lineWidth: 2,
      })

      adapter.render(mockCtx)

      expect(mockCtx.strokeStyle).toBe('#000000')
      expect(mockCtx.lineWidth).toBe(2)
      expect(mockCtx.stroke).toHaveBeenCalled()
    })

    it('should render targets in registration order', () => {
      const renderOrder: string[] = []

      adapter.registerTarget('first', {
        type: 'rect',
        x: 0,
        y: 0,
        width: 50,
        height: 50,
        fillStyle: '#ff0000',
      })

      adapter.registerTarget('second', {
        type: 'rect',
        x: 50,
        y: 50,
        width: 50,
        height: 50,
        fillStyle: '#00ff00',
      })

      // Track fill order via fillStyle changes
      mockCtx.fill = vi.fn(() => {
        renderOrder.push(mockCtx.fillStyle as string)
      })

      adapter.render(mockCtx)

      expect(renderOrder).toEqual(['#ff0000', '#00ff00'])
    })
  })

  describe('clearTargets', () => {
    it('should remove all targets', () => {
      adapter.registerTarget('box1', { type: 'rect', x: 0, y: 0, width: 50, height: 50 })
      adapter.registerTarget('box2', { type: 'rect', x: 0, y: 0, width: 50, height: 50 })

      adapter.clearTargets()

      expect(adapter.getTarget('box1')).toBeUndefined()
      expect(adapter.getTarget('box2')).toBeUndefined()
    })
  })

  describe('text rendering', () => {
    it('should render text with fillText', () => {
      adapter.registerTarget('label', {
        type: 'text',
        x: 100,
        y: 50,
        text: 'Hello World',
        fontSize: 24,
        fontFamily: 'Arial',
        fontWeight: 700,
        textAlign: 'center',
        fillStyle: '#ffffff',
      })

      adapter.render(mockCtx)

      expect(mockCtx.font).toBe('700 24px Arial')
      expect(mockCtx.textAlign).toBe('center')
      expect(mockCtx.fillText).toHaveBeenCalledWith('Hello World', 100, 50)
    })

    it('should render text with strokeText when strokeStyle is set', () => {
      adapter.registerTarget('label', {
        type: 'text',
        x: 100,
        y: 50,
        text: 'Outlined',
        strokeStyle: '#000000',
      })

      adapter.render(mockCtx)

      expect(mockCtx.strokeText).toHaveBeenCalledWith('Outlined', 100, 50)
    })
  })

  describe('line rendering', () => {
    it('should render a line', () => {
      adapter.registerTarget('line', {
        type: 'line',
        x: 0,
        y: 0,
        x2: 100,
        y2: 100,
        strokeStyle: '#ff0000',
        lineWidth: 2,
        lineCap: 'round',
      })

      adapter.render(mockCtx)

      expect(mockCtx.lineCap).toBe('round')
      expect(mockCtx.moveTo).toHaveBeenCalledWith(0, 0)
      expect(mockCtx.lineTo).toHaveBeenCalledWith(100, 100)
      expect(mockCtx.stroke).toHaveBeenCalled()
    })
  })

  describe('path rendering', () => {
    it('should render an SVG path', () => {
      adapter.registerTarget('curve', {
        type: 'path',
        x: 10,
        y: 20,
        d: 'M 0 0 Q 50 50 100 0',
        strokeStyle: '#00ff00',
        lineWidth: 3,
        lineCap: 'round',
        lineJoin: 'round',
      })

      adapter.render(mockCtx)

      expect(mockCtx.lineCap).toBe('round')
      expect(mockCtx.lineJoin).toBe('round')
      expect(mockCtx.translate).toHaveBeenCalledWith(10, 20)
      expect(mockCtx.stroke).toHaveBeenCalled()
    })
  })

  describe('image rendering', () => {
    it('should render an image when image is provided', () => {
      const mockImage = {} as HTMLImageElement

      adapter.registerTarget('img', {
        type: 'image',
        x: 50,
        y: 50,
        width: 200,
        height: 150,
        image: mockImage,
      })

      adapter.render(mockCtx)

      expect(mockCtx.drawImage).toHaveBeenCalledWith(mockImage, 50, 50, 200, 150)
    })

    it('should not render image when image is null', () => {
      adapter.registerTarget('img', {
        type: 'image',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        image: null,
      })

      adapter.render(mockCtx)

      expect(mockCtx.drawImage).not.toHaveBeenCalled()
    })
  })

  describe('gradient support', () => {
    it('should create linear gradient for fillStyle', () => {
      const gradient: LinearGradient = {
        type: 'linear',
        angle: 90,
        stops: [
          { offset: 0, color: '#ff0000' },
          { offset: 1, color: '#0000ff' },
        ],
      }

      adapter.registerTarget('gradientBox', {
        type: 'rect',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        fillStyle: gradient,
      })

      adapter.render(mockCtx)

      expect(mockCtx.createLinearGradient).toHaveBeenCalled()
      expect(mockGradient.addColorStop).toHaveBeenCalledWith(0, '#ff0000')
      expect(mockGradient.addColorStop).toHaveBeenCalledWith(1, '#0000ff')
      expect(mockCtx.fill).toHaveBeenCalled()
    })

    it('should create radial gradient for fillStyle', () => {
      const gradient: RadialGradient = {
        type: 'radial',
        centerX: 0.5,
        centerY: 0.5,
        radius: 0.5,
        stops: [
          { offset: 0, color: '#ffffff' },
          { offset: 1, color: '#000000' },
        ],
      }

      adapter.registerTarget('radialBox', {
        type: 'circle',
        x: 50,
        y: 50,
        radius: 40,
        fillStyle: gradient,
      })

      adapter.render(mockCtx)

      expect(mockCtx.createRadialGradient).toHaveBeenCalled()
      expect(mockGradient.addColorStop).toHaveBeenCalledWith(0, '#ffffff')
      expect(mockGradient.addColorStop).toHaveBeenCalledWith(1, '#000000')
    })
  })

  describe('border radius', () => {
    it('should render rect with rounded corners', () => {
      adapter.registerTarget('roundedBox', {
        type: 'rect',
        x: 10,
        y: 10,
        width: 100,
        height: 80,
        borderRadius: 10,
        fillStyle: '#4a9eff',
      })

      adapter.render(mockCtx)

      // Should use arcTo for rounded corners
      expect(mockCtx.arcTo).toHaveBeenCalled()
      expect(mockCtx.fill).toHaveBeenCalled()
    })
  })
})

describe('isGradient', () => {
  it('should return true for linear gradient', () => {
    const gradient: LinearGradient = {
      type: 'linear',
      angle: 45,
      stops: [{ offset: 0, color: '#000' }],
    }
    expect(isGradient(gradient)).toBe(true)
  })

  it('should return true for radial gradient', () => {
    const gradient: RadialGradient = {
      type: 'radial',
      centerX: 0.5,
      centerY: 0.5,
      radius: 0.5,
      stops: [{ offset: 0, color: '#000' }],
    }
    expect(isGradient(gradient)).toBe(true)
  })

  it('should return false for string color', () => {
    expect(isGradient('#ff0000')).toBe(false)
  })

  it('should return false for undefined', () => {
    expect(isGradient(undefined)).toBe(false)
  })
})

// Helper to create mock AnimationState
function createMockState(
  values: Record<string, Record<string, AnimatableValue>>
): AnimationState {
  const valuesMap = new Map<string, Map<string, AnimatableValue>>()

  for (const [target, props] of Object.entries(values)) {
    const propsMap = new Map<string, AnimatableValue>()
    for (const [prop, value] of Object.entries(props)) {
      propsMap.set(prop, value)
    }
    valuesMap.set(target, propsMap)
  }

  return {
    values: valuesMap,
    currentTime: 0,
    playbackState: 'playing',
    direction: 'forward',
    loopIteration: 0,
  }
}

describe('CanvasAdapter image object-fit + rounded clip', () => {
  function makeCtx() {
    const calls: { drawImage: any[]; roundRect: any[]; rect: any[]; clip: number } = {
      drawImage: [], roundRect: [], rect: [], clip: 0,
    }
    const ctx = {
      save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(),
      beginPath: vi.fn(),
      globalAlpha: 1,
      rect: vi.fn((...a: any[]) => calls.rect.push(a)),
      roundRect: vi.fn((...a: any[]) => calls.roundRect.push(a)),
      clip: vi.fn(() => { calls.clip++ }),
      drawImage: vi.fn((...a: any[]) => calls.drawImage.push(a)),
    } as unknown as CanvasRenderingContext2D
    return { ctx, calls }
  }
  // A fake image with intrinsic 200x100.
  const image = { naturalWidth: 200, naturalHeight: 100 } as unknown as CanvasImageSource

  it('cover scales to fill the box and centre-crops', () => {
    const adapter = new CanvasAdapter()
    adapter.registerTarget('img', { type: 'image', x: 0, y: 0, width: 100, height: 100, image, objectFit: 'cover' } as CanvasTarget)
    const { ctx, calls } = makeCtx()
    adapter.render(ctx)
    // scale = max(100/200,100/100)=1 -> 200x100 drawn, centred: dx=-50, dy=0
    expect(calls.drawImage[0].slice(1)).toEqual([-50, 0, 200, 100])
    expect(calls.clip).toBe(1)
  })

  it('contain scales to fit inside the box (letterbox)', () => {
    const adapter = new CanvasAdapter()
    adapter.registerTarget('img', { type: 'image', x: 0, y: 0, width: 100, height: 100, image, objectFit: 'contain' } as CanvasTarget)
    const { ctx, calls } = makeCtx()
    adapter.render(ctx)
    // scale = min(0.5,1)=0.5 -> 100x50 drawn, centred: dx=0, dy=25
    expect(calls.drawImage[0].slice(1)).toEqual([0, 25, 100, 50])
  })

  it('uses roundRect for a rounded clip', () => {
    const adapter = new CanvasAdapter()
    adapter.registerTarget('img', { type: 'image', x: 0, y: 0, width: 100, height: 100, image, borderRadius: 12 } as CanvasTarget)
    const { ctx, calls } = makeCtx()
    adapter.render(ctx)
    expect(calls.roundRect[0]).toEqual([0, 0, 100, 100, 12])
  })
})

/**
 * Transform origin (Phase 26G). Canvas previously always pivoted at the
 * element's own centre with no way to change it; originX/originY shift the
 * pivot within the element's bounding box, as percentages.
 */
describe('CanvasAdapter transform origin', () => {
  let adapter: CanvasAdapter
  let ctx: CanvasRenderingContext2D
  let translations: Array<[number, number]>

  beforeEach(() => {
    adapter = new CanvasAdapter()
    translations = []
    ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn((x: number, y: number) => { translations.push([x, y]) }),
      rotate: vi.fn(),
      scale: vi.fn(),
      transform: vi.fn(),
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      beginPath: vi.fn(),
      rect: vi.fn(),
      arc: vi.fn(),
      arcTo: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      clearRect: vi.fn(),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      measureText: vi.fn(() => ({ width: 0 })),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      setLineDash: vi.fn(),
      drawImage: vi.fn(),
      filter: 'none',
      canvas: { width: 800, height: 600 },
    } as unknown as CanvasRenderingContext2D
  })

  const rect = (extra: Partial<CanvasTarget> = {}): CanvasTarget =>
    ({ type: 'rect', x: 100, y: 100, width: 200, height: 100, rotate: 45, ...extra }) as CanvasTarget

  it('pivots at the centre by default', () => {
    adapter.registerTarget('box', rect())
    adapter.render(ctx)
    expect(translations[0]).toEqual([200, 150])
  })

  it('pivots at the top-left corner at origin 0/0', () => {
    adapter.registerTarget('box', rect({ originX: 0, originY: 0 }))
    adapter.render(ctx)
    expect(translations[0]).toEqual([100, 100])
  })

  it('pivots at the bottom-right corner at origin 100/100', () => {
    adapter.registerTarget('box', rect({ originX: 100, originY: 100 }))
    adapter.render(ctx)
    expect(translations[0]).toEqual([300, 200])
  })

  it('shifts one axis independently', () => {
    adapter.registerTarget('box', rect({ originX: 0 }))
    adapter.render(ctx)
    expect(translations[0]).toEqual([100, 150])
  })

  it('undoes the pivot translation afterwards', () => {
    adapter.registerTarget('box', rect({ originX: 0, originY: 0 }))
    adapter.render(ctx)
    const [px, py] = translations[0]
    const [ux, uy] = translations[translations.length - 1]
    expect([ux, uy]).toEqual([-px, -py])
  })

  it('uses the diameter as the bounding box for a circle', () => {
    adapter.registerTarget('dot', {
      type: 'circle', x: 50, y: 50, radius: 20, rotate: 30,
      originX: 100, originY: 50,
    } as CanvasTarget)
    adapter.render(ctx)
    expect(translations[0]).toEqual([70, 50])
  })
})

describe('CanvasAdapter custom target', () => {
  const makeCtx = () =>
    ({
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      globalAlpha: 1,
    }) as unknown as CanvasRenderingContext2D

  const state = (time: number, values: Record<string, Record<string, AnimatableValue>>): AnimationState => ({
    values: new Map(Object.entries(values).map(([id, props]) => [id, new Map(Object.entries(props))])),
    currentTime: time,
    playbackState: 'paused',
    direction: 'forward',
    loopIteration: 0,
  })

  it('calls draw in local coordinates with the applied time', () => {
    const adapter = new CanvasAdapter()
    const ctx = makeCtx()
    const draw = vi.fn()
    adapter.registerTarget('figure', { type: 'custom', x: 100, y: 200, width: 50, height: 80, draw })
    adapter.applyState(state(1500, {}))
    adapter.render(ctx)

    expect(ctx.translate).toHaveBeenCalledWith(100, 200)
    expect(draw).toHaveBeenCalledTimes(1)
    expect(draw.mock.calls[0][0]).toBe(ctx)
    expect(draw.mock.calls[0][2]).toBe(1500)
  })

  it('routes tracks for declared props into props, and base properties as usual', () => {
    const adapter = new CanvasAdapter()
    const seen: Array<Record<string, AnimatableValue> | undefined> = []
    const props = { wave: 0, mood: 'calm' }
    adapter.registerTarget('figure', {
      type: 'custom',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      props,
      draw: (_ctx, target) => seen.push({ ...target.props }),
    })
    adapter.applyState(state(0, { figure: { wave: 0.5, mood: 'happy', opacity: 0.25, x: 40 } }))
    adapter.render(makeCtx())

    expect(seen[0]).toEqual({ wave: 0.5, mood: 'happy' })
    expect(adapter.getTarget('figure')?.opacity).toBe(0.25)
    expect(adapter.getAnimationOffset('figure')).toEqual({ x: 40, y: 0 })
    // The caller's props object is left untouched
    expect(props).toEqual({ wave: 0, mood: 'calm' })
  })

  it('pivots transforms on the declared width and height', () => {
    const adapter = new CanvasAdapter()
    const ctx = makeCtx()
    adapter.registerTarget('figure', { type: 'custom', x: 10, y: 20, width: 100, height: 40, rotate: 90, draw: () => {} })
    adapter.render(ctx)
    expect(ctx.translate).toHaveBeenNthCalledWith(1, 60, 40)
  })
})

describe('CanvasAdapter parenting', () => {
  it('moves and turns a child with its parent, measured from the parent\'s rest', () => {
    const adapter = new CanvasAdapter()
    adapter.registerTarget('Arm', { type: 'rect', x: 100, y: 100, width: 100, height: 20, rotate: 0 })
    adapter.registerTarget('Hand', { type: 'rect', x: 200, y: 100, width: 20, height: 20, parent: 'Arm' })
    adapter.applyState(createMockState({ Arm: { rotate: 90 } }))
    const offset = adapter.getAnimationOffset('Hand')!
    expect(offset.x).toBeCloseTo(-60, 6)
    expect(offset.y).toBeCloseTo(60, 6)
    expect(adapter.getTarget('Hand')!.rotate).toBeCloseTo(90, 6)
    // The parent's own rotate changed on its target; the next frame still measures from its rest.
    adapter.applyState(createMockState({ Arm: { rotate: 0 } }))
    expect(adapter.getAnimationOffset('Hand')!.x).toBeCloseTo(0, 6)
  })
})
