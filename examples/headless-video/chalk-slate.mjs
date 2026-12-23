/**
 * A chalk drawing on a slate that comes to life, rendered without a browser:
 *
 *   npx tinyfly video examples/headless-video/chalk-slate.mjs
 *
 * The slate gets a ground, a sun and a house. A father with a thick
 * moustache and a walking stick is chalked in line by line, then the mother
 * and daughter beside him, and his son comes out of the house, waving. The father scolds him,
 * stick raised; the son droops and the others look worried. Then the
 * moustache starts to twitch, the father bursts out laughing, and they all
 * cheer. A duster wipes the slate, leaving the usual chalky ghost behind.
 *
 * - `sketch: { texture: 'chalk' }` draws every stroke as chalk: a faint haze
 *   with grainy, broken lines over it. It works wherever a sketch style does:
 *   stick figures (faces included), drawnPathTarget, sketchPen.
 * - A stick figure's `draw` prop (0..1) draws it on line by line, in the order
 *   its strokes are drawn; drawOn() does the same for any canvas drawing.
 * - drawSlate() paints the slate with its old smudges. The wipe at the end
 *   paints it again, a little see-through, over the swept part.
 * - doodleLayers() dresses the figures the way a child draws people: a box
 *   shirt and shorts for the boy, a kurta for the father, dresses for the
 *   mother (hair in a bun, a bindi) and daughter (long hair), ears, hooked
 *   noses, scribbled fingers and hair. `eyes: 'ring'` draws each eye as a
 *   small circle with a dot, and `headAspect` gives the father a long head. The moustache and the stick are this scene's
 *   own layers, added after them. All are drawn with the figure's pen, so they
 *   boil and look like chalk too.
 */
import {
  circlePath,
  DOODLE_FIGURE,
  doodleLayers,
  drawnPathTarget,
  drawSlate,
  headPoint,
  SLATE_COLOR,
  EXPRESSIONS,
  POSES,
  poseTracks,
  sketchPen,
  stickFigureTarget,
  strideLength,
} from '@algorisys/tinyfly/characters'

const W = 1280
const H = 720
const GROUND = 590
const CHALK = '#f1efe6'
const SLATE = { width: W, height: H, seed: 4, smudge: 0.6 }
/** Every chalk line in the scene: the texture is what makes it chalk. */
const chalk = (seed) => ({ texture: 'chalk', roughness: 2.5, boil: 6, seed })

// Timing, ms.
const DRAW_GROUND = [200, 1400]
const DRAW_SUN = [900, 2000]
const DRAW_HOUSE = [1500, 3000]
/** The family is drawn in one after another, line by line. */
const DRAW_DAD = [3000, 4500]
const DRAW_MUM = [4500, 5800]
const DRAW_SIS = [5800, 6800]
const KID_WALK = [7000, 9200]
const SCOLD = 9800
const TWITCH = [11600, 12800]
const LAUGH = 12900
const CHEER = 14400
const WIPE = [16200, 17800]
const END = 18800

// ── The drawing on the slate ────────────────────────────────────────────────

const groundPath = []
for (let x = 50; x <= 1230; x += 60) groundPath.push({ x, y: GROUND + Math.sin(x * 0.021) * 4 })

const SUN = { x: 840, y: 110, r: 52 }
/** Short rays around the sun, each its own stroke, drawn one after another. */
const RAYS = 9
const rays = Array.from({ length: RAYS }, (_, i) => {
  const angle = (i / RAYS) * Math.PI * 2 + 0.3
  const from = SUN.r + 16
  const to = SUN.r + 42
  return [
    { x: SUN.x + Math.cos(angle) * from, y: SUN.y + Math.sin(angle) * from },
    { x: SUN.x + Math.cos(angle) * to, y: SUN.y + Math.sin(angle) * to },
  ]
})

