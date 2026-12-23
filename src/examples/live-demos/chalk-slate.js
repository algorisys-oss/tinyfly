import {
  POSES,
  EXPRESSIONS,
  REST_POSE,
  withExpression,
  blendPose,
  walkPose,
  strideLength,
  drawStickFigure,
  headPoint,
  sketchPen,
  drawSlate,
  circlePath,
  doodleLayers,
  DOODLE_FIGURE,
  SLATE_COLOR,
  drawOn,
} from '../../characters'

// On a standalone page these come from the browser bundle's `tinyfly` global;
// here they come from the source modules, so the code below runs unchanged in both.
const tinyfly = {
  POSES,
  EXPRESSIONS,
  REST_POSE,
  withExpression,
  blendPose,
  walkPose,
  strideLength,
  drawStickFigure,
  headPoint,
  sketchPen,
  drawSlate,
  circlePath,
  doodleLayers,
  DOODLE_FIGURE,
  SLATE_COLOR,
  drawOn,
}

export const html = `<style>
  .cs-wrap { display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .cs-canvas { width: 272px; height: 136px; border-radius: 8px; background: #2b2f2e; }
  .cs-row { display: flex; align-items: center; gap: 8px; font: 12px system-ui, sans-serif; color: #cbd5e1; }
  .cs-row select { font: 12px system-ui, sans-serif; padding: 2px 4px; border-radius: 6px;
    border: 1px solid #475569; background: #1e293b; color: #e2e8f0; }
  .cs-readout { font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: #9bb4c7; }
</style>
<div class="cs-wrap">
  <canvas class="cs-canvas" width="680" height="340"></canvas>
  <div class="cs-row">
    <label>texture <select class="cs-texture" aria-label="Texture">
      <option value="chalk" selected>chalk</option><option value="pencil">pencil</option>
    </select></label>
    <label>boil <select class="cs-boil" aria-label="Boil per second">
      <option value="0">off</option><option value="6" selected>6/s</option><option value="12">12/s</option>
    </select></label>
    <label>smudge <select class="cs-smudge" aria-label="Smudge">
      <option value="0">clean</option><option value="0.6" selected>some</option><option value="1">lots</option>
    </select></label>
  </div>
  <div class="cs-readout">the chalk draws the ground</div>
</div>`

/**
 * @param {import('../../compat/gsap').LiveApi} live
 * @param {HTMLElement} root
 */
