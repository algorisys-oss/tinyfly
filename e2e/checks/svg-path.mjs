/**
 * A path in the SVG preview keeps its place under animation. Its position is
 * in an SVG transform, and an animated style.transform used to replace it, so
 * a star with only an `x` track was drawn 80 px up and left of where the DOM
 * preview drew it, at every time. Also checks a turned path turns about its
 * centre, as in the DOM preview.
 */
export default {
  name: 'svg-path',
  async run({ page, context, base }) {
    const results = []
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await context.addInitScript(() => localStorage.setItem('tinyfly-onboarding', JSON.stringify({ completed: true, currentStep: 0, dismissed: true })))
    await page.goto(`${base}/studio`)
    await page.waitForSelector('.toolbar-btn-myfiles', { timeout: 30000 })
    await page.waitForTimeout(1500)
    await page.locator('.toolbar-btn', { hasText: 'New' }).first().click()
    await page.waitForTimeout(300)
    const discard = page.locator('button', { hasText: /Discard|Don.t save/ })
    if (await discard.count()) await discard.first().click()
    await page.locator('.element-type-btn[title^="Add a star"]').click()
    await page.waitForTimeout(300)

    const renderer = page.locator('.preview-panel select').first()
    const seek = (ms) =>
      page.evaluate((v) => {
        const s = document.querySelector('.seek-slider')
        s.value = String(v)
        s.dispatchEvent(new Event('input', { bubbles: true }))
      }, ms)
    const svgCentre = () =>
      page.evaluate(() => {
        const r = document.querySelector('.preview-panel svg path[data-element-id]').getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      })
    const near = (a, b, dx = 0, tolerance = 4) => Math.abs(a.x + dx - b.x) < tolerance && Math.abs(a.y - b.y) < tolerance
    const fmt = (p) => `${Math.round(p.x)},${Math.round(p.y)}`

    await renderer.selectOption('svg')
    await page.waitForTimeout(400)
    const still = await svgCentre()

    // An auto-keyed move in the DOM preview gives the star an x track.
    await renderer.selectOption('dom')
    await page.waitForTimeout(400)
    await page.locator('.preview-autokey-btn').click()
    await seek(1000)
    await page.waitForTimeout(200)
    const b = await page.locator('.preview-panel [data-element-type="path"]').first().boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(300)

    await renderer.selectOption('svg')
    await page.waitForTimeout(400)
    await seek(0)
    await page.waitForTimeout(250)
    const atStart = await svgCentre()
    await seek(1000)
    await page.waitForTimeout(250)
    const atEnd = await svgCentre()
    results.push({ label: 'svg-path: an animated path stays in place at time 0', ok: near(still, atStart), detail: `still ${fmt(still)} · with x track at 0 ${fmt(atStart)}` })
    results.push({ label: 'svg-path: and moves by its x track', ok: near(still, atEnd, 60), detail: `at 1000 ${fmt(atEnd)}` })

    // Turned 30°: the SVG drawing turns about the centre of the element's box
    // (as the DOM and Canvas previews do), so that point stays where it is while
    // the box's corner moves. Points are mapped through the path's screen matrix.
    const mapped = () =>
      page.evaluate(() => {
        const path = document.querySelector('.preview-panel svg path[data-element-id]')
        const m = path.getScreenCTM()
        const at = (x, y) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f })
        return { centre: at(60, 60), corner: at(0, 0) }
      })
    const rotationInput = page.locator('.property-row', { has: page.locator('label', { hasText: /^Rotation$/ }) }).locator('input').first()
    const flat = await mapped()
    await rotationInput.fill('30')
    await page.waitForTimeout(400)
    const turned = await mapped()
    const turnedAboutCentre = near(flat.centre, turned.centre, 0, 1) && !near(flat.corner, turned.corner, 0, 5)
    results.push({
      label: 'svg-path: a turned, animated path turns about its box centre',
      ok: turnedAboutCentre,
      detail: `centre ${fmt(flat.centre)} -> ${fmt(turned.centre)} · corner ${fmt(flat.corner)} -> ${fmt(turned.corner)}`,
    })

    results.push({ label: 'svg-path: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
