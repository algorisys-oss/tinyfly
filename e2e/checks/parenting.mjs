/**
 * Parenting in the editor. Rectangle B is linked to rectangle A in the
 * properties panel (Parent → Follows). With auto-key on at 1000 ms, A is
 * moved and turned; B must move with it and swing about A's centre, keeping
 * its distance. At 0 ms B is back where it was. B's handles sit on its
 * drawing, and dragging B moves it by the drag on screen even though it is
 * drawn through A's turn. Everything stays inside the artboard, so a click
 * lands on what it aims at.
 */
export default {
  name: 'parenting',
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
    await page.waitForTimeout(300)

    const field = (label) => page.locator('.property-row', { has: page.locator('label', { hasText: new RegExp(`^${label}$`) }) }).locator('input').first()
    const place = async (x, y) => {
      await field('X').fill(String(x))
      await field('X').press('Enter')
      await field('Y').fill(String(y))
      await field('Y').press('Enter')
      await page.waitForTimeout(150)
    }
    await page.locator('.element-type-btn[title="Add Rectangle"]').click()
    await page.waitForTimeout(200)
    await place(40, 40)
    await page.locator('.element-type-btn[title="Add Rectangle"]').click()
    await page.waitForTimeout(200)
    await place(130, 40)

    const rects = page.locator('.preview-panel .preview-canvas [data-element-type="rect"]')
    const a = rects.nth(0)
    const b = rects.nth(1)
    const centre = async (locator) => {
      const r = await locator.boundingBox()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    const seek = (ms) =>
      page.evaluate((value) => {
        const slider = document.querySelector('.seek-slider')
        slider.value = String(value)
        slider.dispatchEvent(new Event('input', { bubbles: true }))
      }, ms)
    const drag = async (from, to) => {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 })
      await page.mouse.move(to.x, to.y, { steps: 5 })
      await page.mouse.up()
      await page.waitForTimeout(250)
    }
    const near = (p, q, tolerance = 1.5) => Math.hypot(p.x - q.x, p.y - q.y) < tolerance
    const fmt = (p) => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`

    // B (selected) follows A.
    const select = page.locator('.property-parent-select')
    const options = await select.locator('option').allTextContents()
    await select.selectOption({ index: 1 })
    await page.waitForTimeout(200)
    results.push({ label: 'parenting: the Parent list offers the other element and links to it', ok: options.length === 2 && (await select.inputValue()) !== '', detail: options.join(' | ') })

    const bRest = await centre(b)
    await a.click()
    await page.locator('.preview-autokey-btn').click()
    await seek(1000)
    await page.waitForTimeout(200)

    // Move A: B moves by the same amount on screen.
    const aStart = await centre(a)
    await drag(aStart, { x: aStart.x + 60, y: aStart.y })
    const bMoved = await centre(b)
    results.push({ label: 'parenting: moving the parent moves the child', ok: near(bMoved, { x: bRest.x + 60, y: bRest.y }), detail: `B ${fmt(bRest)} → ${fmt(bMoved)}` })

    // Turn A a quarter turn: B swings about A's centre, keeping its distance.
    const aCentre = await centre(a)
    const turnFrom = await centre(page.locator('.preview-panel .rotation-handle').first())
    const reach = Math.hypot(turnFrom.x - aCentre.x, turnFrom.y - aCentre.y)
    await drag(turnFrom, { x: aCentre.x + reach, y: aCentre.y })
    const bTurned = await centre(b)
    const before = { x: bMoved.x - aCentre.x, y: bMoved.y - aCentre.y }
    const after = { x: bTurned.x - aCentre.x, y: bTurned.y - aCentre.y }
    const turned = ((Math.atan2(after.y, after.x) - Math.atan2(before.y, before.x)) * 180) / Math.PI
    results.push({
      label: 'parenting: turning the parent swings the child about the parent\'s centre',
      ok: Math.abs(Math.hypot(after.x, after.y) - Math.hypot(before.x, before.y)) < 1.5 && Math.abs(((turned + 540) % 360) - 180 - 90) < 3,
      detail: `B ${fmt(bMoved)} → ${fmt(bTurned)}, turned ${turned.toFixed(1)}°`,
    })

    await seek(0)
    await page.waitForTimeout(200)
    const bAtZero = await centre(b)
    results.push({ label: 'parenting: at 0 ms the child is back where it was', ok: near(bAtZero, bRest), detail: `${fmt(bAtZero)} vs ${fmt(bRest)}` })

    // Back at 1000 ms, pick B: its handles sit on its drawing, and a drag moves it by the drag.
    await seek(1000)
    await page.waitForTimeout(200)
    await page.mouse.click(bTurned.x, bTurned.y)
    await page.waitForTimeout(200)
    const corners = await Promise.all([0, 2, 5, 7].map((i) => centre(page.locator('.preview-panel .resize-handle').nth(i))))
    const drawn = await b.boundingBox()
    const xs = corners.map((c) => c.x)
    const ys = corners.map((c) => c.y)
    const off = Math.max(
      Math.abs(Math.min(...xs) - drawn.x),
      Math.abs(Math.min(...ys) - drawn.y),
      Math.abs(Math.max(...xs) - (drawn.x + drawn.width)),
      Math.abs(Math.max(...ys) - (drawn.y + drawn.height))
    )
    results.push({ label: 'parenting: the child\'s handles sit on its drawing', ok: off < 2, detail: `off by ${off.toFixed(2)} px` })

    await drag(bTurned, { x: bTurned.x, y: bTurned.y + 40 })
    const bDragged = await centre(b)
    results.push({ label: 'parenting: dragging the child moves it by the drag, through the parent\'s turn', ok: near(bDragged, { x: bTurned.x, y: bTurned.y + 40 }), detail: `${fmt(bTurned)} → ${fmt(bDragged)}` })

    results.push({ label: 'parenting: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
