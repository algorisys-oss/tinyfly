/**
 * Scale SVG path data about the origin.
 *
 * Path elements keep their `d` in local box coordinates (0..width, 0..height),
 * so scaling by `targetBox / sourceBox` fits one path into another's box —
 * used to morph a path into the shape of another path element.
 *
 * Works on absolute and relative commands alike (a relative offset scales the
 * same way), including arcs: radii scale by the axis factors, and the rotation
 * and flag arguments are kept. Pure and DOM-free.
 */

/** Which axis each argument of a command scales on; 'keep' leaves it as is. */
const ARG_AXES: Record<string, ReadonlyArray<'x' | 'y' | 'keep'>> = {
  M: ['x', 'y'],
  L: ['x', 'y'],
  T: ['x', 'y'],
  H: ['x'],
  V: ['y'],
  C: ['x', 'y', 'x', 'y', 'x', 'y'],
  S: ['x', 'y', 'x', 'y'],
  Q: ['x', 'y', 'x', 'y'],
  A: ['x', 'y', 'keep', 'keep', 'keep', 'x', 'y'],
  Z: [],
}

const COMMAND_RE = /[MmLlHhVvCcSsQqTtAaZz][^MmLlHhVvCcSsQqTtAaZz]*/g
const NUMBER_RE = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g

const round = (n: number) => Math.round(n * 100) / 100

/** `d` scaled by (`sx`, `sy`). Returns the input unchanged for factors of 1. */
export function scalePathData(d: string, sx: number, sy: number): string {
  if (sx === 1 && sy === 1) return d
  const commands = d.match(COMMAND_RE) ?? []
  return commands
    .map((command) => {
      const type = command[0]
      const axes = ARG_AXES[type.toUpperCase()]
      if (!axes || axes.length === 0) return type
      const args = (command.slice(1).match(NUMBER_RE) ?? []).map(Number)
      // A command may repeat its argument group (e.g. "L 1 2 3 4").
      const scaled = args.map((value, i) => {
        const axis = axes[i % axes.length]
        if (axis === 'x') return round(value * sx)
        if (axis === 'y') return round(value * sy)
        return value
      })
      return `${type} ${scaled.join(' ')}`
    })
    .join(' ')
}

/**
 * Fit a path drawn in a `from` box into a `to` box (both local, from 0,0).
 * A zero-sized source axis is left unscaled, so a flat line stays flat.
 */
export function fitPathToBox(
  d: string,
  from: { width: number; height: number },
  to: { width: number; height: number }
): string {
  const sx = from.width > 0 ? to.width / from.width : 1
  const sy = from.height > 0 ? to.height / from.height : 1
  return scalePathData(d, sx, sy)
}
