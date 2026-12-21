/**
 * More → Export frame as SVG writes the frame at the playhead. A rectangle
 * turned 30° and moved by an auto-keyed x track is exported at 1000 ms; the
 * downloaded SVG, drawn by the browser, must put it where the DOM preview
 * draws it (compared in stage units).
 */
import { readFile } from 'node:fs/promises'

export default {
  name: 'svg-frame',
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
    await page.locator('.property-row', { has: page.locator('label', { hasText: /^Rotation$/ }) }).locator('input').first().fill('30')
    await page.waitForTimeout(200)
    await page.locator('.preview-autokey-btn').click()
    await page.evaluate(() => {
      const s = document.querySelector('.seek-slider')
      s.value = '1000'
      s.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await page.waitForTimeout(200)
    const rect = page.locator('.preview-panel .preview-canvas [data-element-type="rect"]').first()
    const b = await rect.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2 + 70, b.y + b.height / 2 + 20, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(300)

    // Where the preview draws it, in stage units.
    const drawn = await page.evaluate(() => {
      const stage = document.querySelector('.preview-panel .preview-canvas')
      const el = stage.querySelector('[data-element-type="rect"]')
      // Stage units start inside the stage's border (clientLeft/Top).
      const s = stage.getBoundingClientRect()
      const scale = s.width / stage.offsetWidth
      const left = s.x + stage.clientLeft * scale
      const top = s.y + stage.clientTop * scale
      const r = el.getBoundingClientRect()
      return { x: (r.x - left) / scale, y: (r.y - top) / scale, width: r.width / scale, height: r.height / scale }
    })

    const downloading = page.waitForEvent('download')
    await page.locator('.toolbar-btn', { hasText: 'More' }).first().click()
    await page.locator('.toolbar-more-item', { hasText: 'Export frame as SVG' }).click()
    const download = await downloading
    const svg = await readFile(await download.path(), 'utf8')
    results.push({ label: 'svg-frame: the download is an SVG named for the frame time', ok: /-1000ms\.svg$/.test(download.suggestedFilename()) && svg.startsWith('<svg'), detail: download.suggestedFilename() })

    // Draw the exported file in this browser at 1:1 and measure the rectangle.
    const exported = await page.evaluate((markup) => {
      const host = document.createElement('div')
      host.style.cssText = 'position: fixed; left: 0; top: 0; z-index: 99999'
      host.innerHTML = markup
      document.body.appendChild(host)
      const root = host.querySelector('svg')
      const shape = host.querySelector('g[data-name] rect')
      const o = root.getBoundingClientRect()
      const r = shape.getBoundingClientRect()
      const box = { x: r.x - o.x, y: r.y - o.y, width: r.width, height: r.height }
      host.remove()
      return box
    }, svg)
    const off = Math.max(...['x', 'y', 'width', 'height'].map((k) => Math.abs(exported[k] - drawn[k])))
    const r1 = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 10) / 10])))
    results.push({ label: 'svg-frame: the exported rectangle is turned and moved as the preview draws it', ok: off < 0.75 && exported.width > 70, detail: `svg ${r1(exported)} · preview ${r1(drawn)}` })
    results.push({ label: 'svg-frame: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
