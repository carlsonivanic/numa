// Every old server page that has no Numa screen. Settings > Tools, Taxes and search read this list.

import { GOOD, parse, score } from '../search/match'

export interface Tool {
  href: string
  name: string
  text: string
  words: string
  /** Any one of these shows the tool. */
  perm: string[]
}

/** Other names people type, English and Indonesian. */
const WORDS: Record<string, string> = {
  '/reports/spt-checklist': 'spt tahunan, annual tax return, lapor spt, corporate tax',
  '/reports/tax-export': 'export pajak, ekspor pajak, coretax, e-faktur',
  '/reports/tax-check': 'pemeriksaan pajak bulanan, cek pajak',
  '/reports/self-test': 'uji mandiri pajak',
  '/sales-tax-chain': 'rantai pajak penjualan',
  '/withholding': 'pemotongan pph, potong pajak, bupot, setoran pajak',
  '/transactions/tax-details/bulk': 'input detail pajak, detail pajak massal',
  '/tax-calendar': 'kalender pajak, jadwal pajak',
  '/tax-profile': 'profil pajak, npwp, pkp',
  '/pph21-calculator': 'kalkulator pph 21, hitung pajak gaji, salary tax calculator',
  '/bpjs-calculator': 'kalkulator bpjs, hitung bpjs',
  '/reports/rekonsiliasi-fiskal': 'rekonsiliasi fiskal, koreksi fiskal, fiscal correction, laba fiskal',
  '/reports/tax-summary': 'ringkasan pajak, rekap pajak',
  '/reports/ppn-summary': 'ringkasan ppn, rekap ppn',
  '/reports/ppn-detail': 'rincian ppn, detail faktur pajak',
  '/reports/ppn-crosscheck': 'cek silang ppn',
  '/reports/pph23-withholding': 'pemotongan pph 23',
  '/reports/pph23-detail': 'rincian pph 23',
  '/evidence/missing': 'bukti kurang, kelengkapan bukti, missing receipts, belum ada bukti',
  '/evidence/requirements': 'aturan bukti, evidence rules',
  '/evidence/bank-statements': 'arsip rekening koran',
  '/contracts': 'kontrak, perjanjian, agreement',
  '/evidence/audit-pack': 'paket audit',
  '/tax-audit': 'pemeriksaan pajak, sp2dk, kantor pajak',
  '/tax-audit/archive': 'arsip dokumen pajak, surat pajak',
  '/journals': 'daftar jurnal, jurnal, journal entries, view journals, lihat jurnal',
  '/templates': 'template jurnal, journal templates',
  '/drafts': 'draft struk, scan struk, foto nota, receipt scan',
  '/tags/types': 'jenis label, tambah tag',
  '/reports/fiscal-closing': 'tutup tahun, jurnal penutup, closing entries, tutup buku tahunan',
  '/fiscal-periods': 'periode fiskal, cek penutupan',
  '/statements/shareholder': 'rekening pemegang saham, prive, dividen, dividend, owner drawings, setoran modal',
  '/decisions': 'keputusan, permintaan keputusan',
  '/analysis-reports': 'analisis ai, laporan analisis',
  '/reports': 'semua laporan',
  '/reports/period': 'laporan periode',
  '/reports/project-profitability': 'laba per proyek, profitabilitas proyek',
  '/reports/client-profitability': 'laba per pelanggan, profitabilitas klien',
  '/reports/client-ranking': 'peringkat pelanggan, pelanggan terbesar, top customers, best customers',
  '/reports/tag-summary': 'ringkasan tag, total per label',
  '/reports/depreciation': 'laporan penyusutan',
  '/reports/aging/receivables': 'umur piutang, receivables aging',
  '/reports/aging/payables': 'umur hutang, payables aging',
  '/alerts/config': 'aturan peringatan, atur notifikasi',
  '/alerts/history': 'riwayat peringatan',
  '/assets/verification': 'verifikasi aset, opname aset',
  '/assets/disposals': 'pelepasan aset, jual aset, sell asset, hapus aset',
  '/assets/categories': 'kategori aset, umur manfaat, useful life',
  '/inventory/bom': 'resep, bill of materials, bahan baku, komposisi',
  '/inventory/production': 'produksi, order produksi, manufacturing',
  '/inventory/reports': 'laporan persediaan, laporan stok, nilai stok',
  '/inventory/stock': 'kartu stok',
  '/products/categories': 'kategori produk',
  '/salary-components': 'komponen gaji, tunjangan, allowance, potongan gaji, deduction',
  '/payroll/reconciliation': 'rekonsiliasi gaji',
  '/self-service/bukti-potong': 'bukti potong saya, 1721 a1',
  '/settings/mfa': '2fa, mfa, otp, authenticator, verifikasi dua langkah, keamanan, security',
  '/account/password': 'kata sandi, ganti password, change password, reset password',
  '/settings/devices': 'perangkat, token api',
  '/settings/api-clients': 'api key, kunci api, integrasi, integration',
  '/bank-reconciliation/parser-configs': 'format rekening koran, format csv bank',
  '/settings/import': 'impor data, upload excel, migrasi, migration',
  '/settings/export': 'ekspor data, backup, cadangan, unduh data',
  '/settings/telegram': 'bot telegram',
  '/settings/data-subjects': 'data pribadi, privasi, privacy, gdpr',
  '/settings/audit-logs': 'log audit, riwayat aktivitas, activity log, siapa mengubah',
  '/users': 'pengguna',
  '/settings/about': 'tentang, versi, version, lisensi',
}

