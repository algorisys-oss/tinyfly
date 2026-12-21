/**
 * Motion blur for frame exporters, by sub-frame sampling.
 *
 * A camera's shutter stays open for part of each frame, so anything moving is
 * smeared along its path. This draws a frame several times across that open
 * time and averages the drawings. It wraps any `renderFrame(ctx, timeMs)`
 * callback (video, GIF, WebP, sprite sheets), so the renderer does not change.
 *
 * Deterministic: the sample times depend only on the frame's time, the frame
 * rate, `samples` and `shutter`. It costs `samples` drawings per frame.
 */

export interface MotionBlurOptions {
  /** Drawings averaged per frame (2 or more; 1 turns blur off). */
  samples: number
  /**
   * How long the shutter stays open, as a share of the frame: 0.5 (default) is
   * a 180° film shutter, 1 smears across the whole frame.
   */
  shutter?: number
  /** The export's frame rate, which fixes how long a frame is. */
  fps: number
  /** Makes the scratch canvases; default `OffscreenCanvas`, else a DOM canvas. */
  createCanvas?: (width: number, height: number) => HTMLCanvasElement | OffscreenCanvas
}

/** The times to draw for a frame at `timeMs`: from the frame's time across the shutter's open time. */
export function shutterSampleTimes(timeMs: number, fps: number, samples: number, shutter = 0.5): number[] {
  const count = Math.max(1, Math.round(samples))
  const open = (Math.max(0, Math.min(1, shutter)) * 1000) / fps
  return Array.from({ length: count }, (_, k) => timeMs + (open * k) / count)
}

function defaultCanvas(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

type RenderFrame = (ctx: CanvasRenderingContext2D, timeMs: number) => void | Promise<void>

/**
 * A `renderFrame` that draws `render` at each sample time and averages them
 * over what the context already holds (the exporter's background). Returns
 * `render` itself for fewer than 2 samples.
 */
export function withMotionBlur(render: RenderFrame, options: MotionBlurOptions): RenderFrame {
  if (Math.round(options.samples) < 2) return render
  const make = options.createCanvas ?? defaultCanvas
  return async (ctx, timeMs) => {
    const { width, height } = ctx.canvas
    const context = (canvas: HTMLCanvasElement | OffscreenCanvas) => canvas.getContext('2d') as unknown as CanvasRenderingContext2D
    // Each sample starts from the frame as the exporter prepared it (its background).
    const base = make(width, height)
    context(base).drawImage(ctx.canvas as CanvasImageSource, 0, 0)
    const sample = make(width, height)
    const sctx = context(sample)
    const sum = make(width, height)
    const actx = context(sum)
    const times = shutterSampleTimes(timeMs, options.fps, options.samples, options.shutter)
    for (let k = 0; k < times.length; k++) {
      sctx.setTransform(1, 0, 0, 1, 0, 0)
      sctx.globalAlpha = 1
      sctx.clearRect(0, 0, width, height)
      sctx.drawImage(base as CanvasImageSource, 0, 0)
      sctx.save()
      await render(sctx, times[k])
      sctx.restore()
      // A running average: the k-th drawing weighs 1/(k+1) over the ones before.
      actx.globalAlpha = 1 / (k + 1)
      actx.drawImage(sample as CanvasImageSource, 0, 0)
    }
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(sum as CanvasImageSource, 0, 0)
    ctx.restore()
  }
}
