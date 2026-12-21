/**
 * Selection handles on the animated pose, and auto-key for resize. With
 * auto-key on and the playhead past 0: drag a rectangle (keys x/y), resize it
 * from a corner (keys scaleX/scaleY, the opposite corner stays put), turn it
 * (keys rotate). After each, the handles must sit on the drawn rectangle,
 * not its base box; at time 0 they go back to the base box. Copy JSON must
 * carry the new tracks, each starting from its rest value at time 0.
 */
export default {
  name: 'editor-pose',
  async run({ page, context, base }) {
    const results = []
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await context.addInitScript(() => {
      localStorage.setItem('tinyfly-onboarding', JSON.stringify({ completed: true, currentStep: 0, dismissed: true }))
      const clipboard = { writeText: async (text) => void (window.__copied = text), readText: async () => window.__copied ?? '' }
      Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => clipboard })
    })

    await page.goto(`${base}/studio`)
    await page.waitForSelector('.toolbar-btn-myfiles', { timeout: 30000 })
    await page.waitForTimeout(1500)
    await page.locator('.toolbar-btn', { hasText: 'New' }).first().click()
    await page.waitForTimeout(300)
    const discard = page.locator('button', { hasText: /Discard|Don.t save/ })
    if (await discard.count()) await discard.first().click()
    await page.waitForTimeout(300)

    await page.locator('.element-type-btn[title="Add Rectangle"]').click()
    await page.waitForTimeout(300)
    const rect = page.locator('.preview-panel [data-element-type="rect"]').first()
    const handle = (i) => page.locator('.preview-panel .resize-handle').nth(i)
    const centre = async (locator) => {
      const b = await locator.boundingBox()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }
    // The drawn corners: handles nw (0), ne (2), sw (5), se (7) against the
    // rectangle's on-screen box, which takes in every transform on it.
    const handlesOnDrawing = async () => {
      const drawn = await rect.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
      })
      const corners = await Promise.all([0, 2, 5, 7].map((i) => centre(handle(i))))
      const xs = corners.map((c) => c.x)
      const ys = corners.map((c) => c.y)
      const box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
      const off = Math.max(...['left', 'top', 'right', 'bottom'].map((k) => Math.abs(box[k] - drawn[k])))
      return { ok: off < 2, detail: `handles ${JSON.stringify(box)} vs drawn ${JSON.stringify(drawn)}` }
    }
    const seek = (ms) =>
      page.evaluate((value) => {
        const slider = document.querySelector('.seek-slider')
        slider.value = String(value)
        slider.dispatchEvent(new Event('input', { bubbles: true }))
      }, ms)
    const drag = async (from, dx, dy) => {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 5 })
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 })
      await page.mouse.up()
      await page.waitForTimeout(200)
    }

    await rect.click()
    await page.locator('.preview-autokey-btn').click()
    await seek(1000)
    await page.waitForTimeout(200)

    // Move: keys x/y; the handles follow the drawn rectangle.
    await drag(await centre(rect), 60, 30)
    let check = await handlesOnDrawing()
    results.push({ label: 'editor-pose: handles follow an auto-keyed move', ...check })

    // Resize from the bottom-right corner: keys scales; the top-left stays drawn where it was.
    const nwBefore = await centre(handle(0))
    await drag(await centre(handle(7)), 40, 25)
    const nwAfter = await centre(handle(0))
    check = await handlesOnDrawing()
    const anchored = Math.hypot(nwAfter.x - nwBefore.x, nwAfter.y - nwBefore.y) < 1.5
    results.push({
      label: 'editor-pose: auto-key resize scales about the opposite corner, handles on the drawing',
      ok: check.ok && anchored,
      detail: `nw ${JSON.stringify(nwBefore)} -> ${JSON.stringify(nwAfter)} · ${check.detail}`,
    })

    // Turn by the rotation handle: the corner handles turn with the drawing.
    const turnFrom = await centre(page.locator('.preview-panel .rotation-handle').first())
    await drag(turnFrom, 80, 40)
    check = await handlesOnDrawing()
    const se = await centre(handle(7))
    const ne = await centre(handle(2))
    const turned = Math.abs(se.x - ne.x) > 5
    results.push({ label: 'editor-pose: handles turn with an auto-keyed rotate', ok: check.ok && turned, detail: check.detail })

    // Back at time 0 the rectangle is drawn as its base box, and so are the handles.
    await seek(0)
    await page.waitForTimeout(300)
    check = await handlesOnDrawing()
    results.push({ label: 'editor-pose: at time 0 the handles are back on the base box', ...check })

    // The JSON carries the tracks, each starting from its rest value.
    await page.locator('.toolbar-btn', { hasText: 'More' }).first().click()
    await page.locator('.toolbar-more-item', { hasText: 'Copy JSON' }).click()
    await page.waitForTimeout(900)
    const json = JSON.parse(await page.evaluate(() => window.__copied ?? '{}'))
    const tracks = json.timeline?.tracks ?? json.tracks ?? []
    const first = (property) => tracks.find((t) => t.property === property)?.keyframes?.[0]
    const rests = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotate: 0 }
    const wrong = Object.entries(rests).filter(([p, v]) => !first(p) || first(p).time !== 0 || first(p).value !== v)
    results.push({
      label: 'editor-pose: Copy JSON has x, y, scaleX, scaleY and rotate tracks starting from rest at 0',
      ok: wrong.length === 0,
      detail: wrong.length ? `wrong: ${wrong.map(([p]) => `${p}=${JSON.stringify(first(p))}`).join(', ')}` : `${tracks.length} tracks`,
    })

    results.push({ label: 'editor-pose: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
