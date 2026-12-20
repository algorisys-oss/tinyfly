import { describe, it, expect } from 'vitest'
import { createEditorStore, createSceneStore, createProjectStore } from '../stores'
import type { ProjectBackend } from '../stores/project-store'
import { applySample } from './apply-sample'
import { getSampleById } from './sample-definitions'
import { editorToolsSamples } from './editor-tools-samples'
import { buildSamplePreview } from '../../examples/sample-preview'

const memoryBackend: ProjectBackend = {
  loadProjects: () => new Map(),
  saveProjects: () => {},
  loadCurrentProjectId: () => null,
  saveCurrentProjectId: () => {},
}

const valueAt = (id: string, time: number, target: string, property: string) =>
  buildSamplePreview(getSampleById(id)!).timeline.getStateAtTime(time).values.get(target)?.get(property)

describe('editor tools samples', () => {
  it('are in the sample list and load into the editor with every element and track', () => {
    for (const sample of editorToolsSamples) {
      expect(getSampleById(sample.id)).toBe(sample)
      const stores = { store: createEditorStore(), sceneStore: createSceneStore(), projectStore: createProjectStore({ backend: memoryBackend }) }
      applySample(stores, sample)
      expect(stores.sceneStore.exportElements()).toHaveLength(sample.elements.length)
      expect(stores.store.state.timeline!.tracks).toHaveLength(sample.tracks.length)
    }
  })

  it('every track targets an element of its sample', () => {
    for (const sample of editorToolsSamples) {
      const names = new Set(sample.elements.map((el) => el.name))
      for (const track of sample.tracks) expect(names.has(track.target), `${sample.id}: ${track.target}`).toBe(true)
    }
  })

  it('hinged sign: board and lettering share one pivot and swing to rest', () => {
    expect(valueAt('hinged-sign', 0, 'Board', 'originY')).toBe(0)
    expect(valueAt('hinged-sign', 0, 'Lettering', 'originY')).toBe(-100)
    expect(valueAt('hinged-sign', 0, 'Board', 'rotate')).toBe(-24)
    expect(valueAt('hinged-sign', 3000, 'Board', 'rotate')).toBe(0)
    expect(valueAt('hinged-sign', 1000, 'Board', 'rotate')).toBe(valueAt('hinged-sign', 1000, 'Lettering', 'rotate'))
  })

  it('light mixing: the lights blend in screen mode in the preview markup and meet in the middle', () => {
    const preview = buildSamplePreview(getSampleById('light-mixing')!)
    expect(preview.html.match(/mix-blend-mode: screen/g)).toHaveLength(3)
    expect(valueAt('light-mixing', 1700, 'Red', 'x')).toBe(0)
    expect(valueAt('light-mixing', 0, 'Red', 'x')).toBe(-75)
  })

  it('lift & glow: the shadow grows as the card rises, and the badge glows', () => {
    expect(valueAt('lift-and-glow', 1200, 'Card', 'shadowBlur')).toBe(22)
    expect(valueAt('lift-and-glow', 1200, 'Card', 'y')).toBe(-10)
    expect(valueAt('lift-and-glow', 600, 'Badge', 'glow')).toBe(14)
  })

  it('path morph: the heart becomes the hidden bolt and back', () => {
    const sample = getSampleById('path-to-path-morph')!
    const bolt = sample.elements.find((el) => el.name === 'Bolt') as { d: string; visible: boolean }
    expect(bolt.visible).toBe(false)
    // Held on the bolt, the morph gives the bolt's points (respaced, and it may
    // add a point on the closing edge), so compare the commands it starts with.
    const squash = (d: unknown) => String(d).replace(/\s+/g, '')
    expect(squash(valueAt('path-to-path-morph', 1500, 'Shape', 'd')).startsWith(squash(bolt.d).replace(/Z$/, ''))).toBe(true)
    // Hidden elements are not drawn in the preview.
    expect(buildSamplePreview(sample).html).not.toContain('data-tinyfly="Bolt"')
  })
})
