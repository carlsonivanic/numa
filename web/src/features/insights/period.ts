import { formatDate, formatMonth, toISODate } from '@/lib/format'

/** "2026" (a year), "2026-Q3" or "2026-09". Links may also say "this-year" or "this-month". */
export type PeriodKey = string
export const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4']

/** The period of a link. A text that is not a period gives this year. */
export function periodKey(key: string | null, today = new Date()): PeriodKey {
  const year = String(today.getFullYear())
  if (key === 'this-month') return toISODate(today).slice(0, 7)
  return key && /^\d{4}(-Q[1-4]|-(0[1-9]|1[0-2]))?$/.test(key) ? key : year
}

export function periodRange(key: PeriodKey) {
  const [year, part] = key.split('-')
  if (!part) return { from: `${year}-01-01`, to: `${year}-12-31` }
  if (!part.startsWith('Q')) return monthRange(key)
  const last = Number(part[1]) * 3
  const month = (m: number) => `${year}-${String(m).padStart(2, '0')}`
  return { from: monthRange(month(last - 2)).from, to: monthRange(month(last)).to }
}

/** "2026", "Q3 2026", "Sep 2026" */
export function periodLabel(key: PeriodKey) {
  const [year, part] = key.split('-')
  return !part ? year : part.startsWith('Q') ? `${part} ${year}` : formatMonth(key, true)
}

/** First and last day of "2026-12". */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number)
  return { from: `${month}-01`, to: toISODate(new Date(y, m, 0)) }
}

export const rangeText = (from: string, to: string) => (from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`)

export const longMonth = (month: string) => formatMonth(month, true)
