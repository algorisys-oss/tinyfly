/**
 * The editor's Lottie export carries blend modes: a rectangle set to Screen in
 * Properties, with a track so it becomes a layer, exports with `bm: 2`.
 */
export default {
  name: 'lottie-blend',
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

    await page.locator('.element-type-btn[title="Add Rectangle"]').click()
    await page.waitForTimeout(300)
    await page.locator('.property-row', { has: page.locator('label', { hasText: /^Blend$/ }) }).locator('select').first().selectOption('screen')
    await page.waitForTimeout(200)

    // An auto-keyed move gives the rectangle tracks, so it becomes a Lottie layer.
    await page.locator('.preview-autokey-btn').click()
    await page.evaluate(() => {
      const s = document.querySelector('.seek-slider')
      s.value = '500'
      s.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const b = await page.locator('.preview-panel [data-element-type="rect"]').first().boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(300)

    await page.locator('.toolbar-btn[title^="Export as GIF"]').click()
    await page.locator('.export-format-btn', { hasText: 'Lottie' }).click()
    await page.waitForTimeout(300)
    const json = JSON.parse(await page.locator('.export-dialog pre.export-code').innerText())
    const layers = json.layers.map((l) => ({ nm: l.nm, bm: l.bm }))
    results.push({ label: 'lottie-blend: a Screen element exports as a layer with bm 2', ok: layers.length > 0 && layers.every((l) => l.bm === 2), detail: JSON.stringify(layers) })
    results.push({ label: 'lottie-blend: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
