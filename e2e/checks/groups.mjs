/**
 * Groups draw the same in every preview. Two rectangles are grouped
 * (Ctrl+G), and with auto-key on at 1000 ms the group is turned a quarter
 * turn. The DOM preview nests the children in the group's box; the Canvas
 * and SVG previews draw a flat list, so they must place each child on the
 * stage and turn it with the group. Before, the SVG preview drew no grouped
 * element at all and the Canvas preview drew them at their stored, relative
 * places, unmoved by the group's track.
 */
export default {
  name: 'groups',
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
      for (const [label, value] of [['X', x], ['Y', y], ['W', 40], ['H', 40]]) {
        if (await field(label).count()) {
          await field(label).fill(String(value))
          await field(label).press('Enter')
        }
      }
      await page.waitForTimeout(150)
    }
    await page.locator('.element-type-btn[title="Add Rectangle"]').click()
    await page.waitForTimeout(200)
    await place(60, 50)
    await page.locator('.element-type-btn[title="Add Rectangle"]').click()
    await page.waitForTimeout(200)
    await place(160, 50)

    const rects = page.locator('.preview-panel .preview-canvas [data-element-type="rect"]')
    const ids = await rects.evaluateAll((els) => els.map((el) => el.getAttribute('data-element-id')))
    const centre = async (locator) => {
      const r = await locator.boundingBox()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    const domCentres = async () => Promise.all(ids.map((id) => centre(page.locator(`.preview-panel .preview-canvas [data-element-id="${id}"]`).first())))
    const seek = (ms) =>
      page.evaluate((value) => {
        const slider = document.querySelector('.seek-slider')
        slider.value = String(value)
        slider.dispatchEvent(new Event('input', { bubbles: true }))
      }, ms)
    const near = (p, q, tolerance = 2) => Math.hypot(p.x - q.x, p.y - q.y) < tolerance
    const fmt = (p) => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`

    // Group them: select all (Ctrl+A) with the stage focused, then Ctrl+G.
    const rest = await domCentres()
    await page.mouse.click(rest[0].x, rest[0].y)
    // The size field keeps focus (the stage's mousedown prevents the default), and shortcuts skip inputs.
    await page.evaluate(() => document.activeElement?.blur())
    await page.keyboard.press('Control+a')
    await page.waitForTimeout(150)
    await page.keyboard.press('Control+g')
    await page.waitForTimeout(300)
    const grouped = await page.evaluate(() => document.querySelectorAll('.preview-panel .preview-canvas .group-child').length)
    const atRest = await domCentres()
    results.push({ label: 'groups: Ctrl+G groups the two rectangles where they were', ok: grouped >= 2 && near(atRest[0], rest[0]) && near(atRest[1], rest[1]), detail: `${grouped} group children; ${atRest.map(fmt).join(' ')}` })

    // Turn the group a quarter turn at 1000 ms.
    await page.locator('.preview-autokey-btn').click()
    await seek(1000)
    await page.waitForTimeout(200)
    const pivot = { x: (rest[0].x + rest[1].x) / 2, y: rest[0].y }
    const handle = await centre(page.locator('.preview-panel .rotation-handle').first())
    const reach = Math.hypot(handle.x - pivot.x, handle.y - pivot.y)
    await page.mouse.move(handle.x, handle.y)
    await page.mouse.down()
    await page.mouse.move(pivot.x + reach * 0.7, pivot.y - reach * 0.7, { steps: 5 })
    await page.mouse.move(pivot.x + reach, pivot.y, { steps: 5 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    const dom = await domCentres()
    // A quarter turn clockwise about the group's centre: left/right become top/bottom.
    const expected = rest.map((p) => ({ x: pivot.x - (p.y - pivot.y), y: pivot.y + (p.x - pivot.x) }))
    results.push({ label: 'groups: the DOM preview turns the children with the group', ok: dom.every((p, i) => near(p, expected[i], 3)), detail: `${dom.map(fmt).join(' ')} expected ${expected.map(fmt).join(' ')}` })

    // The Canvas preview: the fill colour where the DOM preview draws each child, background where they rested.
    const fill = await page.evaluate((id) => getComputedStyle(document.querySelector(`.preview-panel .preview-canvas [data-element-id="${id}"]`)).backgroundColor, ids[0])
    await page.locator('.preview-panel select').first().selectOption('canvas')
    await page.waitForTimeout(600)
    await seek(1000)
    await page.waitForTimeout(300)
    const pixels = await page.evaluate((points) => {
      const canvas = document.querySelector('.preview-panel .preview-canvas-renderer canvas')
      if (!canvas) return null
      const r = canvas.getBoundingClientRect()
      const ctx = canvas.getContext('2d')
      return points.map((p) => {
        const x = Math.round(((p.x - r.left) / r.width) * canvas.width)
        const y = Math.round(((p.y - r.top) / r.height) * canvas.height)
        const [red, green, blue] = ctx.getImageData(x, y, 1, 1).data
        return `rgb(${red}, ${green}, ${blue})`
      })
    }, [...dom, ...rest])
    const sameColour = (a, b) => {
      const pa = a.match(/\d+/g).map(Number)
      const pb = b.match(/\d+/g).map(Number)
      return pa.slice(0, 3).every((v, i) => Math.abs(v - pb[i]) <= 6)
    }
    const canvasOk = !!pixels && sameColour(pixels[0], fill) && sameColour(pixels[1], fill) && !sameColour(pixels[2], fill) && !sameColour(pixels[3], fill)
    results.push({ label: 'groups: the Canvas preview draws the children where the DOM preview does', ok: canvasOk, detail: `fill ${fill}; turned ${pixels?.slice(0, 2).join(' ')}; rest ${pixels?.slice(2).join(' ')}` })

    // The SVG preview.
    await page.locator('.preview-panel select').first().selectOption('svg')
    await page.waitForTimeout(600)
    await seek(1000)
    await page.waitForTimeout(300)
    const svg = await page.evaluate((list) => list.map((id) => {
      const el = document.querySelector(`.preview-panel svg [data-element-id="${id}"]`)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    }), ids)
    results.push({ label: 'groups: the SVG preview draws the children where the DOM preview does', ok: svg.every((p, i) => p && near(p, dom[i], 3)), detail: svg.map((p) => (p ? fmt(p) : 'missing')).join(' ') })

    results.push({ label: 'groups: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
