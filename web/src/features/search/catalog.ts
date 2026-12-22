import {
  Bank, Bell, Buildings, CalendarBlank, ChartBar, FileText, ListBullets, NotePencil, Package, Percent, Receipt, Storefront, Tag, Toolbox, Truck, Users, UsersThree,
  Wallet, Wrench, type Icon,
} from '@phosphor-icons/react'
import { MY_PAY, NEW_ACTIONS, SECTIONS, SETTINGS } from '@/components/shell/nav'
import { TOOL_GROUPS } from '../preferences/tools-data'
import type { Matchable } from './match'

/** A place or a form that Cmd+K can open. */
export interface Destination extends Matchable {
  id: string
  icon: Icon
  /** Where it is in the menu. */
  place: string
  /** Any one of these shows it. */
  perm: string[]
  /** App route, or `href` for a server page. */
  to?: string
  href?: string
}

/** Other names for the menu entries and the New actions, by route. */
const WORDS: Record<string, string> = {
  '/': 'dashboard, beranda, ringkasan, summary, overview',
  '/money': 'transaksi, transaction, money, uang, activity, aktivitas, daftar transaksi, transaction list, riwayat transaksi, transaction history, mutasi, semua transaksi, all transactions, pengeluaran, pemasukan, expenses, income',
  '/sales': 'penjualan, invoice, faktur, tagihan, quotation, penawaran, daftar invoice, quotes and invoices',
  '/purchases': 'pembelian, bills, tagihan, daftar tagihan, bills to pay',
  '/stock': 'stok, produk, barang, inventory, persediaan, products, stok barang, daftar produk, gudang',
  '/team': 'tim, karyawan, pegawai, employees, people, staff, sdm, hr, daftar karyawan',
  '/taxes': 'pajak, tax, ppn, pph, spt',
  '/insights': 'analisis, analytics, grafik, chart, statistik, performance, kinerja',
  '/preferences': 'pengaturan, setelan, configuration',
  '/me': 'gaji saya, slip gaji, payslip, my salary',
  '/money?new=in': 'uang masuk, pemasukan, income, pendapatan, terima uang, receive money, deposit, setoran, transaksi manual, manual transaction, transaksi, transaction, penerimaan',
  '/money?new=out': 'uang keluar, pengeluaran, expense, biaya, beban, bayar, pay, spend, belanja, transaksi manual, manual transaction, transaksi, transaction, reimburse, petty cash, kas kecil',
  '/money?new=transfer': 'transfer, pindah uang, pindah buku, pindah dana, transfer antar rekening, between accounts, tarik tunai, setor tunai, topup, top up',
  '/money?new=journal':
    'jurnal, journal, jurnal manual, jurnal umum, manual journal entry, general journal, journal entry, book entry, book entry by hand, transaksi manual, manual transaction, debit kredit, debit credit, double entry, transaksi, transaction, jurnal penyesuaian, adjusting entry, adjustment, koreksi, correction, saldo awal, opening balance, mj',
  '/sales?new=quote': 'penawaran, quotation, surat penawaran harga, estimate, sph, proposal',
  '/sales?new=invoice': 'faktur, invoice, tagihan, tagih pelanggan, penjualan, sale, bill a customer',
  '/purchases?new=bill': 'tagihan, faktur pembelian, vendor bill, purchase, pembelian, hutang, supplier invoice',
  '/sales/customers?new=customer': 'pelanggan, klien, client, buyer, pembeli',
  '/purchases/vendors?new=vendor': 'pemasok, supplier, penyuplai',
}

const at = (place: string, icon: Icon, to: string, title: string, words: string, ...perm: string[]): Destination => ({ id: to, place, icon, to, title, words, perm })
const make = (icon: Icon, to: string, title: string, words: string, perm: string): Destination => ({ ...at('New', icon, to, title, words, perm), create: true })

