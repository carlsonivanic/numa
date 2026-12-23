// Icons of the server pages: one SVG sprite from Phosphor. `node scripts/sprite.mjs` after you add a name.
import { writeFileSync } from 'node:fs'
import * as phosphor from '@phosphor-icons/react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const names = `archive arrow-down arrow-down-left arrow-left arrow-right arrow-up arrow-up-right arrows-clockwise arrows-left-right
bank bell book-open books buildings calculator calendar-blank calendar-check calendar-dots caret-down caret-left caret-right caret-up caret-up-down
chart-bar chart-line chart-line-down check check-circle check-square clock clock-counter-clockwise coins copy database device-mobile
dots-three dots-three-vertical download-simple envelope eye eye-slash factory file file-arrow-up file-csv file-magnifying-glass file-pdf
file-text files floppy-disk folder-simple funnel-simple gavel gear-six hand-coins hourglass house identification-card info key link
link-break list list-checks list-numbers lock-key magnifying-glass minus money note-pencil notebook package paper-plane-tilt paperclip
password pause pencil-simple percent play plugs-connected plus printer question receipt scales scroll seal-check shield-check
sidebar-simple sign-out signature stack star storefront tag toolbox trash tree-structure upload-simple user user-list users
users-three wallet warning warning-circle wrench x`.split(/\s+/)

// Active tab and sidebar item use the fill weight.
const filled = `house wallet receipt storefront package users-three percent chart-bar toolbox gear-six dots-three list star`.split(' ')

const symbol = (name, weight) => {
  const Icon = phosphor[name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())]
  if (!Icon) throw new Error(`No Phosphor icon "${name}"`)
  const svg = renderToStaticMarkup(createElement(Icon, { weight }))
  const body = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'))
  return `<symbol id="${name}${weight === 'fill' ? '-fill' : ''}" viewBox="0 0 256 256" fill="currentColor">${body}</symbol>`
}

const symbols = [...names.map((n) => symbol(n, 'regular')), ...filled.map((n) => symbol(n, 'fill'))]
writeFileSync(
  new URL('../../src/main/resources/static/img/icons.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join('\n')}\n</svg>\n`,
)
console.log(`${symbols.length} icons`)
