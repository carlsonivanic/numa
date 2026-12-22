import { describe, expect, it } from 'vitest'
import { CATALOG } from './catalog'
import { distance, rank } from './match'

const find = (text: string) => rank(text, CATALOG).map((d) => d.id)
const JOURNAL = '/money?new=journal'

describe('Cmd+K finds what people mean', () => {
  it.each([
    // The words of the first person who got lost.
    ['transaction', '/money'],
    ['transactions', '/money'],
    ['transaksi', '/money'],
    ['how can I see my transactions', '/money'],
    ['dimana lihat transaksi', '/money'],
    ['manual journal', JOURNAL],
    ['add manual journal', JOURNAL],
    ['jurnal manual', JOURNAL],
    ['cara tambah jurnal manual', JOURNAL],
    ['buat jurnal', JOURNAL],
    ['jurnal umum', JOURNAL],
    ['jurnal penyesuaian', JOURNAL],
    ['book entry', JOURNAL],
    ['jurnl manul', JOURNAL],
    // English
    ['add expense', '/money?new=out'],
    ['record income', '/money?new=in'],
    ['create invoice', '/sales?new=invoice'],
    ['new customer', '/sales/customers?new=customer'],
    ['add employee', '/team?new=person'],
    ['balance sheet', '/insights/reports?report=balance-sheet'],
    ['p&l', '/insights/reports?report=profit-loss'],
    ['chart of accounts', '/preferences/categories'],
    ['bank reconciliation', '/money/matching'],
    ['close books', '/preferences/months'],
    ['unpaid invoices', '/sales/owed'],
    ['change password', '/account/password'],
    ['general ledger', '/insights/explore'],
    ['depreciation', '/stock/equipment'],
    // Indonesian
    ['uang masuk', '/money?new=in'],
    ['uang keluar', '/money?new=out'],
    ['catat pengeluaran', '/money?new=out'],
    ['transfer antar rekening', '/money?new=transfer'],
    ['bikin faktur', '/sales?new=invoice'],
    ['tambah pelanggan', '/sales/customers?new=customer'],
    ['laba rugi', '/insights/reports?report=profit-loss'],
    ['laporan laba rugi', '/insights/reports?report=profit-loss'],
    ['neraca', '/insights/reports?report=balance-sheet'],
    ['neraca saldo', '/insights/reports?report=trial-balance'],
    ['arus kas', '/insights/reports?report=cash-flow'],
    ['buku besar', '/insights/explore'],
    ['piutang', '/sales/owed'],
    ['hutang', '/purchases/owe'],
    ['tutup buku', '/preferences/months'],
    ['rekonsiliasi', '/money/matching'],
    ['stok opname', '/stock/movements'],
    ['bayar gaji', '/team/payroll?new=payroll'],
    ['lapor pajak', '/taxes/filings'],
    ['ganti kata sandi', '/account/password'],
    // Typing mistakes and half words
    ['transksi', '/money'],
    ['trasaction', '/money'],
    ['pelangan', '/sales/customers'],
    ['invoce', '/sales'],
    ['laba ru', '/insights/reports?report=profit-loss'],
  ])('%s', (text, first) => expect(find(text)[0]).toBe(first))

  it('"add manual transaction" offers every way to add one', () => {
    for (const text of ['add manual transaction', 'tambah transaksi manual', 'tambah transaksi'])
      expect(find(text).slice(0, 3), text).toEqual(expect.arrayContaining(['/money?new=in', '/money?new=out', JOURNAL]))
  })
  it('"add" alone lists only forms', () => {
    expect(rank('tambah', CATALOG).length).toBeGreaterThan(4)
    expect(rank('add', CATALOG).every((d) => d.create)).toBe(true)
  })
  it('stays silent for names and codes that belong to records', () => {
    for (const text of ['budi santoso', 'tokopedia', 'INV-2025-001', '7.464.600']) expect(find(text), text).toEqual([])
  })
  it('has one entry per destination', () => {
    expect(new Set(CATALOG.map((d) => d.id)).size).toBe(CATALOG.length)
  })
  it('counts swapped letters as one mistake', () => expect(distance('laproan', 'laporan')).toBe(1))
})
