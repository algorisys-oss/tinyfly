# Building Animations with an LLM

tinyfly is built to be written by code, and that includes code a language
model writes. This page is for you, setting up an assistant (Claude Code,
Cursor, Copilot, a chat window), and for the assistant itself.

The short version: **read the catalog, write, check, look.**

## 1. Read the catalog first

Everything tinyfly can do, read from the library itself:

```bash
npx @algorisys/tinyfly capabilities          # markdown
npx @algorisys/tinyfly capabilities --json   # the same as data
```

It lists the easings, track kinds, every property each canvas shape can
animate (with units and ranges), the stick figure's joints, poses,
expressions, gags, gaits, beat actions, dances, flips and hand shapes, the v2
character's poses, native dances, expressions, builds, hairstyles, facial hair, glasses,
hats and cast, the code panel's languages, every surface's anchors and
edits (code panel, whiteboard, chart), camera shots and the teaching
helpers. It is generated from the code, so it can't
fall behind: **a name in it is accepted, and a name not in it is rejected.**
It is also the last part of `llms-full.txt`.

From code, the same catalog is `capabilities()` (and `capabilitiesMarkdown()`)
in `@algorisys/tinyfly/characters`.

## Props

For objects in a story (vehicles, trees, houses, furniture, aircraft,
animals, birds), use the presets (`car()`, `tree()`, `chair()`, `door()`,
`wheelchair()`, `helicopter()`, `dog()`, `goat()`, `owl()`…) with
`propTarget` and `propScript`; the catalog lists each preset's actions,
controls and anchors, and `checkPropBeats` checks prop beats. Furniture has
the places a figure uses it at as anchors (`seat`, `top`, `mattress`,
`handle`, `doorway`): aim beats at them rather than guessing a spot. For a
sky or a room behind everything use `scenery()` (or `scenePreset('park')`),
whose `hour`, `clouds`, `wind`, `rain` and `snow` are tracks, not a drawing
of your own. `style: 'stick'`
draws any prop as line art to go with stick figures. A bird's `lift` is in
metres: to perch it on a branch or a roof, work the height out from that
prop's anchor (`propAt(tree, frame, 'tree').anchor('branch')`). In a 3D
scene a prop is an object, `{ kind: 'prop', prop: 'car', position, rotation: [0, 90, 0] }` (`rotateY` is a track, not a field),
loaded with `kinds: [characterObjects, propObjects]`; its controls are tracks
on the object. Script it in world metres with `propScript3D` (`to: [x, z]`,
`through: [[x, z], …]`, `face`), not with `propScript`, whose `to` is screen px.
Characters in a 3D scene walk the same way with `characterScript3D`
(`{ do: 'walk', to: [x, z] }`, `pose`, `gag`, `face`, `place`, `say` with a
line, `look` at a point or `'camera'`); a rider is seated with `propRide3D`
and spliced into its script with `spliceTracks`. A film from a 3D scene is a
shot list (`shotTracks`, `transitionAt` + `drawTransition`), camera moves as
tracks (`cameraMoveTracks`, `cameraHandheldTracks`), a mood from
`lightingPreset('dusk')` with `ground()` and `shadow: true` on meshes, and
sound from `renderMix`; draw it with `depthBuffer: true` when shapes cross.
See `docs/props.md` and `docs/scene-3d.md`.

Native garba/dandiya use `humanDanceFrame(style, beat, base)` or
`humanDanceTracks(target, { style, bpm, beats })`, keeping heading independent
of local limb motion. `danceCircleAt` / `danceCircleTracks` coordinate a
formation's x/z travel, facing and foot plants. Sparse clip fields use base,
human/hand rest or zero defaults throughout the loop and JSON bakes.
Contacts alternate left/right each integer beat, starting left, with stance
through 0.6 of the beat; custom keys do not change this. For different
footwork use `plantFeet: false` and your own `plantDanceFoot` contacts.
Circle bakes require `beats` and default to 120 BPM (not the custom style's
tempo); explicit `count` must match the targets. Render with the bake's base
pose and build, since unchanged pose fields are omitted. Whole orbits and
routines close only when the extra body spins also total whole revolutions.
Zero-roll circle bakes use `rotateY`; with nonzero `pose.roll`, they use
pose `turn` (quarter-turns), include roll, and set `rotateY: 0` to preserve
yaw before roll and grounding. Supply roll when baking; apply all tracks
together without adding heading twice. Apply both `pose` and
`position` from `plantDanceFoot`; ankle/toe IK preserves authored `leg.*.rotate`
hip turn-out. `meetDandiya` gives paired poses and 3D
grip/tip segments with a `reached` flag. Build contact characters from the
rendered dancers' options so body proportions, line width and hands match.
Scripted dance entry and hand pose transitions use `HAND_REST` for missing
hand fields, preserving relaxed hands during preceding holds and explicit zeros.
Use `{ do: 'spin', turns: 2,
for: 1500 }` for full rotations: `face` takes the shortest route, so facing
360° does not spin. A script dance stays in place; `for` alone derives its
beat count at the BPM, and `beats` with `for` fits the beats into that duration.
Stick geometry and paired IK are separate from native frames and circle
bakes. See `docs/dance.md`.