// A house the way a child draws one: walls and roof in one go, then a door.
const HOUSE = { left: 1000, right: 1200, top: 400, peak: 290 }
const housePath = [
  { x: HOUSE.left, y: GROUND - 2 },
  { x: HOUSE.left, y: HOUSE.top },
  { x: (HOUSE.left + HOUSE.right) / 2, y: HOUSE.peak },
  { x: HOUSE.right, y: HOUSE.top },
  { x: HOUSE.left - 4, y: HOUSE.top + 2 },
  { x: HOUSE.right, y: HOUSE.top },
  { x: HOUSE.right, y: GROUND - 2 },
]
const doorPath = [
  { x: 1076, y: GROUND - 2 },
  { x: 1076, y: 490 },
  { x: 1128, y: 490 },
  { x: 1128, y: GROUND - 2 },
]

const drawn = (path, seed, options = {}) =>
  drawnPathTarget({ path, lineWidth: 6, color: CHALK, hand: false, sketch: chalk(seed), ...options })

// ── The two figures ─────────────────────────────────────────────────────────

/** How far the moustache's ends are lifted at `time`: a quick twitch while he tries not to laugh. */
function twitch(time) {
  if (time >= TWITCH[0] && time <= TWITCH[1]) return Math.abs(Math.sin(((time - TWITCH[0]) / 1000) * Math.PI * 7)) * 0.16
  if (time > LAUGH && time < CHEER + 600) return 0.1
  return 0
}

/** A thick chalk moustache under the nose. */
function moustache(ctx, joints, time, pen) {
  if (!pen) return
  const head = joints.head
  const lift = twitch(time)
  const top = (head.eyeY + head.mouthY) / 2 + 0.1
  ctx.lineWidth = joints.lineWidth * 1.1
  // A thick, nearly straight bar that pokes out past the cheeks, as a child
  // draws a moustache; stacked strokes make it thick. Its ends lift a little
  // when it twitches.
  for (const dy of [0, 0.05, 0.1]) {
    for (const side of [-1, 1]) {
      const at = (x, y) => headPoint(head, head.faceX + side * x, top + dy + y)
      pen.line([at(0, 0.03), at(0.5, 0.02 - lift * 0.4), at(0.95, -0.04 - lift)])
    }
  }
}

/** The father's walking stick, along his right hand: a straight shaft with a crook at the top. */
function stick(ctx, joints, _time, pen) {
  const hand = joints.hands.right
  const angle = joints.handAngle.right
  // Pointing down, the stick stops at the ground; raised, it is its full length.
  const down = Math.sin(angle)
  const length = Math.min(joints.height * 0.42, down > 0.2 ? (joints.feetY - hand.y) / down : Infinity)
  const along = (d) => ({ x: hand.x + Math.cos(angle) * d, y: hand.y + Math.sin(angle) * d })
  const crook = { x: hand.x - Math.cos(angle) * 18 + Math.sin(angle) * 16, y: hand.y - Math.sin(angle) * 18 - Math.cos(angle) * 16 }
  ctx.lineWidth = joints.lineWidth * 0.9
  pen?.line([along(length), along(-14)])
  pen?.curve([along(-14), { x: (along(-14).x + crook.x) / 2 - 6, y: crook.y - 8 }, crook])
}

const DAD = { x: 420, height: 360 }
/** The boy steps out of the house's door and walks over. */
const KID = { from: 1102, to: 850, height: 220 }

const dad = stickFigureTarget({
  x: DAD.x,
  y: GROUND,
  style: {
    height: DAD.height,
    headSize: 0.36,
    // A long head and thin lines, as in a child's drawing; DOODLE_FIGURE gives
    // ring eyes and arms that come out at the shirt's top corners.
    headAspect: 1.2,
    ...DOODLE_FIGURE,
    color: CHALK,
    lineWidth: 5,
    headFill: 'none',
    shoulderWidth: 0.11,
    sketch: chalk(11),
    // A long kurta with a V neck, as a child draws a father; the moustache and stick are this scene's own.
    layers: doodleLayers({ top: 'kurta', fill: SLATE_COLOR, hair: 5 }, { overHead: moustache, front: stick }),
  },
})

const kid = stickFigureTarget({
  x: KID.from,
  y: GROUND,
  style: {
    height: KID.height,
    headSize: 0.42,
    facing: -1,
    ...DOODLE_FIGURE,
    color: CHALK,
    lineWidth: 4.5,
    headFill: 'none',
    shoulderWidth: 0.15,
    sketch: chalk(23),
    // A box of a shirt and shorts, the legs coming out from under them.
    layers: doodleLayers({ top: 'shirt', shorts: true, fill: SLATE_COLOR, hair: 7, wildHair: true }),
  },
})

