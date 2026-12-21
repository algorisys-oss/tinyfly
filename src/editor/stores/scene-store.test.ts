import { describe, it, expect } from 'vitest'
import { createSceneStore } from './scene-store'
import type { RectElement, CircleElement, TextElement, AudioElement, VideoElement, PathElement } from './scene-store'

describe('SceneStore', () => {
  describe('addElement', () => {
    it('adds a rect element with default properties', () => {
      const store = createSceneStore()

      const element = store.addElement('rect')

      expect(element.type).toBe('rect')
      expect(element.id).toBeDefined()
      expect(element.name).toBe('Rectangle 1')
      expect((element as RectElement).fill).toBe('#4a9eff')
      expect(element.width).toBe(60)
      expect(element.height).toBe(60)
    })

    it('adds a circle element with default properties', () => {
      const store = createSceneStore()

      const element = store.addElement('circle')

      expect(element.type).toBe('circle')
      expect(element.name).toBe('Circle 1')
      expect((element as CircleElement).fill).toBe('#2ecc71')
    })

    it('adds a text element with default properties', () => {
      const store = createSceneStore()

      const element = store.addElement('text')

      expect(element.type).toBe('text')
      expect(element.name).toBe('Text 1')
      expect((element as TextElement).text).toBe('Text')
      expect((element as TextElement).fontSize).toBe(16)
    })

    it('accepts property overrides', () => {
      const store = createSceneStore()

      const element = store.addElement('rect', { x: 100, y: 50, fill: '#ff0000' })

      expect(element.x).toBe(100)
      expect(element.y).toBe(50)
      expect((element as RectElement).fill).toBe('#ff0000')
    })

    it('auto-increments element names', () => {
      const store = createSceneStore()

      store.addElement('rect')
      store.addElement('rect')
      const third = store.addElement('rect')

      expect(third.name).toBe('Rectangle 3')
    })

    it('selects newly added element', () => {
      const store = createSceneStore()

      const element = store.addElement('rect')

      expect(store.state.selectedElementId).toBe(element.id)
    })
  })

  describe('addPolyStar / updateShape', () => {
    it('creates a closed polygon path with a shape spec', () => {
      const store = createSceneStore()
      const el = store.addPolyStar({ kind: 'polygon', points: 6 }) as PathElement
      expect(el.type).toBe('path')
      expect(el.closed).toBe(true)
      expect(el.shape).toEqual({ kind: 'polygon', points: 6 })
      // d is generated (M + 5 L + Z for 6 vertices).
      expect((el.d.match(/L/g) || []).length).toBe(5)
    })

    it('creates a star with the right vertex count', () => {
      const store = createSceneStore()
      const el = store.addPolyStar({ kind: 'star', points: 5, innerRatio: 0.5 }) as PathElement
      expect(el.shape?.kind).toBe('star')
      // 10 vertices → M + 9 L + Z.
      expect((el.d.match(/L/g) || []).length).toBe(9)
    })

    it('updateShape changes the point count and regenerates d', () => {
      const store = createSceneStore()
      const el = store.addPolyStar({ kind: 'polygon', points: 3 }) as PathElement
      store.updateShape(el.id, { points: 8 })
      const updated = store.state.elements.find((e) => e.id === el.id) as PathElement
      expect(updated.shape?.points).toBe(8)
      expect((updated.d.match(/L/g) || []).length).toBe(7)
    })

    it('regenerates d when the box is resized', () => {
      const store = createSceneStore()
      const el = store.addPolyStar({ kind: 'polygon', points: 4 }, { width: 100, height: 100 }) as PathElement
      const before = el.d
      store.updateElement(el.id, { width: 200, height: 200 })
      const after = (store.state.elements.find((e) => e.id === el.id) as PathElement).d
      expect(after).not.toBe(before)
      // A 4-gon in a 200 box reaches x=200.
      expect(after).toContain('200')
    })

    it('updateShape is a no-op on a plain (non-shape) path', () => {
      const store = createSceneStore()
      const el = store.addElement('path') as PathElement
      const before = el.d
      store.updateShape(el.id, { points: 9 })
      expect((store.state.elements.find((e) => e.id === el.id) as PathElement).d).toBe(before)
    })
  })

  describe('addDeviceFrame', () => {
    it('stamps a body, video screen, and notch, all multi-selected', () => {
      const store = createSceneStore()

      const [body, screen, notch] = store.addDeviceFrame({
        centerX: 180,
        centerY: 320,
        canvasWidth: 360,
        canvasHeight: 640,
      })

      expect(body.type).toBe('rect')
      expect(body.name).toBe('Phone Body')
      expect(screen.type).toBe('video')
      expect(screen.name).toBe('Phone Screen')
      expect((screen as VideoElement).objectFit).toBe('cover')
      expect(notch.type).toBe('rect')
      expect(notch.name).toBe('Notch')

      // Screen has rounded corners.
      expect((screen as VideoElement).borderRadius).toBeGreaterThan(0)

      // All three added to the scene and multi-selected.
      expect(store.elements()).toHaveLength(3)
      expect(store.selectedElementIds()).toEqual([body.id, screen.id, notch.id])

      // Screen sits inside the body (bezel inset on every side).
      expect(screen.x).toBeGreaterThan(body.x)
      expect(screen.y).toBeGreaterThan(body.y)
      expect(screen.x + screen.width).toBeLessThan(body.x + body.width)
      expect(screen.y + screen.height).toBeLessThan(body.y + body.height)
    })

    it('supports landscape and tablet variants', () => {
      const store = createSceneStore()

      const [landBody, , landCam] = store.addDeviceFrame({
        variant: 'landscape',
        centerX: 320,
        centerY: 180,
        canvasWidth: 640,
        canvasHeight: 360,
      })
      // Landscape body is wider than tall, camera is a dot (circle).
      expect(landBody.width).toBeGreaterThan(landBody.height)
      expect(landCam.type).toBe('circle')
      expect(landCam.name).toBe('Camera')

      store.clearElements()

      const [tabletBody] = store.addDeviceFrame({
        variant: 'tablet',
        centerX: 180,
        centerY: 320,
        canvasWidth: 360,
        canvasHeight: 640,
      })
      expect(tabletBody.name).toBe('Tablet Body')
      // Tablet is less elongated than a phone (wider aspect).
      expect(tabletBody.width / tabletBody.height).toBeGreaterThan(0.49)
    })

    it('shrinks the body to fit a narrow canvas', () => {
      const store = createSceneStore()

      // A tall but narrow canvas forces the width-clamp branch.
      const [body] = store.addDeviceFrame({
        centerX: 50,
        centerY: 300,
        canvasWidth: 100,
        canvasHeight: 600,
      })

      expect(body.width).toBeLessThanOrEqual(Math.ceil(100 * 0.92))
    })
  })

  describe('removeElement', () => {
    it('removes an element by id', () => {
      const store = createSceneStore()
      const element = store.addElement('rect')

      store.removeElement(element.id)

      expect(store.elements().length).toBe(0)
    })

    it('clears selection if removed element was selected', () => {
      const store = createSceneStore()
      const element = store.addElement('rect')

      store.removeElement(element.id)

      expect(store.state.selectedElementId).toBeNull()
    })

    it('keeps other elements', () => {
      const store = createSceneStore()
      const el1 = store.addElement('rect')
      const el2 = store.addElement('circle')

      store.removeElement(el1.id)

      expect(store.elements().length).toBe(1)
      expect(store.elements()[0].id).toBe(el2.id)
    })
  })

  describe('updateElement', () => {
    it('updates element properties', () => {
      const store = createSceneStore()
      const element = store.addElement('rect')

      store.updateElement(element.id, { x: 200, y: 150 })

      const updated = store.elements().find((el) => el.id === element.id)
      expect(updated?.x).toBe(200)
      expect(updated?.y).toBe(150)
    })

    it('updates type-specific properties', () => {
      const store = createSceneStore()
      const element = store.addElement('rect')

      store.updateElement(element.id, { fill: '#000000', borderRadius: 10 })

      const updated = store.elements().find((el) => el.id === element.id) as RectElement
      expect(updated.fill).toBe('#000000')
      expect(updated.borderRadius).toBe(10)
    })

    it('does nothing for non-existent element', () => {
      const store = createSceneStore()
      store.addElement('rect')

      store.updateElement('non-existent', { x: 100 })

      expect(store.elements().length).toBe(1)
    })
  })

  describe('selectElement', () => {
    it('selects an element by id', () => {
      const store = createSceneStore()
      const el1 = store.addElement('rect')
      store.addElement('circle')

      store.selectElement(el1.id)

      expect(store.state.selectedElementId).toBe(el1.id)
    })

    it('clears selection with null', () => {
      const store = createSceneStore()
      store.addElement('rect')

      store.selectElement(null)

      expect(store.state.selectedElementId).toBeNull()
    })
  })

  describe('moveElement', () => {
    it('moves element up in layer order', () => {
      const store = createSceneStore()
      const el1 = store.addElement('rect')
      const el2 = store.addElement('circle')
      const el3 = store.addElement('text')

      store.moveElement(el1.id, 'up')

      const ids = store.elements().map((el) => el.id)
      expect(ids).toEqual([el2.id, el1.id, el3.id])
    })

    it('moves element down in layer order', () => {
      const store = createSceneStore()
      const el1 = store.addElement('rect')
      const el2 = store.addElement('circle')
      const el3 = store.addElement('text')

      store.moveElement(el3.id, 'down')

      const ids = store.elements().map((el) => el.id)
      expect(ids).toEqual([el1.id, el3.id, el2.id])
    })

    it('moves element to top', () => {
      const store = createSceneStore()
      const el1 = store.addElement('rect')
      const el2 = store.addElement('circle')
      const el3 = store.addElement('text')

      store.moveElement(el1.id, 'top')

      const ids = store.elements().map((el) => el.id)
      expect(ids).toEqual([el2.id, el3.id, el1.id])
    })

    it('moves element to bottom', () => {
      const store = createSceneStore()
      const el1 = store.addElement('rect')
      const el2 = store.addElement('circle')
      const el3 = store.addElement('text')

      store.moveElement(el3.id, 'bottom')

      const ids = store.elements().map((el) => el.id)
      expect(ids).toEqual([el3.id, el1.id, el2.id])
    })
  })

  describe('duplicateElement', () => {
    it('creates a copy of the element', () => {
      const store = createSceneStore()
      const original = store.addElement('rect', { x: 50, y: 50 })

      const copy = store.duplicateElement(original.id)

      expect(copy).not.toBeNull()
      expect(copy!.id).not.toBe(original.id)
      expect(copy!.name).toBe('Rectangle 1 copy')
      expect(copy!.x).toBe(70) // Offset by 20
      expect(copy!.y).toBe(70)
    })

    it('selects the duplicated element', () => {
      const store = createSceneStore()
      const original = store.addElement('rect')

      const copy = store.duplicateElement(original.id)

      expect(store.state.selectedElementId).toBe(copy!.id)
    })

    it('returns null for non-existent element', () => {
      const store = createSceneStore()

      const copy = store.duplicateElement('non-existent')

      expect(copy).toBeNull()
    })
  })

  describe('clearElements', () => {
    it('removes all elements', () => {
      const store = createSceneStore()
      store.addElement('rect')
      store.addElement('circle')
      store.addElement('text')

      store.clearElements()

      expect(store.elements().length).toBe(0)
    })

    it('clears selection', () => {
      const store = createSceneStore()
      store.addElement('rect')

      store.clearElements()

      expect(store.state.selectedElementId).toBeNull()
    })
  })

  describe('loadElements', () => {
    it('loads elements from serialized data', () => {
      const store = createSceneStore()
      const elements = [
        {
          id: 'el-1',
          type: 'rect' as const,
          name: 'Box',
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#ff0000',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
        },
      ]

      store.loadElements(elements)

      expect(store.elements().length).toBe(1)
      expect(store.elements()[0].id).toBe('el-1')
    })

    it('clears selection after loading', () => {
      const store = createSceneStore()
      store.addElement('rect')

      store.loadElements([])

      expect(store.state.selectedElementId).toBeNull()
    })
  })

  describe('exportElements', () => {
    it('returns a copy of all elements', () => {
      const store = createSceneStore()
      store.addElement('rect')
      store.addElement('circle')

      const exported = store.exportElements()

      expect(exported.length).toBe(2)
      expect(exported).not.toBe(store.state.elements) // Should be a copy
    })
  })

  describe('computed values', () => {
    it('selectedElement returns the selected element', () => {
      const store = createSceneStore()
      const element = store.addElement('rect')

      expect(store.selectedElement()?.id).toBe(element.id)
    })

    it('selectedElement returns null when nothing selected', () => {
      const store = createSceneStore()
      store.addElement('rect')
      store.selectElement(null)

      expect(store.selectedElement()).toBeNull()
    })

    it('elementCount returns the number of elements', () => {
      const store = createSceneStore()

      expect(store.elementCount()).toBe(0)

      store.addElement('rect')
      store.addElement('circle')

      expect(store.elementCount()).toBe(2)
    })
  })

  describe('copy/paste operations', () => {
    it('copies elements to clipboard', () => {
      const store = createSceneStore()
      const rect = store.addElement('rect')

      expect(store.hasClipboardContent()).toBe(false)
      store.copyElements([rect.id])
      expect(store.hasClipboardContent()).toBe(true)
    })

    it('pastes elements from clipboard with offset', () => {
      const store = createSceneStore()
      const rect = store.addElement('rect', { x: 100, y: 100, name: 'TestRect' })

      store.copyElements([rect.id])
      const pasted = store.pasteElements()

      expect(pasted.length).toBe(1)
      expect(pasted[0].x).toBe(120) // 100 + 20 offset
      expect(pasted[0].y).toBe(120)
      expect(pasted[0].name).toBe('TestRect copy')
      expect(pasted[0].id).not.toBe(rect.id)
    })

    it('pastes multiple elements', () => {
      const store = createSceneStore()
      const rect = store.addElement('rect')
      const circle = store.addElement('circle')

      store.copyElements([rect.id, circle.id])
      const pasted = store.pasteElements()

      expect(pasted.length).toBe(2)
      expect(store.elementCount()).toBe(4)
    })

    it('cuts elements (copy and remove)', () => {
      const store = createSceneStore()
      const rect = store.addElement('rect', { name: 'CutRect' })

      expect(store.elementCount()).toBe(1)
      store.cutElements([rect.id])

      expect(store.elementCount()).toBe(0)
      expect(store.hasClipboardContent()).toBe(true)

      const pasted = store.pasteElements()
      expect(pasted.length).toBe(1)
      expect(pasted[0].name).toBe('CutRect copy')
    })

    it('paste returns empty array when clipboard is empty', () => {
      const store = createSceneStore()

      const pasted = store.pasteElements()
      expect(pasted).toEqual([])
    })

    it('selects pasted elements', () => {
      const store = createSceneStore()
      const rect = store.addElement('rect')
      const circle = store.addElement('circle')

      store.copyElements([rect.id, circle.id])
      const pasted = store.pasteElements()

      expect(store.state.selectedElementIds.length).toBe(2)
      expect(store.state.selectedElementIds).toContain(pasted[0].id)
      expect(store.state.selectedElementIds).toContain(pasted[1].id)
    })
  })

  describe('path element', () => {
    it('creates path element with default SVG data', () => {
      const store = createSceneStore()
      const path = store.addElement('path')

      expect(path.type).toBe('path')
      expect(path).toHaveProperty('d')
      expect(path).toHaveProperty('stroke')
      expect(path).toHaveProperty('strokeWidth')
      expect(path).toHaveProperty('lineCap')
      expect(path).toHaveProperty('lineJoin')
    })

    it('allows custom path data', () => {
      const store = createSceneStore()
      const path = store.addElement('path', {
        d: 'M 0 0 C 50 100 100 100 150 0',
        stroke: '#ff0000',
      })

      expect((path as any).d).toBe('M 0 0 C 50 100 100 100 150 0')
      expect((path as any).stroke).toBe('#ff0000')
    })
  })
})

