/**
 * Audio waveform for the timeline: peak levels of a clip, and which peak sits
 * under each pixel of the lane.
 *
 * `computePeaks` and `peakAtTime` are pure. `loadPeaks` decodes a clip with the
 * Web Audio API (editor-only, browser-only) and caches the result per source.
 */

/** Peaks per second of audio: fine enough to see syllables and beats. */
export const PEAKS_PER_SECOND = 100

export interface Peaks {
  /** Loudest absolute sample per bucket, 0..1, across all channels. */
  levels: Float32Array
  /** Length of the clip, ms. */
  durationMs: number
}

/** Peak level per bucket of `bucketSize` samples, the max over all channels. */
export function computePeaks(channels: ReadonlyArray<ArrayLike<number>>, sampleRate: number, perSecond = PEAKS_PER_SECOND): Peaks {
  const length = channels.reduce((max, c) => Math.max(max, c.length), 0)
  const durationMs = sampleRate > 0 ? (length / sampleRate) * 1000 : 0
  const bucketSize = Math.max(1, Math.round(sampleRate / perSecond))
  const levels = new Float32Array(Math.ceil(length / bucketSize))
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i++) {
      const v = Math.abs(channel[i])
      const b = (i / bucketSize) | 0
      if (v > levels[b]) levels[b] = Math.min(1, v)
    }
  }
  return { levels, durationMs }
}

/**
 * The peak level at timeline time `timeMs` for a clip starting at `startMs`,
 * or 0 where the clip is silent (before it starts or after it ends). A looping
 * clip repeats.
 */
export function peakAtTime(peaks: Peaks, timeMs: number, startMs: number, loop: boolean): number {
  const n = peaks.levels.length
  if (n === 0 || peaks.durationMs <= 0) return 0
  let t = timeMs - startMs
  if (t < 0) return 0
  if (t >= peaks.durationMs) {
    if (!loop) return 0
    t %= peaks.durationMs
  }
  const index = Math.min(n - 1, Math.floor((t / peaks.durationMs) * n))
  return peaks.levels[index]
}

const cache = new Map<string, Promise<Peaks | null>>()

/** Decode a clip and compute its peaks, once per source. Resolves null on failure. */
export function loadPeaks(src: string): Promise<Peaks | null> {
  const cached = cache.get(src)
  if (cached) return cached
  const job = (async () => {
    const AudioCtx =
      typeof window === 'undefined'
        ? undefined
        : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
    if (!AudioCtx || !src) return null
    try {
      const response = await fetch(src)
      const data = await response.arrayBuffer()
      const ctx = new AudioCtx()
      try {
        const buffer = await ctx.decodeAudioData(data)
        const channels: Float32Array[] = []
        for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c))
        return computePeaks(channels, buffer.sampleRate)
      } finally {
        void ctx.close()
      }
    } catch {
      return null
    }
  })()
  cache.set(src, job)
  return job
}
