/**
 * Run a browser benchmark headless and print its table.
 *
 *   node bench/run-bench.mjs [split|work] [--runs 3]
 *
 * Starts its own Vite dev server on a free port (never one left by another
 * session), opens /bench/<name>-bench.html in headless Chrome, clicks Run and
 * prints what the page reports, once per run. Several runs show how much the
 * machine's noise moves the numbers; compare medians, and compare before and
 * after a change on the same machine in the same sitting.
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const name = args.find((a) => !a.startsWith('--')) ?? 'split'
const runsAt = args.indexOf('--runs')
const runs = runsAt === -1 ? 3 : Number(args[runsAt + 1])
if (!['split', 'work'].includes(name)) throw new Error('bench: split or work')

const port = await new Promise((resolve, reject) => {
  const probe = createServer()
  probe.once('error', reject)
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address()
    probe.close((error) => (error ? reject(error) : resolve(port)))
  })
})
const base = `http://127.0.0.1:${port}`
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })

try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) break
    } catch {
      await new Promise((r) => setTimeout(r, 200))
    }
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (let run = 1; run <= runs; run++) {
      const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
      await page.goto(`${base}/bench/${name}-bench.html`)
      await page.click('#run')
      await page.waitForFunction(() => document.getElementById('status')?.textContent === 'done', null, { timeout: 600_000 })
      console.log(`--- run ${run}\n${await page.locator('#out').innerText()}`)
      await page.close()
    }
  } finally {
    await browser.close()
  }
} finally {
  server.kill()
}
