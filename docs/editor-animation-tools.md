# Editor animation tools

These tools came out of a review of tinyfly's editor against OpenToonz and
Synfig. They cover the everyday tools those editors have and a keyframe editor
needs: a zoomable stage, animating by moving things, pivots, blend modes and
effects, a play range, frame stepping, motion trails, onion-skin settings,
audio waveforms, path-to-path morphs and SVG import.

Everything here is additive. Existing projects, animation JSON and APIs behave
as before. Editor-only settings (view zoom, auto-key, trail, onion settings,
play range, loop) are never written to the animation JSON.

Four examples on the Examples page show the ones that change what plays;
open any of them in the editor to see its tracks:

| Example | Shows |
|---------|-------|
| Hinged Sign | A pivot on the top edge (`originY: 0`), and a pivot outside the box (the lettering turns about the board's edge, `originY: -100`) |
| Light Mixing | `blendMode: 'screen'`: red, green and blue lights add up to white |
| Lift & Glow | Drop-shadow and glow tracks keyed over time |
| Path to Path Morph | A drawn heart morphing into a drawn bolt (a hidden path as the target) and its fill changing with it |

## View zoom and pan

The stage fits the preview area by default. To look closer:

| Action | How |
|---|---|
| Zoom at the cursor | Ctrl/⌘ + wheel, or a trackpad pinch |
| Zoom in / out | Ctrl/⌘ + `+` / `−`, or the − / + buttons in the preview header |
| Fit the stage | Ctrl/⌘ + `0`, or click the percentage |
| 100% (one artboard pixel per screen pixel) | Ctrl/⌘ + `1` |
| Pan | Middle-drag, Space + drag, or the wheel once zoomed in (Shift + wheel pans sideways) |

The percentage shows the real scale of the artboard on screen. Dragging,
resizing, snapping and the pen tool stay exact at any zoom.

Code: `src/editor/utils/view-zoom.ts` (pure zoom-at-cursor maths).

## Auto-key

Turn on **⏺ Auto-key** in the preview header (it turns red). Then moving,
rotating or resizing an element on the stage writes keyframes at the playhead
instead of changing the element's base pose:

- A move keys the `x` and `y` tracks (offsets on the base position).
- A rotate (the round handle) keys the `rotate` track, about the pivot. Shift
  snaps the drawn angle to 15° steps. An animated `rotate` replaces the base
  rotation, so a new track starts from the base rotation.
- A resize keys scales: `scaleX` for a side handle, `scaleY` for the top or
  bottom, both for a corner (or with Shift, which keeps the aspect). An element
  that already animates the uniform `scale` keeps keying `scale`. The opposite
  handle stays where it is drawn, which keys `x` / `y` as well; hold **Alt** to
  scale about the pivot instead (no `x` / `y` keys). A line's or arrow's ends
  are still edited directly.

The base pose at time 0 stays as it was. When a track is created at a later
time, it starts at time 0 from its rest value (no offset, a scale of 1, the
base rotation), so earlier frames look unchanged. A whole drag is one undo step.

Code: `src/editor/utils/auto-key.ts` and
`keyValuesAtPlayhead(target, values, before?, record?)` in the editor store.
The optional `record: false` joins a snapshot the gesture already took.

## Picking lines and paths by their stroke

Lines, arrows and paths are picked by what is drawn, not by their box. A
click within about 10 screen pixels of the stroke (wider for a thick stroke or
an arrow's heads), or inside a filled path, selects them; a click elsewhere in
a diagonal line's box selects what is underneath. This works the same in the
DOM, Canvas and SVG previews and at any zoom.

Code: `src/editor/utils/stroke-hit.ts`.

## Selection handles follow the animation

The resize and rotation handles, a line's end handles and a path's control
points sit on the element as it is drawn at the playhead: moved by its
animated offset or motion path, turned by its rotation, and scaled about its
pivot. The resize cursors turn with the element. Dragging a handle of a
turned or scaled element resizes it along its own sides, and the opposite
handle stays where it is drawn. Edge snapping applies only while the element is
drawn as its base box.

Code: `src/editor/utils/selection-pose.ts` (`poseAt`, `poseToStage`,
`stageDeltaToLocal`, `resizeBox`, `rescalePose`; pure and tested).

## Motion trail

With **〰 Trail** on (the default), the selected element's path over the whole
scene is drawn on the stage as a dashed orange line, with a dot at every
keyframe of its `x`, `y` or motion-path tracks. It is drawn while paused, in
every renderer, under the camera.

Code: `src/editor/utils/trajectory.ts`.

## Onion skin settings

With **🧅 Onion** on (Canvas renderer), the header shows:

- **Frames**: ghosts on each side of the playhead (1, 2, 3, 5 or 8).
- **Spacing**: time between ghosts (40 to 500 ms).
- **Tint**: red ghosts before the playhead, green after, as in most animation
  tools.

See [onion-skinning.md](onion-skinning.md).

## Pivot

The **Pivot** section in Properties sets the point an element rotates and
scales about: a 3×3 grid of presets (corners, edge midpoints, centre) and
exact **Pivot X / Y %** fields. An off-centre pivot is shown as a pink
crosshair on the stage.

A pivot is stored as constant `originX` / `originY` tracks (percent of the
box, one key at time 0). Every adapter already applies them, so a pivot works
in the DOM, SVG and Canvas previews, in exports and in embeds. Choosing the
centre removes the tracks. To animate the pivot, edit the tracks' keyframes
like any other track.

Code: `src/editor/utils/pivot.ts`.

## Parenting

**Parent → Follows** in the properties panel links an element to another
one: the child then moves, turns and scales with its parent, as a hand
follows an arm. It does not take the parent's opacity or colours.

- At rest a child is drawn where it is. It follows the parent's change from
  the parent's own rest: moved, turned (about the parent's pivot) and scaled
  with it. Linking or unlinking therefore never moves anything.
- The child keeps its own tracks; they apply on top, about its own pivot.
- Chains work: a finger on a hand on a forearm.
- Both must be top-level elements, not groups or inside a group, and a link
  may not make a loop. The list offers only elements that qualify. Grouping
  or deleting an element removes the links it is part of.
- With the child selected, its handles sit on its drawing; dragging,
  resizing and rotating it work in its own space, so a drag moves it by the
  drag on screen even under a turned parent.
- It draws the same everywhere: the DOM, SVG and Canvas previews, raster and
  video exports, HTML embeds and exported projects (`data-tinyfly-parent` and
  `data-tinyfly-box`), SVG frame export, and Lottie (each child layer's
  `parent`).
- A parent scaled unevenly (`scaleX` ≠ `scaleY`) while the child is turned
  relative to it would need a skew; the skew is left out.

The link is stored as the child's `parentId`. For engine users the adapters
take it as plain data: `registerTarget(id, el, { rest: { box, parent } })`
for DOM and SVG targets (the parent needs its `box` too), and a `parent`
field on Canvas targets. See the API reference ("Parenting").

Code: `src/adapters/parenting.ts` (the maths), `src/editor/utils/parent-links.ts`
(which links count).

## Blend modes and effects

The **Blend & Effects** section in Properties applies to every element type.

**Blend** sets how the element's colours mix with what is beneath it. The
sixteen CSS blend modes are offered: multiply, screen, overlay, darken,
lighten, colour dodge and burn, hard and soft light, difference, exclusion,
hue, saturation, colour and luminosity. It is stored as an optional
`blendMode` on the element. It applies in the DOM, SVG and Canvas previews,
in raster and video exports (which draw through the Canvas renderer), and in
HTML embeds, and in Lottie export, where it becomes each layer's `bm` (Lottie
numbers the same sixteen modes).

