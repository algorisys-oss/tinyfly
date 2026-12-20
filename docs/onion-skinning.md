# Onion skinning

Onion skinning shows faint **ghost frames** of the animation just before and
after the playhead, so you can see the arc of a move (a bounce, a swing, an
ease) while editing a single frame.

## Using it

1. Switch the preview to the **Canvas** renderer.
2. Click **🧅 Onion** in the preview header.
3. Scrub the playhead — dim copies of the moving elements appear at nearby times,
   brightest closest to the playhead.

Onion skin only draws while **paused** (it would just blur during playback) and
is an **editor-only visualization** — it is never part of the exported animation
or the saved JSON.

## Why Canvas only

The Canvas renderer can cheaply redraw the whole stage several times per frame at
different opacities. The DOM/SVG renderers would need cloned element trees per
ghost, which is heavier and easy to get wrong — so onion skin is Canvas-only for
now. The camera is honoured per ghost, so ghosts land where they actually appear.

## How it works

`src/editor/utils/onion.ts` is a pure helper:

```ts
onionGhostTimes(now, duration, { frames = 3, step = 120, maxAlpha = 0.35 })
  // → [{ time, alpha }, …]   nearer ghosts brighter; out-of-range times dropped
```

The preview (`preview-panel.tsx`, `renderCanvas`) samples each ghost time with
`timeline.getStateAtTime`, applies it to the Canvas adapter, and renders at the
ghost's alpha before drawing the current frame at full opacity.

## Config

The defaults are 3 frames each side, 120 ms apart, at 0.35 opacity for the
nearest ghost. While onion skin is on, the preview header offers the number of
frames (1, 2, 3, 5 or 8), the spacing (40 to 500 ms) and a **Tint** checkbox:
red ghosts before the playhead, green after. Each ghost carries `dir` (-1 or 1)
for the tint (`onionTint(ghost, tinted)`). See
[editor-animation-tools.md](editor-animation-tools.md#onion-skin-settings).