## Characters with a look

For cricket tutorials, import `cricketClip`, `cricketCameraTracks` and
`cricketEventAt` from `@algorisys/tinyfly/sports`. The clip is an owned scene,
JSON timeline, timed captions and declared result. Choose `test | odi | t20`,
`adults | men | children | mixed`, and a play from `CRICKET_ACTIONS`. Merge camera
tracks with action tracks; render with scene-3d plus `[characterObjects]`.
The UI is a consumer of these APIs. `orbit` covers the full ground in 360°;
`follow-ball` keys against the same ball tracks. Contacts are sampled exactly,
including two-hand bat grip, release, catch and wicket break. These are authored
demonstrations, not collision-based umpiring or an innings simulator. Do not
infer new outcomes from the illustrative arcs. See `docs/cricket.md` and
`examples/headless-video/cricket-story.mjs`; `/examples/live-cricket-story`
has event seeking and downloadable scene/action/camera JSON.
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
Wide cameras support the full 24–250 m boundary range; equivalent yaw angles
use identical geometry. Ball-follow cameras sample only ball position channels.
Render the headless example with `tinyfly video <scene.mjs> -o <output.mp4>`.
Preserve the defensive block's two-hand blade contact and `contact` event.
Keeper-bound pace/spin/no-ball/stumping paths clear the off stump with the
displayed ball radius included, before palm collection. Keep bowled contact
and the later stumping wicket break intentional when editing these paths.

For original soft cartoon story characters, opt into `figure: 'organic'`.
Its default `face.projection: 'volume'` moves eyes/mouth around the head and
lets hair occlude them, with a flatter profile facial plane and a nose above
the mouth; classic `cartoon` projection remains available. Foreground organic
arms/hands draw together over lower garments, preserving the wrist at the waist.
`body` owns JSON half-width profiles (`torso`, `arm`, `leg`, `neck`): increasing
arrays of `{ at: 0..1, width: fractionOfHeight }` spanning 0 to 1. For a body
in proportion, prefer `body.measurements`: a shape name (`hourglass`, `pear`,
`rectangle`, `invertedTriangle`, `round`) or girths `{ height, bust, underbust?,
waist, hip }` in one unit. It sets the front width, the side depth (bust forward,
seat back) and the leg spacing, so the figure reads correctly at every `turn`.
Don't hand-tune `torso` to fake a side view; `torsoFront`/`torsoBack` set depth. Set `skin`
once for exposed body, head and hands; `body.fill` overrides it.
Use `body.fill: 'none'` for outline-only exposed skin, including both hand
variants in every look. In 3D, only foreground arms use garment depths for
painter ordering; other organic parts retain physical world-object occlusion.
`body.outline: { color, width }` is independent of anatomy. Optional
`body.shading: { mode: 'cel' | 'none', light: [x,y], shadow, opacity, highlight }`
is deterministic and clipped to skin. Defaults include small natural hands.
`softCartoonCharacter('youngMan' | 'youngWoman' | 'childBoy' | 'childGirl', options)`
provides editable original actors; `SOFT_CARTOON_CAST` contains their source
options. Children default to shorter heights, larger head proportions, shorter
limbs and rounded torsos. Override `height` to change size while preserving
their anatomy. Use `outfitPreset('everyday' | 'formal' | 'casual', overrides)`
for owned JSON wardrobe defaults. `outfit.top` is `tshirt | shirt | blouse |
dress`; `trouserStyle` is `plain | jeans | cargo`; `shirt` and `trousers`
remain colour fields. Bottoms are `trousers | shorts | skirt`; sleeves,
collar and tie colour are editable. Dresses force a skirt in the top colour.
All garments are available for every actor. `outfit` adapts to organic contours; organic-only `leafOutfit` accepts
`{ top?, color?, accent?, length? }`. Use the existing `characterScript`,
`characterPoseTracks`, `reachCharacter`, hand pose and `hairFollowTracks`
APIs for motion. Avoid a foreground whole-body overlay. An unrigged PNG
is not a posable character. The interactive example is
`/examples/live-organic-characters`; a headless study is
`examples/headless-video/organic-characters.mjs`. Child proportions and poses
are shown in `examples/headless-video/child-characters.mjs`.