For engine users, Canvas targets take `blendMode` too, and
`@algorisys/tinyfly/adapters` exports `BLEND_MODES`, `isBlendMode`,
`canvasCompositeFor` and `cssBlendFor`
(`src/adapters/blend-mode.ts`).

**Effects** are Blur, Brightness, Glow and a drop shadow (X, Y, blur and
colour). Like the 3D fields, they have no static value: setting one keys it at
the playhead. To animate an effect, move the playhead and set another value.
They use the shared filter pipeline (`src/adapters/filter-utils.ts`), so all
three renderers draw them alike.

## Frame rate, frame stepping, loop and play range

- **Frame rate**: Project Settings → *Frame rate* (12 to 60 fps, default 30).
  It is stored as an optional `canvas.fps` on the project. It sets the frame
  readout (`f45`), the step size, and the starting fps of video, GIF, WebP and
  sprite-sheet exports. Timing stays in milliseconds, so changing it never
  moves a keyframe.
- **Frame stepping**: `,` and `.`, or the ◂| / |▸ buttons, step one frame on
  the frame grid (playback pauses first).
- **Loop**: 🔁 loops editor playback, over the whole scene or the play range.
- **Play range**: **In** / **Out** (keys `I` / `O`) set the start and end at
  the playhead. Playback then stays between them: it wraps when looping, and
  stops at Out otherwise. The range is shaded on the ruler; ✕ clears it.
  Switching scenes clears it.

