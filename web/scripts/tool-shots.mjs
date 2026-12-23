// Screenshots of server pages (Tools) with four workers. Usage: node scripts/tool-shots.mjs <outdir> [/path ...]
// No paths = every tool in tools-data.ts. Reports status, sideways overflow and console errors.
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:3181'
const [out = '/tmp/numa-shots/tools', ...given] = process.argv.slice(2)
const source = readFileSync(new URL('../src/features/preferences/tools-data.ts', import.meta.url), 'utf8')
const paths = given.length ? given : [...source.matchAll(/\b(?:page|one)\((?:\s*\w+,)?\s*'(\/[^']*)'/g)].map((m) => m[1])
const env = Object.fromEntries(
  readFileSync(new URL('../../dev/.env', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
)
const SIZES = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: Number(process.env.PHONE ?? 390), height: 844 }, isMobile: true, hasTouch: true },
}
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const first = await browser.newContext()
const login = await first.newPage()
await login.goto(`${BASE}/signin`)
await login.getByLabel('Username').fill(env.DEV_USER)
await login.getByLabel('Password').fill(env.DEV_PASSWORD)
await login.getByRole('button', { name: 'Sign in' }).click()
await login.waitForURL((u) => u.pathname !== '/signin', { timeout: 15000 })
const storageState = await first.storageState()

const jobs = Object.keys(SIZES).flatMap((size) => paths.map((path) => ({ size, path })))
let failed = 0
async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { size, path } = job
    const context = await browser.newContext({ ...SIZES[size], storageState, serviceWorkers: 'block' })
    // AMOUNTS=hidden shows the app as it opens.
    if (process.env.AMOUNTS !== 'hidden') await context.addInitScript(() => sessionStorage.setItem('numa-amounts', 'shown'))
    const page = await context.newPage()
    const errors = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(e.message))
    const file = `${out}/${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'}-${size}.png`
    try {
      const res = await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 20000 })
      await page.waitForTimeout(250)
      await page.screenshot({ path: file, fullPage: true })
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      const bad = res.status() >= 400 || over > 0 || errors.length
      if (bad) failed++
      console.log(bad ? 'BAD' : 'ok ', res.status(), size, path, over > 0 ? `OVERFLOW ${over}px` : '', errors.slice(0, 2).join(' | ').slice(0, 200))
    } catch (e) {
      failed++
      console.log('BAD', size, path, e.message.split('\n')[0])
    }
    await context.close()
  }
}
await Promise.all([1, 2, 3, 4].map(worker))
await browser.close()
process.exit(failed ? 1 : 0)