// Test gradient utilities
import { isGradient, fillToCss, createLinearGradient, createRadialGradient } from './scene-store'

describe('gradient utilities', () => {
  describe('isGradient', () => {
    it('returns false for string colors', () => {
      expect(isGradient('#ff0000')).toBe(false)
      expect(isGradient('transparent')).toBe(false)
    })

    it('returns true for gradient objects', () => {
      expect(isGradient(createLinearGradient())).toBe(true)
      expect(isGradient(createRadialGradient())).toBe(true)
    })
  })

  describe('fillToCss', () => {
    it('returns string colors unchanged', () => {
      expect(fillToCss('#ff0000')).toBe('#ff0000')
      expect(fillToCss('transparent')).toBe('transparent')
    })

    it('converts linear gradient to CSS', () => {
      const gradient = createLinearGradient('#ff0000', '#00ff00')
      const css = fillToCss(gradient)
      expect(css).toContain('linear-gradient')
      expect(css).toContain('90deg')
      expect(css).toContain('#ff0000')
      expect(css).toContain('#00ff00')
    })

    it('converts radial gradient to CSS', () => {
      const gradient = createRadialGradient('#ff0000', '#00ff00')
      const css = fillToCss(gradient)
      expect(css).toContain('radial-gradient')
      expect(css).toContain('#ff0000')
      expect(css).toContain('#00ff00')
    })
  })

  describe('createLinearGradient', () => {
    it('creates gradient with default colors', () => {
      const gradient = createLinearGradient()
      expect(gradient.type).toBe('linear')
      expect(gradient.angle).toBe(90)
      expect(gradient.stops.length).toBe(2)
    })

    it('creates gradient with custom colors', () => {
      const gradient = createLinearGradient('#000', '#fff')
      expect(gradient.stops[0].color).toBe('#000')
      expect(gradient.stops[1].color).toBe('#fff')
    })
  })

  describe('createRadialGradient', () => {
    it('creates gradient with default settings', () => {
      const gradient = createRadialGradient()
      expect(gradient.type).toBe('radial')
      expect(gradient.centerX).toBe(0.5)
      expect(gradient.centerY).toBe(0.5)
      expect(gradient.stops.length).toBe(2)
    })
  })

  describe('audio element', () => {
    it('adds an audio element with default properties', () => {
      const store = createSceneStore()
      const el = store.addElement('audio') as AudioElement
      expect(el.type).toBe('audio')
      expect(el.name).toBe('Audio 1')
      expect(el.src).toBe('')
      expect(el.volume).toBe(1)
      expect(el.muted).toBe(false)
      expect(el.loop).toBe(false)
      expect(el.startTime).toBe(0)
    })

    it('applies overrides (src, startTime, volume)', () => {
      const store = createSceneStore()
      const el = store.addElement('audio', {
        src: 'track.mp3',
        startTime: 500,
        volume: 0.5,
      }) as AudioElement
      expect(el.src).toBe('track.mp3')
      expect(el.startTime).toBe(500)
      expect(el.volume).toBe(0.5)
    })

    it('serializes and reloads audio elements', () => {
      const store = createSceneStore()
      store.addElement('audio', { src: 'a.mp3', startTime: 250 })
      const exported = store.exportElements()
      const store2 = createSceneStore()
      store2.loadElements(exported)
      const audio = store2.elements().find((e) => e.type === 'audio') as AudioElement
      expect(audio.src).toBe('a.mp3')
      expect(audio.startTime).toBe(250)
    })
  })

  describe('video element', () => {
    it('adds a video element with default properties', () => {
      const store = createSceneStore()
      const el = store.addElement('video') as VideoElement
      expect(el.type).toBe('video')
      expect(el.name).toBe('Video 1')
      expect(el.objectFit).toBe('contain')
      expect(el.volume).toBe(1)
      expect(el.startTime).toBe(0)
      expect(el.width).toBe(180)
    })

    it('applies overrides (src, objectFit, startTime)', () => {
      const store = createSceneStore()
      const el = store.addElement('video', {
        src: 'clip.mp4',
        objectFit: 'cover',
        startTime: 1000,
      }) as VideoElement
      expect(el.src).toBe('clip.mp4')
      expect(el.objectFit).toBe('cover')
      expect(el.startTime).toBe(1000)
    })
  })

  describe('splitTextElement', () => {
    it('replaces a text element with one element per glyph', () => {
      const store = createSceneStore()
      const text = store.addElement('text', { text: 'AB' }) as TextElement

      const result = store.splitTextElement(text.id)

      expect(result).not.toBeNull()
      expect(result!.letterIds).toHaveLength(2)
      expect(result!.chars).toEqual(['A', 'B'])

      // The original element is gone, replaced by the letters.
      const ids = store.elements().map((el) => el.id)
      expect(ids).not.toContain(text.id)
      expect(ids).toEqual(expect.arrayContaining(result!.letterIds))
    })

    it('creates single-character text elements inheriting style', () => {
      const store = createSceneStore()
      const text = store.addElement('text', {
        text: 'Hi',
        fontSize: 40,
        fill: '#ff0000',
      }) as TextElement

      const result = store.splitTextElement(text.id)!
      const letters = store
        .elements()
        .filter((el) => result.letterIds.includes(el.id)) as TextElement[]

      expect(letters.map((l) => l.text).sort()).toEqual(['H', 'i'])
      for (const letter of letters) {
        expect(letter.type).toBe('text')
        expect(letter.fontSize).toBe(40)
        expect(letter.fill).toBe('#ff0000')
      }
    })

    it('selects the created letters', () => {
      const store = createSceneStore()
      const text = store.addElement('text', { text: 'XY' }) as TextElement

      const result = store.splitTextElement(text.id)!

      expect(store.selectedElementIds()).toEqual(result.letterIds)
    })

    it('returns null for non-text elements', () => {
      const store = createSceneStore()
      const rect = store.addElement('rect')
      expect(store.splitTextElement(rect.id)).toBeNull()
    })

    it('returns null for empty or whitespace-only text', () => {
      const store = createSceneStore()
      const blank = store.addElement('text', { text: '   ' }) as TextElement
      expect(store.splitTextElement(blank.id)).toBeNull()
    })
  })
})