Code: `src/editor/utils/playback-range.ts`.

## Audio waveforms

Every audio element with a source gets a lane under the time ruler that shows
its waveform: placed at its start time, repeated when it loops, grey when
muted. Click a lane to move the playhead there. Peaks are decoded once per
source with the Web Audio API. A source that cannot be decoded shows
"Waveform unavailable".

Code: `src/editor/utils/waveform.ts`, `src/editor/components/timeline-audio.tsx`.

## Morph into another path

The 🌀 Shape Morph section now offers **Another path…** besides Polygon and
Star. Pick any other path in the scene; with **Fit box** on, its shape is
scaled into this path's box, and with it off, the target keeps its drawn size.
Draw the target with the ✒️ Pen, then hide it.

Code: `src/editor/utils/path-scale.ts` (scales path data, arcs included).

## SVG export of a frame

**More → Export frame as SVG…** downloads the frame at the playhead as a
standalone SVG drawing, named `<project>-<time>ms.svg`, for use in other
vector tools or as a still.

- Rectangles, circles, text, lines, arrows (heads as markers), paths, images
  and groups are drawn with the frame's values: position or motion path,
  rotation and scale about the pivot, fill (gradients too), stroke, stroke
  width, opacity, text and path data. Blend modes are kept as
  `mix-blend-mode`.
- An animated rotate replaces the element's base rotation, as in the preview.
- Elements drawn by code (characters, maps, 3D scenes, code panels, charts),
  video, symbol instances and filter effects (blur, glow, shadow) are left out.
  The editor tells you what was left out.
- Hidden elements are left out. The artboard colour is the background.

For code, `sceneFrameToSvg(elements, values, canvas)` in
`src/editor/utils/svg-frame.ts` returns `{ svg, skipped }` and does not need a
DOM.

## SVG import

**More → Import SVG…** turns an SVG drawing into editable path elements, one
per shape:

- `path`, `rect` (rounded too), `circle`, `ellipse`, `line`, `polyline` and
  `polygon` are imported.
- `transform` attributes (translate, scale, rotate, skew, matrix), nested
  through groups, are applied exactly. Paths are normalised to lines and cubic
  curves, which keep their shape under any affine transform.
- Fill, stroke, stroke width and opacity are read from attributes and `style`,
  and inherited through groups. Gradient and pattern fills become flat grey.
- Text, images, `<use>` references and anything inside `<defs>`, masks and
  clip paths are skipped. The editor tells you how many were skipped.
- The drawing is scaled down to fit the artboard if it is larger (never up)
  and centred. Element names come from the shapes' `id`s, made unique.

The import is one undo step, and the new paths are left selected. Group them
with Ctrl+G to animate them together.

Code: `src/editor/utils/svg-import.ts`.
