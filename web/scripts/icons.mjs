// PWA icons and favicon from the mark: `pnpm icons`.
import { writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { MARK_ARCH, MARK_LEFT, MARK_RIGHT } from '../src/components/brand/mark.ts'

// Same values as src/index.css (an SVG file cannot read the CSS tokens).
const PRIMARY = '#0b5f6b'
const SECONDARY = '#f0a35e'

/** `scale` = mark size as a share of the icon; `radius` = corner radius on a 512 canvas, null = no background. */
function svg({ scale, radius = 0, main = '#ffffff', accent = SECONDARY }) {
  const size = 512 * scale * (24 / 18) // the mark is 18 units wide on its 24 grid
  const offset = (512 - size) / 2
  const background = radius === null ? '' : `<rect width="512" height="512" rx="${radius}" fill="${PRIMARY}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${background}<g transform="translate(${offset} ${offset}) scale(${size / 24})" ><path d="${MARK_LEFT}" fill="${main}"/><path d="${MARK_ARCH}" fill="${main}"/><path d="${MARK_RIGHT}" fill="${accent}"/></g></svg>`
}

const png = (name, size, source) => sharp(Buffer.from(source)).resize(size, size).png().toFile(`public/icons/${name}`)

writeFileSync('public/icons/favicon.svg', svg({ scale: 0.6, radius: 116 }))
await Promise.all([
  png('icon-192.png', 192, svg({ scale: 0.54, radius: 116 })),
  png('icon-512.png', 512, svg({ scale: 0.54, radius: 116 })),
  png('maskable-512.png', 512, svg({ scale: 0.46 })),
  png('apple-touch-icon.png', 180, svg({ scale: 0.54 })),
  png('monochrome-512.png', 512, svg({ scale: 0.54, radius: null, accent: '#ffffff' })),
])