A v2 character's appearance is plain options to `character()`, never drawing
code: `build` (`child`, `tall`, `short`…), `hair` (a style name, or
`{ style, color, length, … }`), `facialHair`, `glasses`, `hat`, `ears: true`,
`face: { teeth, tongue }` (shown when the mouth opens), `feet` (`round`,
`flat`, `pointed`, `big`) and `outfit: { shirt, trousers, over: 'hoodie' |
'cardigan' | 'overalls' | 'sari' | 'apron' | 'labCoat', shoes: 'boots' }`.
Built-in tops hide thighs and trouser roots under their hem during turns;
garments spanning both legs use the resolved body order in camera views too.
Custom camera-view garment details should use `joints.bodyForward` (view-space
body axis: `z` front visibility, `x` side offset), independent of head yaw.
`joints.turn` remains authored; flat joints omit `bodyForward`.
For custom clothes, `layers.parts[id].clip` clips only the bare body before
`over` draws, and `joints.parts[id].order` gives the drawing index.
`castMember('grandpa', 300)` gives a whole ready-made character to start
from. The eight presets in `ANIME_CAST` (`animeBoy`, `animeGirl`,
`animeYoungMan`, `animeYoungWoman`, `animeMan`, `animeWoman`,
`animeOlderMan`, `animeOlderWoman`) work through `castMember` too.
Use `face: { style: 'anime', iris: '#4b7fce', lashes: true, ageLines: 0.6 }`
for coloured expressive eyes and optional creases; this is a face style,
not a `look` value. It uses the same expressions, blink, gaze and turn fields.
White outlined stick figures are `figure: 'bean'` (presets `beanMan`, `beanWoman`,
`beanKid`, `beanBoss`, `beanDetective`, `beanStick` in `BEAN_CAST`): seamless outlined noodle limbs or bare
lines (`bean: { limbs: 'tube' | 'line' }`), a shaped body (`bean.torso` fullness), big oval eyes
(`face.style: 'oval'`, usable on any figure; `face: { eyeScale: 1.2, eyeAspect: 0.8 }` makes them bigger
and rounder), `hands: 'mitten'` and cartoon shoes; colours from
`bean: { shirt, sleeves, trousers, shoes, tie }` or an `outfit` (its tie too); detective gear `bean: { coat, fedora, shades: true }`
(aviators replace the eyes, brows still show); `halo` gives line limbs a pale edge. A bean is always drawn clean.
Household clothes on a bean: `bean: { skirt: '#c2410c' }` (a sari to the ankle) or
`skirt: { color, length: 0.45 }` (a kurta hem; pair it with `trousers`), `drape` (a pallu or dupatta sash)
and `bangles`; preset `beanSari`. The skirt follows the legs (flared standing, along the thighs seated).
For science explainers use the cosmic kit (docs/cosmic-explainer.md): `drawSkyGradient` (one sky per scene),
`drawDust` and `drawBokeh` (always on; pass the camera `offset`), flat-shaded `drawShadedBall`, `drawIsoCube`,
`drawHaze`; a dive through scale with `drawZoomLevels(ctx, time, { width, height, depth: depthAt(time, keys), levels })`
(each level function draws itself at scale 1 around the centre; put each level's arrival on the word that names it);
burned-in `drawShortCaption(ctx, time, { lines, x, y })` and `drawLabelChip`. Sound effects come from
tinyfly/headless (`soundWhoosh`, `soundPop`, `soundThud`, `soundShimmer`, `soundTick`, `soundClick`, `soundPad`)
as `renderMix` layers `{ samples, at, gain }`; no files needed.
For detective / noir scenes use the canvas kit (docs/noir-detective.md): `drawRain(ctx, time, box)`,
`drawBlinds`, `drawDarkness(ctx, { amount, cones: [{ x, y, angle /* degrees */, length, width }], holes })`,
`drawGlow`, `drawVignette`, `drawClueMarker(ctx, time, { x, y, at })`, `drawNameCard(ctx, time, { name, role, at, anchor })`,
`drawNarrationBox(ctx, time, { text, start, end, speaker })`, `drawSpeechBubble(ctx, time, { text, start, end, tail })`,
`drawTimeChip`, `drawClockFace`, `drawEvidenceFolder`, and a case board as data:
`drawCaseBoard(ctx, caseBoard({ x, y, width, height, cards, strings, marks }), time, { drawCard })`
(marks `cross | strike | scribble | circle`; it returns the marker nib). All times are ms and every
function is a pure function of time; never use `Math.random` for rain or grain. Text is yours (any script).
The `look` values are `clean`, `pencil`, `silhouette` and `illustrated`
(inked and painted, tuned with `illustrated: { light, weight, taper, shadow, highlight }`).
Chalk is not a `look`: it is a sketch texture, `sketch: { texture: 'chalk' }`, on stick figures
(`stickFigureTarget` style), `drawnPathTarget`, sketched canvas shapes and `sketchPen`; v2 characters
do not take it. Draw chalk in a light colour over `drawSlate(ctx, { width, height, seed })`, which
goes in `background`; chalk on white paper does not read. For figures drawn as a child draws people
(a box shirt and shorts, a kurta, a dress, ears, a hooked nose, scribbled fingers) use
`layers: doodleLayers({ top, shorts, fill: SLATE_COLOR }, { overHead, front })` with `...DOODLE_FIGURE`
spread into the style (arms from the shirt's top corners, no shoulder arch, ring eyes) and a `shoulderWidth`
of about 0.1–0.15; put your own layers in the second argument, not alongside, or they replace the outfit's.
Its hair is `hairStyle: 'strands' | 'long' | 'bun'`; ring eyes (`eyes: 'ring'`) and `headAspect` are stick
figure style options, not outfit options. To chalk a figure in line by line, key its `draw` prop 0 → 1
(linear) instead of fading `opacity`; `drawOn(ctx, progress, draw)` does it for immediate-mode drawing.
Age is proportions, hair, creases and clothes, never a stoop; a `cane` in a hand or
a `wheelchair()` to ride (`RIDING_POSES.wheeling`) is an accessory any
character can have. Expressions come from `HUMAN_EXPRESSIONS`
and are pose fields, as are the face marks `blush`, `tears` and `sweat` (0–1)
and the close-up fields `pupil`, `lid` and `bulge`, so any face goes with any
action or view; `drawCharacterHead(ctx, who, pose, { x, y, radius })` draws
just the head big, and `face: { nose, inPupil }` adds a nose and a drawing in
the pupils. Hair and hats turn with the head:
don't draw a different hairstyle per view.
`softSweep`, `flowingBob` and `cascadingWaves` provide flowing cartoon hair
with editable cubic `locks: [{ path, width, follow? }]`. Each path is a root
plus groups of three `{ around, up, lift? }` points (degrees around the head,
head radii up/out); the root has up 0..1 and lift 0. `follow: 0` pins a lock.
`length` changes the supporting mass; edit the path to change a lock's length.
These styles work with the same acting and story tracks as other characters.
Hanging hair and flexible locks, including short sweeps, follow motion through
the same API: after the character's tracks add `hairFollowTracks(target, tracks, who)` (or,
posing per frame, `hairFollow` once and `hairMotionAt(keys, t)` each frame)
rather than keying `hair.swing` by hand. Put things in hands with `holding`
(`{ right: 'mug' }`, `{ both: 'parcel' }`; the pose field `held.both` lets go),
and for two characters touching use `meetHands('handshake', a, b)` with the
two standing `meetingSpacing(…)` apart, `embrace(a, b)` for a hug at
`embraceSpacing` and `helpUp(helper, sitter, progress)` for a help-up at
`helpUpSpacing`, never two separate clips. See
`docs/character-appearance.md`.

## Surfaces

Code panels (`codePanel()`), whiteboards (`whiteboard()`), charts
(`chart()`) and props (`propSurface(propTarget(…))`) are surfaces: their places have names (`line:7`,
`token:4:Println`, `text:eq`, `term:eq:+ 4`, `bar:q4`) and their edits are
called by name (`surface.edit('highlight', 'line:4', { at })`). Write a scene
on one with `surfaceScript()`: beats aim at `{ surface, anchor }` and say what
the surface does in answer with `then`, at a moment of the beat (`at:
'contact'`, `'release'`…). A whiteboard's texts and marks and a chart's data
are declared up front, each with an id the places use. The catalog lists each
surface's places and edits. See "A whole scene as data", "Whiteboards" and
"Charts" in `docs/acting.md`.

## Maths

Maths lessons use `@algorisys/tinyfly/math`: write the figure as JSON (`width`,
`height`, `values`, `items`: grid, axes, vector, basis, point, function,
parametric, polygon, line, label, equation), check it with `mathFigure(spec)`,
and write steps with `mathSteps(lesson, 'fig', figure)` (`applyMatrix`,
`drawOn`, `showStep`). Matrices are `[a, b, c, d]` row by row; columns are where
î and ĵ land. Functions are expression strings (`'sin(k x)'`, never JS), and
equations are TeX in the built-in subset (`\frac`, `\sqrt`, `^`, `_`, matrices,
`\val{M.det}` for live values). Do not name a value `x`, `y`, `t`, `opacity`
or `scale`: those belong to the figure's target. The same figure plays in a
lesson page (`<figure data-tinyfly-math>`), an explorable and a video
(`mathTarget`). Calculus items (`tangent`, `riemann`, `area`, `taylor`, a
`point` with `on` and `x`) take numbers or number-value names for `at`, `n`,
`to`, `order`, and publish `\\val{ID.slope}`, `ID.sum`, `ID.value` for TeX. Probability items
(`histogram`, `distribution`, `galton`, `scatter`, `bayes`) take a distribution as data
(`{ kind: 'normal', mean: 'mu', sd: 1 }`) and draw seeded samples, never `Math.random`. Discrete:
`graph` (nodes with `at`, or `tree: { root }`; `search` stepped by `step`), `venn` (`highlight: "(A | B)'"`),
`clock` (`modulus`, `value`). AI/ML: `network` (`flow`), `descent` (`steps`, exact gradient),
`contours`, `heatmap` (`softmax: true` for attention), `classifier` (`epochs`), `kmeans`
(`iteration`); all seeded. For a presenter, `mathSurface(figure, { x, y })` gives the
figure anchors (`tip:basis.i`, `item:ID`, `term:ID:TEXT`, `node:GRAPH:NODE`) and edits
(`set` with `value`, `step` with `to`, `drawOn`) for `surfaceScript` beats. A 3D loss
surface: `lossSurface3D({ expr, start, rate })` returns scene-3d JSON and tracks. See `docs/math.md`.

## Your own behaviours

Write new actions with `defineAction()` (from beats, or as timed pose steps),
new gaits with `defineGait()`, and characters with `persona()`. Pass them where
they are used; `persona.describe()` and `capabilities(version, cast)` list them,
and the checks accept them. See "Your own actions, gaits and personas" in
`docs/acting.md`. In a gait, swinging arms hang plumb whatever the `lean` and
`bend` (so `shoulder` is from the vertical); a run-like gait wants
`flight: true` (airborne with the legs apart, grounded as they pass) and a
knee `give` of 20–30 so it lands on a bent knee.

On the human rig a limb's `swing` and `spread` combine as one tilt, and each
bone turns with the one it hangs from, so both work at any angle: a seated
figure opens its knees with `leg.*.spread`, and arms held forward
(`swing: 90`) bring the hands together with a negative `spread` or forearm
`bend`. (Up to v0.124.0 spread and bend did nothing on a limb swung level.)

## 2. Ask a target what it can do

```js
import { stickFigureTarget, codePanel, describeTarget } from '@algorisys/tinyfly/characters'

describeTarget({ type: 'rect', x: 0, y: 0, width: 80, height: 40 })
// { type: 'rect', properties: [{ name: 'opacity', unit: '0..1', min: 0, max: 1, value: … }, …] }

describeTarget(stickFigureTarget({ x: 200, y: 300 }))
// { kind: 'stick figure', properties: [{ name: 'rightShoulder', unit: 'degrees', description: '…', value: 18 }, …],
//   actions: { walk: '…', grab: 'Steps to where its arm reaches the target …', … } }
```

Custom targets can describe themselves with `about` (`kind`, `summary`,
`props`, `actions`); the stick figure and the code panel do.
`animatableProperties(target)` is just the names.

## 3. Check before you play

Wrong names fail loudly, with the name that was probably meant:

```text
scriptTracks: 2 problem(s) in the beats:
  beat 0: Unknown action "jumpp": did you mean "jump"? Known: walk, bouncy, …
  beat 1: Unknown beat field "expression": did you mean "mood"? Known: do, at, for, …
```

- **Beat scripts**: `scriptTracks()` throws on errors. `checkBeats(beats)`
  returns errors and warnings without throwing, and from the command line:
  `npx @algorisys/tinyfly check beats.json`. For a v2 `character()` use
  `characterScript(target, who, beats, options)`: the same beats and checks,
  compiled for the human body and a `characterTarget` (its `walk`, `walking`
  and `gait` tracks step the gait as it draws); add
  `hairFollowTracks(target, tracks, who)` after it.
- **Tracks**: `checkTracks(tracks, targets)` finds tracks aimed at targets
  that aren't there, properties a target can't animate (`rotation` → `rotate`),
  keys out of time order, values of the wrong kind and values out of range.
- **Code panels** reject unknown languages and remove styles. `token()` throws
  when a line doesn't have the word.
- **Teaching timelines**: `npx @algorisys/tinyfly validate timeline.json --markup figure.svg`.
- **Presentations** ([presenting.md](presenting.md)): `npx @algorisys/tinyfly present index.html -o Talk.html`
  fails when the page would still load a file or the network. Check moments
  with `deck.seek(slide, step, ms)`.

## 4. Look at it

An animation that compiles can still look wrong. Render frames and look at
them before calling it done:

```bash
npx @algorisys/tinyfly video scene.mjs --stills frames --times 0,800,1600,2400
npx @algorisys/tinyfly video scene.mjs --loop-check   # a looping video: does the frame at the duration match the first?
```

A model that can read images should look at the PNGs: is the hand on the
word, does the figure stand on the line, does the text land where it should?
Fix, render again.

**A video that loops** (Shorts, Reels): say `loop: true` on the scene and
make every motion a function of `frame.time / frame.period` that repeats
exactly: `wobble`, `loopEase`, `loopNoise` for motion, `nestedZoom` for a
zoom that steps one level per loop, `bubblePath` with `period`, `beatPulse`
on a tempo from `loopBeats`, and `cutAudioToLoop` for the sound. Whole
numbers of turns and cycles only; `--loop-check` must say "closes". See the
Loops chapter of `docs/video-rendering.md`.

## The rules that trip models up

- **Milliseconds in JSON, seconds in the GSAP-style API.** Timeline keyframes
  and beats are ms; `live.to(el, { duration: 1 })` is seconds.
- **Canvas `x`/`y` tracks are offsets** from where the target was placed, not
  positions. A beat script's `to` is a scene x, and its tracks are offsets
  from `from` (and `ground` for y).
- **A pivot is a track, a blend mode is a field.** In editor project JSON
  the point an element turns about is `originX` / `originY` (percent of its
  box; one key at time 0 for a constant), while `blendMode: 'multiply'` sits
  on the element itself. `canvas.fps` never changes timing: keyframes stay
  in ms. See [Editor Animation Tools](editor-animation-tools.md).
- **An animated `rotate` replaces an element's base `rotation`; it does not
  add to it.** `x` / `y` are offsets and `scaleX` / `scaleY` multiply, but a
  `rotate` track on an element with `rotation: 30` should start from 30. With
  no `rotate` track the base rotation is kept under other animated
  transforms in every renderer. A DOM or SVG target registered by hand keeps
  it with `registerTarget(id, el, { rest: { rotate: 30 } })`; in HTML, write
  `data-tinyfly-rotate="30"` next to the inline `rotate(…)`.
- **Motion blur is an export setting, not a track.** For headless video set
  `motionBlur: { samples: 8 }` on the scene; for your own exporter wrap the
  frame callback with `withMotionBlur(renderFrame, { samples, fps })`. Do not
  fake it with extra keyframes or opacity trails.
- **A value the page decides goes in a `$ref` token, not in code.** For a
  distance or colour known only where the animation plays (the viewport width,
  a brand colour), write `{ "$ref": "viewportWidth", "default": 400 }` as the
  keyframe value, set `"formatVersion": 3`, and have the page pass
  `play(el, json, { values: { viewportWidth: innerWidth } })`. Always give a
  `default`. Tokens are filled once at load; there are no expressions.
- **Parenting is a link, not nesting.** In editor project JSON a child names
  its parent with `parentId` (the parent's element `id`); both stay top-level,
  in stage coordinates, where they are drawn at rest. The child follows the
  parent's change from the parent's rest (move, turn about the parent's pivot,
  scale), plus its own tracks; opacity is not inherited. Do not subtract the
  parent's position from the child's `x` / `y`. Hand-registered targets need
  `rest: { box }` on both ends and `parent` on the child (Canvas: a `parent`
  field).
- **Scene y grows downward.** A floor higher up the screen has a smaller y.
- **Walk figures in front of props, not through them.** A prop stands on its
  middle; its front comes forward of that. Use its front line as the
  figure's `ground` (a house's `anchor:doorstep`).
- **Open a door from its handle side.** A house's door hangs on its left edge
  by default; a figure coming from the left opens it from the hinge. Hang it
  on the far side (`house({ door: { hinge: 'right', opens: 'in' } })`) and aim
  the grab at `anchor:handle`, not `anchor:door`.
- **Angles are degrees.** Stick-figure arms: 0 hangs down, 90 straight out,
  180 straight up; in profile the left arm's forward is negative.
- **A character's look is data, and names are checked.** `hair: 'bob'`, not
  a drawing in `layers`; a style name not in the catalog throws (`hair:
  unknown style`). Side names (`at: 'left'`, `arm.left`) are the character's
  own: from the front its left is on screen right.
- **Aim beats at anchors, not guessed numbers**: `code.line(7)`,
  `code.token(3, 'var')`, `code.spot(2, 8, 4)`, `piece.home`.
- **Key reactions to contact times.** Beats that touch something report
  `result.beats[i].contact` (and `release`): wipe the line, fling the word or
  type the text at those times.
- **Record panel edits before `code.ride()`**, which reads the moves they make.
- **Or write it all as data with `surfaceScript`**: name places
  (`target: { surface: 'code', anchor: 'token:3:var' }`) and put the surface's
  answer on the beat (`then: { surface: 'code', edit: 'fling', anchor: 'token:3:var', at: 'release' }`).
  A cue's `at` is a moment name (`start`, `contact`, `release`, `end`), never
  ms. It records the edits and rides the lines for you, in beat order.

## Set up your assistant

The npm package ships everything an agent needs, at the version installed:

```text
node_modules/@algorisys/tinyfly/
  llms.txt              the index
  llms-full.txt         every doc, the course and the capability catalog
  docs/*.md             the docs
  skills/tinyfly/SKILL.md
```

**Claude Code**: copy the skill into your project and it loads when you ask
for an animation:

```bash
mkdir -p .claude/skills && cp -r node_modules/@algorisys/tinyfly/skills/tinyfly .claude/skills/
```

**Other agents** (Cursor, Copilot, Codex, Aider): point them at the skill
from your `AGENTS.md` or rules file:

```markdown
When writing tinyfly animations, follow node_modules/@algorisys/tinyfly/skills/tinyfly/SKILL.md.
```

**A chat window**: paste the output of `npx @algorisys/tinyfly capabilities`,
or link `llms-full.txt`.

### Manga faces and original stick-figure proportions

`MANGA_CAST` supplies four original young adult presets through `castMember`.
`face.shape: 'angular'`, `jawWidth` and `chinWidth` shape the projected pen head;
`jawRoundness: 1` rounds cheek/chin corners (default `0` preserves sharp jaws).
`eyeScale` and `eyeAspect` shape anime eyes. Hair and outfit overrides remain
independent; spread the preset's face when changing one nested field.
`mangaSpikes` / `mangaSweep` contain editable `hair.spikes` tufts as JSON
(`around` degrees, `up` scalp height, `length` and `width` head radii).
The solid mesh head and contact bounds retain their existing geometry.
For the original stick figure use `style.armLength` (positive finite, default 1)
in `drawStickFigure`, `stickFigureJoints` or `stickFigureTarget`; it changes
both arm segments, with hands and the rest of the body keeping their sizes.

### Full-page example previews

Catalog cards offer **Open full page** at `/examples/<id>/full`: a shareable
new-tab player using the same standalone HTML as Copy code. Live demos,
timeline examples and editable sample scenes play with their own controls
and scrolling, without the gallery panels. Use these URLs when sharing an
example for visual review.
Development live previews load the local browser API and required add-ons, so
unpublished APIs work before release. Production previews and copied pages
keep the versioned CDN URLs.
