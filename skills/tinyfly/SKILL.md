---
name: tinyfly
description: Write animations with tinyfly (@algorisys/tinyfly), the JSON-first animation engine — timelines and tracks, canvas shapes, stick-figure characters acting from beat scripts, surfaces figures act on (code panels, whiteboards, charts, props), teaching figures and headless video. Use when asked to create, edit or fix a tinyfly animation, a stick-figure scene, an animated code walkthrough, a whiteboard lesson, a chart presentation or a tinyfly timeline.
---

# Writing tinyfly animations

Work in this loop: **read the catalog, write, check, look.** Do not guess
names: tinyfly rejects names it does not have, and its errors say which name
was probably meant.

## 1. Read what exists

Run `npx @algorisys/tinyfly capabilities` (add `--json` for data) and read it
before writing anything. It is generated from the installed library: easings,
track kinds, every canvas property with units and ranges, the stick figure's
joints, poses, expressions (moods), gags, gaits, beat actions (and the fields
each needs), dances, flips, hand shapes, the v2 character's builds, hairstyles,
facial hair, glasses, hats, cast, face styles and expressions, the code panel's languages, every surface's
anchors and edits (code, board, chart), camera shots, teaching helpers.

For the how-to, read the docs shipped with the package, at the installed
version: `node_modules/@algorisys/tinyfly/llms.txt` (index), `docs/*.md`, or
`llms-full.txt` (everything). For characters acting on code, boards and
charts, read `docs/acting.md` ("Beat scripts", "Acting on code", "A whole
scene as data", "Whiteboards", "Charts").

At runtime, `describeTarget(target)` says what any target animates (with its
current values) and what it can do; `animatableProperties(target)` gives the
names.

## 2. Write

- Colour anime characters: use `castMember('animeYoungWoman', height)` or any
  of the eight age presets in `ANIME_CAST`. For a custom character use
  `face: { style: 'anime', iris: '#4b7fce', lashes: true, ageLines: 0.6 }`.
  Keep `look` as `clean`, `pencil`, `silhouette` or `illustrated` (inked and
  painted: light-weighted lines, shadow and highlight tones, tuned with
  `illustrated: { light, weight, taper, shadow, highlight }`); anime is a face style.
  Chalk is not a `look` either: it is `sketch: { texture: 'chalk' }` on stick
  figures, `drawnPathTarget`, sketched canvas shapes and `sketchPen` (not v2
  characters), drawn in a light colour over `drawSlate()` in `background`.
  Child's-drawing clothes for stick figures come from `doodleLayers(outfit,
  extra)` with `...DOODLE_FIGURE` in the style; pass your own layers as
  `extra` so they do not replace the outfit's. Key a figure's `draw` prop
  0 → 1 to chalk it in line by line (`drawOn()` for immediate-mode drawing).
  The same `HUMAN_EXPRESSIONS`, blink, gaze, turn, acting and dance fields apply.
- White outlined stick figures: `figure: 'bean'` (or `castMember('beanMan' | 'beanWoman' | 'beanKid' | 'beanBoss' | 'beanDetective' | 'beanStick', height)`)
  draws seamless outlined noodle limbs (`bean: { limbs: 'line' }` for bare lines), a shaped body, big oval eyes
  (`face.style: 'oval'`; `face: { eyeScale, eyeAspect }` sizes them), mittens and cartoon shoes; colour it with
  `bean: { shirt, sleeves, trousers, shoes, tie }`;
  detective gear `bean: { coat, fedora, shades: true }`; `halo` edges line limbs.
  It is always drawn clean; every pose, gait, dance and expression field works on it.
  Household clothes: `bean: { skirt, drape, bangles }` (`skirt` a colour or `{ color, length }`; preset `beanSari`).
- Science explainers (the cosmic kit, docs/cosmic-explainer.md): `drawSkyGradient(ctx, { width, height, sky })`,
  `drawDust` / `drawBokeh` (pass the camera `offset` for parallax), `drawShadedBall`, `drawIsoCube`, `drawHaze`;
  a dive through scale with `drawZoomLevels(ctx, time, { width, height, depth: depthAt(time, keys), levels })`
  (level functions draw at scale 1 around the centre; about `k + 0.35` fills the frame with level k);
  `drawShortCaption(ctx, time, { lines, x, y })` (two words at a time), `drawLabelChip`, `drawCornerNote`.
  Sounds without files from tinyfly/headless: `soundWhoosh`, `soundPop`, `soundThud`, `soundShimmer`,
  `soundTick`, `soundClick`, `soundPad`; pass them to `renderMix` as `{ samples, at, gain }` layers.
- Detective / noir scenes: canvas functions, all pure in time (ms): `drawRain`, `drawBlinds`,
  `drawDarkness` (torch `cones` with `angle` in degrees, `holes`), `drawGlow`, `drawVignette`,
  `lightningFlash`, `lightFlicker`; overlays `drawClueMarker`, `drawEvidenceFolder`, `drawClockFace`,
  `drawTimeChip`, `drawNameCard`, `drawNarrationBox`, `drawSpeechBubble`; a case board as data
  (`caseBoard({ cards, strings, marks })`, `drawCaseBoard(ctx, board, time, { drawCard })` returns the
  marker nib; marks `cross | strike | scribble | circle`). Text and fonts are the caller's.

- Prefer the high-level builders: `scriptTracks()` beats for characters
  (`characterScript(target, who, beats)` for the same beats on a v2
  `character()`, then `hairFollowTracks`), `codePanel()` for code, `whiteboard()` for lessons on a board,
  `chart()` for bar, line, pie and donut charts (several series, a legend, axis
  titles; slices come loose as pieces), `lesson()` and the diagram primitives for teaching
  figures, `cameraTracks()` for camera moves. They produce plain JSON tracks.
- Aim beats at anchors, never guessed coordinates: `code.line(n)`,
  `code.token(n, 'word')`, `code.spot(n, column, width)`, `piece.home`,
  `code.landing(piece, n, column)`.
- Key reactions to the contact times beats report:
  `script.beats[i].contact` / `.release` (wipe a line, fling a word, type text).
- Units: JSON times are milliseconds; the GSAP-style `live` API takes seconds.
  Canvas `x`/`y` tracks are offsets from where a target was placed. Scene y
  grows downward. Angles are degrees.
- Record code-panel edits before `code.ride(tracks, figureId, { ground })`.
- For a figure acting on a surface (code panel, whiteboard, chart), prefer
  `surfaceScript(figureId, { name: surface }, beats, options)`: aim beats at
  named places (`target: { surface: 'board', anchor: 'term:eq:+ 4' }`) and put
  the surface's answer on the beat (`then: { surface, edit, anchor, at: 'release' }`).
  A cue's `at` is a moment name (`start`, `contact`, `release`, `end`), never
  ms; `until` sets its length. It records the edits in beat order and rides
  the figure on bars and lines for you. Use `result.tracks` (figure and
  surfaces). Places name items by id: declare them first (`items`, `data`).
- A figure that starts on the right walking left needs `facing: -1` in the
  script options.
- For native garba or dandiya, use `humanDanceFrame(style, beat, base)` or
  `humanDanceTracks(target, { style, bpm, beats })`; heading stays independent
  of local limb motion. `danceCircleAt` / `danceCircleTracks` coordinate a
  circle's travel, facing, spins and foot plants. Sparse custom keys use base,
  human/hand rest or zero defaults across the loop. Contacts always alternate
  left/right each integer beat, starting left, with stance through 0.6;
  custom keys do not change this. Use `plantFeet: false` and your own
  `plantDanceFoot` contacts for different footwork. Circle bakes require
  `beats`, default to 120 BPM and reject `count` different from target count.
  Render with the same base pose and build: unchanged pose fields are omitted.
  Close whole orbits/routines with whole extra body revolutions too.
  Zero-roll circle bakes
  use `rotateY`; nonzero `pose.roll` keeps heading in pose `turn` (quarter-turns),
  includes roll, and sets `rotateY: 0`, preserving yaw before roll and grounding.
  Supply roll when baking and apply all tracks without adding heading twice.
  Apply both pose and position
  from `plantDanceFoot`; ankle/toe IK preserves authored `leg.*.rotate` hip turn-out.
  `meetDandiya` gives paired strike poses and world-space
  grip/tip segments, with unreachable contacts reported. Construct contact
  characters from the rendered dancers' options to match proportions,
  line width and hands. Scripted dance entry and hand pose transitions use
  `HAND_REST` for missing hand fields, preserving relaxed hands through holds
  and explicit zero values. In a 3D script use
  `{ do: 'spin', turns: 2, for: 1500 }` for full revolutions: `face` takes the
  shortest route, so facing 360° does not spin. A scripted dance stays in
  place; `for` alone derives beats at the BPM, while `beats` with `for` fits
  those beats into the duration. Stick drawing and paired IK are separate
  from native frames and circle bakes. See `docs/dance.md`.
- A figure changes a prop's state through `propSurface(propTarget(…))`
  (`switch` / `set` on `control:door`, `control:lights`; aim at `anchor:NAME`
  or `part:ID`). Walk figures on a prop's front line (a house's
  `anchor:doorstep` y), not on the prop's own `y`, or they pass through its
  walls.
- A house's door hangs on its left edge unless `house({ door: { hinge:
  'right', opens: 'in' } })`; hang it on the side away from the figure and
  grab `anchor:handle` (on the free edge), or the figure opens it from the hinge.
- For objects in the scene (vehicles, trees, houses, furniture, aircraft,
  animals, birds) use the prop presets with `propScript()`; seat figures with
  `propRide()`, tow with `propTow()`. Furniture's anchors are where a figure
  uses it (`seat`, `top`, `mattress`, `handle`, `doorway`); a `wheelchair()`
  is ridden on its `seat` in `RIDING_POSES.wheeling`. A sky or a room is
  `scenery()` / `scenePreset('park')` with `hour`, `wind`, `rain`, `snow` as
  tracks. Aim figure beats at prop anchors
  (`propAt(...).anchor('door')`), and perch birds at them (`branch`, `ridge`).
  `style: 'stick'` draws props as line art. In a 3D scene, place props with
  `rotation: [0, deg, 0]` (`rotateY` is a track) and script them with
  `propScript3D` (`to: [x, z]` metres), not `propScript` (screen px);
  characters there with `characterScript3D` (`say`, `look` too), riders with
  `propRide3D`. A film: `shotTracks` + `transitionAt` / `drawTransition`,
  `cameraMoveTracks`, `lightingPreset`, `ground`, `shadow: true`, `renderMix`;
  `depthBuffer: true` when shapes cut through each other.
- Give a v2 `character()` its look as options, not drawing code: `build`,
  `hair` (`'bob'` or `{ style, color, length }`), `facialHair`, `glasses`,
  `hat`, `ears: true`, `face: { teeth, tongue }`, `feet: 'flat' | 'pointed' |
  'big'`, `outfit: { shirt, trousers, over, shoes }`; or start from
  `castMember('grandma', height)`. A `cane` in a hand or a wheelchair is an
  accessory, not an age. Built-in tops keep thighs behind their hem through turns.
  Custom `layers.parts[id].clip` clips the bare body only, before `over`;
  use `joints.parts[id].order` for garments spanning several parts. Hair and hats
  turn with the head, so one description serves every view; hanging hair swings after a turn or a run when
  you add `hairFollowTracks(target, tracks, who)` after the character's tracks
  (per-frame code: `hairFollow` once, `hairMotionAt(keys, t)` each frame).
  Faces are `HUMAN_EXPRESSIONS` plus the pose
  fields `blush`, `tears`, `sweat` (0–1). Items in hands: `holding`
  (`held.<side>` lets go); hands that meet: `meetHands(kind, a, b)` at
  `meetingSpacing`; a hug: `embrace(a, b)` at `embraceSpacing`; a help-up:
  `helpUp(helper, sitter, progress)` at `helpUpSpacing`. See `docs/character-appearance.md`.
- For recurring characters, make a `persona()` (look, acting, gait, mood,
  stance) and use `persona.script()`; for a move the catalog lacks, write it
  with `defineAction()` rather than hand-keying joints in many places.
- A custom run gait (`defineGait`) needs `flight: true` (airborne at the
  split, grounded as the legs pass) and `give: 20–30` (a bent landing knee),
  or it bounces at the wrong moment on stiff legs. Gait arms hang plumb, so
  `shoulder` is measured from the vertical, not from the leaning chest.
- Human limbs: `swing` and `spread` work at any angle (one combined tilt,
  each bone turning with its parent), so hands meet in front with
  `arm.*.swing: 90` plus a negative `spread` or forearm `bend`, and seated
  knees open with `leg.*.spread`.
- Soft cartoon bodies: `figure: 'organic'` defaults to
  `face.projection: 'volume'` for head turns with hair occlusion, a flatter
  profile face and a nose projecting from above the mouth;
  `face.projection: 'cartoon'` keeps the classic face slide. Optional JSON
  `body` profiles (`torso`, `arm`, `leg`, `neck`) use increasing `{ at, width }`
  from 0 to 1, with half-width fractions of height. For realistic proportions
  use `body.measurements`: `'hourglass' | 'pear' | 'rectangle' |
  'invertedTriangle' | 'round'` or `{ height, bust, underbust?, waist, hip }`
  in any one unit. It shapes width and side depth (bust/seat/belly) at every turn,
  and `torsoFront`/`torsoBack` override the depth. Use `skin` for the whole exposed character;
  `body.fill` overrides it; `'none'` makes exposed body/head/hands outline-only
  in every look. Organic 3D painter ordering promotes only foreground arms to
  torso/leg garment depths, leaving other parts at physical depths.
  `body.outline: { color, width }` changes ink
  independently of anatomy; `body.shading: { mode: 'cel' | 'none', light: [x,y],
  shadow, opacity, highlight }` clips deterministic shading to skin. Start
  from `softCartoonCharacter('youngMan' | 'youngWoman' | 'childBoy' | 'childGirl', options)`
  or custom character options. Child presets have larger relative heads,
  shorter limbs and rounded torsos, with a smaller default height. Override
  `height` without replacing the child proportions. Hands are small natural hands by default; existing
  pose/hand/script/reach/hair APIs drive them. `outfit` follows organic
  anatomy. `outfitPreset('everyday' | 'formal' | 'casual', overrides)` returns
  fresh wardrobe JSON. `outfit.top` selects `tshirt | shirt | blouse | dress`;
  `trouserStyle` selects `plain | jeans | cargo`; `shirt` and `trousers` are
  colour fields. Bottoms, sleeves, collars and tie colours work on every
  actor. Dresses force a skirt in the top colour. `leafOutfit: { top?, color?, accent?, length? }` requires organic
  mode. Use the resolved part order for occlusion: foreground organic arms
  and hands draw together over lower garments.
  Camera-view garment details use `joints.bodyForward` (`z` front visibility,
  `x` side offset), independently of head yaw. `joints.turn` remains authored;
  flat drawing omits that camera axis. The interactive example is
  `/examples/live-organic-characters` and headless
  `examples/headless-video/organic-characters.mjs` and
  `examples/headless-video/child-characters.mjs` examples.

- Maths lessons: `@algorisys/tinyfly/math`. A figure is JSON (`values` +
  `items`); check it with `mathFigure()`; write steps with `mathSteps(lesson,
  'fig', figure)`. Matrices are `[a, b, c, d]` row by row (columns are where î
  and ĵ land). Functions are expression strings, equations TeX in the built-in
  subset; `\val{M.det}` shows a live value. Never name a value `x`, `y`, `t`,
  `opacity` or `scale`. Lesson pages: `<figure data-tinyfly-math>` with
  `tinyfly-math.iife.js`; videos: `mathTarget(figure)`. Calculus: `tangent`
  (`h` makes a secant), `riemann`, `area`, `taylor`; animate `at` / `n` / `to` /
  `order` through number values. Probability: `histogram`, `distribution`,
  `galton`, `scatter`, `bayes`; distributions are data and samples are seeded.
  Discrete: `graph` (searches stepped by `step`), `venn` (set expressions),
  `clock`. AI/ML: `network`, `heatmap`, `contours`, `descent`, `classifier`,
  `kmeans`, each stepped by one value. A presenter: `mathSurface(figure, { x, y })`
  for `surfaceScript` (anchors `tip:ID`, `item:ID`, `term:ID:TEXT`; edits `set`,
  `step`, `drawOn`). 3D loss surface: `lossSurface3D()` gives scene-3d JSON and
  tracks. See `docs/math.md`.
- Editor project JSON: a pivot is `originX` / `originY` tracks in percent of
  the box (50/50 is the centre; one key at 0 makes it constant), not a
  field. `blendMode` (`'multiply'`, `'screen'`, … the CSS names) is a static
  element field, not a track; leave it out for normal. Blur, glow and shadows
  are tracks (`blur`, `glow`, `glowColor`, `shadowX`, …). `canvas.fps` only
  sets the editor's frame readout and export default; times stay in ms. See
  `docs/editor-animation-tools.md`.
- An animated `rotate` replaces an element's base `rotation` (start the track
  from it); `x` / `y` add and scales multiply. Hand-registered DOM/SVG targets
  keep a base rotation with `registerTarget(id, el, { rest: { rotate } })`, or
  `data-tinyfly-rotate="30"` in HTML for the player.
- Load-time values: a keyframe value can be `{ "$ref": "name", "default": v }`
  (set `"formatVersion": 3`); the page passes `values` to `play()` / the
  player. Filled once at load, never per frame; always give a default.
- Parenting: a child element names its parent with `parentId` (an element
  `id`); both stay top-level, with stage `x` / `y` where they are drawn at rest
  (do not make the child's position relative). The child moves, turns and
  scales with the parent's change from its rest; not its opacity.

## 3. Check

Cricket stories use `@algorisys/tinyfly/sports`: `cricketClip` gives owned JSON
scene/timeline/events/result; `cricketCameraTracks` adds pitch, close-up,
overhead, ground orbit or ball-follow camera tracks. Use scene-3d with
`kinds: [characterObjects]` for the existing organic adult/child players.
Formats are `test | odi | t20`; cast `adults | men | children | mixed`; select plays
from `CRICKET_ACTIONS`. Results and arcs are authored teaching examples, not
physics, automatic umpiring or a complete innings. Preserve exact contact keys
and merge the selected camera tracks when exporting. See `docs/cricket.md`,
`/examples/live-cricket-story` and `examples/headless-video/cricket-story.mjs`.
Decision camera views are front-foot, striker-crease and bowler-crease.
Use cricketCameraFraming(clip, view) for owned preset defaults;
cricketCameraReview(clip, view) returns a physical event without seeking.
cricketDecisionOverlay adds optional static crease references, without umpiring.
Camera options pitch (0–89), distance (0.5–2000), fov (10–100 before zoom) and
fixed-view target customize framing. Follow-ball rejects target and rotates its
default offset with yaw; pitch/distance apply there too. Default 75-degree yaw
retains the original offset. Export all camera tracks, including far for distant
framing; the 3D resolver respects animated far. Keep motion/rulings untouched.
For composed plays use `cricketPlay(field, options)` / `cricketPlayClip(options)`.
Separate `delivery: { style, legality }`, `shot`, `finish`, `fielding`,
`context: { freeHit }` and `decision: { dismissal }`. Omitted/null dismissal
means no dismissal; never infer one from motion. Supported candidates are
caught/bowled/lbw/stumped/run-out; no-ball/free-hit protects the first four,
while run-out remains possible. Current illegal free hits carry forward, legal
ones consume context; Test rejects current free-hit context. Retain `play`,
`ruling`, `result`, contact keys and camera tracks in JSON. Keep innings/score/
strike/lesson state in the consuming app. `CRICKET_PLAY_COMPONENTS` discovers
choices; `CRICKET_PLAY_EXAMPLES` provides five examples. Unsupported physical
combinations throw; Wide currently only supports miss/keeper/no finish.
See docs/cricket.md for the combination table. Original sixteen presets remain.
Choose `markingProfile: 'icc-men' | 'icc-women' | 'mcc'` explicitly when
teaching field geography; default ICC men is independent of cast. These are
marking dimensions, not full competition profiles. ODI/T20 ICC areas are
wicket-centred capsules (27.43/23 m radii); Test/MCC have no restriction line.
ICC popping-crease marks extend 7.5 m on either side; MCC minimum is 1.83 m.
`cricketFieldingAreaContains(field, point)` returns true/false/null, with null
for absent metadata/areas. `cricketFieldingPositions`/`cricketFieldingOverlay`
provide owned static setup markers. Do not count null as outside or interpret
point classification as legal whole-player placement. Markers stay at setup
positions; append them to the scene and preserve them in exported JSON.
`CRICKET_FIELDING_POSITIONS` maps the eleven stock fielding IDs to public labels;
scene objects carry them in `name`. `fielder` is Extra cover. Keep eleven fielders,
two on-field batters and two umpires; nine batting teammates wait off-field.
Mid-on is closer to the pitch; long-on is its deeper boundary alternative, not
an extra stock player. For the right-handed striker, +x is off side and −x is
on/leg side. Keeper/slip stand behind the striker; track the actual incoming delivery,
never force their heads toward a screen direction or the camera.
`cricketCameraTracks(clip, { view, zoom })` supports optical zoom 0.25–4
(default 1) for every view, preserving the camera path and story state. Merge
the returned field-of-view track into exported JSON; do not CSS-scale the canvas.
In camera-sorted character rendering, rear hair and hats belong to the head
pass; attaching them to the final body part lets the skin paint over them.
`CRICKET_CASTS` supplies cast labels; `men` uses the existing youngMan organic
preset for every role. Standard actions include camera-independent fielding
attention: bowler during run-up, moving delivery after release and through the
bounce, then the ball after contact/miss. Do not switch to the batter early.
The right-handed guard is side-on with the left hand above the right; preserve
these world-facing poses instead of rotating players toward the camera.
Keeper-bound misses pass on positive x, clear of the native legs and stumps
through every ball segment, including sparse keys and scaled durations. Keep
keeper palm contacts and intentional LBW pad contact.
Wide cameras scale their clipping range for 24–250 m boundaries; equivalent
azimuths use identical geometry. Ball-follow generation samples only the three
ball position channels. Headless output uses `tinyfly video <scene.mjs> -o <output.mp4>`.
Development full-page live previews use local APIs and add-ons; copied pages
and production previews keep versioned CDN bundles.
Keep `defend` in the bat-contact plays, preserving its two-hand downward block
and `contact` event. Pace/spin/no-ball/stumping deliveries pass outside the off
stump before palm collection; geometric checks must include the displayed ball
and stump radii. Preserve bowled's collision and stumping's later wicket break.

- Beat scripts: `npx @algorisys/tinyfly check beats.json` (or `checkBeats()`;
  `scriptTracks()` throws on the same errors). Beats with surface places and
  cues: `checkSurfaceBeats(beats, surfaces)` (`surfaceScript()` throws on the
  same errors).
- Tracks: `checkTracks(tracks, targets)` — unknown targets and properties,
  key order, value kinds and ranges.
- Teaching timelines: `npx @algorisys/tinyfly validate timeline.json --markup figure.svg`.
- Presentations (`createDeck`, `docs/presenting.md`): build with
  `npx @algorisys/tinyfly present index.html -o Talk.html`; it fails when the page
  would still load a file or the network. Check moments with `deck.seek(slide, step, ms)`.

Fix every error; read every warning.

## 4. Look

Render stills and look at them before saying it works:

```bash
npx @algorisys/tinyfly video scene.mjs --stills frames --times 0,800,1600
```

Check that hands meet what they touch, figures face and point the right
way, stand on their floors (and ride bars as they grow), text lands where it
should and nothing leaves the frame. Fix and render again.

For a video that loops, set `loop: true` on the scene and drive every motion
from `frame.time / frame.period` with helpers that repeat exactly (`wobble`,
`loopEase`, `loopNoise`, `nestedZoom`, `beatPulse` on `loopBeats`,
`bubblePath` with `period`; sound via `cutAudioToLoop`), whole turns and
cycles only; then `npx @algorisys/tinyfly video scene.mjs --loop-check` must
say "closes".

### Manga cast and stick-figure arm proportions

- `MANGA_CAST` / `castMember('mangaYoungMan', height)` supply four original young adult presets. `face.shape: 'angular'`, `jawWidth`, `chinWidth`, `jawRoundness`, `eyeScale` and `eyeAspect` customise them; `jawRoundness: 1` softens corners while its default `0` preserves sharp jaws. Keep expressions as pose fields.
- Hair styles `mangaSpikes` and `mangaSweep` use editable `spikes: [{ around, up, length, width }]` in head radii (around in degrees). Hair and clothes can be replaced independently of the face. Spread nested preset face options before changing one field.
- Flowing cartoon styles: `softSweep`, `flowingBob`, `cascadingWaves`. `locks: [{ path, width, follow? }]` are cubic curves: a root plus groups of three `{ around, up, lift? }` points. Around is degrees; up, lift and width are head radii; the root has up 0..1 and lift 0. Edit paths for lock lengths; `length` controls the supporting mass. `follow: 0` pins a lock; `hairFollowTracks` drives flexible locks, including short sweeps, after the same acting/story tracks. `fall: { taper, wave }` softens the hanging mass and `shine` (0..1) adds clean-look highlights.
- Pen head outlines follow yaw/nod/roll; contact bounds and the solid mesh head remain unchanged.
- The original stick figure takes `style.armLength` as a positive finite multiplier (default 1) in its draw, joints and target APIs. Both arm bones scale; hands and other body proportions retain their sizes. The newer human rig retains its `CharacterOptions.armLength`.

### Share an example preview

Catalog examples have an **Open full page** link at `/examples/<id>/full`,
for a full-viewport standalone player in a separate tab. It supports live,
timeline and editable examples, with their controls and scrolling. Use the
normal `/examples/<id>` route for the gallery card and code.
