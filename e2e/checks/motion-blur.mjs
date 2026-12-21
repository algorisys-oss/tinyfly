/**
 * Motion blur in the editor's export dialog. A moving rectangle is exported as
 * a GIF with "Motion blur: Light (4 samples)"; the file must download as a GIF.
 * The choice is offered for GIF, WebP and MP4 and not for sprite sheets, whose
 * frames share one canvas.
 */
export default {
  name: 'motion-blur',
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
    await page.locator('.preview-autokey-btn').click()
    await page.evaluate(() => {
      const s = document.querySelector('.seek-slider')
      s.value = '500'
      s.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const b = await page.locator('.preview-panel [data-element-type="rect"]').first().boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(300)

    await page.locator('.toolbar-btn[title^="Export as GIF"]').click()
    await page.locator('.export-format-btn', { hasText: 'GIF' }).click()
    await page.waitForTimeout(200)
    const select = page.locator('.export-dialog .export-motion-blur')
    await select.selectOption('4')
    const download = page.waitForEvent('download', { timeout: 60000 })
    await page.locator('.export-dialog .export-btn-primary').click()
    let gif = null
    try {
      const file = await download
      const stream = await file.createReadStream()
      const chunks = []
      for await (const chunk of stream) chunks.push(chunk)
      gif = Buffer.concat(chunks)
    } catch (error) {
      errors.push(String(error.message))
    }
    results.push({ label: 'motion-blur: a GIF exports with motion blur on', ok: !!gif && gif.subarray(0, 6).toString('latin1') === 'GIF89a', detail: gif ? `${gif.length} bytes` : 'no download' })

    const shown = {}
    for (const name of ['WebP', 'MP4', 'Sprite']) {
      const button = page.locator('.export-format-btn', { hasText: name })
      if ((await button.count()) === 0) continue
      await button.click()
      await page.waitForTimeout(150)
      shown[name] = (await select.count()) > 0
    }
    results.push({ label: 'motion-blur: offered for WebP and MP4, not for sprite sheets', ok: shown.Sprite === false && Object.entries(shown).every(([name, on]) => on === (name !== 'Sprite')), detail: JSON.stringify(shown) })
    results.push({ label: 'motion-blur: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
