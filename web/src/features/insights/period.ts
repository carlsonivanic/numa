import { formatDate, formatMonth, toISODate } from '@/lib/format'

export const PERIODS = [
  ['this-month', 'This month'],
  ['last-month', 'Last month'],
  ['this-quarter', 'This quarter'],
  ['this-year', 'This year'],
  ['last-year', 'Last year'],
  ['custom', 'Custom dates'],
] as const
export type PeriodKey = (typeof PERIODS)[number][0]

export function periodRange(key: Exclude<PeriodKey, 'custom'>, today = new Date()) {
  const y = today.getFullYear()
  const m = today.getMonth()
  const q = m - (m % 3)
  const [from, to] = {
    'this-month': [new Date(y, m, 1), new Date(y, m + 1, 0)],
    'last-month': [new Date(y, m - 1, 1), new Date(y, m, 0)],
    'this-quarter': [new Date(y, q, 1), new Date(y, q + 3, 0)],
    'this-year': [new Date(y, 0, 1), new Date(y, 11, 31)],
    'last-year': [new Date(y - 1, 0, 1), new Date(y - 1, 11, 31)],
  }[key]
  return { from: toISODate(from), to: toISODate(to) }
}

/** First and last day of "2026-12". */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number)
  return { from: `${month}-01`, to: toISODate(new Date(y, m, 0)) }
}

export const rangeText = (from: string, to: string) => (from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`)

export const longMonth = (month: string) => formatMonth(month, true)
