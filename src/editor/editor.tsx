import { onMount, onCleanup, createSignal, createEffect, createResource, Show } from 'solid-js'
import { normalizeFps } from './utils/playback-range'
import { BrandMark } from '../components/brand-mark'
import type { Component } from 'solid-js'
import {
  TimelinePanel,
  PreviewPanel,
  PlaybackControls,
  PropertyPanel,
  TrackPanel,
  LibraryPanel,
  Toolbar,
  ProjectSettingsDialog,
  EmbedDialog,
  ExportDialog,
  GalleryDialog,
  ShortcutsDialog,
  ElementPanel,
  PresetPanel,
  OnboardingOverlay,
  Tooltip,
  SceneBar,
  AIPromptBar,
  AISettingsDialog,
} from './components'
import { createEditorStore, createProjectStore, createSceneStore, createOnboardingStore } from './stores'
import type { AudioElement } from './stores/scene-store'
import type { ProjectBackend } from './stores/project-store'
import { openIndexedDbBackend } from './stores/project-persistence'
import { renderSceneThumbnail } from './utils/scene-thumbnail'
import { elementsBounds, shiftElement } from './utils/element-bounds'
import { serializeTimeline, deserializeTimeline } from '../engine'
import { StatusBar } from '../components'
import { useNavigate, useSearchParams } from '@solidjs/router'
import { applySample, getSampleById, HANDOFF_PARAM, takeStashedSample } from './samples'
import { beatGridOf } from './utils/beat-grid'
import './editor.css'

interface EditorInnerProps {
  backend: ProjectBackend
}