const T = 'Transactions'
const S = 'Settings'
export const CATALOG: Destination[] = [
  ...[...SECTIONS, SETTINGS, MY_PAY].map((s) => ({ ...at('Menu', s.icon, s.to, s.label, WORDS[s.to]), perm: s.perm })),
  ...NEW_ACTIONS.map((a) => make(a.icon, a.to, a.label, WORDS[a.to], a.perm[0])),
  make(Package, '/stock?new=product', 'Product', 'produk, barang, item, sku', 'PRODUCT_CREATE'),
  make(Wrench, '/stock/equipment?new=equipment', 'Equipment', 'aset tetap, fixed asset, asset, peralatan, beli aset', 'ASSET_CREATE'),
  make(UsersThree, '/team?new=person', 'Person', 'karyawan, pegawai, employee, staff, hire, rekrut', 'EMPLOYEE_CREATE'),
  make(Wallet, '/team/payroll?new=payroll', 'Payroll', 'gaji, penggajian, bayar gaji, pay salary, run payroll, gajian, proses gaji, thr, bonus', 'PAYROLL_CREATE'),

  at(T, NotePencil, '/money?status=DRAFT', 'Drafts', 'draft, belum diposting, unposted, not saved to books, posting jurnal, post journal', 'TRANSACTION_VIEW'),
  at(T, Bank, '/money/accounts', 'Accounts', 'saldo, saldo bank, saldo kas, bank balance, cash balance, rekening, akun, kas dan bank', 'ACCOUNT_VIEW'),
  at(T, Bank, '/money/matching', 'Bank matching', 'rekonsiliasi bank, bank reconciliation, rekening koran, bank statement, mutasi bank, import mutasi, upload bank statement', 'BANK_RECONCILIATION_VIEW'),
  at(T, CalendarBlank, '/money/scheduled', 'Scheduled', 'transaksi berulang, recurring transactions, repeat, otomatis, automatic, terjadwal, rutin', 'RECURRING_VIEW', 'AMORTIZATION_VIEW'),
  at(T, CalendarBlank, '/money/scheduled?tab=spread', 'Spread over months', 'amortisasi, amortization, cicilan, prepaid, biaya dibayar dimuka, deferral, deferred', 'AMORTIZATION_VIEW'),

  at('Sales', Users, '/sales/customers', 'Customers', 'pelanggan, klien, clients, daftar pelanggan, buyers', 'INVOICE_VIEW'),
  at('Sales', Receipt, '/sales/owed', 'Owed to you', 'piutang, receivables, accounts receivable, umur piutang, aging, belum dibayar, unpaid invoices, jatuh tempo, overdue, penagihan', 'INVOICE_VIEW'),
  at('Sales', FileText, '/sales/projects', 'Projects', 'proyek, project, termin, milestone, buat proyek, new project', 'INVOICE_VIEW'),
  at('Purchases', Storefront, '/purchases/vendors', 'Vendors', 'pemasok, supplier, daftar vendor', 'BILL_VIEW'),
  at('Purchases', Receipt, '/purchases/owe', 'You owe', 'hutang, utang, payables, accounts payable, umur hutang, debts, belum dibayar, unpaid bills, jatuh tempo', 'BILL_VIEW'),
  at('Stock', Truck, '/stock/movements', 'Movements', 'barang masuk, barang keluar, stock in, stock out, stok opname, stock take, stock count, transaksi stok, penyesuaian stok, stock adjustment', 'PRODUCT_VIEW', 'ASSET_VIEW'),
  at('Stock', Wrench, '/stock/equipment', 'Equipment', 'aset tetap, fixed assets, asset, peralatan, penyusutan, depreciation, inventaris', 'PRODUCT_VIEW', 'ASSET_VIEW'),
  at('Team', Wallet, '/team/payroll', 'Payroll', 'gaji, penggajian, salary, slip gaji, payslips, upah, thr, bpjs', 'EMPLOYEE_VIEW', 'PAYROLL_VIEW'),
  at('Taxes', CalendarBlank, '/taxes/filings', 'Tax filings', 'lapor pajak, kalender pajak, tax calendar, jatuh tempo pajak, tax deadline, setor pajak, pay tax, spt masa', 'TAX_CALENDAR_VIEW'),
  at('Taxes', Percent, '/taxes/ppn', 'PPN', 'pajak pertambahan nilai, vat, sales tax, faktur pajak, ppn masukan, ppn keluaran', 'TAX_EXPORT'),
  at('Taxes', Percent, '/taxes/pph', 'PPh', 'pajak penghasilan, income tax, pph 21, pph 23, bupot, bukti potong', 'TAX_EXPORT'),

  at('Insights', ChartBar, '/insights/explore', 'Explore an account', 'buku besar, general ledger, ledger, mutasi akun, account history, saldo akun, account balance, kartu akun', 'REPORT_VIEW'),
  at('Insights', FileText, '/insights/reports', 'Reports', 'laporan, laporan keuangan, financial reports, financial statements', 'REPORT_VIEW'),
  at('Reports', FileText, '/insights/reports?report=profit-loss', 'Profit and loss', 'laba rugi, laporan laba rugi, income statement, p&l, pnl, untung rugi, keuntungan, net profit, laba bersih', 'REPORT_VIEW'),
  at('Reports', FileText, '/insights/reports?report=balance-sheet', 'What you own and owe', 'neraca, balance sheet, posisi keuangan, financial position, aset dan kewajiban, assets and liabilities', 'REPORT_VIEW'),
  at('Reports', FileText, '/insights/reports?report=cash-flow', 'Cash flow', 'arus kas, laporan arus kas, aliran kas, cashflow', 'REPORT_VIEW'),
  at('Reports', FileText, '/insights/reports?report=trial-balance', 'Account check', 'neraca saldo, trial balance, neraca percobaan', 'REPORT_VIEW'),

  at(S, Buildings, '/preferences/company', 'Company', 'perusahaan, profil perusahaan, company profile, logo, alamat, address, npwp', 'SETTINGS_VIEW'),
  at(S, Bank, '/preferences/bank-accounts', 'Bank accounts', 'rekening bank, tambah rekening, add bank account, nomor rekening, account number', 'SETTINGS_VIEW'),
  at(S, ListBullets, '/preferences/categories', 'Categories', 'kategori, bagan akun, daftar akun, chart of accounts, coa, tambah akun, add account, kode akun, account code, kategori biaya', 'ACCOUNT_VIEW'),
  at(S, CalendarBlank, '/preferences/months', 'Months', 'tutup buku, close books, closing, lock month, kunci bulan, tutup bulan, periode fiskal, fiscal period', 'FISCAL_PERIOD_VIEW'),
  at(S, UsersThree, '/preferences/users', 'Users', 'pengguna, tambah user, invite user, undang, peran, roles, hak akses, permissions', 'USER_VIEW'),
  at(S, Bell, '/preferences/alerts', 'Alerts', 'peringatan, notifikasi, notifications, reminder, pengingat', 'ALERT_VIEW'),
  at(S, Tag, '/preferences/tags', 'Tags', 'label, tag transaksi, penanda', 'TAG_VIEW'),
  { ...at(S, Toolbox, '/preferences/tools', 'Tools', 'alat, semua fitur, all features, fitur lain, more') },

  ...TOOL_GROUPS.flatMap((g) => g.tools).map((t) => ({ ...t, id: t.href, icon: Toolbox, place: 'Tools', title: t.name })),
]