// The mother and the daughter stand by on the left and watch it all.
const MUM = { x: 240, height: 320 }
const SIS = { x: 110, height: 200 }

const mum = stickFigureTarget({
  x: MUM.x,
  y: GROUND,
  style: {
    height: MUM.height,
    headSize: 0.34,
    ...DOODLE_FIGURE,
    color: CHALK,
    lineWidth: 4.5,
    headFill: 'none',
    shoulderWidth: 0.09,
    sketch: chalk(31),
    // A long dress nearly to the ankles, hair in a bun, a bindi.
    layers: doodleLayers({ top: 'dress', length: 0.3, fill: SLATE_COLOR, hairStyle: 'bun', bindi: true }),
  },
})

const sis = stickFigureTarget({
  x: SIS.x,
  y: GROUND,
  style: {
    height: SIS.height,
    headSize: 0.42,
    ...DOODLE_FIGURE,
    color: CHALK,
    lineWidth: 4,
    headFill: 'none',
    shoulderWidth: 0.12,
    sketch: chalk(37),
    // A short dress and long hair framing her face.
    layers: doodleLayers({ top: 'dress', fill: SLATE_COLOR, hairStyle: 'long', ears: false }),
  },
})

/** Standing as a child draws people: arms held a little out from the body. */
const STAND = { ...POSES.rest, leftShoulder: 16, rightShoulder: 16 }
/** In a flared dress the arms stand further out, clear of its sides. */
const STAND_DRESS = { ...POSES.rest, leftShoulder: 28, rightShoulder: 28 }

// ── Timeline ────────────────────────────────────────────────────────────────

/** A track of [time, value, easing?] keys. */
const track = (target, property, keys) => ({
  id: `${target}-${property}`,
  target,
  property,
  keyframes: keys.map(([time, value, easing]) => ({ time, value, ...(easing ? { easing } : {}) })),
})

/** `draw` from 0 to 1 over [start, end]. */
const drawOn = (target, [start, end]) => track(target, 'draw', [[start, 0], [end, 1, 'ease-in-out']])

const kidStrides = (KID.from - KID.to) / strideLength(KID.height)
const raySpan = (DRAW_SUN[1] - DRAW_SUN[0]) / 2 / RAYS

