// Contact sheets of screenshots. Usage: node scripts/sheet.mjs <dir> <desktop|phone> <outprefix>
import { readdirSync } from 'node:fs'
import sharp from 'sharp'
const [dir, size, out] = process.argv.slice(2)
const [w, h, cols, rows] = size === 'phone' ? [300, 640, 7, 2] : [660, 560, 3, 3]
const files = readdirSync(dir).filter((f) => f.endsWith(`-${size}.png`))
const per = cols * rows
await Promise.all(Array.from({ length: Math.ceil(files.length / per) }, async (_, s) => {
  const composite = await Promise.all(files.slice(s * per, (s + 1) * per).flatMap((f, i) => {
    const left = (i % cols) * (w + 10), top = Math.floor(i / cols) * (h + 30)
    return [
      sharp(`${dir}/${f}`).resize({ width: w }).toBuffer().then(async (b) => {
        const m = await sharp(b).metadata()
        return { input: await sharp(b).extract({ left: 0, top: 0, width: w, height: Math.min(h, m.height) }).toBuffer(), left, top: top + 24 }
      }),
      { input: Buffer.from(`<svg width="${w}" height="24"><text x="4" y="17" font-size="15" font-family="sans-serif">${f.replace(`-${size}.png`, '')}</text></svg>`), left, top },
    ]
  }))
  await sharp({ create: { width: cols * (w + 10), height: rows * (h + 30), channels: 3, background: '#bbb' } }).composite(composite).png().toFile(`${out}-${s}.png`)
}))
