/**
 * Lines are picked by their stroke, not their box. A diagonal line is drawn
 * across a rectangle: its box covers the whole rectangle, but its stroke misses
 * the rectangle's top-left corner. A click there must select the rectangle
 * (the line's box used to take it); a click on the stroke must still select
 * the line. Checked in the DOM preview and in the Canvas renderer's hit layer.
 */
export default {
  name: 'stroke-hit',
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
    await page.waitForTimeout(200)
    await page.locator('.element-type-btn[title="Add Line"]').click()
    await page.waitForTimeout(300)

    const rect = await page.locator('.preview-panel [data-element-type="rect"]').first().boundingBox()
    const drag = async (from, to) => {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 })
      await page.mouse.move(to.x, to.y, { steps: 4 })
      await page.mouse.up()
      await page.waitForTimeout(200)
    }
    const centre = async (locator) => {
      const b = await locator.boundingBox()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }
    // The new line is selected: drag its ends to make it run from below-left
    // of the rectangle to above-right, through its middle.
    const start = { x: rect.x - 40, y: rect.y + rect.height + 40 }
    const end = { x: rect.x + rect.width + 40, y: rect.y - 40 }
    await drag(await centre(page.locator('.preview-panel .resize-handle').nth(0)), start)
    await drag(await centre(page.locator('.preview-panel .resize-handle').nth(1)), end)

    const corner = { x: rect.x + 8, y: rect.y + 8 }
    const onStroke = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
    const selectedType = () =>
      page.evaluate(() => {
        const layer = document.querySelector('.preview-hit-layer') ?? document.querySelector('.preview-panel')
        return layer.querySelector('.preview-element.selected')?.getAttribute('data-element-type') ?? null
      })
    const lineBox = await page.locator('.preview-panel [data-element-type="line"]').first().boundingBox()
    const covered = lineBox.x <= corner.x && lineBox.y <= corner.y && lineBox.x + lineBox.width >= corner.x && lineBox.y + lineBox.height >= corner.y
    results.push({ label: 'stroke-hit: the line\'s box covers the rectangle\'s corner (the test is meaningful)', ok: covered, detail: JSON.stringify(lineBox) })

    for (const renderer of ['dom', 'canvas']) {
      await page.locator('.preview-panel select').first().selectOption(renderer)
      await page.waitForTimeout(400)
      await page.mouse.click(corner.x, corner.y)
      await page.waitForTimeout(200)
      const offStroke = await selectedType()
      await page.mouse.click(onStroke.x, onStroke.y)
      await page.waitForTimeout(200)
      const atStroke = await selectedType()
      results.push({ label: `stroke-hit (${renderer}): a click in the line's box off its stroke selects what is under it`, ok: offStroke === 'rect', detail: `selected: ${offStroke}` })
      results.push({ label: `stroke-hit (${renderer}): a click on the stroke selects the line`, ok: atStroke === 'line', detail: `selected: ${atStroke}` })
    }

    results.push({ label: 'stroke-hit: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