const timeline = {
  id: 'chalk-slate',
  config: {
    duration: END,
    // Where each step of the story starts; a still is taken in the middle of each.
    markers: [
      { id: 'drawing', time: 0 },
      { id: 'father', time: DRAW_DAD[0] },
      { id: 'mother', time: DRAW_MUM[0] },
      { id: 'daughter', time: DRAW_SIS[0] },
      { id: 'son-arrives', time: KID_WALK[0] },
      { id: 'scold', time: SCOLD },
      { id: 'twitch', time: TWITCH[0] },
      { id: 'laugh', time: LAUGH },
      { id: 'cheer', time: CHEER },
      { id: 'wipe', time: WIPE[0] },
      { id: 'end', time: WIPE[1] },
    ],
  },
  tracks: [
    drawOn('ground', DRAW_GROUND),
    drawOn('sun', [DRAW_SUN[0], DRAW_SUN[0] + (DRAW_SUN[1] - DRAW_SUN[0]) / 2]),
    ...rays.map((_, i) => {
      const start = DRAW_SUN[0] + (DRAW_SUN[1] - DRAW_SUN[0]) / 2 + i * raySpan
      return drawOn(`ray${i}`, [start, start + raySpan])
    }),
    drawOn('house', [DRAW_HOUSE[0], DRAW_HOUSE[1] - 500]),
    drawOn('door', [DRAW_HOUSE[1] - 500, DRAW_HOUSE[1]]),

    // The father, mother and daughter are chalked in line by line (`draw` 0 → 1,
    // at an even speed); the boy comes out of the door and walks over.
    track('dad', 'draw', [[0, 0], [DRAW_DAD[0], 0], [DRAW_DAD[1], 1]]),
    track('mum', 'draw', [[0, 0], [DRAW_MUM[0], 0], [DRAW_MUM[1], 1]]),
    track('sis', 'draw', [[0, 0], [DRAW_SIS[0], 0], [DRAW_SIS[1], 1]]),
    track('kid', 'opacity', [[0, 0], [KID_WALK[0], 0], [KID_WALK[0] + 600, 1, 'ease-out']]),
    track('kid', 'x', [[KID_WALK[0], 0], [KID_WALK[1], KID.to - KID.from, 'ease-out']]),
    track('kid', 'walk', [[KID_WALK[0], 0], [KID_WALK[1], kidStrides, 'ease-out']]),
    track('kid', 'walking', [[KID_WALK[0], 1], [KID_WALK[1] - 250, 1], [KID_WALK[1], 0]]),

    // Father talks while he scolds, and laughs out loud later.
    track('dad', 'talk', [[SCOLD + 200, 0], [SCOLD + 300, 1], [SCOLD + 1500, 1], [SCOLD + 1600, 0], [LAUGH, 0], [LAUGH + 100, 1], [CHEER - 200, 1], [CHEER, 0]]),

    ...poseTracks('dad', [
      { time: 0, pose: STAND, expression: 'neutral' },
      { time: KID_WALK[1] - 300, pose: STAND, expression: { lookX: 1 } },
      // Scolding: stick raised at the boy, brows down.
      { time: SCOLD, pose: 'point', expression: 'angry', easing: { type: 'back', mode: 'out' } },
      { time: TWITCH[0], pose: 'point', expression: 'angry' },
      // Trying to keep a straight face…
      { time: TWITCH[0] + 400, pose: STAND, expression: { smile: 0.1, browTilt: -0.3, lookX: 1, leftEye: 0.6, rightEye: 0.6 }, easing: 'ease-in-out' },
      { time: TWITCH[1], pose: STAND, expression: { smile: 0.3, browTilt: 0, lookX: 1, leftEye: 0.4, rightEye: 0.4 } },
      // …and failing.
      { time: LAUGH, pose: { headTilt: -14, lean: -8 }, expression: 'joyful', easing: { type: 'back', mode: 'out' } },
      { time: CHEER, pose: 'cheer', expression: 'joyful', easing: 'ease-out' },
      { time: WIPE[0], pose: 'cheer', expression: 'joyful' },
    ]),
    // The mother and daughter: pleased, then worried by the scolding, then laughing with him.
    ...poseTracks('mum', [
      { time: 0, pose: STAND_DRESS, expression: 'happy' },
      { time: SCOLD, pose: STAND_DRESS, expression: 'happy' },
      { time: SCOLD + 400, pose: { headTilt: 8 }, expression: { ...EXPRESSIONS.worried, lookX: 1 }, easing: 'ease-in-out' },
      { time: TWITCH[1], pose: { headTilt: 4 }, expression: { smile: 0.2, lookX: 1 }, easing: 'ease-in-out' },
      { time: LAUGH + 200, pose: STAND_DRESS, expression: 'joyful', easing: 'ease-out' },
      { time: CHEER + 200, pose: 'cheer', expression: 'joyful', easing: { type: 'back', mode: 'out' } },
      { time: WIPE[0], pose: 'cheer', expression: 'joyful' },
    ]),
    ...poseTracks('sis', [
      { time: 0, pose: STAND_DRESS, expression: 'happy' },
      { time: SCOLD, pose: STAND_DRESS, expression: 'happy' },
      { time: SCOLD + 300, pose: 'surprised', expression: { ...EXPRESSIONS.scared, lookX: 1 }, easing: 'ease-out' },
      { time: TWITCH[1], pose: STAND_DRESS, expression: { smile: 0, lookX: 1 }, easing: 'ease-in-out' },
      { time: LAUGH + 300, pose: STAND_DRESS, expression: 'joyful', easing: 'ease-out' },
      { time: CHEER + 100, pose: 'jump', expression: 'joyful', easing: { type: 'back', mode: 'out' } },
      { time: CHEER + 600, pose: 'cheer', expression: 'joyful', easing: 'ease-in-out' },
      { time: WIPE[0], pose: 'cheer', expression: 'joyful' },
    ]),
    ...poseTracks('kid', [
      { time: 0, pose: STAND, expression: 'happy' },
      { time: KID_WALK[1], pose: STAND, expression: 'happy' },
      { time: KID_WALK[1] + 350, pose: 'wave', easing: 'ease-out' },
      { time: SCOLD - 200, pose: 'wave' },
      // Scolded: shrinks into himself.
      { time: SCOLD + 300, pose: { headTilt: 16, lean: 6 }, expression: 'sad', easing: 'ease-in-out' },
      { time: TWITCH[1], pose: { headTilt: 12, lean: 4 }, expression: { smile: -0.4, lookY: -0.6, lookX: 1 } },
      { time: LAUGH + 300, pose: 'surprised', expression: 'surprised', easing: 'ease-out' },
      { time: CHEER, pose: 'jump', expression: 'joyful', easing: { type: 'back', mode: 'out' } },
      { time: CHEER + 500, pose: 'cheer', expression: 'joyful', easing: 'ease-in-out' },
      { time: WIPE[0], pose: 'cheer', expression: 'joyful' },
    ]),
  ],
}

