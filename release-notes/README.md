# Release Notes

This directory contains release notes for each version of tinyfly.

## Format

Each release has its own markdown file named `v{MAJOR}.{MINOR}.{PATCH}.md`.

Release notes follow [Keep a Changelog](https://keepachangelog.com/) conventions:

- **Added** - New features
- **Changed** - Changes in existing functionality
- **Deprecated** - Soon-to-be removed features
- **Removed** - Removed features
- **Fixed** - Bug fixes
- **Security** - Vulnerability fixes

## Versioning

tinyfly follows [Semantic Versioning](https://semver.org/):

- **MAJOR** - Incompatible API changes
- **MINOR** - Backwards-compatible new features
- **PATCH** - Backwards-compatible bug fixes

## Releases

| Version | Date | Highlights |
|---------|------|------------|
| [v0.136.0](v0.136.0.md) | 2026-12-23 | Drawing on, line by line: `drawOn()` for any canvas drawing and the stick figure `draw` prop; the chalk examples chalk the family in |
| [v0.135.0](v0.135.0.md) | 2026-12-23 | Figures drawn the way a child draws people: `doodleLayers()` (box shirt and shorts, kurta, dress, ears, nose, fingers, hair styles, bindi), `DOODLE_FIGURE`, stick figure `eyes: 'ring'`, `headAspect`, `shoulderDrop`, `shoulderLine`; the chalk examples show the whole family |
| [v0.134.0](v0.134.0.md) | 2026-12-23 | Chalk on a slate: `sketch: { texture: 'chalk' }` for grainy chalk strokes (faces too), `pen.stroke()`, `drawSlate()`; a chalk-slate video example and web example |
| [v0.133.1](v0.133.1.md) | 2026-12-21 | WebGL adapter: half-transparent targets composite correctly, now tested on a real GPU context; DOM adapter `applyState` 20–30% faster |
| [v0.133.0](v0.133.0.md) | 2026-12-21 | Groups draw the same in every preview, export and embed; load-time values (`{ "$ref": name, "default": v }` filled by `values`); freehand brush; motion blur for GIF/WebP/MP4 export (`withMotionBlur`) |
| [v0.132.1](v0.132.1.md) | 2026-12-21 | Fix: the artboard no longer scrolls when an element hangs past its edge, so rotating with the handle turns by the angle dragged and the drawing stays in place |
| [v0.132.0](v0.132.0.md) | 2026-12-21 | Parenting between elements (Parent → Follows; adapters take `rest: { box, parent }`); Export frame as SVG; Lottie blend modes and layer parents; lines and paths picked by their stroke; clicking an auto-keyed element selects it |
| [v0.131.0](v0.131.0.md) | 2026-12-21 | Selection handles on the animated pose; auto-key for resize (scaleX/scaleY); base rotation kept under animated transforms in DOM, SVG and HTML embeds (`registerTarget(…, { rest })`) |
| [v0.130.1](v0.130.1.md) | 2026-12-20 | Examples for the editor animation tools (Hinged Sign, Light Mixing, Lift & Glow, Path to Path Morph); fill and stroke tracks on paths, lines and arrows recolour the drawing |
| [v0.130.0](v0.130.0.md) | 2026-12-20 | Editor animation tools: stage zoom/pan, auto-key, motion trails, pivots, blend modes and effects, frame stepping, play range, audio waveforms, path-to-path morph, SVG import |
| [v0.129.0](v0.129.0.md) | 2026-11-19 | Presentations: `@algorisys/tinyfly/present` (`createDeck`, a scene per slide, presenter window, countdowns, `DeckState`) and `tinyfly present` for one offline HTML file |
| [v0.128.0](v0.128.0.md) | 2026-11-18 | Comedy cartoon look: bigger, rounder oval eyes (`eyeScale`/`eyeAspect`), a tie on the bean figure, `buildScene` props inked to match the characters |
| [v0.127.1](v0.127.1.md) | 2026-11-17 | The Cosmic Dive live example (a dive through scale with the cosmic kit, play or scrub); when a zoom level covers the frame |
| [v0.127.0](v0.127.0.md) | 2026-11-17 | Cosmic explainer kit (gradient skies, dust and bokeh, flat-shaded shapes, zoom through scale in portals, short captions, label chips) and sound effects from numbers; `renderMix` takes samples |
| [v0.126.0](v0.126.0.md) | 2026-11-16 | House doors hang on either edge and swing out or in, with a `handle` anchor; Home Time's figure opens the door from the handle side |
| [v0.125.0](v0.125.0.md) | 2026-11-16 | No gimbal lock in the human rig: spread and forearm bend work on limbs swung forward (seated knees open, hands meet in front); bones turn in their parent's frame |
| [v0.124.0](v0.124.0.md) | 2026-11-16 | Natural gaits: the run lands on a bent knee and flies with its legs apart, arms hang plumb under a lean, reaches move the short way; `flight` and `give` gait fields |
| [v0.123.0](v0.123.0.md) | 2026-11-07 | Noir and detective kit: rain, blinds, torch-lit darkness, clue markers, name cards, narration, speech bubbles and a case board; bean household clothes (skirt, drape, bangles) |
| [v0.122.0](v0.122.0.md) | 2026-11-06 | Bean figures: `figure: 'bean'` white outlined stick figures with seamless outlines, bare-line limbs, big oval eyes, mittens and cartoon shoes |
| [v0.121.0](v0.121.0.md) | 2026-10-16 | A loss surface in 3D: lossSurface3D builds scene-3d JSON with a ball rolling down the descent path |
| [v0.120.0](v0.120.0.md) | 2026-10-16 | Characters present maths figures: `mathSurface` anchors and edits for `surfaceScript` |
| [v0.119.1](v0.119.1.md) | 2026-10-16 | ML figures treat a NaN or infinite epochs / iteration / steps / flow as 0 |
| [v0.119.0](v0.119.0.md) | 2026-10-16 | Maths animations: AI/ML (neural networks, gradient descent, attention heatmaps, decision boundaries, k-means) |
| [v0.118.0](v0.118.0.md) | 2026-10-16 | Maths animations: discrete maths (graph searches, recursion trees, Venn diagrams, clock arithmetic) |
| [v0.117.0](v0.117.0.md) | 2026-10-16 | Maths animations: probability and statistics (seeded histograms, distributions, Galton board, CLT, Monte Carlo π, regression, Bayes) |
| [v0.116.0](v0.116.0.md) | 2026-10-16 | Maths animations: `@algorisys/tinyfly/math` with linear algebra, calculus, a built-in TeX subset, lesson embeds, explorables and videos |
| [v0.115.0](v0.115.0.md) | 2026-10-15 | Illustrated character look: light-weighted ink, brush-tapered strokes and painted shadow and highlight tones |
| [v0.114.0](v0.114.0.md) | 2026-10-14 | Organic body shapes and measurements with side-view bust, seat and belly depth |
| [v0.113.0](v0.113.0.md) | 2026-10-13 | Decision-focused cricket cameras, configurable framing and crease references |
| [v0.112.0](v0.112.0.md) | 2026-10-13 | Composable cricket plays, independent legality/free-hit context and authored decisions |
| [v0.111.0](v0.111.0.md) | 2026-10-13 | Cricket marking profiles, corrected restriction areas and setup overlays |
| [v0.110.0](v0.110.0.md) | 2026-10-13 | Cricket gaze/stance, male cast, field labels, reachable controls, review zoom and rear-hair coverage |
| [v0.109.0](v0.109.0.md) | 2026-10-13 | Reusable cricket stories, organic adult/child players, 16 plays and a 360° ground camera |
| [v0.108.0](v0.108.0.md) | 2026-10-13 | Organic story characters; adult/child presets, editable formal/casual clothing and corrected face/hand turns |
| [v0.107.1](v0.107.1.md) | 2026-10-12 | Softer angular cheeks and chin; hair, ears and beards clip to the actual face outline without white gaps |
| [v0.107.0](v0.107.0.md) | 2026-10-12 | Flowing cartoon hairstyles: scalp-attached cubic locks, tapered ends, individual flexibility, highlights and an animated eight-view gallery example |
| [v0.106.1](v0.106.1.md) | 2026-10-12 | Clothing coverage during turns: thighs behind tops, wider waists and consistent shared-garment ordering in camera views |
| [v0.106.0](v0.106.0.md) | 2026-10-12 | Open full page for all catalog examples: shareable new-tab players with controls, independent scrolling and a full viewport |
| [v0.105.0](v0.105.0.md) | 2026-10-12 | Young adult manga cast, angular jaws and adjustable eyes, pointed 3D hair tufts, editor and gallery controls; original stick-figure arm proportions |
| [v0.104.0](v0.104.0.md) | 2026-10-12 | Eight colour anime cast presets across ages, expressive iris eyes, editable facial details, editor controls and an animated gallery example |
| [v0.103.0](v0.103.0.md) | 2026-10-12 | Native garba (two/three clap) and dandiya, circle formations with planted toes and independent facing/spins, paired stick-tip contacts, timed signed full spins and dance actions in 3D scripts, native dances in both editor menus |
| [v0.102.0](v0.102.0.md) | 2026-10-11 | A film from a 3D scene as data: a software depth buffer; shots with cuts, crossfades, dips and wipes, camera moves as tracks, a handheld shake, letterbox and safe areas; skies, blob shadows, a ground and lighting presets with mood tracks; characters that speak and look at each other, staging spots; a sound mix with ducking; motion blur, supersampling and ProRes output |
| [v0.101.0](v0.101.0.md) | 2026-10-11 | Loops that close: `loop: true` scenes checked before they render; periodic helpers (`wobble`, `loopEase`, `loopNoise`, `torusNoise`); similarity transforms and `nestedZoom` for Droste pictures; close-up faces (`pupil`, `lid`, `bulge`, a nose, `drawCharacterHead`, a drawing in the pupil) and `curve(keys)(x)`; zoom blur and dive lines; Penrose triangle and stairs in 2D and 3D; raw meshes, animatable fogged outlines, camera roll and a near fade in 3D; metaballs, drips, bubbles and squash; sound cut to the loop (`cutAudioToLoop`, `beatPulse`, `audioEnvelope`) |
| [v0.100.0](v0.100.0.md) | 2026-10-11 | The world around the characters: on-stage editing in the Canvas and SVG previews; beat scripts that reach with the v2 body's own hands and feet; hugs and help-ups (`embrace`, `helpUp`); hoodies, cardigans, overalls, saris and boots; furniture with the places a figure uses them at, a wheelchair and a cane (accessories, not an age); `scenery()` skies and rooms with `scenePreset`; seven more animals and birds that grip a perch; teeth, a tongue and foot shapes; a Chart element in the editor; two gallery cards |
| [v0.99.0](v0.99.0.md) | 2026-10-11 | Characters in motion: hair that swings after a turn or a run (`hairFollowTracks`), animals' ears that lay back; beat scripts for v2 characters (`characterScript`) and an AI prompt bar that writes them; pie and donut charts, several series and axis titles; props as floors and loose parts; rider driving and cycling poses; boards in a handwriting font with a ruled theme and bending arrows; a Code element, a Beats box and props in the 3D palette in the editor; four gallery cards |
| [v0.98.0](v0.98.0.md) | 2026-10-09 | Character appearance: 34 hairstyles, 20 facial-hair styles, glasses, hats and ears as data that turn with the head; builds, clothes and a recurring cast (`castMember`); blush, tears, sweat and 12 more expressions; held items, `meetHands` and everyday poses; animals lie down, birds glide; three gallery cards; images in the docs viewer |
| [v0.97.0](v0.97.0.md) | 2026-10-08 | Props as surfaces: `propSurface()` (places `anchor:NAME`, `part:ID`, `control:NAME` that follow the prop; `set` and `switch` edits), so a figure opens a door or switches lights on; Home Time demo; walk figures on a prop's front line |
| [v0.96.0](v0.96.0.md) | 2026-10-08 | Surfaces: figures act on more than code. Named places (`line:7`, `term:eq:+ 4`, `bar:q4`) and edits by name; `surfaceScript` for whole scenes as JSON (`then` cues at contact or release, `carry`); `whiteboard()` and `chart()` (bars a figure rides as they grow); Board Lesson and Chart Talk demos; fix: a figure starting left that never turns is drawn facing left |
| [v0.95.0](v0.95.0.md) | 2026-10-07 | Props (vehicles, trees, houses, aircraft), animals (horse, dog, cat, cow) and birds that act from beats and turn toward the camera; in 3D scenes: props and characters scripted in world metres, riders, depth order, lit by the scene, a mesh look exact with WebGL2 |
| [v0.94.0](v0.94.0.md) | 2026-10-07 | Your own behaviours: `defineAction()` (from beats or timed pose steps), `defineGait()`, `persona()` (look, acting style, gait, mood, stance, own actions), the `go` action; Code Review demo with two personas |
| [v0.93.0](v0.93.0.md) | 2026-10-07 | Figures act on code (`codePanel`: leap, point, swipe, grab, throw, kick, put, write, push, ride; wipe/fly/blur deletes); made for LLMs: `tinyfly capabilities`, did-you-mean `check`/`checkBeats`/`checkTracks`, `describeTarget`, docs, `llms-full.txt` and an agent skill in the package |
| [v0.92.0](v0.92.0.md) | 2026-10-06 | Character builds in the editor (slim, kid, broad, curvy, stocky, sliders); native v2 motion: `bend` line of action, `humanGaitPose`, `humanGag`, used by the editor's gags and walks |
| [v0.91.0](v0.91.0.md) | 2026-10-06 | Acting in the editor (style, gags, walks, lines), `drawingRate` as a timeline setting, the cartoon zip, script effect cues, camera helpers from the characters entry; front-on flips mirror correctly facing left |
| [v0.90.0](v0.90.0.md) | 2026-10-06 | Story tools: line of action (`bend`), gaits with personality, lip-sync from text (Latin and Devanagari), beat scripts (`scriptTracks`), camera shots (`cameraTracks`, `camera` and `overlay` in video scenes); the Hindi pencil story acted; Cartoon Acting gallery card |
| [v0.89.0](v0.89.0.md) | 2026-10-06 | Cartoon acting: `actTracks()` adds wind-ups, overshoot, overlap, eyes that lead and blink, moving holds and jump squash to key poses; gags as data; speed lines, dust puffs and impact stars; drawing on twos (`drawingRate`) |
| [v0.88.0](v0.88.0.md) | 2026-10-05 | Light trails: `trailSamples` and `drawTrail` for comets and light streaks on any 2D canvas; `line` and `trail` objects in 3D scenes, sorted by depth; `frame.stateAt` for video scenes |
| [v0.87.0](v0.87.0.md) | 2026-10-05 | `tinyfly video --loop-check` and stills at chosen frames; a deterministic bloom glow for video and any 2D canvas; emissive 3D materials |
| [v0.86.2](v0.86.2.md) | 2026-10-05 | README: tinyfly is in beta; breaking changes are kept to a minimum and listed in the release notes |
| [v0.86.1](v0.86.1.md) | 2026-10-05 | Fix: ink outlines in 3D scenes (Canvas 2D) no longer get nicked on subdivided meshes; the todo gains Phase 35, viral loops |
| [v0.86.0](v0.86.0.md) | 2026-10-05 | A WebGL2 renderer for 3D scenes (`@algorisys/tinyfly/scene-3d/webgl`): a depth buffer, light per pixel, ink outlines and see-through meshes, checked in Chromium, Firefox and WebKit; a Canvas 2D / WebGL2 switch in the orbit demo |
| [v0.85.0](v0.85.0.md) | 2026-10-05 | A 🧊 3D Scene element in the editor: add shapes, characters and lights, key their transforms, dance characters from the playhead, pick camera views and cut between cameras, without code; drawn in previews and every export |
| [v0.84.0](v0.84.0.md) | 2026-10-05 | Characters in 3D scenes: v2 characters stand, dance and flip in scenes, seen by any camera, in their pen looks in perspective or as solid figures, with ground shadows (`characterObjects`, `drawCharacterInView`, `skeletonInView`); scene-3d object kinds |
| [v0.83.0](v0.83.0.md) | 2026-10-05 | 3D, first steps: 3D scenes (`@algorisys/tinyfly/scene-3d`: cameras, lights, meshes and extruded SVG paths as JSON, toon / smooth / flat shading, ink outlines, fog, camera cuts, on a plain canvas and in Node video); CSS-style 3D in every renderer with true perspective on Canvas and WebGL; quaternion slerp tracks and `vec3` / `quat` / `mat4`; editor 3D fields; a 3D examples pill; GSAP's 3D names in gsap-compat |
| [v0.82.0](v0.82.0.md) | 2026-10-05 | Glides and the moonwalk: dances travel (`DanceMove.travel`, `danceTravel()`, `danceTravelTrack()`) with the planted foot staying put; a Popping style (side glide, moonwalk, forward glide, toe stand); characters facing left dance the mirror image (`mirrorHumanPose()`); gallery live demos show all their controls |
| [v0.81.0](v0.81.0.md) | 2026-10-05 | Dancing in the editor, in time with the music: Character Dance and Flip at playhead; audio tempo detection (`detectTempo`), tap tempo, beat lines and numbered bars, keyframes snap to beats; turned-out knees, foot turn-out and natural / gloved hands with mudras on characters |
| [v0.80.0](v0.80.0.md) | 2026-10-05 | The stick figure dances: ten styles as data in beats (disco, hip hop, breaking, jazz, K-pop, Bollywood, Bhangra, Bharatanatyam with mudras, Charleston, tap with tap sounds); flips, leaps and full splits; wrists, ankles, turned-out feet, finger hands, `spin` and `rise`; the Dance Floor gallery card |
| [v0.79.0](v0.79.0.md) | 2026-10-04 | Cartoon hands: a poseable hand rig in 3D (14 shapes, left/right, four or five fingers, every look); a natural drawing hand with `handAt()` (glides between strokes, enters and leaves); opt-in gloves on characters; a Hindi Pencilmation story example |
| [v0.78.0](v0.78.0.md) | 2026-10-03 | Animated maps: OpenStreetMap tiles or an offline world outline (also in pencil), a camera that flies in, pins that drop, routes that draw on; the editor's 🗺 Map element with a one-click trip; a separate maps CDN add-on |
| [v0.77.0](v0.77.0.md) | 2026-10-03 | Characters v2 (milestone 1): one skeleton in 3D drawn flat, turnarounds front to back, contact with any body part, reaching, clean / pencil / silhouette looks, stick and fluid figures, the editor's Character element; model sheets |
| [v0.76.0](v0.76.0.md) | 2026-10-02 | Dressed, more natural stick figures: an organic default look (tapered limbs, hands and feet, planted feet, `classic` keeps 0.75), joints without drawing, costume and prop layers, shoulders, ¾ turn, sitting, ground contact; headless custom targets get the frame time |
| [v0.75.0](v0.75.0.md) | 2026-10-02 | Pencilmation-style animation: pencil sketch with line boil, erasing, squash and stretch, rubber-hose limbs, the animator's hand, Write On for every shape |
| [v0.74.1](v0.74.1.md) | 2026-09-27 | The stick figure walks properly: legs scissor, feet stay planted |
| [v0.74.0](v0.74.0.md) | 2026-09-27 | Facial expressions: eyes, brows, gaze and mouth shapes, 18 named expressions |
| [v0.73.0](v0.73.0.md) | 2026-09-27 | The stick figure in the browser bundle, a Stick Figure gallery card, Narrated Scene uses the rig |
| [v0.72.0](v0.72.0.md) | 2026-09-27 | A poseable stick figure (`tinyfly/characters`), narration timed from recorded clips, stills taken mid-line |
| [v0.71.0](v0.71.0.md) | 2026-09-27 | Video from code: render a scene to MP4 without a browser, code-drawn canvas targets, narration timing, captions |
| [v0.70.2](v0.70.2.md) | 2026-09-19 | The previous and next step buttons now look like a pair |
| [v0.70.1](v0.70.1.md) | 2026-09-15 | Full screen on short landscape screens puts the controls beside the drawing |
| [v0.70.0](v0.70.0.md) | 2026-09-15 | Full screen for teaching figures: the Fullscreen API, or an overlay on iPhone |
| [v0.69.0](v0.69.0.md) | 2026-09-15 | Scenarios: several timelines on one teaching figure, chosen by options, a slider or SVG hotspots |
| [v0.68.1](v0.68.1.md) | 2026-09-15 | Docs: script-tag examples pinned to the current release, with a test that keeps them there |
| [v0.68.0](v0.68.0.md) | 2026-09-15 | Course: hero canvas, magnetic button and smooth scrolling steps; warnings in lessons; Copy as page / Open in editor; course in llms-full.txt; `new Stage({ onWarning })` |
| [v0.67.1](v0.67.1.md) | 2026-09-14 | Footer credit: SDD by Rajesh Pillai at Algorisys Technologies |
| [v0.67.0](v0.67.0.md) | 2026-09-14 | Studio: More → Export Animation Document (elements + tracks in one file, for apps such as YappyDraw) |
| [v0.66.1](v0.66.1.md) | 2026-09-14 | Fix: typing in the Property panel's text fields no longer loses focus after each character ([#1](https://github.com/algorisys-oss/tinyfly/issues/1)) |
| [v0.66.0](v0.66.0.md) | 2026-09-14 | `tinyfly.iife.js` includes teaching embeds (`data-tinyfly-auto`, controls, `mountAll`), +3 kB gzipped |
| [v0.65.0](v0.65.0.md) | 2026-09-14 | Steps and captions in the studio (Steps lane, step inspector, M / [ / ]); embed fixes from the first rollout (Reveal row, empty caption strip, shared global), `stepFormat`, `data-markers` |
| [v0.64.0](v0.64.0.md) | 2026-09-14 | Teaching animations: markers and captions, a stepping player (initial frame, reduced motion, play-when-visible), step controls with questions, one-script declarative embeds, `tinyfly/teach` primitives, `npx tinyfly validate` / `render`, SVG paint fix, `formatVersion`, SRI |
| [v0.63.0](v0.63.0.md) | 2026-09-14 | GSAP parity: native elastic / bounce / back / steps eases, `live.utils` + seeded random + `repeatRefresh`, keyframes, grid staggers, rotation dragging, `scrollBatch` / `scrollTo`, horizontal scrollers, `pinSpacing: false`; React / Vue / Svelte / Solid hooks; faster morphing; first npm release |
| [v0.62.0](v0.62.0.md) | 2026-09-14 | Timeline callbacks and control (`call`, `addPause`, `tweenTo`, `onRepeat`, `onReverseComplete`, tween callbacks in timelines, `delayedCall`, `killTweensOf`); `onUpdate` sees the current frame; Ganesh Chaturthi Poster showcase |
| [v0.61.0](v0.61.0.md) | 2026-09-14 | `live.smoothScroll()`: eased wheel scrolling with `data-speed` / `data-lag` parallax on the real scroll position, so triggers and pins keep working |
| [v0.60.0](v0.60.0.md) | 2026-09-14 | The course is complete: 9 modules, 64 checked steps up to an award-style landing page; per-element stagger fixed; Ganesh Chaturthi showcase; Copy JSON in the studio |
| [v0.59.0](v0.59.0.md) | 2026-09-14 | Refreshing any page works on Hostinger (`.htaccess`) and other hosts; editor moves to `/studio` (`/app` redirects); Learn: Foundations module (animation as data) |
| [v0.58.0](v0.58.0.md) | 2026-09-14 | Interactive course at `/learn` (module 1: GSAP-style API, 10 checked steps); a shareable page for every example at `/examples/<id>` |
| [v0.57.0](v0.57.0.md) | 2026-09-14 | Scroll trigger `snap`, `markers` and `containerAnimation`; `live.imageSequence`; `live.pageTransition` with shared elements; CustomEase / CustomBounce / CustomWiggle; `onUpdate` fires while scrubbing |
| [v0.56.0](v0.56.0.md) | 2026-09-13 | Landing page at `/` built with tinyfly, editor at `/app` (lazy routes); resize-proof values (`invalidate`, function values, `autoSplit`); `live.context` / `live.matchMedia` with a real reduced-motion mode; `live.quickTo`; brand mark with animated beta badge; MIT license; WebKit passes e2e |
| [v0.55.0](v0.55.0.md) | 2026-09-13 | Award-site motion on `live`: `scrollTrigger` with pinning, `splitText`, `drawSVG`, springs with momentum, shared-element Flip, object targets and ticker; Agency Landing Page showcase; `llms.txt` and complete docs; exporters moved to `tinyfly/export` (engine 26.8 → 15.8 KB gz) |
| [v0.54.1](v0.54.1.md) | 2026-09-13 | Cross-browser checks (`npm run e2e`, Chromium + Firefox pass all 19); SVG content now rotates and scales in place in every adapter |
| [v0.54.0](v0.54.0.md) | 2026-09-13 | Flip for live elements (shuffle, filter, layout switch, expand, smooth interrupts); editor samples for text, inertia and morph; exported text colour fixed |
| [v0.53.0](v0.53.0.md) | 2026-09-13 | Engine work for the GSAP demos: motion paths (`align`, `autoRotate`) and shape morphing (`morphSVG`) seeded text scrambling/typing, and inertia with draggable throws from `live`; a real path parser; fixes chained tweens on one property hiding each other |
| [v0.52.0](v0.52.0.md) | 2026-09-13 | Integrate like GSAP — `live.to()` plays on real elements, one `<script>` bundle with a `tinyfly` global, concurrent tweens compose on one element, package prepared for npm; Samples and Gallery merged into one Examples page |
| [v0.51.0](v0.51.0.md) | 2026-09-12 | First GSAP performance comparison — ~3x slower per frame, adapter is 75% of the cost; colour memoisation and lazy adapter allocation; one optimisation measured worse and reverted |
| [v0.50.1](v0.50.1.md) | 2026-09-12 | Browser-testing fixes — pre-existing IndexedDB data loss (projects stopped saving once the canvas had content), springs not overshooting at small scales, scroll preview invisible |
| [v0.50.0](v0.50.0.md) | 2026-09-12 | Spring presets (Pop, Drop, Slide, Wobble, Settle) via a widened PresetTrack union; runtime-stagger evidence gate resolved — it is a file-size win (~15x), not a speed one |
| [v0.49.0](v0.49.0.md) | 2026-09-12 | Spring authoring in the editor — Add Spring, feel presets, stiffness/damping/mass sliders, settle time and overshoot badge, auto-extending scene |
| [v0.48.0](v0.48.0.md) | 2026-09-12 | Scroll animation becomes authorable — scroll-scrub preview in the editor, overlapping-track warnings, springs in the curve editor, shared snapping, scroll gallery examples |
| [v0.47.0](v0.47.0.md) | 2026-09-12 | Closes the GSAP gap — scroll drivers, deterministic springs, drag/pointer layer, FLIP, WebGL adapter, and a GSAP-flavoured authoring API (`tinyfly/gsap-compat`) |
| [v0.46.2](v0.46.2.md) | 2026-07-31 | Consistency pass — skipped auto-save now retries itself; track-label width has one definition instead of four (fixes mobile hit-testing) |
| [v0.46.1](v0.46.1.md) | 2026-07-31 | Data-loss fix — auto-save died after the first scene/project switch, so projects could reopen with an empty canvas |
| [v0.46.0](v0.46.0.md) | 2026-07-31 | Editable scene duration + auto-extend past the end; timeline ruler aligned with the keyframe lanes; end-of-scene marker |
| [v0.45.4](v0.45.4.md) | 2026-07-22 | Docs refresh — web help & README now cover every feature (pen, shapes, morph, camera, snapping, onion, sprite) |
| [v0.45.3](v0.45.3.md) | 2026-07-22 | Pen-tool polish — points snap to grid/guides/elements; Alt drags a corner (cusp) |
| [v0.45.2](v0.45.2.md) | 2026-07-22 | Pen-tool polish — drag existing anchors/handles to adjust points and curves mid-draw |
| [v0.45.1](v0.45.1.md) | 2026-07-22 | Pen-tool polish — Backspace undoes the last point; first-anchor close-hover cue |
| [v0.45.0](v0.45.0.md) | 2026-07-22 | Pen tool — ✒️ click/drag to draw custom bezier paths; completes Phase C |
| [v0.44.0](v0.44.0.md) | 2026-07-22 | Sprite-sheet export — every frame in one PNG grid + JSON metadata for game engines |
| [v0.43.0](v0.43.0.md) | 2026-07-22 | Shape morphing — 🌀 tween one path into another; engine-level path interpolation, renders everywhere |
| [v0.42.0](v0.42.0.md) | 2026-07-22 | Phase C: polygon & star shapes — ⬡/★ parametric shapes (sides/points/inner %), resizable, export everywhere |
| [v0.41.0](v0.41.0.md) | 2026-07-22 | Rulers & draggable guides — 📏 pull guide lines out of the rulers; elements snap to them |
| [v0.40.0](v0.40.0.md) | 2026-07-22 | Resize snapping — the dragged edge/corner snaps to grid/elements/artboard (Shift-aspect-lock disables) |
| [v0.39.0](v0.39.0.md) | 2026-07-22 | Grid & snapping — ▦ grid overlay + 🧲 snap dragged elements to grid/edges/centre with pink guides |
| [v0.38.0](v0.38.0.md) | 2026-07-22 | Onion skinning — 🧅 faint ghost frames before/after the playhead (Canvas renderer) |
| [v0.37.0](v0.37.0.md) | 2026-07-22 | On-stage camera pan (✋ Pan drag) + a dedicated 🎥 Camera lane at the top of the timeline |
| [v0.36.0](v0.36.0.md) | 2026-07-22 | Camera inspector — pan/zoom/rotate the stage from the Property Panel, keyframed at the playhead |
| [v0.35.1](v0.35.1.md) | 2026-07-22 | Camera demo samples (Push In, Pan Across, Orbit Reveal) in a new Camera category |
| [v0.35.0](v0.35.0.md) | 2026-07-22 | Camera everywhere — Canvas/SVG previews, raster export, and embeds (single + multi-scene) |
| [v0.34.0](v0.34.0.md) | 2026-07-22 | Phase B starts: Camera — animate pan/zoom/rotate of the whole stage (DOM preview) |
| [v0.33.0](v0.33.0.md) | 2026-07-22 | Multi-scene sequence embeds animate symbols too (sequencer runs nested timelines) |
| [v0.32.0](v0.32.0.md) | 2026-07-22 | Animated symbols in single-scene embeds — the player runs each instance's nested timeline |
| [v0.31.1](v0.31.1.md) | 2026-07-22 | Symbol instances now render in the SVG preview too (were DOM + Canvas only) |
| [v0.31.0](v0.31.0.md) | 2026-07-22 | Top toolbar: More overflow menu + merged the two Export buttons (one row, no wrapping) |
| [v0.30.0](v0.30.0.md) | 2026-07-22 | Collapsible Elements/Tracks/Library panels + working timeline resizer (real range on short windows) |
| [v0.29.0](v0.29.0.md) | 2026-07-22 | Reclaim top vertical space: collapsible AI prompt bar, auto-hiding scene bar, slimmer header |
| [v0.28.4](v0.28.4.md) | 2026-07-22 | Fix: Dope Sheet track list now scrolls (was clipping rows) |
| [v0.28.3](v0.28.3.md) | 2026-07-22 | Timeline Expand button now truly maximizes (hides preview) for a full timeline view on any window height |
| [v0.28.2](v0.28.2.md) | 2026-07-22 | Fix demo animation (missing box element) + timeline pane clipping its rows on short windows |
| [v0.28.1](v0.28.1.md) | 2026-07-22 | Taller/resizable/persistent timeline pane + one-click Expand (fixes the cramped bottom pane) |
| [v0.28.0](v0.28.0.md) | 2026-07-22 | Symbols animate in export — GIF/WebP/MP4 bake in a symbol's nested animation and swaps (lip-sync) |
| [v0.27.0](v0.27.0.md) | 2026-07-22 | Symbol swap (lip-sync) — a swap set + swapIndex track animates which symbol an instance shows |
| [v0.26.0](v0.26.0.md) | 2026-07-22 | Symbols render everywhere — instances flatten into raster export, embeds, thumbnails, and the Canvas preview |
| [v0.25.0](v0.25.0.md) | 2026-07-22 | Nested symbol playback — a symbol's own timeline animates inside every instance, synced to the scene playhead |
| [v0.24.0](v0.24.0.md) | 2026-07-22 | Symbol edit-in-place: double-click an instance to edit the symbol; a breadcrumb + save-to-definition so all instances update |
| [v0.23.0](v0.23.0.md) | 2026-07-22 | Symbols + Library (Phase A): convert selection to a reusable symbol, place instances, DOM-preview rendering |
| [v0.22.0](v0.22.0.md) | 2026-07-22 | Box-select in both timeline views, a curve Overlay (shared-axis) mode, and per-scene tab thumbnails |
| [v0.21.0](v0.21.0.md) | 2026-07-22 | Timeline zoom & scroll (both views), value-holding keyframe add, and a beginner-first docs overhaul |
| [v0.20.0](v0.20.0.md) | 2026-07-22 | Curves (graph) timeline editor — eased curves, 2D point drag, draggable easing handles; horizontal-overflow white-strip fix |
| [v0.19.1](v0.19.1.md) | 2026-07-22 | Live gallery thumbnails (refresh while editing) and a complete file-format reference for integrations |
| [v0.19.0](v0.19.0.md) | 2026-07-22 | My Animations gallery (IndexedDB persistence, thumbnails, open/duplicate/delete) and collapsible side panels |
| [v0.18.0](v0.18.0.md) | 2026-07-22 | Name your export file (all five formats, sanitized, defaults to the project name) and a BETA badge |
| [v0.17.0](v0.17.0.md) | 2026-07-22 | Real raster export (animated GIF fixed, new animated WebP, deterministic MP4 via WebCodecs); project artboard background; reload-doesn't-play fix |
| [v0.16.0](v0.16.0.md) | 2026-07-18 | AI animation generation (prompt → editable timeline; OpenAI/Gemini/Anthropic, BYO key) and Esc-closes-any-dialog |
| [v0.15.0](v0.15.0.md) | 2026-07-11 | Video export fidelity: object-fit (cover/contain) + rounded corners for image/video layers |
| [v0.14.0](v0.14.0.md) | 2026-07-11 | Video export composites image & video layers (device screens captured, seeked in sync) |
| [v0.13.0](v0.13.0.md) | 2026-07-11 | Unified undo/redo across the timeline and scene elements (drags collapse to one step) |
| [v0.12.0](v0.12.0.md) | 2026-07-11 | MP4/WebM video export, stroke write-on on the DOM renderer, and a resizable preview/timeline split |
| [v0.11.0](v0.11.0.md) | 2026-07-11 | Device-frame preset (Phone/Landscape/Tablet with a rounded video screen) and a reload-button version chip |
| [v0.10.0](v0.10.0.md) | 2026-07-11 | Canvas-aware preview (any aspect ratio, e.g. vertical 9:16) and a "Draw · Guess · Repeat" promo sample |
| [v0.9.0](v0.9.0.md) | 2026-07-08 | Fit-to-view preview stage and a full-window Maximize mode |
| [v0.8.0](v0.8.0.md) | 2026-07-08 | Keyframe multi-select, copy/paste, and batch delete |
| [v0.7.0](v0.7.0.md) | 2026-07-08 | Video element and audio/video in embeds (player auto-syncs media) |
| [v0.6.0](v0.6.0.md) | 2026-07-08 | NPM engine package, CDN player bundle, audio/video sync, shine on all renderers |
| [v0.5.0](v0.5.0.md) | 2026-07-08 | Animatable filters (blur/glow/drop-shadow) and text shine sweep |
| [v0.4.0](v0.4.0.md) | 2026-07-08 | Text animation: per-letter stagger, typewriter, clip/mask reveal; sidebar scrollbar fixes |
| [v0.3.1](v0.3.1.md) | 2026-07-07 | Fix double scrollbar on the editor left panel |
| [v0.3.0](v0.3.0.md) | 2026-07-07 | Algorisys product showcase samples, version-chip hard reload |
| [v0.2.0](v0.2.0.md) | 2026-02-08 | Scene transitions, multi-scene sequencer, documentation, in-app docs viewer |
| [v0.1.0](v0.1.0.md) | 2026-02-04 | Initial release with core engine, editor, and player |

## Contributing

When preparing a release:

1. Create a new file `v{version}.md` in this directory
2. Follow the template format from existing releases
3. Update the releases table above
4. Tag the release in git: `git tag v{version}`