const tool = (href: string, name: string, text: string, ...perm: string[]): Tool => ({ href, name, text, words: WORDS[href], perm })

export const TOOL_GROUPS: { title: string; tools: Tool[] }[] = [
  {
    title: 'Tax',
    tools: [
      tool('/reports/spt-checklist', 'SPT checklist', 'What you need for the yearly company tax return.', 'TAX_REPORT_VIEW'),
      tool('/reports/tax-export', 'Tax export', 'Download data files for Coretax.', 'TAX_EXPORT'),
      tool('/reports/tax-check', 'Monthly tax check', 'Compare a month in the books with the tax you reported.', 'TAX_REPORT_VIEW'),
      tool('/reports/self-test', 'Tax self-test', 'Test a year the way the tax office does.', 'TAX_REPORT_VIEW'),
      tool('/sales-tax-chain', 'Sales tax chain', 'Follow each invoice to its Faktur, payment and Bupot.', 'TAX_REPORT_VIEW'),
      tool('/withholding', 'Withholding', 'Tax you hold back when you pay others, and the deposits.', 'TAX_REPORT_VIEW'),
      tool('/transactions/tax-details/bulk', 'Bulk tax details', 'Add tax details to many entries at once.', 'TAX_EXPORT'),
      tool('/tax-calendar', 'Tax calendar', 'All tax dates of a year.', 'TAX_CALENDAR_VIEW'),
      tool('/tax-profile', 'Tax profile', 'PKP status and which taxes apply to your company.', 'SETTINGS_VIEW'),
      tool('/pph21-calculator', 'PPh 21 calculator', 'Work out the income tax on one salary.', 'CALCULATOR_USE'),
      tool('/bpjs-calculator', 'BPJS calculator', 'Work out BPJS payments for one salary.', 'CALCULATOR_USE'),
      tool('/reports/rekonsiliasi-fiskal', 'Fiscal reconciliation', 'Turn book profit into taxable profit.', 'TAX_REPORT_VIEW'),
      tool('/reports/tax-summary', 'Tax summary', 'All taxes of a period on one page.', 'TAX_REPORT_VIEW'),
      tool('/reports/ppn-summary', 'PPN summary', 'PPN in and out for a period.', 'TAX_REPORT_VIEW'),
      tool('/reports/ppn-detail', 'PPN detail', 'Each Faktur behind the PPN numbers.', 'TAX_REPORT_VIEW'),
      tool('/reports/ppn-crosscheck', 'PPN cross-check', 'Compare PPN in the books with the Faktur.', 'TAX_REPORT_VIEW'),
      tool('/reports/pph23-withholding', 'PPh 23 withholding', 'PPh 23 you held back in a period.', 'TAX_REPORT_VIEW'),
      tool('/reports/pph23-detail', 'PPh 23 detail', 'Each Bupot behind the PPh 23 numbers.', 'TAX_REPORT_VIEW'),
    ],
  },
  {
    title: 'Proof',
    tools: [
      tool('/evidence/missing', 'Missing proof', 'Entries that still need a file.', 'EVIDENCE_VIEW'),
      tool('/evidence/requirements', 'Proof rules', 'Which files each kind of entry needs.', 'EVIDENCE_VIEW'),
      tool('/evidence/bank-statements', 'Bank statement archive', 'Keep the monthly statements of each bank account.', 'EVIDENCE_VIEW'),
      tool('/contracts', 'Contracts', 'List of contracts and their files.', 'EVIDENCE_VIEW'),
      tool('/evidence/audit-pack', 'Audit pack', 'Download one year of books and proof.', 'REPORT_EXPORT'),
      tool('/tax-audit', 'Tax audit workspace', 'Trace numbers and handle tax office cases.', 'TAX_AUDIT_VIEW'),
      tool('/tax-audit/archive', 'Tax document archive', 'Letters and receipts from the tax office.', 'TAX_AUDIT_VIEW'),
    ],
  },
  {
    title: 'Books and reports',
    tools: [
      tool('/journals', 'Journal list', 'Every book entry with debit and credit.', 'JOURNAL_VIEW'),
      tool('/templates', 'Entry templates', 'Ready-made patterns for book entries.', 'TEMPLATE_VIEW'),
      tool('/drafts', 'Receipt drafts', 'Entries made from receipts that wait for a check.', 'DRAFT_VIEW'),
      tool('/tags/types', 'Tag types', 'Make and change tags.', 'TAG_VIEW'),
      tool('/reports/fiscal-closing', 'Year-end closing', 'Close a year and move the profit to equity.', 'TAX_REPORT_VIEW', 'FISCAL_PERIOD_MANAGE'),
      tool('/fiscal-periods', 'Close checks', 'Open a month to see its checks in full.', 'FISCAL_PERIOD_VIEW'),
      tool('/statements/shareholder', 'Shareholder statement', 'Money between the company and its owners.', 'REPORT_VIEW'),
      tool('/decisions', 'Decisions', 'Open questions about the books and their answers.', 'DECISION_VIEW'),
      tool('/analysis-reports', 'Analysis reports', 'Written reviews of your numbers.', 'ANALYSIS_REPORT_VIEW'),
      tool('/reports', 'All reports (old pages)', 'The report menu with PDF and Excel.', 'REPORT_VIEW'),
      tool('/reports/period', 'Period report', 'Balances and activity for a period.', 'REPORT_VIEW'),
      tool('/reports/project-profitability', 'Profit per project', 'Income and cost of one project.', 'REPORT_VIEW'),
      tool('/reports/client-profitability', 'Profit per customer', 'Which customers make you money.', 'REPORT_VIEW'),
      tool('/reports/client-ranking', 'Customer ranking', 'Customers by how much they buy.', 'REPORT_VIEW'),
      tool('/reports/tag-summary', 'Totals per tag', 'Money grouped by your tags.', 'REPORT_VIEW'),
      tool('/reports/depreciation', 'Depreciation report', 'How much value equipment lost.', 'REPORT_VIEW'),
      tool('/reports/aging/receivables', 'Late payments from customers', 'Open invoices by age.', 'REPORT_VIEW'),
      tool('/reports/aging/payables', 'Late payments to vendors', 'Open bills by age.', 'REPORT_VIEW'),
      tool('/alerts/config', 'Alert rules', 'Choose what makes an alert.', 'ALERT_VIEW'),
      tool('/alerts/history', 'Alert history', 'Old alerts.', 'ALERT_VIEW'),
      tool('/assets/verification', 'Equipment check', 'Check that equipment is still there.', 'ASSET_VIEW'),
      tool('/assets/disposals', 'Equipment disposal', 'Equipment you sold or removed.', 'ASSET_VIEW'),
      tool('/assets/categories', 'Equipment categories', 'Life and value rules per kind of equipment.', 'ASSET_VIEW'),
    ],
  },
  {
    title: 'Stock and production',
    tools: [
      tool('/inventory/bom', 'Recipes (BOM)', 'What goes into each product you make.', 'INVENTORY_VIEW'),
      tool('/inventory/production', 'Production orders', 'Make products from materials.', 'INVENTORY_VIEW'),
      tool('/inventory/reports', 'Stock reports', 'Stock value and movements.', 'INVENTORY_VIEW'),
      tool('/inventory/stock', 'Stock card', 'Movements and balance of one product.', 'INVENTORY_VIEW'),
      tool('/products/categories', 'Product categories', 'Groups for your products.', 'PRODUCT_VIEW'),
    ],
  },
  {
    title: 'Pay',
    tools: [
      tool('/salary-components', 'Salary components', 'Parts that make up a salary.', 'SALARY_COMPONENT_VIEW'),
      tool('/payroll/reconciliation', 'Payroll reconciliation', 'Compare payroll with the books and PPh 21.', 'PAYROLL_APPROVE'),
      tool('/self-service/bukti-potong', 'My Bupot PPh 21', 'Your own yearly tax slips.', 'OWN_PAYSLIP_VIEW'),
    ],
  },
  {
    title: 'System',
    tools: [
      tool('/settings/mfa', 'Two-step login', 'Protect your account with a code.'),
      tool('/account/password', 'Password', 'Change your password.'),
      tool('/settings/devices', 'Devices', 'Apps and scripts that can reach your books.', 'SETTINGS_VIEW'),
      tool('/settings/api-clients', 'API clients', 'Keys for programs that connect to Numa.', 'SETTINGS_EDIT'),
      tool('/bank-reconciliation/parser-configs', 'Bank file formats', 'How Numa reads each bank statement file.', 'BANK_RECONCILIATION_CONFIG', 'BANK_RECONCILIATION_VIEW'),
      tool('/settings/import', 'Import data', 'Load data from a file.', 'DATA_IMPORT'),
      tool('/settings/export', 'Export data', 'Download all your data.', 'DATA_IMPORT'),
      tool('/settings/telegram', 'Telegram', 'Send receipts from Telegram.', 'SETTINGS_VIEW'),
      tool('/settings/data-subjects', 'Data subjects', 'Personal data requests (UU PDP).', 'DATA_SUBJECT_VIEW'),
      tool('/settings/audit-logs', 'Audit log', 'Who did what, and when.', 'AUDIT_LOG_VIEW'),
      tool('/users', 'Users (old page)', 'The full user screen.', 'USER_VIEW'),
      tool('/settings/about', 'About', 'Version and licence.', 'SETTINGS_VIEW'),
    ],
  },
]

/** Tools this user can open and that match the typed text. A tool without `perm` is for everyone. */
export function toolGroups(can: (...any: string[]) => boolean, query = '') {
  const q = query.trim() && parse(query)
  return TOOL_GROUPS.map((g) => ({
    title: g.title,
    tools: g.tools.filter((t) => can(...t.perm) && (!q || score(q, { ...t, title: t.name }) >= GOOD)),
  })).filter((g) => g.tools.length > 0)
}
