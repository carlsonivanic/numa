import { describe, expect, it } from 'vitest'
import { groupOf } from './groups'
import { monthRange, periodRange } from './period'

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
  it('crosses the year', () => {
    expect(periodRange('last-month', today)).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(periodRange('this-quarter', today)).toEqual({ from: '2026-01-01', to: '2026-03-31' })
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})
