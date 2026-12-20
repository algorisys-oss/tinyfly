import { Index, Show, createEffect, createResource, onCleanup, onMount } from 'solid-js'
import type { Component } from 'solid-js'
import { loadPeaks, peakAtTime } from '../utils/waveform'
import './timeline-audio.css'

/** What the timeline needs to know about an audio element. */
export interface AudioClip {
  id: string
  name: string
  src: string
  /** Timeline time (ms) the clip starts at. */
  startTime: number
  loop: boolean
  muted: boolean
}

interface TimelineAudioProps {
  clips: AudioClip[]
  pixelsPerMs: number
  scrollPosition: number
  /** Click a lane to move the playhead there. */
  onSeek: (timeMs: number) => void
}

/**
 * Audio lanes under the time ruler: one waveform per audio element, aligned to
 * the timeline, so keys can be timed to the sound. Editor-only; read-only.
 */
export const TimelineAudio: Component<TimelineAudioProps> = (props) => (
  <Show when={props.clips.length > 0}>
    <div class="timeline-audio">
      {/* Index keeps each lane (and its canvas) mounted while the clip list is rebuilt. */}
      <Index each={props.clips}>
        {(clip) => <AudioLane clip={clip()} pixelsPerMs={props.pixelsPerMs} scrollPosition={props.scrollPosition} onSeek={props.onSeek} />}
      </Index>
    </div>
  </Show>
)

const AudioLane: Component<{ clip: AudioClip; pixelsPerMs: number; scrollPosition: number; onSeek: (t: number) => void }> = (props) => {
  let lane: HTMLDivElement | undefined
  let canvas: HTMLCanvasElement | undefined
  const [peaks] = createResource(() => props.clip.src, loadPeaks)

  const draw = () => {
    if (!lane || !canvas) return
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    const width = lane.clientWidth
    const height = lane.clientHeight
    if (width <= 0 || height <= 0) return
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const p = peaks()
    if (!p) return
    const mid = height / 2
    ctx.fillStyle = props.clip.muted ? '#555' : '#3fb6a8'
    for (let x = 0; x < width; x++) {
      const time = (x + props.scrollPosition) / props.pixelsPerMs
      const level = peakAtTime(p, time, props.clip.startTime, props.clip.loop)
      if (level <= 0) continue
      const h = Math.max(1, level * (height - 2))
      ctx.fillRect(x, mid - h / 2, 1, h)
    }
  }

  // Redraw on zoom, scroll, clip changes and once the peaks arrive.
  createEffect(() => {
    peaks()
    void props.pixelsPerMs
    void props.scrollPosition
    void props.clip.startTime
    void props.clip.loop
    void props.clip.muted
    draw()
  })

  onMount(() => {
    if (typeof ResizeObserver === 'undefined' || !lane) return
    const observer = new ResizeObserver(draw)
    observer.observe(lane)
    onCleanup(() => observer.disconnect())
  })

  const seekAt = (e: MouseEvent) => {
    if (!lane) return
    const rect = lane.getBoundingClientRect()
    props.onSeek(Math.max(0, (e.clientX - rect.left + props.scrollPosition) / props.pixelsPerMs))
  }

  return (
    <div class="timeline-audio-row">
      <div class="timeline-audio-gutter" title={props.clip.name}>
        🔊 {props.clip.name}
      </div>
      <div class="timeline-audio-lane" ref={lane} onClick={seekAt}>
        <canvas ref={canvas} class="timeline-audio-canvas" />
        <Show when={peaks.state === 'ready' && !peaks()}>
          <span class="timeline-audio-note">Waveform unavailable</span>
        </Show>
      </div>
    </div>
  )
}
