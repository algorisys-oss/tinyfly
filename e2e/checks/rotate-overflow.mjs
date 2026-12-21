/**
 * Rotating with the handle turns by the angle dragged, even when the element
 * hangs past the artboard's edge. The artboard clips its content
 * (overflow: hidden) but could still be scrolled by the browser; the drawing
 * then shifted while gestures measured from the unscrolled box, and a quarter
 * turn came out at 78°.
 */
export default {
  name: 'rotate-overflow',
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

    // A 60 px square whose bottom hangs past the artboard's bottom edge.
    await page.locator('.element-type-btn[title="Add Rectangle"]').click()
    await page.waitForTimeout(200)
    const height = await page.evaluate(() => parseFloat(document.querySelector('.preview-panel .preview-canvas').style.height))
    const field = (label) => page.locator('.property-row', { has: page.locator('label', { hasText: new RegExp(`^${label}$`) }) }).locator('input').first()
    await field('X').fill('100')
    await field('X').press('Enter')
    await field('Y').fill(String(height - 50))
    await field('Y').press('Enter')
    await page.waitForTimeout(200)

    const rect = page.locator('.preview-panel .preview-canvas [data-element-type="rect"]').first()
    await rect.click()
    await page.waitForTimeout(200)
    const box = await rect.boundingBox()
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const hb = await page.locator('.preview-panel .rotation-handle').first().boundingBox()
    const from = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 }
    const reach = Math.hypot(from.x - centre.x, from.y - centre.y)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(centre.x + reach * 0.7, centre.y - reach * 0.7, { steps: 5 })
    await page.mouse.move(centre.x + reach, centre.y, { steps: 5 })
    await page.mouse.up()
    await page.waitForTimeout(250)

    const rotation = Number(await field('Rotation').inputValue())
    const scrolled = await page.evaluate(() => {
      const c = document.querySelector('.preview-panel .preview-canvas')
      return { top: c.scrollTop, left: c.scrollLeft }
    })
    results.push({ label: 'rotate-overflow: a quarter-turn drag turns 90° with the element past the edge', ok: Math.abs(rotation - 90) <= 1, detail: `rotation ${rotation}°` })
    results.push({ label: 'rotate-overflow: the artboard is not scrolled', ok: scrolled.top === 0 && scrolled.left === 0, detail: JSON.stringify(scrolled) })
    results.push({ label: 'rotate-overflow: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
