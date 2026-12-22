import { describe, expect, it } from 'vitest'
import { parseQuantity, paymentSentence, totals } from './money-math'

describe('document money', () => {
  it('adds lines and tax with per-line rounding', () => {
    expect(totals([{ quantity: 1.5, unitPrice: 333, taxRate: 11 }, { quantity: 1, unitPrice: 0, taxRate: 0 }])).toEqual({
      subtotal: 500,
      tax: 55,
      total: 555,
    })
  })
  it('reads a quantity with comma or point', () => {
    expect(parseQuantity('1,5')).toBe(1.5)
    expect(parseQuantity(' 2 ')).toBe(2)
    expect(parseQuantity('1.000,5')).toBeNaN()
    expect(parseQuantity('')).toBeNaN()
  })
  it('says what a payment does', () => {
    const money = (n: number) => `Rp ${n}`
    expect(paymentSentence({ kind: 'invoice', amount: 100, withheld: 2, balance: 100, account: 'Bank', inBooks: false, money })).toBe(
      'Rp 98 goes into Bank. Rp 2 is kept as tax withheld. The invoice is then paid.',
    )
    expect(paymentSentence({ kind: 'bill', amount: 40, withheld: 0, balance: 100, account: 'Bank', inBooks: false, money })).toBe(
      'Rp 40 goes out of Bank. Rp 60 is still open.',
    )
  })
})
