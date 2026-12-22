import { describe, expect, it } from 'vitest'
import { groupOf } from './groups'
import { monthRange, periodKey, periodLabel, periodRange } from './period'

describe('account groups', () => {
  const account = (type: 'ASSET' | 'LIABILITY', name: string, role: 'RECEIVABLE' | 'PAYABLE' | null = null) => ({ type, name, role, isCashBank: false })
  it('uses plain groups', () => {
    expect(groupOf(account('ASSET', 'Piutang Usaha', 'RECEIVABLE'))).toBe('Owed to you')
    expect(groupOf(account('ASSET', 'Akum. Penyusutan Kendaraan'))).toBe('Equipment')
    expect(groupOf(account('ASSET', 'Biaya Dibayar Dimuka'))).toBe('Other things you own')
    expect(groupOf(account('LIABILITY', 'Hutang Usaha', 'PAYABLE'))).toBe('You owe')
    expect(groupOf(account('ASSET', 'Piutang Karyawan'))).toBe('Other things you own')
    expect(groupOf(account('LIABILITY', 'Hutang Pinjaman Investor'))).toBe('Debts')
  })
})

describe('periods', () => {
  const today = new Date(2026, 0, 15)
  it('reads a year, a quarter and a month', () => {
    expect(periodRange('2025')).toEqual({ from: '2025-01-01', to: '2025-12-31' })
    expect(periodRange('2025-Q1')).toEqual({ from: '2025-01-01', to: '2025-03-31' })
    expect(periodRange('2025-Q4')).toEqual({ from: '2025-10-01', to: '2025-12-31' })
    expect(periodRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(['2025', '2025-Q3', '2025-09'].map(periodLabel)).toEqual(['2025', 'Q3 2025', 'Sep 2025'])
  })
  it('understands links and falls back to this year', () => {
    expect(periodKey('this-month', today)).toBe('2026-01')
    for (const key of [null, 'this-year', '2025-Q5', '2025-13', 'x']) expect(periodKey(key, today)).toBe('2026')
  })
})
