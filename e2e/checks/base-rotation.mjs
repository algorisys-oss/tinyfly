/**
 * An element's base rotation survives animated transforms. A 60×60 rectangle
 * turned 30° has an on-screen box of about 82×82. Once it has an `x` track,
 * the DOM and SVG previews and an exported embed must still draw it turned
 * (they used to write `translateX(…)` over the rotation and draw 60×60),
 * and the selection handles must sit on the drawing.
 */
const TURNED = (box) => box.width > 75 && box.height > 75

export default {
  name: 'base-rotation',
  async run({ page, context, base }) {
    const results = []
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))

    // Exported HTML played by the player, in this browser's own layout.
    await page.goto(`${base}/e2e/harness.html`)
    const embed = await page.evaluate(async () => {
      const { generateElementHtml } = await import('/src/editor/utils/element-html.ts')
      const { TinyflyPlayer } = await import('/src/player/player.ts')
      const host = document.createElement('div')
      host.style.cssText = 'position: relative; width: 400px; height: 300px'
      host.innerHTML = generateElementHtml({
        id: 'r', name: 'Card', type: 'rect', x: 50, y: 50, width: 60, height: 60, rotation: 30, opacity: 1,
        visible: true, locked: false, fill: '#f00', stroke: '#000', strokeWidth: 0, borderRadius: 0,
      })
      document.body.appendChild(host)
      const player = new TinyflyPlayer(host)
      await player.load({ id: 'a', name: 'a', config: { duration: 1000 }, tracks: [{ id: 'x', target: 'Card', property: 'x', keyframes: [{ time: 0, value: 0 }, { time: 1000, value: 60 }] }] })
      player.seek(500)
      const card = host.querySelector('[data-tinyfly="Card"]')
      const r = card.getBoundingClientRect()
      return { width: r.width, height: r.height, transform: card.style.transform }
    })
    results.push({ label: 'base-rotation: an exported embed keeps the rotation under an animated x', ok: TURNED(embed) && /translateX\(30px\)/.test(embed.transform), detail: JSON.stringify(embed) })

    // The studio: a turned rectangle, then an auto-keyed move.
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
    await page.locator('.property-row', { has: page.locator('label', { hasText: /^Rotation$/ }) }).locator('input').first().fill('30')
    await page.waitForTimeout(300)

    const rect = page.locator('.preview-panel [data-element-type="rect"]').first()
    const seek = (ms) =>
      page.evaluate((v) => {
        const s = document.querySelector('.seek-slider')
        s.value = String(v)
        s.dispatchEvent(new Event('input', { bubbles: true }))
      }, ms)
    await page.locator('.preview-autokey-btn').click()
    await seek(1000)
    await page.waitForTimeout(200)
    const b = await rect.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(300)

    // The corner handles' extent against the drawn box.
    const handlesMatch = async (drawn) => {
      const corners = await Promise.all([0, 2, 5, 7].map(async (i) => {
        const h = await page.locator('.preview-panel .resize-handle').nth(i).boundingBox()
        return { x: h.x + h.width / 2, y: h.y + h.height / 2 }
      }))
      const xs = corners.map((c) => c.x)
      const ys = corners.map((c) => c.y)
      const off = Math.max(Math.abs(Math.min(...xs) - drawn.x), Math.abs(Math.min(...ys) - drawn.y), Math.abs(Math.max(...xs) - (drawn.x + drawn.width)), Math.abs(Math.max(...ys) - (drawn.y + drawn.height)))
      return off < 2
    }

    for (const time of [1000, 0]) {
      await seek(time)
      await page.waitForTimeout(250)
      const drawn = await rect.boundingBox()
      const onDrawing = await handlesMatch(drawn)
      results.push({ label: `base-rotation: DOM preview keeps the rotation under an x track at ${time} ms, handles on it`, ok: TURNED(drawn) && onDrawing, detail: `${Math.round(drawn.width)}×${Math.round(drawn.height)} handles on drawing: ${onDrawing}` })
    }

    await page.locator('.preview-panel select').first().selectOption('svg')
    await page.waitForTimeout(500)
    await seek(1000)
    await page.waitForTimeout(300)
    const svgShape = await page.evaluate(() => {
      const shape = document.querySelector('.preview-panel svg [data-element-id]')
      const r = shape?.getBoundingClientRect()
      return r ? { width: r.width, height: r.height, transform: shape.style.transform } : null
    })
    results.push({ label: 'base-rotation: SVG preview draws the rotation under an x track', ok: !!svgShape && TURNED(svgShape), detail: JSON.stringify(svgShape) })

    results.push({ label: 'base-rotation: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
