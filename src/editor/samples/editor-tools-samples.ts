import type { SampleDefinition } from './sample-definitions'

/**
 * Samples for the editor animation tools (docs/editor-animation-tools.md):
 * pivots, blend modes, effects and path-to-path morphs. Each is ordinary
 * sample data, elements plus tracks, so it opens in the editor and plays on
 * the Examples page, in embeds and in exports alike.
 */

/** A swing that dies away: each key the opposite way and smaller. */
function dampedSwing(start: number, times: number[]): Array<{ time: number; value: number; easing?: 'ease-in-out' }> {
  return times.map((time, i) => ({
    time,
    value: i === times.length - 1 ? 0 : Math.round(start * Math.pow(-0.55, i) * 10) / 10,
    ...(i === 0 ? {} : { easing: 'ease-in-out' as const }),
  }))
}

const SIGN = { x: 80, y: 60, width: 140, height: 70 }
const SWING = dampedSwing(-24, [0, 600, 1150, 1650, 2100, 2500])

/**
 * Pivot: a shop sign swinging on its top edge. The sign and its lettering
 * turn about the same point: the board's top centre is 0% down its box, and
 * the text box starts 26 px lower, so its pivot is above it (negative Y %).
 */
const hingedSign: SampleDefinition = {
  id: 'hinged-sign',
  name: 'Hinged Sign',
  description: 'A shop sign swings from its top edge and settles: pivots (originX / originY), even outside the box',
  category: 'motion',
  thumbnail: '🪧',
  duration: 3000,
  elements: [
    { type: 'rect', name: 'Bracket', x: 60, y: 40, width: 180, height: 8, fill: '#6b4f3a', borderRadius: 4 },
    { type: 'line', name: 'Chain', x: 150, y: 48, x2: 150, y2: SIGN.y, stroke: '#8d8d8d', strokeWidth: 2 },
    { type: 'rect', name: 'Board', ...SIGN, fill: '#f4d35e', stroke: '#6b4f3a', strokeWidth: 3, borderRadius: 8 },
    { type: 'text', name: 'Lettering', x: SIGN.x, y: SIGN.y + 26, width: SIGN.width, height: 26, text: 'OPEN', fontSize: 22, fontWeight: 800, fill: '#6b4f3a', textAlign: 'center' },
  ],
  tracks: [
    { target: 'Board', property: 'originX', keyframes: [{ time: 0, value: 50 }] },
    { target: 'Board', property: 'originY', keyframes: [{ time: 0, value: 0 }] },
    { target: 'Board', property: 'rotate', keyframes: SWING },
    // The lettering turns about the board's top centre: 26 px above its own box.
    { target: 'Lettering', property: 'originX', keyframes: [{ time: 0, value: 50 }] },
    { target: 'Lettering', property: 'originY', keyframes: [{ time: 0, value: -100 }] },
    { target: 'Lettering', property: 'rotate', keyframes: SWING },
  ],
}

/**
 * Blend modes: red, green and blue lights drift together over black in
 * `screen` mode, so where they overlap they add up to cyan, magenta, yellow
 * and white.
 */
const LIGHT = 90
const lightMixing: SampleDefinition = {
  id: 'light-mixing',
  name: 'Light Mixing',
  description: 'Red, green and blue lights overlap in screen blend mode and add up to white',
  category: 'effects',
  thumbnail: '🌈',
  duration: 3200,
  elements: [
    { type: 'rect', name: 'Dark', x: 0, y: 0, width: 300, height: 200, fill: '#000000' },
    { type: 'circle', name: 'Red', x: 85, y: 30, width: LIGHT, height: LIGHT, fill: '#ff2a2a', blendMode: 'screen' },
    { type: 'circle', name: 'Green', x: 125, y: 30, width: LIGHT, height: LIGHT, fill: '#2aff2a', blendMode: 'screen' },
    { type: 'circle', name: 'Blue', x: 105, y: 65, width: LIGHT, height: LIGHT, fill: '#2a2aff', blendMode: 'screen' },
    { type: 'text', name: 'Label', x: 0, y: 172, width: 300, height: 20, text: 'blend: screen', fontSize: 12, fontWeight: 600, fill: '#9aa4b2', textAlign: 'center' },
  ],
  tracks: [
    { target: 'Red', property: 'x', keyframes: [{ time: 0, value: -75 }, { time: 1200, value: 0, easing: 'ease-in-out' }, { time: 2200, value: 0 }, { time: 3200, value: -75, easing: 'ease-in-out' }] },
    { target: 'Red', property: 'y', keyframes: [{ time: 0, value: -20 }, { time: 1200, value: 0, easing: 'ease-in-out' }, { time: 2200, value: 0 }, { time: 3200, value: -20, easing: 'ease-in-out' }] },
    { target: 'Green', property: 'x', keyframes: [{ time: 0, value: 75 }, { time: 1200, value: 0, easing: 'ease-in-out' }, { time: 2200, value: 0 }, { time: 3200, value: 75, easing: 'ease-in-out' }] },
    { target: 'Green', property: 'y', keyframes: [{ time: 0, value: -20 }, { time: 1200, value: 0, easing: 'ease-in-out' }, { time: 2200, value: 0 }, { time: 3200, value: -20, easing: 'ease-in-out' }] },
    { target: 'Blue', property: 'y', keyframes: [{ time: 0, value: 40 }, { time: 1200, value: 0, easing: 'ease-in-out' }, { time: 2200, value: 0 }, { time: 3200, value: 40, easing: 'ease-in-out' }] },
    { target: 'Label', property: 'opacity', keyframes: [{ time: 0, value: 0.4 }, { time: 1200, value: 1, easing: 'ease-out' }, { time: 2200, value: 1 }, { time: 3200, value: 0.4 }] },
  ],
}

