import type { CanvasTarget } from '../../adapters/canvas'
import type {
  SceneElement,
  RectElement,
  CircleElement,
  TextElement,
  LineElement,
  PathElement,
  CharacterElement,
  MapElement, Scene3DElement, CodeElement, ChartElement } from '../stores/scene-store'
import { characterElementTarget } from './character-element'
import { mapElementTarget } from './map-element'
import { scene3dElementTarget } from './scene3d-element'
import { codeElementTarget } from './code-element'
import { chartElementTarget } from './chart-element'

/**
 * Map a scene element to a Canvas adapter target.
 *
 * Shared by the live Canvas preview and the video exporter so both draw scenes
 * identically. Returns `null` for element types the Canvas renderer does not
 * support (image, video, audio, arrow) — video/image are DOM-only. A group maps
 * to an empty anchor; flatten the scene first (flatten-groups.ts) to draw its
 * children.
 */
export function sceneElementToCanvasTarget(element: SceneElement): CanvasTarget | null {
  const base = {
    x: element.x,
    y: element.y,
    opacity: element.opacity,
    rotate: element.rotation,
    // Only set when chosen, so targets for unblended elements stay as they were.
    ...(element.blendMode && element.blendMode !== 'normal' ? { blendMode: element.blendMode } : {}),
  }

  switch (element.type) {
    case 'rect': {
      const rect = element as RectElement
      return {
        ...base,
        type: 'rect',
        width: rect.width,
        height: rect.height,
        fillStyle: typeof rect.fill === 'string' ? rect.fill : undefined,
        strokeStyle: rect.stroke,
        lineWidth: rect.strokeWidth,
        borderRadius: rect.borderRadius,
        sketch: rect.sketch,
      }
    }
    case 'circle': {
      const circle = element as CircleElement
      return {
        ...base,
        type: 'circle',
        x: circle.x + circle.width / 2,
        y: circle.y + circle.height / 2,
        radius: Math.min(circle.width, circle.height) / 2,
        fillStyle: typeof circle.fill === 'string' ? circle.fill : undefined,
        strokeStyle: circle.stroke,
        lineWidth: circle.strokeWidth,
        sketch: circle.sketch,
      }
    }
    case 'text': {
      const text = element as TextElement
      return {
        ...base,
        type: 'text',
        text: text.text,
        fontSize: text.fontSize,
        fontFamily: text.fontFamily,
        fontWeight: text.fontWeight,
        fillStyle: typeof text.fill === 'string' ? text.fill : undefined,
      }
    }
    case 'line': {
      const line = element as LineElement
      return {
        ...base,
        type: 'line',
        x2: line.x2,
        y2: line.y2,
        strokeStyle: line.stroke,
        lineWidth: line.strokeWidth,
        lineCap: line.lineCap as CanvasLineCap,
        sketch: line.sketch,
      }
    }
    case 'path': {
      const path = element as PathElement
      return {
        ...base,
        type: 'path',
        d: path.d,
        fillStyle: typeof path.fill === 'string' ? path.fill : undefined,
        strokeStyle: path.stroke,
        lineWidth: path.strokeWidth,
        sketch: path.sketch,
      }
    }
    case 'character':
      // A custom target whose props are the pose fields, so tracks pose it.
      return characterElementTarget(element as CharacterElement)
    case 'map':
      // A custom target whose props are the view, pins and route.
      return mapElementTarget(element as MapElement)
    case 'scene3d':
      // A custom target drawing the scene; tracks named `<object>.<property>` reach its objects.
      return scene3dElementTarget(element as Scene3DElement)
    case 'code':
      // A custom target drawing the code panel; its props are the panel's animatable values.
      return codeElementTarget(element as CodeElement)
    case 'chart':
      // A custom target drawing the chart; its props are its bars', points' and slices' values.
      try {
        return chartElementTarget(element as ChartElement)
      } catch {
        return null
      }
    case 'group':
      // Draws nothing: an anchor its children follow (see flatten-groups.ts),
      // turned and scaled about its box like the group's box in the DOM preview.
      return { ...base, type: 'custom', width: element.width, height: element.height, draw: () => {} }
    default:
      return null
  }
}
