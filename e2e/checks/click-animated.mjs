/**
 * Clicking an element that auto-key has moved selects it. Selecting changes
 * the wrapper's classes; Solid used to write the wrapper's whole style again
 * then, putting its base transform back over the animated one, so the element
 * jumped from under the pointer between mousedown and click, and the click
 * landed on the stage (which deselects).
 */
export default {
  name: 'click-animated',
  async run({ page, context, base }) {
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
    const rect = page.locator('.preview-panel .preview-canvas [data-element-type="rect"]').first()
    await page.locator('.preview-autokey-btn').click()
    await page.evaluate(() => { const s = document.querySelector('.seek-slider'); s.value = '1000'; s.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.waitForTimeout(200)
    const b = await rect.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    const cv = await page.locator('.preview-panel .preview-canvas').boundingBox()
    await page.mouse.click(cv.x + 4, cv.y + cv.height - 4)
    await page.waitForTimeout(200)
    const before = await page.evaluate(() => document.querySelector('.property-panel input')?.value ?? 'none')
    await rect.click()
    await page.waitForTimeout(200)
    const sel = await page.evaluate(() => document.querySelector('.property-panel input')?.value ?? 'none')
    return [{ label: 'click-animated: clicking a moved element selects it', ok: sel !== 'none', detail: `before=${before} after=${sel}` }]
  },
}