export function run(live, root) {
  // #region code
  const canvas = root.querySelector('.cs-canvas')
  const textureSelect = root.querySelector('.cs-texture')
  const boilSelect = root.querySelector('.cs-boil')
  const smudgeSelect = root.querySelector('.cs-smudge')
  const readout = root.querySelector('.cs-readout')
  const ctx = canvas.getContext('2d')

  const W = 680
  const H = 340
  const GROUND = 300
  const CHALK = '#f1efe6'

  // The drawing on the slate, as points.
  const ground = []
  for (let x = 25; x <= 655; x += 35) ground.push({ x, y: GROUND + Math.sin(x * 0.04) * 2 })
  const SUN = { x: 420, y: 56 }
  const sun = tinyfly.circlePath(SUN.x, SUN.y, 26)
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + 0.3
    return [
      { x: SUN.x + Math.cos(a) * 34, y: SUN.y + Math.sin(a) * 34 },
      { x: SUN.x + Math.cos(a) * 48, y: SUN.y + Math.sin(a) * 48 },
    ]
  })
  const house = [
    { x: 540, y: GROUND }, { x: 540, y: 200 }, { x: 595, y: 145 },
    { x: 650, y: 200 }, { x: 538, y: 201 }, { x: 650, y: 200 }, { x: 650, y: GROUND },
  ]
  const door = [{ x: 582, y: GROUND }, { x: 582, y: 248 }, { x: 610, y: 248 }, { x: 610, y: GROUND }]

  // The story, in ms.
  const LOOP = 11000
  const DRAW = { dad: [1700, 2800], mum: [2400, 3400], sis: [3000, 3800] } // each is chalked in, line by line
  const WALK = [2600, 4000] // the boy steps out of the door and walks over
  const KID = { from: 596, to: 440, height: 110 }
  const TWITCH = [5600, 6700]
  const WIPE = [9000, 10200]
  const span = (t, start, end) => Math.min(1, Math.max(0, (t - start) / (end - start)))
  const smooth = (k) => k * k * (3 - 2 * k)

  // Each figure's acting: a pose (with its face) per moment, blended in between.
  const pose = (name, face) => (face ? tinyfly.withExpression(tinyfly.POSES[name], face) : tinyfly.POSES[name])
  // Standing as a child draws people: arms held a little out from the body.
  const stand = (face, out = 16) => tinyfly.withExpression({ ...tinyfly.POSES.rest, leftShoulder: out, rightShoulder: out }, face)
  // In a flared dress the arms stand further out, clear of its sides.
  const standInDress = (face) => stand(face, 28)
  const dadActing = [
    [0, stand({ lookX: 1 })],
    [3900, stand({ lookX: 1 })],
    [4200, pose('point', 'angry')], // scolding, stick raised
    [TWITCH[0], pose('point', 'angry')],
    [TWITCH[0] + 300, stand({ smile: 0.2, lookX: 1, leftEye: 0.5, rightEye: 0.5 })], // trying not to laugh
    [TWITCH[1], stand({ smile: 0.3, lookX: 1, leftEye: 0.4, rightEye: 0.4 })],
    [7000, tinyfly.withExpression({ ...tinyfly.REST_POSE, headTilt: -14, lean: -8 }, 'joyful')], // fails
    [7700, pose('cheer', 'joyful')],
    [LOOP, pose('cheer', 'joyful')],
  ]
  const kidActing = [
    [0, stand('happy')],
    [WALK[1], stand('happy')],
    [WALK[1] + 300, pose('wave', 'happy')],
    [4200, pose('wave', 'happy')],
    [4500, tinyfly.withExpression({ ...tinyfly.REST_POSE, headTilt: 16, lean: 6 }, 'sad')],
    [TWITCH[1], tinyfly.withExpression({ ...tinyfly.REST_POSE, headTilt: 12, lean: 4 }, { smile: -0.4, lookX: 1, lookY: -0.6 })],
    [7100, pose('surprised', 'surprised')],
    [7700, pose('cheer', 'joyful')],
    [LOOP, pose('cheer', 'joyful')],
  ]
  // The mother and daughter: pleased, worried by the scolding, then laughing too.
  const mumActing = [
    [0, standInDress('happy')],
    [4200, standInDress('happy')],
    [4600, tinyfly.withExpression({ ...tinyfly.REST_POSE, leftShoulder: 28, rightShoulder: 28, headTilt: 8 }, { ...tinyfly.EXPRESSIONS.worried, lookX: 1 })],
    [TWITCH[1], standInDress({ smile: 0.2, lookX: 1 })],
    [7200, standInDress('joyful')],
    [7900, pose('cheer', 'joyful')],
    [LOOP, pose('cheer', 'joyful')],
  ]
  const sisActing = [
    [0, standInDress('happy')],
    [4200, standInDress('happy')],
    [4500, pose('surprised', { ...tinyfly.EXPRESSIONS.scared, lookX: 1 })],
    [TWITCH[1], standInDress({ smile: 0, lookX: 1 })],
    [7300, standInDress('joyful')],
    [7800, pose('jump', 'joyful')],
    [8300, pose('cheer', 'joyful')],
    [LOOP, pose('cheer', 'joyful')],
  ]
  const poseAt = (acting, t) => {
    const next = acting.findIndex(([time]) => time > t)
    if (next <= 0) return acting[acting.length - 1][1]
    const [t0, a] = acting[next - 1]
    const [t1, b] = acting[next]
    return tinyfly.blendPose(a, b, smooth((t - t0) / (t1 - t0)))
  }

  // The moustache and the stick are this scene's own figure layers, added
  // after doodleLayers' clothes, ears, nose, fingers and hair. All are drawn
  // with the figure's pen, so they boil and take its texture.
  const twitch = (t) => (t >= TWITCH[0] && t <= TWITCH[1] ? Math.abs(Math.sin((t - TWITCH[0]) * 0.022)) * 0.16 : t > 7000 ? 0.1 : 0)
  const moustache = (c, joints, t, pen) => {
    if (!pen) return
    const head = joints.head
    const top = (head.eyeY + head.mouthY) / 2 + 0.1
    c.lineWidth = joints.lineWidth * 1.1
    // A thick bar poking out past the cheeks; its ends lift as it twitches.
    for (const dy of [0, 0.05, 0.1]) {
      for (const side of [-1, 1]) {
        const p = (x, y) => tinyfly.headPoint(head, head.faceX + side * x, top + dy + y)
        pen.line([p(0, 0.03), p(0.5, 0.02 - twitch(t) * 0.4), p(0.95, -0.04 - twitch(t))])
      }
    }
  }
  const stick = (c, joints, _time, pen) => {
    const hand = joints.hands.right
    const angle = joints.handAngle.right
    const down = Math.sin(angle)
    // Pointing down, the stick stops at the ground; raised, it is its full length.
    const length = Math.min(joints.height * 0.42, down > 0.2 ? (joints.feetY - hand.y) / down : Infinity)
    const along = (d) => ({ x: hand.x + Math.cos(angle) * d, y: hand.y + Math.sin(angle) * d })
    c.lineWidth = joints.lineWidth * 0.9
    pen?.line([along(length), along(-8)])
  }

  // One clock (ms) drives the whole scene; it loops.
  const clock = { time: 0 }
  live.to(clock, { time: LOOP, duration: LOOP / 1000, ease: 'none', repeat: -1 })

  const draw = () => {
    const t = clock.time
    const wipe = smooth(span(t, WIPE[0], WIPE[1]))
    const beat =
      t < 2600 ? 'the chalk draws the ground' : t < 4200 ? 'the family is drawn' : t < TWITCH[0] ? 'a scolding'
        : t < 7000 ? 'the moustache twitches' : t < WIPE[0] ? 'he can’t keep a straight face' : wipe < 1 ? 'the duster' : 'a chalky ghost'
    readout.textContent = `${beat} · ${(t / 1000).toFixed(1)}s`
    if (!ctx) return

    const texture = textureSelect.value
    const boil = Number(boilSelect.value)
    const slate = { width: W, height: H, seed: 4, smudge: Number(smudgeSelect.value) }
    const chalk = (seed) => ({ texture, roughness: 2, boil, seed })

    tinyfly.drawSlate(ctx, slate)
    ctx.strokeStyle = CHALK
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    // The ground, the sun and its rays, and the house draw themselves on.
    const pen = tinyfly.sketchPen(ctx, chalk(2), t)
    ctx.lineWidth = 4
    pen.line(ground, smooth(span(t, 100, 900)))
    pen.curve(sun, smooth(span(t, 700, 1300)))
    rays.forEach((ray, i) => pen.line(ray, span(t, 1300 + i * 70, 1370 + i * 70)))
    pen.line(house, smooth(span(t, 1300, 2200)))
    ctx.lineWidth = 3.5
    pen.line(door, smooth(span(t, 2200, 2600)))

    // The family is chalked in line by line: father, mother, daughter. drawOn
    // shows the first part of any drawing, stroke by stroke in the order it is
    // drawn, so 0 → 1 over a span draws it on at an even speed.
    // Thin lines, as in a child's drawing; DOODLE_FIGURE gives ring eyes and arms
    // that come out at the shirt's top corners.
    const figure = (x, [from, to], acting, style) => {
      ctx.save()
      ctx.translate(x, GROUND)
      tinyfly.drawOn(ctx, span(t, from, to), (c) =>
        tinyfly.drawStickFigure(c, poseAt(acting, t), { ...tinyfly.DOODLE_FIGURE, color: CHALK, headFill: 'none', ...style }, t),
      )
      ctx.restore()
    }
    figure(45, DRAW.sis, sisActing, {
      height: 105, headSize: 0.42, shoulderWidth: 0.12, lineWidth: 2.6, sketch: chalk(37),
      // A short dress and long hair framing her face.
      layers: tinyfly.doodleLayers({ top: 'dress', fill: tinyfly.SLATE_COLOR, hairStyle: 'long', ears: false }),
    })
    figure(118, DRAW.mum, mumActing, {
      height: 170, headSize: 0.34, shoulderWidth: 0.09, lineWidth: 3, sketch: chalk(31),
      // A long dress, hair in a bun, a bindi.
      layers: tinyfly.doodleLayers({ top: 'dress', length: 0.3, fill: tinyfly.SLATE_COLOR, hairStyle: 'bun', bindi: true }),
    })
    figure(210, DRAW.dad, dadActing, {
      height: 190, headSize: 0.36, headAspect: 1.2, shoulderWidth: 0.11, lineWidth: 3.5, sketch: chalk(11),
      // A long kurta with a V neck, as a child draws a father.
      layers: tinyfly.doodleLayers({ top: 'kurta', fill: tinyfly.SLATE_COLOR }, { overHead: moustache, front: stick }),
    })

    // The boy steps out of the door and walks over.
    const walked = smooth(span(t, WALK[0], WALK[1]))
    const walking = t > WALK[0] && t < WALK[1]
    const strides = ((KID.from - KID.to) * walked) / tinyfly.strideLength(KID.height)
    const kidPose = walking ? tinyfly.walkPose(strides, poseAt(kidActing, t)) : poseAt(kidActing, t)
    ctx.save()
    ctx.globalAlpha = smooth(span(t, WALK[0], WALK[0] + 500))
    ctx.translate(KID.from + (KID.to - KID.from) * walked, GROUND)
    tinyfly.drawStickFigure(ctx, kidPose, {
      height: KID.height, headSize: 0.42, shoulderWidth: 0.15, facing: -1, ...tinyfly.DOODLE_FIGURE, color: CHALK, lineWidth: 3, headFill: 'none', sketch: chalk(23),
      // A box of a shirt and shorts, the legs coming out from under them.
      layers: tinyfly.doodleLayers({ top: 'shirt', shorts: true, fill: tinyfly.SLATE_COLOR, hair: 7, wildHair: true }),
    }, t)
    ctx.restore()

    // The duster paints the slate back over what it has passed, a little
    // see-through, so a ghost of the chalk stays.
    if (wipe <= 0) return
    const front = -60 + wipe * (W + 120)
    const edge = (y) => front + Math.sin(y * 0.05) * 10 + Math.sin(y * 0.02 + 1.3) * 14
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(-10, -10)
    for (let y = -10; y <= H + 10; y += 12) ctx.lineTo(edge(y), y)
    ctx.lineTo(-10, H + 10)
    ctx.closePath()
    ctx.clip()
    ctx.globalAlpha = 0.97
    tinyfly.drawSlate(ctx, slate)
    ctx.restore()
    if (wipe >= 1) return
    const y = H / 2 + Math.sin(t * 0.012) * 50
    ctx.save()
    ctx.translate(edge(y) + 6, y)
    ctx.rotate(0.12)
    ctx.fillStyle = '#d9d4c4'
    ctx.fillRect(-32, -60, 22, 120)
    ctx.fillStyle = '#7b5a3c'
    ctx.fillRect(-10, -60, 42, 120)
    ctx.restore()
  }
  live.ticker.add(draw)
  // #endregion code

  return () => live.ticker.remove(draw)
}

/** @type {import('./types').LiveDemo} */
export const chalkSlate = {
  id: 'live-chalk-slate',
  name: 'Chalk on a Slate',
  description:
    'Old chalkboard animation: the ground, a sun and a house chalk themselves on, the family is chalked in line by line (drawOn), a father with a thick moustache and a walking stick scolds his son while the mother and daughter look on, the moustache twitches, he bursts out laughing, and a duster wipes the slate, leaving a chalky ghost. The figures are dressed the way a child draws people (doodleLayers: a box shirt and shorts, a kurta, dresses, a bun and long hair, ears, hooked noses, scribbled fingers; ring eyes). The sketch style’s chalk texture makes every stroke grainy chalk (faces too), and drawSlate() paints the smudged slate. Switch to pencil to see the same strokes, wobble for wobble.',
  category: 'video',
  tags: ['canvas', 'character', 'stick figure', 'sketch', 'chalk', 'slate', 'chalkboard', 'line boil', 'write-on', 'draw on', 'video'],
  html,
  run,
}
