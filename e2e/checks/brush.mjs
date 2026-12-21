/**
 * The freehand brush. With 🖌️ Brush on, a wobbly drag across the stage
 * becomes one smooth path element (curves, few points) that spans what was
 * drawn; the brush stays on for a second stroke; a click without a drag adds
 * nothing; Esc turns it off.
 */
export default {
  name: 'brush',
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

    const paths = page.locator('.preview-panel .preview-canvas [data-element-type="path"]')
    const stage = await page.locator('.preview-panel .preview-canvas').first().boundingBox()
    await page.locator('.preview-brush-btn').click()
    await page.waitForTimeout(150)

    // A wavy stroke with hand jitter, left to right across the middle.
    const stroke = async (y0) => {
      const from = { x: stage.x + stage.width * 0.2, y: stage.y + stage.height * y0 }
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      for (let i = 1; i <= 60; i++) {
        const x = from.x + (stage.width * 0.6 * i) / 60
        const y = from.y + Math.sin(i / 10) * stage.height * 0.1 + (i % 2 ? 0.6 : -0.6)
        await page.mouse.move(x, y)
      }
      await page.mouse.up()
      await page.waitForTimeout(250)
    }
    await stroke(0.4)
    const first = await paths.evaluateAll((els) => els.map((el) => ({ d: el.querySelector('path')?.getAttribute('d') ?? '', box: el.getBoundingClientRect().toJSON() })))
    const d = first[0]?.d ?? ''
    const anchors = (d.match(/[MLC]/g) ?? []).length
    const box = first[0]?.box
    const spans = !!box && Math.abs(box.width - stage.width * 0.6) < stage.width * 0.05
    results.push({ label: 'brush: a drag becomes one smooth path that spans the stroke', ok: first.length === 1 && d.includes('C') && anchors < 25 && spans, detail: `${first.length} path(s), ${anchors} segments, width ${box ? Math.round(box.width) : '-'} of ${Math.round(stage.width * 0.6)}` })

    await stroke(0.7)
    await page.mouse.click(stage.x + 20, stage.y + 20)
    await page.waitForTimeout(200)
    results.push({ label: 'brush: stays on for a second stroke; a click adds nothing', ok: (await paths.count()) === 2, detail: `${await paths.count()} paths` })

    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
    const off = (await page.locator('.preview-brush-overlay').count()) === 0 && !(await page.locator('.preview-brush-btn').evaluate((el) => el.classList.contains('active')))
    results.push({ label: 'brush: Esc turns it off', ok: off, detail: off ? '' : 'still on' })

    results.push({ label: 'brush: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
