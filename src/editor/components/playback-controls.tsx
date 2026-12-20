import { createMemo, createSignal, onMount, onCleanup, Show } from 'solid-js'
import type { Component } from 'solid-js'
import { MIN_DURATION_MS } from '../stores/editor-store'
import type { EditorStore } from '../stores/editor-store'
import { frameAt } from '../utils/playback-range'
import './playback-controls.css'

interface PlaybackControlsProps {
  store: EditorStore
}

export const PlaybackControls: Component<PlaybackControlsProps> = (props) => {
  const formatTime = (ms: number) => {
    const seconds = Math.floor(ms / 1000)
    const milliseconds = Math.floor(ms % 1000)
    return `${seconds}.${milliseconds.toString().padStart(3, '0')}`
  }

  const currentTimeFormatted = createMemo(() =>
    formatTime(props.store.currentTime())
  )

  const durationFormatted = createMemo(() =>
    formatTime(props.store.duration())
  )

  // The duration is edited in seconds, but held as a draft string while typing so
  // partial input ("1.", "") isn't rounded away under the user's cursor.
  const [durationDraft, setDurationDraft] = createSignal<string | null>(null)

  const durationValue = () =>
    durationDraft() ?? (props.store.duration() / 1000).toFixed(3)

  const commitDuration = () => {
    const draft = durationDraft()
    setDurationDraft(null)
    if (draft === null) return

    const seconds = parseFloat(draft)
    if (!Number.isFinite(seconds)) return

    const ms = Math.round(seconds * 1000)
    if (ms !== props.store.duration()) props.store.setDuration(ms)
  }

  const handleDurationKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      ;(e.currentTarget as HTMLInputElement).blur()
    } else if (e.key === 'Escape') {
      setDurationDraft(null)
      ;(e.currentTarget as HTMLInputElement).blur()
    }
    // Playback shortcuts live on window; don't fire them while typing here.
    e.stopPropagation()
  }

  // Keyframes can sit past the end (e.g. after trimming) — they never play, so say so.
  const parkedKeyframes = createMemo(
    () => props.store.lastKeyframeTime() > props.store.duration()
  )

  const handleSeek = (e: Event) => {
    const input = e.target as HTMLInputElement
    const time = parseFloat(input.value)
    props.store.seek(time)
  }

  // Keyboard shortcuts for undo/redo, and for steps (markers)
  const handleKeyDown = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || (e.target as HTMLElement | null)?.isContentEditable
    if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault()
        props.store.addMarker()
        return
      }
      if (e.key === ',' || e.key === '.') {
        e.preventDefault()
        props.store.stepFrames(e.key === '.' ? 1 : -1)
        return
      }
      if (e.key === 'i' || e.key === 'I' || e.key === 'o' || e.key === 'O') {
        e.preventDefault()
        props.store.setPlayRangeEdge(e.key.toLowerCase() === 'i' ? 'start' : 'end')
        return
      }
      if (e.key === '[' || e.key === ']') {
        e.preventDefault()
        const marker = props.store.seekToMarker(e.key === ']' ? 1 : -1)
        if (marker) props.store.selectMarker(marker.id)
        return
      }
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
      e.preventDefault()
      if (e.shiftKey) {
        props.store.redo()
      } else {
        props.store.undo()
      }
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'y') {
      e.preventDefault()
      props.store.redo()
    }
  }

  onMount(() => {
    window.addEventListener('keydown', handleKeyDown)
  })

  onCleanup(() => {
    window.removeEventListener('keydown', handleKeyDown)
  })

  return (
    <div class="playback-controls">
      <div class="history-buttons">
        <button
          class="control-btn"
          onClick={() => props.store.undo()}
          disabled={!props.store.canUndo()}
          title="Undo (Ctrl+Z)"
        >
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path
              d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"
              fill="currentColor"
            />
          </svg>
        </button>

        <button
          class="control-btn"
          onClick={() => props.store.redo()}
          disabled={!props.store.canRedo()}
          title="Redo (Ctrl+Shift+Z)"
        >
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path
              d="M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z"
              fill="currentColor"
            />
          </svg>
        </button>
      </div>

      <div class="playback-buttons">
        <button
          class="control-btn"
          onClick={() => props.store.stop()}
          title="Stop"
        >
          <svg viewBox="0 0 24 24" width="16" height="16">
            <rect x="6" y="6" width="12" height="12" fill="currentColor" />
          </svg>
        </button>

        <button
          class="control-btn play-btn"
          onClick={() =>
            props.store.isPlaying() ? props.store.pause() : props.store.play()
          }
          title={props.store.isPlaying() ? 'Pause' : 'Play'}
        >
          <span class="play-icon">{props.store.isPlaying() ? '❚❚' : '▶'}</span>
        </button>

        <button
          class="control-btn"
          onClick={() => props.store.stepFrames(-1)}
          title="Previous frame (,)"
          aria-label="Previous frame"
          disabled={!props.store.state.timeline}
        >
          ◂|
        </button>
        <button
          class="control-btn"
          onClick={() => props.store.stepFrames(1)}
          title="Next frame (.)"
          aria-label="Next frame"
          disabled={!props.store.state.timeline}
        >
          |▸
        </button>
        <button
          class="control-btn"
          classList={{ active: props.store.loopPlayback() }}
          onClick={() => props.store.setLoopPlayback(!props.store.loopPlayback())}
          title="Loop playback in the editor (the whole scene, or the play range)"
          aria-label="Loop playback"
          aria-pressed={props.store.loopPlayback()}
        >
          🔁
        </button>

        <Show when={props.store.markers().length > 0}>
          <button
            class="control-btn"
            onClick={() => {
              const marker = props.store.seekToMarker(-1)
              if (marker) props.store.selectMarker(marker.id)
            }}
            title="Previous step ([)"
            aria-label="Previous step"
          >
            ⏮
          </button>
          <button
            class="control-btn"
            onClick={() => {
              const marker = props.store.seekToMarker(1)
              if (marker) props.store.selectMarker(marker.id)
            }}
            title="Next step (])"
            aria-label="Next step"
          >
            ⏭
          </button>
        </Show>
      </div>

      <div class="time-display">
        <span class="current-time">{currentTimeFormatted()}</span>
        <span class="current-frame" title={`Frame at ${props.store.fps()} fps`}>
          f{frameAt(props.store.currentTime(), props.store.fps())}
        </span>
        <span class="time-separator">/</span>
        <input
          type="number"
          class="duration-input"
          classList={{ 'has-parked-keyframes': parkedKeyframes() }}
          value={durationValue()}
          min={MIN_DURATION_MS / 1000}
          step="0.1"
          onInput={(e) => setDurationDraft(e.currentTarget.value)}
          onBlur={commitDuration}
          onKeyDown={handleDurationKeyDown}
          title={`Scene duration in seconds (currently ${durationFormatted()}s)`}
          aria-label="Scene duration in seconds"
        />
        <Show when={parkedKeyframes()}>
          <button
            class="fit-duration-btn"
            onClick={() => props.store.fitDurationToKeyframes()}
            title="Keyframes sit past the end of the scene and will not play. Extend the duration to reach them."
          >
            Fit
          </button>
        </Show>
      </div>

      <div class="play-range" title="Play range (editor only): playback stays between In and Out. Keys: I / O">
        <button class="range-btn" onClick={() => props.store.setPlayRangeEdge('start')} disabled={!props.store.state.timeline}>
          In
        </button>
        <button class="range-btn" onClick={() => props.store.setPlayRangeEdge('end')} disabled={!props.store.state.timeline}>
          Out
        </button>
        <Show when={props.store.playRange()}>
          {(range) => (
            <>
              <span class="range-readout">
                {formatTime(range().start)}–{formatTime(range().end)}
              </span>
              <button class="range-btn" onClick={() => props.store.setPlayRange(null)} title="Clear the play range" aria-label="Clear play range">
                ✕
              </button>
            </>
          )}
        </Show>
      </div>

      <div class="seek-bar">
        <input
          type="range"
          min="0"
          max={props.store.duration() || 1000}
          value={props.store.currentTime()}
          onInput={handleSeek}
          class="seek-slider"
        />
      </div>
    </div>
  )
}

export default PlaybackControls
