// Screenshots at desktop and phone size, with overflow and console checks.
// Run `pnpm dev` first (or `VITE_MOCK=1 pnpm dev`). Usage:
//   node scripts/shots.mjs [--full] / /sales "/preferences/kit@@Money out"
// "path@@Name" clicks the button or row with that name before the shot.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:3181'
const OUT = '/tmp/numa-shots'
const full = process.argv.includes('--full')
const targets = process.argv.slice(2).filter((a) => a !== '--full')
if (!targets.length) targets.push('/')

const envFile = new URL('../../dev/.env', import.meta.url)
const env = existsSync(envFile)
  ? Object.fromEntries(
      readFileSync(envFile, 'utf8')
        .split('\n')
        .filter((l) => l.includes('='))
        .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
    )
  : {}

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
let failed = false
for (const { name, ...options } of SIZES) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' })
  // AMOUNTS=hidden shows the app as it opens.
  if (process.env.AMOUNTS !== 'hidden') await context.addInitScript(() => sessionStorage.setItem('numa-amounts', 'shown'))
  const page = await context.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  let signedIn = false
  for (const target of targets) {
    const [path, click] = target.split('@@')
    if (!signedIn && !path.startsWith('/signin')) {
      await page.goto(`${BASE}/signin`)
      await page.getByLabel('Username').fill(env.DEV_USER ?? 'sample')
      await page.getByLabel('Password').fill(env.DEV_PASSWORD ?? 'sample')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await page.waitForURL((u) => u.pathname !== '/signin', { timeout: 15000 })
      signedIn = true
    }
    errors.length = 0
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    if (click) await page.getByRole('button', { name: click }).or(page.getByRole('row', { name: click })).first().click()
    await page.waitForTimeout(900)
    const slug = (path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home') + (click ? `-${click.replace(/\W+/g, '-')}` : '')
    const file = `${OUT}/${slug}-${name}.png`
    await page.screenshot({ path: file, fullPage: full && !click })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - screen.width)
    console.log(file, overflow > 0 ? `OVERFLOW ${overflow}px` : 'ok', errors.length ? `\n  ${errors.join('\n  ')}` : '')
    if (overflow > 0 || errors.length) failed = true
  }
  await context.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