// ── The wipe ────────────────────────────────────────────────────────────────

/** How far the duster has gone across, 0..1, eased. */
function wipeProgress(time) {
  const t = Math.min(1, Math.max(0, (time - WIPE[0]) / (WIPE[1] - WIPE[0])))
  return t * t * (3 - 2 * t)
}

/** The wiped edge's x at height y: ragged, as a duster leaves it. */
const wipeEdge = (front, y) => front + Math.sin(y * 0.031) * 18 + Math.sin(y * 0.0117 + 1.3) * 26

const DUSTER = { width: 120, height: 220 }

export default {
  width: W,
  height: H,
  fps: 24,
  timeline,
  targets: {
    ground: drawn(groundPath, 2),
    sun: drawn(circlePath(SUN.x, SUN.y, SUN.r), 5, { smooth: true }),
    ...Object.fromEntries(rays.map((path, i) => [`ray${i}`, drawn(path, 30 + i, { lineWidth: 5 })])),
    house: drawn(housePath, 7),
    door: drawn(doorPath, 8, { lineWidth: 5 }),
    mum,
    sis,
    dad,
    kid,
  },
  background(ctx) {
    drawSlate(ctx, SLATE)
  },
  // The duster sweeps left to right, painting the slate back over what it has
  // passed. A little see-through, so a ghost of the chalk stays.
  draw(ctx, { time }) {
    const progress = wipeProgress(time)
    if (progress <= 0) return
    const front = -80 + progress * (W + 160)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(-10, -10)
    for (let y = -10; y <= H + 10; y += 20) ctx.lineTo(wipeEdge(front, y), y)
    ctx.lineTo(-10, H + 10)
    ctx.closePath()
    ctx.clip()
    ctx.globalAlpha = 0.97
    drawSlate(ctx, SLATE)
    ctx.restore()
    if (progress >= 1) return

    // The duster: a wooden back and a felt pad, a little tilted, bobbing as it rubs.
    const y = H / 2 + Math.sin(time * 0.012) * 90
    ctx.save()
    ctx.translate(wipeEdge(front, y) + 10, y)
    ctx.rotate(0.12)
    ctx.fillStyle = '#d9d4c4'
    ctx.fillRect(-DUSTER.width / 2, -DUSTER.height / 2, DUSTER.width * 0.35, DUSTER.height)
    ctx.fillStyle = '#7b5a3c'
    ctx.fillRect(-DUSTER.width / 2 + DUSTER.width * 0.35, -DUSTER.height / 2, DUSTER.width * 0.65, DUSTER.height)
    ctx.strokeStyle = '#3e2c1d'
    ctx.lineWidth = 3
    const pen = sketchPen(ctx, { roughness: 1.5, seed: 9 }, time)
    pen.line([
      { x: -DUSTER.width / 2, y: -DUSTER.height / 2 },
      { x: DUSTER.width / 2, y: -DUSTER.height / 2 },
      { x: DUSTER.width / 2, y: DUSTER.height / 2 },
      { x: -DUSTER.width / 2, y: DUSTER.height / 2 },
      { x: -DUSTER.width / 2, y: -DUSTER.height / 2 },
    ])
    ctx.restore()
  },
}
