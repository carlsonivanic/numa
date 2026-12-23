import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { formatDate, formatMoneyInput, formatNumber, formatRp, formatShort, maskAmounts, plainNumber, plainRp, rangeFor } from './format'
import { setAmountsHidden } from './privacy'

const nbsp = (s: string) => s.replace(/\u00a0/g, ' ')

beforeAll(() => setAmountsHidden(false))

describe('format', () => {
  it('formats rupiah with sign', () => {
    expect(nbsp(formatRp(1234567))).toBe('Rp 1.234.567')
    expect(nbsp(formatRp(-5000))).toBe('−Rp 5.000')
    expect(nbsp(formatRp(5000, true))).toBe('+Rp 5.000')
    expect(nbsp(formatRp(-0.2))).toBe('Rp 0')
  })
  it('shortens amounts', () => {
    expect(nbsp(formatShort(12_400_000))).toBe('12,4 jt')
    expect(nbsp(formatShort(1_200_000_000))).toBe('1,2 M')
    expect(nbsp(formatShort(999_999_999))).toBe('1 M')
  })
  it('formats dates without a time zone shift', () => {
    expect(formatDate('2026-12-21')).toBe('21 Dec 2026')
  })
  it('clamps ranges to the month end', () => {
    expect(rangeFor('1M', new Date(2026, 2, 31)).from).toBe('2026-02-28')
    expect(rangeFor('1Y', new Date(2026, 11, 22)).from).toBe('2025-12-22')
    expect(rangeFor('ALL', new Date(2026, 0, 1)).from).toBeUndefined()
  })
  it('groups while typing and keeps the caret', () => {
    expect(formatMoneyInput('1250000')).toEqual({ text: '1.250.000', value: 1250000, caret: 9 })
    // typed "9" after the first digit of "1.000"
    expect(formatMoneyInput('19.000', 2)).toEqual({ text: '19.000', value: 19000, caret: 2 })
    expect(formatMoneyInput('007').text).toBe('7')
    expect(formatMoneyInput('abc')).toEqual({ text: '', value: null, caret: 0 })
  })
})

describe('hidden amounts', () => {
  beforeEach(() => setAmountsHidden(true))
  afterEach(() => setAmountsHidden(false))

  it('covers every amount, also the sign', () => {
    expect(nbsp(formatRp(-1234567, true))).toBe('Rp •••••')
    expect(formatNumber(1234567)).toBe('•••••')
    expect(formatShort(12_400_000)).toBe('•••')
    expect(maskAmounts('Kas Rp 1.250.000 di bawah 2,000,000 sejak 21 Dec 2026')).toBe('Kas ••••• di bawah ••••• sejak 21 Dec 2026')
  })
  it('keeps typed and shared amounts', () => {
    expect(plainNumber(1234567)).toBe('1.234.567')
    expect(nbsp(plainRp(-5000))).toBe('−Rp 5.000')
    expect(formatMoneyInput('1250000').text).toBe('1.250.000')
  })
})