describe('character elements', () => {
  it('adds a character with its defaults and a name', () => {
    const store = createSceneStore()
    store.addElement('character', { x: 10, y: 20, width: 80, height: 100 })
    const element = store.elements()[0]
    expect(element).toMatchObject({ type: 'character', name: 'Character 1', figure: 'fluid', look: 'clean', outfit: 'basic', pose: {} })
    expect([element.x, element.y, element.width, element.height]).toEqual([10, 20, 80, 100])
  })
})


describe('parent links in the store', () => {
  it('links, refuses loops, and unlinks, one history step each', () => {
    const store = createSceneStore()
    const arm = store.addElement('rect')
    const hand = store.addElement('rect')
    expect(store.setParent(hand.id, arm.id)).toBe(true)
    expect(store.elements().find((e) => e.id === hand.id)?.parentId).toBe(arm.id)
    expect(store.setParent(arm.id, hand.id)).toBe(false) // would loop
    expect(store.setParent(hand.id, null)).toBe(true)
    expect(store.elements().find((e) => e.id === hand.id)).not.toHaveProperty('parentId')
  })

  it('drops links to a removed element, and grouped elements\' links', () => {
    const store = createSceneStore()
    const a = store.addElement('rect')
    const b = store.addElement('rect')
    const c = store.addElement('rect')
    store.setParent(b.id, a.id)
    store.setParent(c.id, b.id)
    store.removeElement(a.id)
    expect(store.elements().find((e) => e.id === b.id)).not.toHaveProperty('parentId')
    store.groupElements([b.id, c.id])
    expect(store.elements().find((e) => e.id === c.id)).not.toHaveProperty('parentId')
  })
})

describe('grouping lines and arrows', () => {
  it('moves both ends into the group and back out, and boxes the group around them', () => {
    const store = createSceneStore()
    const line = store.addElement('line')
    store.updateElement(line.id, { x: 200, y: 150, x2: 120, y2: 190 } as never)
    const rect = store.addElement('rect')
    store.updateElement(rect.id, { x: 130, y: 160, width: 20, height: 20 })
    const group = store.groupElements([line.id, rect.id])!
    // The line spans x 120..200 and y 150..190.
    expect(group).toMatchObject({ x: 120, y: 150, width: 80, height: 40 })
    expect(store.elements().find((e) => e.id === line.id)).toMatchObject({ x: 80, y: 0, x2: 0, y2: 40 })
    store.ungroupElement(group.id)
    expect(store.elements().find((e) => e.id === line.id)).toMatchObject({ x: 200, y: 150, x2: 120, y2: 190 })
    expect(store.elements().find((e) => e.id === rect.id)).toMatchObject({ x: 130, y: 160 })
  })
})