/**
 * Effects keyed over time: a card lifts off the page (its drop shadow grows
 * and softens) while a badge on it pulses with a glow.
 */
const liftAndGlow: SampleDefinition = {
  id: 'lift-and-glow',
  name: 'Lift & Glow',
  description: 'A card lifts with a growing drop shadow while its badge pulses with a glow: effects keyed at the playhead',
  category: 'effects',
  thumbnail: '✨',
  duration: 2400,
  elements: [
    { type: 'rect', name: 'Page', x: 0, y: 0, width: 300, height: 200, fill: '#e9edf3' },
    { type: 'rect', name: 'Card', x: 80, y: 55, width: 140, height: 90, fill: '#ffffff', borderRadius: 12 },
    { type: 'text', name: 'Title', x: 96, y: 72, width: 90, height: 20, text: 'New badge', fontSize: 14, fontWeight: 700, fill: '#1f2937', textAlign: 'left' },
    { type: 'circle', name: 'Badge', x: 172, y: 100, width: 30, height: 30, fill: '#4a9eff' },
  ],
  tracks: [
    // The card and its contents rise together.
    ...['Card', 'Title', 'Badge'].map((target) => ({
      target,
      property: 'y',
      keyframes: [{ time: 0, value: 0 }, { time: 900, value: -10, easing: 'ease-out' as const }, { time: 1500, value: -10 }, { time: 2400, value: 0, easing: 'ease-in-out' as const }],
    })),
    { target: 'Card', property: 'shadowColor', keyframes: [{ time: 0, value: 'rgba(15, 23, 42, 0.35)' }] },
    { target: 'Card', property: 'shadowY', keyframes: [{ time: 0, value: 2 }, { time: 900, value: 16, easing: 'ease-out' }, { time: 1500, value: 16 }, { time: 2400, value: 2, easing: 'ease-in-out' }] },
    { target: 'Card', property: 'shadowBlur', keyframes: [{ time: 0, value: 4 }, { time: 900, value: 22, easing: 'ease-out' }, { time: 1500, value: 22 }, { time: 2400, value: 4, easing: 'ease-in-out' }] },
    { target: 'Badge', property: 'glowColor', keyframes: [{ time: 0, value: '#4a9eff' }] },
    { target: 'Badge', property: 'glow', keyframes: [{ time: 0, value: 0 }, { time: 600, value: 14, easing: 'ease-out' }, { time: 1200, value: 2, easing: 'ease-in' }, { time: 1800, value: 14, easing: 'ease-out' }, { time: 2400, value: 0, easing: 'ease-in' }] },
  ],
}

/**
 * Path-to-path morph: a heart turns into a lightning bolt and back. Both are
 * drawn paths in the same 100 × 90 box; the bolt is left in the scene, hidden,
 * as the morph target the Shape Morph panel picks ("Another path…").
 */
const HEART = 'M 50 86 C 12 62 0 38 10 20 C 22 2 44 4 50 24 C 56 4 78 2 90 20 C 100 38 88 62 50 86 Z'
const BOLT = 'M 60 0 L 18 50 L 46 50 L 34 90 L 84 34 L 56 34 L 72 0 Z'
const pathMorph: SampleDefinition = {
  id: 'path-to-path-morph',
  name: 'Path to Path Morph',
  description: 'A drawn heart morphs into a drawn lightning bolt and back: shape morph into another path',
  category: 'basic',
  thumbnail: '💗',
  duration: 2800,
  elements: [
    { type: 'path', name: 'Shape', x: 100, y: 55, width: 100, height: 90, d: HEART, fill: '#ef4565', stroke: 'transparent', strokeWidth: 0, closed: true },
    { type: 'path', name: 'Bolt', x: 100, y: 55, width: 100, height: 90, d: BOLT, fill: '#f9c74f', stroke: 'transparent', strokeWidth: 0, closed: true, visible: false },
  ],
  tracks: [
    { target: 'Shape', property: 'd', keyframes: [{ time: 0, value: HEART }, { time: 400, value: HEART }, { time: 1200, value: BOLT, easing: 'ease-in-out' }, { time: 1800, value: BOLT }, { time: 2600, value: HEART, easing: 'ease-in-out' }] },
    { target: 'Shape', property: 'fill', keyframes: [{ time: 0, value: '#ef4565' }, { time: 400, value: '#ef4565' }, { time: 1200, value: '#f9c74f', easing: 'ease-in-out' }, { time: 1800, value: '#f9c74f' }, { time: 2600, value: '#ef4565', easing: 'ease-in-out' }] },
  ],
}

export const editorToolsSamples: SampleDefinition[] = [hingedSign, lightMixing, liftAndGlow, pathMorph]
