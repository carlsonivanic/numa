import { amountsHidden } from './privacy'

const group = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
const MINUS = '−'
const NBSP = '\u00a0'
const DOTS = '•••••'

/** 1234567 -> "1.234.567", also while amounts are hidden: for text the user types or sends. */
export const plainNumber = (n: number) => group.format(Math.round(n)).replace('-', MINUS)

/** An amount without "Rp": 1234567 -> "1.234.567" */
export const formatNumber = (n: number) => (amountsHidden() ? DOTS : plainNumber(n))

/** -1234567 -> "−Rp 1.234.567". `signed` also shows "+" for money that comes in. */
export const formatRp = (n: number, signed = false) => (amountsHidden() ? `Rp${NBSP}${DOTS}` : plainRp(n, signed))

/** formatRp that never hides: for text the user sends to someone. */
export function plainRp(n: number, signed = false) {
  const r = Math.round(n)
  const sign = r < 0 ? MINUS : signed && r > 0 ? '+' : ''
  return `${sign}Rp${NBSP}${group.format(Math.abs(r))}`
}

/** Text from the server with amounts in it, such as an alert. */
export const maskAmounts = (text: string) => (amountsHidden() ? text.replace(/Rp\.?\s*[-−]?\d[\d.,]*|\d{1,3}([.,]\d{3})+/g, DOTS) : text)

/** Axis and tile labels: 850 rb, 12,4 jt, 1,2 M */
export function formatShort(n: number) {
  if (amountsHidden()) return '•••'
  const abs = Math.abs(n)
  const sign = n < 0 ? MINUS : ''
  const units: [number, string][] = [
    [1e12, 'T'],
    [1e9, 'M'],
    [1e6, 'jt'],
    [1e3, 'rb'],
  ]
  for (const [size, unit] of units) {
    // 999 950 000 rounds to "1.000 jt": move up a unit instead.
    if (abs >= size * 0.99995) {
      return `${sign}${(abs / size).toLocaleString('id-ID', { maximumFractionDigits: 1 })}${NBSP}${unit}`
    }
  }
  return `${sign}${Math.round(abs)}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** ISO "2026-12-21" (or a date-time) -> local Date without the UTC shift of `new Date(iso)`. */
export function parseDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d || 1)
}

export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** "21 Dec 2026" */
export function formatDate(iso: string) {
  const d = parseDate(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "21 Dec" */
export const formatDay = (iso: string) => formatDate(iso).slice(0, -5)

/** "2026-12" -> "Dec" or "Dec 2026" */
export function formatMonth(iso: string, withYear = false) {
  const d = parseDate(iso)
  return withYear ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : MONTHS[d.getMonth()]
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export type RangePreset = '1M' | '3M' | '6M' | '1Y' | 'ALL' | 'CUSTOM'
export interface Range {
  preset: RangePreset
  from?: string
  to?: string
}

/** Start and end of a preset range that ends on `today`. ALL has no start. */
export function rangeFor(preset: Exclude<RangePreset, 'CUSTOM'>, today = new Date()): Range {
  const to = toISODate(today)
  if (preset === 'ALL') return { preset, to }
  const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 }[preset]
  const from = new Date(today.getFullYear(), today.getMonth() - months, 1)
  // Same day of the month, clamped: 31 Mar minus 1 month is 28 Feb, not 3 Mar.
  const last = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate()
  from.setDate(Math.min(today.getDate(), last))
  return { preset, from: toISODate(from), to }
}

/** Money field text: keeps digits only, groups them. Returns the caret position in the new text. */
export function formatMoneyInput(raw: string, caret = raw.length) {
  const digitsBeforeCaret = raw.slice(0, caret).replace(/\D/g, '').length
  const all = raw.replace(/\D/g, '')
  const digits = all.replace(/^0+(?=\d)/, '').slice(0, 15)
  const text = digits ? group.format(Number(digits)) : ''
  let position = 0
  let seen = 0
  const wanted = Math.max(0, digitsBeforeCaret - (all.length - all.replace(/^0+(?=\d)/, '').length))
  while (position < text.length && seen < wanted) {
    if (/\d/.test(text[position])) seen++
    position++
  }
  return { text, value: digits ? Number(digits) : null, caret: position }
}