const EditorInner: Component<EditorInnerProps> = (props) => {
  const store = createEditorStore()
  const projectStore = createProjectStore({ backend: props.backend })
  const sceneStore = createSceneStore()
  const onboardingStore = createOnboardingStore()

  // Unify undo/redo across the timeline and the scene: element edits snapshot the
  // same history the editor store uses, so one Ctrl+Z reverses the last change of
  // either kind.
  store.attachScene({
    getElements: sceneStore.exportElements,
    setElements: sceneStore.loadElements,
  })
  sceneStore.setHistoryHook(store.pushHistory)

  // Edit context: normally a scene; "edit in place" swaps in a symbol's contents.
  type EditContext = { type: 'scene' } | { type: 'symbol'; symbolId: string }
  const [editContext, setEditContext] = createSignal<EditContext>({ type: 'scene' })
  const editingSymbol = () => {
    const ctx = editContext()
    return ctx.type === 'symbol' ? projectStore.getSymbol(ctx.symbolId) ?? null : null
  }

  // Backstop: if the project changes by any path (e.g. the toolbar "New" button,
  // which bypasses the editor's own flows) while a symbol is open, drop back to
  // scene editing so we never write to a symbol from the wrong project.
  // The project's frame rate drives frame stepping and the frame readout.
  createEffect(() => store.setFps(normalizeFps(projectStore.currentProject().canvas.fps)))

  let lastProjectId = projectStore.currentProject().id
  createEffect(() => {
    const id = projectStore.currentProject().id
    if (id !== lastProjectId) {
      lastProjectId = id
      if (editContext().type === 'symbol') setEditContext({ type: 'scene' })
    }
  })

  const [showSettings, setShowSettings] = createSignal(false)
  const [showEmbed, setShowEmbed] = createSignal(false)
  const [showExportAs, setShowExportAs] = createSignal(false)
  const [showGallery, setShowGallery] = createSignal(false)
  const [showShortcuts, setShowShortcuts] = createSignal(false)
  const [showAISettings, setShowAISettings] = createSignal(false)

  // Desktop show/hide for the side panels (Elements/Tracks and Properties/Presets).
  const [leftCollapsed, setLeftCollapsed] = createSignal(false)
  const [rightCollapsed, setRightCollapsed] = createSignal(false)

  // Collapse the AI prompt bar to reclaim vertical space (persisted). Hidden by
  // default; the toolbar's AI button reveals it.
  const AI_BAR_KEY = 'tinyfly-ai-bar-open'
  const [aiBarOpen, setAiBarOpen] = createSignal(localStorage.getItem(AI_BAR_KEY) === '1')
  const toggleAiBar = () => {
    const next = !aiBarOpen()
    setAiBarOpen(next)
    try {
      localStorage.setItem(AI_BAR_KEY, next ? '1' : '0')
    } catch {
      /* ignore */
    }
  }

  // Resizable split between the preview (flex:1) and the timeline. Dragging the
  // splitter changes the timeline height, so the preview grows/shrinks inversely.
  const TIMELINE_HEIGHT_KEY = 'tinyfly-timeline-height'
  const DEFAULT_TIMELINE_HEIGHT = 260
  const loadTimelineHeight = () => {
    const saved = Number(localStorage.getItem(TIMELINE_HEIGHT_KEY))
    return Number.isFinite(saved) && saved >= 120 ? saved : DEFAULT_TIMELINE_HEIGHT
  }
  /** Upper bound for the timeline: leave room for the preview (min ~160px). */
  const maxTimelineHeight = () =>
    Math.max(280, (typeof window !== 'undefined' ? window.innerHeight : 800) - 260)

  const [timelineHeight, setTimelineHeight] = createSignal(loadTimelineHeight())
  // Remember the chosen height across sessions (skip the expanded state).
  createEffect(() => {
    if (!timelineExpanded()) {
      try {
        localStorage.setItem(TIMELINE_HEIGHT_KEY, String(timelineHeight()))
      } catch {
        /* ignore */
      }
    }
  })

  // One-click maximize: hide the preview and give the whole centre area to the
  // timeline (CSS handles the layout via `.timeline-maximized`). Guarantees a
  // full timeline view regardless of window height.
  const [timelineExpanded, setTimelineExpanded] = createSignal(false)
  const toggleTimelineExpand = () => setTimelineExpanded((v) => !v)

  const startPreviewResize = (e: PointerEvent) => {
    e.preventDefault()
    setTimelineExpanded(false)
    const startY = e.clientY
    const startHeight = timelineHeight()
    const onMove = (ev: PointerEvent) => {
      // Drag up → timeline grows (preview shrinks); drag down → preview grows.
      const next = startHeight - (ev.clientY - startY)
      setTimelineHeight(Math.max(120, Math.min(maxTimelineHeight(), next)))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    document.body.style.cursor = 'row-resize'
    document.body.style.userSelect = 'none'
  }

  // Guard to prevent auto-save during scene switching.
  //
  // A signal, not a plain flag: the auto-save and thumbnail effects subscribe to
  // it, so lowering it re-runs them and the save that was skipped mid-switch
  // happens immediately, rather than waiting for the user's next edit.
  const [isSwitchingScene, setIsSwitchingScene] = createSignal(false)

  // Scene transition preview animation
  const [sceneTransitionClass, setSceneTransitionClass] = createSignal('')

  // Mobile sidebar state
  const [leftSidebarOpen, setLeftSidebarOpen] = createSignal(false)
  const [rightSidebarOpen, setRightSidebarOpen] = createSignal(false)

  const toggleLeftSidebar = () => {
    setLeftSidebarOpen(!leftSidebarOpen())
    setRightSidebarOpen(false)
  }

  const toggleRightSidebar = () => {
    setRightSidebarOpen(!rightSidebarOpen())
    setLeftSidebarOpen(false)
  }

  const closeSidebars = () => {
    setLeftSidebarOpen(false)
    setRightSidebarOpen(false)
  }

  // Keyboard shortcut for help dialog
  const handleKeyDown = (e: KeyboardEvent) => {
    // Ignore if typing in an input field
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return
    }
    // '?' or 'Shift+/' to show shortcuts dialog
    if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      e.preventDefault()
      setShowShortcuts(true)
    }
  }

  /**
   * Load a scene's data into the editor and scene stores.
   */
  function loadSceneIntoEditor(sceneId: string) {
    const project = projectStore.currentProject()
    const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]

    // Load elements
    sceneStore.loadElements(scene.elements)

    // Load timeline
    if (scene.timeline) {
      const timeline = deserializeTimeline(scene.timeline)
      store.loadTimeline(timeline)
    } else {
      store.createNewTimeline(scene.id, scene.name, { duration: 2000 })
      store.clearHistory()
    }
  }

  /**
   * Save current editor state into the active scene, then switch to a new scene.
   */
  function switchScene(newSceneId: string) {
    setIsSwitchingScene(true)

    try {
      // Get the transition for the target scene (for preview animation)
      const transition = projectStore.getSceneTransition(newSceneId)

      // Stop playback
      store.stop()

      // Save current scene state
      const timeline = store.state.timeline
      const serializedTimeline = timeline ? serializeTimeline(timeline) : null
      const elements = sceneStore.exportElements()
      projectStore.saveActiveSceneState(elements, serializedTimeline)

      // Apply transition preview animation if set
      if (transition.type !== 'none' && transition.duration > 0) {
        setSceneTransitionClass(`scene-switch-${transition.type}`)
        setTimeout(() => setSceneTransitionClass(''), Math.min(transition.duration, 500))
      }

      // Switch active scene
      projectStore.setActiveScene(newSceneId)

      // Load new scene
      loadSceneIntoEditor(newSceneId)

      // Clear undo history (per-scene undo not supported in v1)
      store.clearHistory()
    } finally {
      setIsSwitchingScene(false)
    }
  }

  // Initialize from active scene on mount
  onMount(() => {
    document.addEventListener('keydown', handleKeyDown)

    const project = projectStore.currentProject()
    const activeScene = project.scenes.find((s) => s.id === project.activeSceneId)
      ?? project.scenes[0]

    if (activeScene.elements.length > 0) {
      sceneStore.loadElements(activeScene.elements)
    }

    // The "box" element the demo tracks animate. Without it the timeline plays
    // but nothing moves (the adapter silently skips the missing target).
    const addDemoBox = () =>
      sceneStore.addElement('rect', {
        name: 'box',
        x: 120,
        y: 70,
        width: 60,
        height: 60,
        fill: '#a855f7',
        borderRadius: 8,
      })

    if (activeScene.timeline) {
      const timeline = deserializeTimeline(activeScene.timeline)
      store.loadTimeline(timeline)
      // Repair older projects (and the original demo) that saved 'box' tracks
      // with no 'box' element — the timeline ran but nothing animated. Recreate
      // the box so the animation is visible again.
      if (activeScene.elements.length === 0 && timeline.tracks.some((t) => t.target === 'box')) {
        addDemoBox()
        store.clearHistory()
      }
    } else {
      // Create a demo timeline for new projects (a first-run showcase you can
      // delete or edit).
      store.createNewTimeline(activeScene.id, activeScene.name, {
        duration: 2000,
      })

      addDemoBox()

      // Add some demo tracks
      store.addTrack({
        id: 'opacity-track',
        target: 'box',
        property: 'opacity',
        keyframes: [
          { time: 0, value: 0 },
          { time: 500, value: 1, easing: 'ease-out' },
          { time: 1500, value: 1 },
          { time: 2000, value: 0, easing: 'ease-in' },
        ],
      })

      store.addTrack({
        id: 'x-track',
        target: 'box',
        property: 'x',
        keyframes: [
          { time: 0, value: -50 },
          { time: 1000, value: 50, easing: 'ease-in-out' },
          { time: 2000, value: -50, easing: 'ease-in-out' },
        ],
      })

      store.addTrack({
        id: 'rotate-track',
        target: 'box',
        property: 'rotate',
        keyframes: [
          { time: 0, value: 0 },
          { time: 2000, value: 360, easing: 'linear' },
        ],
      })

      store.addTrack({
        id: 'scale-track',
        target: 'box',
        property: 'scale',
        keyframes: [
          { time: 0, value: 1 },
          { time: 1000, value: 1.5, easing: 'ease-out' },
          { time: 2000, value: 1, easing: 'ease-in' },
        ],
      })

      // Clear history after setting up demo (so demo setup isn't in undo stack)
      store.clearHistory()
    }

    openExampleFromUrl()
  })

  onCleanup(() => {
    document.removeEventListener('keydown', handleKeyDown)
  })

  // Auto-save: sync timeline and elements to active scene in project store.
  //
  // Track and keyframe edits mutate the *same* Timeline instance and announce
  // themselves through the store's version counter, so `state.timeline` is a
  // reference that never changes. Reading the version-backed memos below is what
  // subscribes this effect to those edits — without them the timeline is only
  // ever saved when the element list happens to change, and a reload restores a
  // stale (often empty) timeline that cannot play.
  createEffect(() => {
    // Read every edit signal BEFORE the isSwitchingScene guard.
    //
    // Solid re-tracks an effect's dependencies on each run, so a run that
    // returns before reading anything is left with no dependencies and never
    // runs again. Scene/project switches write signals (stop, loadTimeline,
    // loadElements) outside a batch, which flushes this effect while the flag is
    // up — bailing first would silently disable auto-save for the rest of the
    // session, and edits after that point would only reach storage on an
    // explicit Save.
    store.tracks()
    store.duration()

    const timeline = store.state.timeline
    const elements = sceneStore.exportElements()
    const ctx = editContext()

    if (isSwitchingScene()) return

    const serializedTimeline = timeline ? serializeTimeline(timeline) : null
    if (ctx.type === 'symbol') {
      // Editing a symbol in place → write back to the Library definition.
      projectStore.updateSymbol(ctx.symbolId, { elements, timeline: serializedTimeline })
    } else {
      projectStore.saveActiveSceneState(elements, serializedTimeline)
    }
  })

  /** Push the current scene/symbol straight to storage, bypassing the debounce. */
  const flushSave = () => {
    if (isSwitchingScene()) return
    const timeline = store.state.timeline
    const elements = sceneStore.exportElements()
    const serialized = timeline ? serializeTimeline(timeline) : null
    const ctx = editContext()
    if (ctx.type === 'symbol') {
      projectStore.updateSymbol(ctx.symbolId, { elements, timeline: serialized })
    } else {
      projectStore.saveActiveSceneState(elements, serialized)
    }
    projectStore.saveNow()
  }

  // A reload can land inside the auto-save debounce window and lose the last
  // edit, so flush on the way out. `visibilitychange` covers mobile, where
  // `beforeunload` is unreliable.
  onMount(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushSave()
    }
    window.addEventListener('beforeunload', flushSave)
    document.addEventListener('visibilitychange', onHide)
    onCleanup(() => {
      window.removeEventListener('beforeunload', flushSave)
      document.removeEventListener('visibilitychange', onHide)
    })
  })

  const handleSettingsClick = () => {
    setShowSettings(true)
  }

  /**
   * Convert the current selection into a reusable symbol: bundle the selected
   * elements (normalized to the symbol's local origin) into a new Library symbol,
   * then replace them on the stage with a single instance.
   */
  const convertToSymbol = () => {
    const ids = sceneStore.selectedElementIds()
    if (ids.length === 0) return
    const selected = sceneStore.exportElements().filter((el) => ids.includes(el.id) && el.type !== 'group')
    if (selected.length === 0) return

    const bbox = elementsBounds(selected)
    // Symbol-local copies: shift so the bbox top-left sits at (0,0).
    const local = selected.map((el) => shiftElement(structuredClone(el), -bbox.x, -bbox.y))

    const name = `Symbol ${projectStore.getSymbols().length + 1}`
    const symbol = projectStore.createSymbol(name, local, { width: bbox.width, height: bbox.height })
    sceneStore.replaceElementsWithSymbol(ids, symbol.id, bbox, name)
  }

  /**
   * Enter "edit in place" for a symbol: swap the stage + timeline to the symbol's
   * own contents. Saving now writes to the symbol definition, so every instance
   * updates. Use `exitToScene()` (the breadcrumb) to return.
   */
  const enterSymbol = (symbolId: string) => {
    if (editContext().type === 'symbol') return // already editing a symbol
    const sym = projectStore.getSymbol(symbolId)
    if (!sym) return

    flushSave() // persist the scene before leaving it
    setIsSwitchingScene(true)
    try {
      store.stop()
      setEditContext({ type: 'symbol', symbolId })
      sceneStore.loadElements(sym.elements)
      if (sym.timeline) {
        store.loadTimeline(deserializeTimeline(sym.timeline))
      } else {
        store.createNewTimeline(sym.id, sym.name, { duration: 2000 })
      }
      store.clearHistory()
    } finally {
      setIsSwitchingScene(false)
    }
  }

  /** Leave symbol edit mode, saving the symbol and reloading the active scene. */
  const exitToScene = () => {
    const ctx = editContext()
    if (ctx.type !== 'symbol') return

    // Save the symbol's current state before leaving.
    const timeline = store.state.timeline
    projectStore.updateSymbol(ctx.symbolId, {
      elements: sceneStore.exportElements(),
      timeline: timeline ? serializeTimeline(timeline) : null,
    })

    setIsSwitchingScene(true)
    try {
      store.stop()
      setEditContext({ type: 'scene' })
      loadSceneIntoEditor(projectStore.currentProject().activeSceneId)
      store.clearHistory()
    } finally {
      setIsSwitchingScene(false)
    }
  }

  /**
   * Render one thumbnail for the given scene and store it under BOTH the
   * project id (gallery card) and the scene id (scene-bar tab). They share the
   * same image because the gallery shows a project's active scene.
   */
  const captureThumbnailFor = async (
    projectId: string,
    sceneId: string,
    elements: ReturnType<typeof sceneStore.exportElements>,
    canvas: ReturnType<typeof projectStore.currentProject>['canvas']
  ) => {
    const url = await renderSceneThumbnail(elements, canvas, 360, projectStore.getSymbol)
    if (url) {
      projectStore.setThumbnail(projectId, url)
      projectStore.setThumbnail(sceneId, url)
    }
  }

  /** Snapshot the current (active) scene as gallery + scene-tab thumbnail. */
  const captureThumbnail = () => {
    // While editing a symbol the stage shows the symbol, not the scene — don't
    // overwrite the scene/gallery thumbnail with symbol contents.
    if (editContext().type === 'symbol') return Promise.resolve()
    const project = projectStore.currentProject()
    return captureThumbnailFor(
      project.id,
      project.activeSceneId,
      sceneStore.exportElements(),
      project.canvas
    )
  }

  /**
   * Fire a thumbnail capture for the project/scene we're about to leave, using
   * its state snapshotted *now* (before the scene store is reloaded), so it
   * always has a current thumbnail even if you switch away immediately.
   */
  const captureOutgoingThumbnail = () => {
    const project = projectStore.currentProject()
    void captureThumbnailFor(
      project.id,
      project.activeSceneId,
      sceneStore.exportElements(),
      project.canvas
    )
  }

  // Keep gallery thumbnails fresh while editing. Rendering a thumbnail is a bit
  // heavy (it composites the scene to a canvas), so this is debounced well past
  // the auto-save delay — the goal is that a project you've been working on has
  // a current thumbnail by the time you open the gallery, without capturing on
  // every keystroke.
  let thumbTimeout: number | undefined
  createEffect(() => {
    // Subscribe to the same edit signals the auto-save effect watches — and, for
    // the same reason as there, read them before the guard so a skipped run
    // doesn't drop the subscriptions permanently.
    store.tracks()
    store.duration()
    sceneStore.exportElements()
    projectStore.currentProject().id

    if (isSwitchingScene()) return

    if (thumbTimeout) clearTimeout(thumbTimeout)
    thumbTimeout = window.setTimeout(() => void captureThumbnail(), 2500)
  })
  onCleanup(() => {
    if (thumbTimeout) clearTimeout(thumbTimeout)
  })

  /** Refresh the current thumbnail, then open the gallery. */
  const openGallery = async () => {
    flushSave()
    await captureThumbnail()
    setShowGallery(true)
  }

  /** Switch to a saved project and reload the editor around it. */
  const openProjectFromGallery = (id: string) => {
    flushSave()
    captureOutgoingThumbnail()
    setIsSwitchingScene(true)
    try {
      store.stop()
      setEditContext({ type: 'scene' }) // leave any symbol edit before switching
      projectStore.open(id)
      const project = projectStore.currentProject()
      loadSceneIntoEditor(project.activeSceneId)
      store.clearHistory()
    } finally {
      setIsSwitchingScene(false)
    }
    setShowGallery(false)
  }

  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams<{ example?: string; sample?: string }>()

  /** Save, then leave for the Examples page. */
  const openExamples = () => {
    flushSave()
    captureOutgoingThumbnail()
    navigate('/examples')
  }

  /**
   * `/studio?example=<id>` — sent here by "Open in editor" on the Examples page,
   * or `/studio?sample=handoff` from the course, with the sample in session storage.
   * The example lands in a new project, so it never overwrites existing work.
   * The parameter is removed straight away so a reload does not create another.
   */
  function openExampleFromUrl() {
    const id = searchParams.example
    const handoff = searchParams.sample === HANDOFF_PARAM
    if (!id && !handoff) return
    setSearchParams({ example: undefined, sample: undefined }, { replace: true })

    // `?sample=handoff`: a sample another page stashed for this tab ("Open in editor" in the course).
    const sample = handoff ? takeStashedSample() : getSampleById(id!)
    if (!sample) return

    setIsSwitchingScene(true)
    try {
      store.stop()
      setEditContext({ type: 'scene' })
      projectStore.createNew(sample.name, sample.canvas)
      applySample({ store, sceneStore, projectStore }, sample)
    } finally {
      setIsSwitchingScene(false)
    }
  }

  /** Create a brand-new project from the gallery and load it. */
  const newProjectFromGallery = () => {
    flushSave()
    captureOutgoingThumbnail()
    setIsSwitchingScene(true)
    try {
      store.stop()
      setEditContext({ type: 'scene' }) // leave any symbol edit before switching
      const project = projectStore.createNew()
      sceneStore.clearElements()
      store.createNewTimeline(project.id, project.name, { duration: 2000 })
      store.clearHistory()
    } finally {
      setIsSwitchingScene(false)
    }
    setShowGallery(false)
  }

  return (
    <div class="editor">
      <header class="editor-header">
        <h1>
          <BrandMark size={26} />
        </h1>
        <span class="editor-subtitle">Animation Editor</span>
        <Tooltip content="Take the tour again" position="bottom">
          <button
            class="help-tour-btn"
            onClick={() => onboardingStore.restart()}
            title="Help Tour"
          >
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path
                d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"
                fill="currentColor"
              />
            </svg>
          </button>
        </Tooltip>
        <button
          class="settings-btn"
          onClick={handleSettingsClick}
          title="Project Settings"
        >
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path
              d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"
              fill="currentColor"
            />
          </svg>
        </button>
        <Toolbar store={store} projectStore={projectStore} sceneStore={sceneStore} onEmbed={() => setShowEmbed(true)} onExportAs={() => setShowExportAs(true)} onOpenExamples={openExamples} onOpenGallery={() => void openGallery()} onSave={flushSave} onToggleAI={toggleAiBar} aiOpen={aiBarOpen()} onShowShortcuts={() => setShowShortcuts(true)} />
      </header>

      <Show
        when={editContext().type === 'symbol'}
        fallback={
          <Show
            when={projectStore.getScenes().length > 1}
            fallback={
              <div class="scene-bar scene-bar-slim">
                <button
                  class="scene-add-btn"
                  title="Add a scene"
                  onClick={() => switchScene(projectStore.addScene().id)}
                >
                  + Scene
                </button>
              </div>
            }
          >
            <SceneBar projectStore={projectStore} onSwitchScene={switchScene} />
          </Show>
        }
      >
        <div class="symbol-breadcrumb">
          <button class="symbol-breadcrumb-back" onClick={exitToScene} title="Back to the scene">
            ‹ {projectStore.getActiveScene().name}
          </button>
          <span class="symbol-breadcrumb-sep">▸</span>
          <span class="symbol-breadcrumb-current">
            <svg viewBox="0 0 24 24" width="13" height="13" style={{ 'vertical-align': '-2px' }}>
              <path d="M12 2 2 8v8l10 6 10-6V8L12 2zm0 2.3 7 4.2v.02L12 12.7 5 8.52 12 4.3z" fill="currentColor" />
            </svg>
            {editingSymbol()?.name ?? 'Symbol'}
          </span>
          <span class="symbol-breadcrumb-hint">editing symbol — changes apply to all instances</span>
        </div>
      </Show>

      <Show when={aiBarOpen()}>
        <AIPromptBar
          store={store}
          sceneStore={sceneStore}
          projectStore={projectStore}
          onOpenSettings={() => setShowAISettings(true)}
          onCollapse={toggleAiBar}
        />
      </Show>

      <main class="editor-main">
        {/* Mobile sidebar overlay */}
        <div
          class={`mobile-sidebar-overlay ${leftSidebarOpen() || rightSidebarOpen() ? 'visible' : ''}`}
          onClick={closeSidebars}
        />

        <aside
          class={`editor-sidebar editor-sidebar-left ${leftSidebarOpen() ? 'open' : ''} ${leftCollapsed() ? 'collapsed' : ''}`}
        >
          <button
            class="sidebar-collapse-btn left"
            onClick={() => setLeftCollapsed(true)}
            title="Hide Elements & Tracks"
          >
            «
          </button>
          <ElementPanel sceneStore={sceneStore} projectStore={projectStore} />
          <TrackPanel store={store} />
          <LibraryPanel sceneStore={sceneStore} projectStore={projectStore} onConvert={convertToSymbol} onEdit={enterSymbol} />
        </aside>

        <Show when={leftCollapsed()}>
          <button
            class="sidebar-reveal-btn left"
            onClick={() => setLeftCollapsed(false)}
            title="Show Elements & Tracks"
          >
            <span>Elements</span> »
          </button>
        </Show>

        <div class="editor-center" classList={{ 'timeline-maximized': timelineExpanded() }}>
          <section class={`editor-preview ${sceneTransitionClass()}`}>
            <PreviewPanel store={store} sceneStore={sceneStore} projectStore={projectStore} onEditSymbol={enterSymbol} />
          </section>

          <section class="editor-controls">
            <PlaybackControls store={store} />
          </section>

          <div
            class="editor-vsplit"
            title="Drag to resize the preview"
            onPointerDown={startPreviewResize}
            onDblClick={() => {
              setTimelineExpanded(false)
              setTimelineHeight(DEFAULT_TIMELINE_HEIGHT)
            }}
          >
            <span class="editor-vsplit-grip" />
          </div>

          <section
            class="editor-timeline"
            style={{ height: timelineExpanded() ? undefined : `${timelineHeight()}px` }}
          >
            <TimelinePanel
              store={store}
              beatGrid={beatGridOf(sceneStore.state.elements)}
              audioClips={sceneStore.state.elements
                .filter((el): el is AudioElement => el.type === 'audio' && !!(el as AudioElement).src)
                .map((el) => ({ id: el.id, name: el.name, src: el.src, startTime: el.startTime ?? 0, loop: el.loop, muted: el.muted }))}
              expanded={timelineExpanded()}
              onToggleExpand={toggleTimelineExpand}
            />
          </section>
        </div>

        <Show when={rightCollapsed()}>
          <button
            class="sidebar-reveal-btn right"
            onClick={() => setRightCollapsed(false)}
            title="Show Properties & Presets"
          >
            « <span>Properties</span>
          </button>
        </Show>

        <aside
          class={`editor-sidebar editor-sidebar-right ${rightSidebarOpen() ? 'open' : ''} ${rightCollapsed() ? 'collapsed' : ''}`}
        >
          <button
            class="sidebar-collapse-btn right"
            onClick={() => setRightCollapsed(true)}
            title="Hide Properties & Presets"
          >
            »
          </button>
          <PropertyPanel store={store} sceneStore={sceneStore} projectStore={projectStore} />
          <PresetPanel store={store} sceneStore={sceneStore} />
        </aside>

        {/* Mobile sidebar toggle buttons */}
        <button
          class={`mobile-sidebar-toggle left ${leftSidebarOpen() ? 'active' : ''}`}
          onClick={toggleLeftSidebar}
          title="Elements & Tracks"
        >
          {leftSidebarOpen() ? '✕' : '☰'}
        </button>
        <button
          class={`mobile-sidebar-toggle right ${rightSidebarOpen() ? 'active' : ''}`}
          onClick={toggleRightSidebar}
          title="Properties & Presets"
        >
          {rightSidebarOpen() ? '✕' : '⚙'}
        </button>
      </main>

      <ProjectSettingsDialog
        projectStore={projectStore}
        isOpen={showSettings()}
        onClose={() => setShowSettings(false)}
      />

      <EmbedDialog
        store={store}
        sceneStore={sceneStore}
        projectStore={projectStore}
        isOpen={showEmbed()}
        onClose={() => setShowEmbed(false)}
        sceneName={projectStore.getActiveScene().name}
      />

      <ExportDialog
        store={store}
        sceneStore={sceneStore}
        projectStore={projectStore}
        isOpen={showExportAs()}
        onClose={() => setShowExportAs(false)}
        sceneName={projectStore.getActiveScene().name}
      />

      <GalleryDialog
        projectStore={projectStore}
        isOpen={showGallery()}
        onClose={() => setShowGallery(false)}
        onOpenProject={openProjectFromGallery}
        onNewProject={newProjectFromGallery}
      />

      <AISettingsDialog isOpen={showAISettings()} onClose={() => setShowAISettings(false)} />

      <ShortcutsDialog isOpen={showShortcuts()} onClose={() => setShowShortcuts(false)} />

      <OnboardingOverlay store={onboardingStore} />

      <StatusBar />
    </div>
  )
}

/**
 * Public editor entry point. Opens the (async) IndexedDB persistence backend
 * before mounting the editor, so the project store hydrates from durable
 * storage. Falls back to LocalStorage inside `openIndexedDbBackend` when
 * IndexedDB isn't available.
 */
export const Editor: Component = () => {
  const [backend] = createResource(openIndexedDbBackend)

  return (
    <Show
      when={backend()}
      fallback={
        <div class="editor editor-loading">
          <div class="editor-loading-inner">
            <span class="editor-loading-logo">tinyfly</span>
            <span class="editor-loading-text">Loading your animations…</span>
          </div>
        </div>
      }
    >
      {(ready) => <EditorInner backend={ready()} />}
    </Show>
  )
}

export default Editor
