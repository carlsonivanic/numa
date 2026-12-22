// Every server page that has no Numa screen. The Tools page, Taxes and search read this list.

import {
  Archive, Bank, Bell, Books, Calculator, CalendarCheck, CalendarDots, ChartBar, ChartLineDown, CheckSquare, ClockCounterClockwise, Coins,
  Database, DeviceMobile, DownloadSimple, Exam, Factory, FileCsv, FileMagnifyingGlass, Files, FileText, Flask, FolderSimple, Gavel,
  HandCoins, Hourglass, IdentificationCard, Info, Invoice, Key, LinkSimple, ListChecks, ListNumbers, LockKey, Money, Notebook,
  Package, PaperPlaneTilt, Password, Percent, Question, Receipt, Scales, SealCheck, ShieldCheck, Signature, Stack,
  Tag, TreeStructure, UploadSimple, UserList, UsersThree, Wrench, type Icon,
} from '@phosphor-icons/react'
import { GOOD, parse, score } from '../search/match'

export interface Tool {
  href: string
  name: string
  text: string
  words: string
  icon: Icon
  /** Any one of these shows the tool. */
  perm: string[]
}

/** One line on the Tools page. More than one page = a family with tabs inside the tool. */
export interface ToolRow {
  name: string
  text: string
  icon: Icon
  pages: Tool[]
}

export interface ToolGroup {
  slug: string
  title: string
  purpose: string
  icon: Icon
  rows: ToolRow[]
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
  '/reports/ppn-detail': 'faktur list, rincian ppn, detail faktur pajak',
  '/reports/ppn-crosscheck': 'cek silang ppn',
  '/reports/pph23-withholding': 'pph 23 withholding, pemotongan pph 23',
  '/reports/pph23-detail': 'pph 23 detail, rincian pph 23',
  '/evidence/missing': 'bukti kurang, kelengkapan bukti, missing receipts, belum ada bukti',
  '/evidence/requirements': 'aturan bukti, evidence rules',
  '/evidence/bank-statements': 'arsip rekening koran',
  '/contracts': 'kontrak, perjanjian, agreement',
  '/evidence/audit-pack': 'paket audit',
  '/tax-audit': 'pemeriksaan pajak, sp2dk, kantor pajak',
  '/tax-audit/cases': 'kasus pemeriksaan, sp2dk, surat tagihan pajak, inquiry',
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
  '/reports/aging/receivables': 'late payments from customers, umur piutang, receivables aging',
  '/reports/aging/payables': 'late payments to vendors, umur hutang, payables aging',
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

type Page = Omit<Tool, 'icon'>
const page = (href: string, name: string, text: string, ...perm: string[]): Page => ({ href, name, text, words: WORDS[href], perm })

/** A row with one page. */
function one(icon: Icon, href: string, name: string, text: string, ...perm: string[]): ToolRow {
  return { name, text, icon, pages: [{ ...page(href, name, text, ...perm), icon }] }
}

/** A row with several pages. Search also finds each page by the family name. */
function family(icon: Icon, name: string, text: string, ...pages: Page[]): ToolRow {
  return { name, text, icon, pages: pages.map((p) => ({ ...p, icon, words: `${p.words}, ${name}` })) }
}

const group = (title: string, icon: Icon, purpose: string, ...rows: ToolRow[]): ToolGroup => ({
  slug: title.toLowerCase().replace(/ /g, '-'),
  title,
  icon,
  purpose,
  rows,
})

export const TOOL_GROUPS: ToolGroup[] = [
  group(
    'Monthly tax', CalendarDots, 'Report and pay every month',
    one(CalendarDots, '/tax-calendar', 'Tax calendar', 'All tax dates of a year', 'TAX_CALENDAR_VIEW'),
    one(HandCoins, '/withholding', 'Withholding', 'Tax you hold back, and the deposits', 'TAX_REPORT_VIEW'),
    family(
      Percent, 'PPN', 'Totals, Faktur list and cross-check',
      page('/reports/ppn-summary', 'PPN summary', 'PPN in and out for a period', 'TAX_REPORT_VIEW'),
      page('/reports/ppn-detail', 'PPN detail', 'Each Faktur behind the PPN numbers', 'TAX_REPORT_VIEW'),
      page('/reports/ppn-crosscheck', 'PPN cross-check', 'Compare PPN in the books with the Faktur', 'TAX_REPORT_VIEW'),
    ),
    family(
      Receipt, 'PPh 23', 'What you held back, and each Bupot',
      page('/reports/pph23-withholding', 'PPh 23 summary', 'PPh 23 you held back in a period', 'TAX_REPORT_VIEW'),
      page('/reports/pph23-detail', 'PPh 23 Bupot list', 'Each Bupot behind the PPh 23 numbers', 'TAX_REPORT_VIEW'),
    ),
    one(LinkSimple, '/sales-tax-chain', 'Sales tax chain', 'Invoice to Faktur, payment and Bupot', 'TAX_REPORT_VIEW'),
    one(CheckSquare, '/reports/tax-check', 'Monthly tax check', 'Books against the tax you reported', 'TAX_REPORT_VIEW'),
    one(DownloadSimple, '/reports/tax-export', 'Tax export', 'Download data files for Coretax', 'TAX_EXPORT'),
    one(Stack, '/transactions/tax-details/bulk', 'Bulk tax details', 'Add tax details to many entries', 'TAX_EXPORT'),
  ),
  group(
    'Yearly tax', CalendarCheck, 'File the return, close the year',
    one(ListChecks, '/reports/spt-checklist', 'SPT checklist', 'Get the yearly company return ready', 'TAX_REPORT_VIEW'),
    one(Exam, '/reports/self-test', 'Tax self-test', 'Test a year like the tax office does', 'TAX_REPORT_VIEW'),
    one(Scales, '/reports/rekonsiliasi-fiskal', 'Fiscal reconciliation', 'Turn book profit into taxable profit', 'TAX_REPORT_VIEW'),
    one(IdentificationCard, '/tax-profile', 'Tax profile', 'PKP status and the taxes that apply', 'SETTINGS_VIEW'),
    one(FileText, '/reports/tax-summary', 'Tax summary', 'All taxes of a period on one page', 'TAX_REPORT_VIEW'),
    family(
      Calculator, 'Calculators', 'PPh 21 and BPJS for one salary',
      page('/pph21-calculator', 'PPh 21 calculator', 'Income tax on one salary', 'CALCULATOR_USE'),
      page('/bpjs-calculator', 'BPJS calculator', 'BPJS payments for one salary', 'CALCULATOR_USE'),
    ),
    one(LockKey, '/reports/fiscal-closing', 'Year-end closing', 'Close a year, move profit to equity', 'TAX_REPORT_VIEW', 'FISCAL_PERIOD_MANAGE'),
    one(SealCheck, '/fiscal-periods', 'Close checks', 'What to fix before you close a month', 'FISCAL_PERIOD_VIEW'),
  ),
  group(
    'Proof and audits', FileMagnifyingGlass, 'Keep files, answer the tax office',
    family(
      FileMagnifyingGlass, 'Proof', 'Entries without a file, and the rules',
      page('/evidence/missing', 'Missing proof', 'Entries that still need a file', 'EVIDENCE_VIEW'),
      page('/evidence/requirements', 'Proof rules', 'Which files each kind of entry needs', 'EVIDENCE_VIEW'),
    ),
    one(Bank, '/evidence/bank-statements', 'Bank statement archive', 'Monthly statements of each account', 'EVIDENCE_VIEW'),
    one(Signature, '/contracts', 'Contracts', 'Your contracts and their files', 'EVIDENCE_VIEW'),
    one(Archive, '/evidence/audit-pack', 'Audit pack', 'Download a year of books and proof', 'REPORT_EXPORT'),
    family(
      Gavel, 'Tax audit', 'Trace numbers, cases and tax letters',
      page('/tax-audit', 'Tax audit workspace', 'Trace the numbers of a year', 'TAX_AUDIT_VIEW'),
      page('/tax-audit/cases', 'Tax audit cases', 'Questions from the tax office', 'TAX_AUDIT_VIEW'),
      page('/tax-audit/archive', 'Tax document archive', 'Letters and receipts from the tax office', 'TAX_AUDIT_VIEW'),
    ),
    one(UsersThree, '/statements/shareholder', 'Shareholder statement', 'Money between company and owners', 'REPORT_VIEW'),
  ),
  group(
    'Books', Books, 'Entries, patterns and open questions',
    one(Notebook, '/journals', 'Journal list', 'Every entry with debit and credit', 'JOURNAL_VIEW'),
    one(Files, '/templates', 'Entry templates', 'Ready patterns for book entries', 'TEMPLATE_VIEW'),
    one(Invoice, '/drafts', 'Receipt drafts', 'Receipts that wait for your check', 'DRAFT_VIEW'),
    one(Question, '/decisions', 'Decisions', 'Open questions about your books', 'DECISION_VIEW'),
    one(Flask, '/analysis-reports', 'Analysis reports', 'Written reviews of your numbers', 'ANALYSIS_REPORT_VIEW'),
  ),
  group(
    'Reports', ChartBar, 'See how the business does',
    one(FolderSimple, '/reports', 'All reports', 'Report menu with PDF and Excel', 'REPORT_VIEW'),
    one(CalendarDots, '/reports/period', 'Period report', 'Balances and activity for a period', 'REPORT_VIEW'),
    one(TreeStructure, '/reports/project-profitability', 'Profit per project', 'Income and cost of one project', 'REPORT_VIEW'),
    family(
      UserList, 'Customers', 'Profit and ranking per customer',
      page('/reports/client-profitability', 'Profit per customer', 'Which customers make you money', 'REPORT_VIEW'),
      page('/reports/client-ranking', 'Customer ranking', 'Customers by how much they buy', 'REPORT_VIEW'),
    ),
    family(
      Hourglass, 'Late payments', 'Open invoices and bills by age',
      page('/reports/aging/receivables', 'Customers who pay late', 'Open invoices by age', 'REPORT_VIEW'),
      page('/reports/aging/payables', 'Bills you pay late', 'Open bills by age', 'REPORT_VIEW'),
    ),
    one(Tag, '/reports/tag-summary', 'Totals per tag', 'Money grouped by your tags', 'REPORT_VIEW'),
    one(ChartLineDown, '/reports/depreciation', 'Depreciation report', 'How much value equipment lost', 'REPORT_VIEW'),
  ),
  group(
    'Stock and production', Package, 'Make, count and keep things',
    one(ListNumbers, '/inventory/bom', 'Recipes (BOM)', 'What goes into each product', 'INVENTORY_VIEW'),
    one(Factory, '/inventory/production', 'Production orders', 'Make products from materials', 'INVENTORY_VIEW'),
    one(ChartBar, '/inventory/reports', 'Stock reports', 'Stock value and movements', 'INVENTORY_VIEW'),
    one(ClockCounterClockwise, '/inventory/stock', 'Stock card', 'In, out and balance of one product', 'INVENTORY_VIEW'),
    one(FolderSimple, '/products/categories', 'Product categories', 'Groups for your products', 'PRODUCT_VIEW'),
    family(
      Wrench, 'Equipment', 'Check, sell or remove, and categories',
      page('/assets/verification', 'Equipment check', 'Check that equipment is still there', 'ASSET_VIEW'),
      page('/assets/disposals', 'Equipment disposal', 'Equipment you sold or removed', 'ASSET_VIEW'),
      page('/assets/categories', 'Equipment categories', 'Life and value rules per kind', 'ASSET_VIEW'),
    ),
  ),
  group(
    'Pay', Money, 'Salary parts, checks and slips',
    one(Coins, '/salary-components', 'Salary components', 'Parts that make up a salary', 'SALARY_COMPONENT_VIEW'),
    one(Scales, '/payroll/reconciliation', 'Payroll reconciliation', 'Payroll against books and PPh 21', 'PAYROLL_APPROVE'),
    one(Receipt, '/self-service/bukti-potong', 'My Bupot PPh 21', 'Your own yearly tax slips', 'OWN_PAYSLIP_VIEW'),
  ),
  group(
    'Alerts and tags', Bell, 'Get warned, sort your entries',
    family(
      Bell, 'Alerts', 'What makes an alert, and old alerts',
      page('/alerts/config', 'Alert rules', 'Choose what makes an alert', 'ALERT_VIEW'),
      page('/alerts/history', 'Alert history', 'Alerts from the past', 'ALERT_VIEW'),
    ),
    one(Tag, '/tags/types', 'Tag types', 'Make and change tags', 'TAG_VIEW'),
  ),
  group(
    'Security and access', ShieldCheck, 'Who can get in',
    one(ShieldCheck, '/settings/mfa', 'Two-step login', 'Protect your account with a code'),
    one(Password, '/account/password', 'Password', 'Change your password'),
    one(UsersThree, '/users', 'User details and passwords', 'Edit a user or set a new password', 'USER_VIEW'),
    one(DeviceMobile, '/settings/devices', 'Devices', 'Apps that can reach your books', 'SETTINGS_VIEW'),
    one(Key, '/settings/api-clients', 'API clients', 'Keys for programs that use Numa', 'SETTINGS_EDIT'),
    one(IdentificationCard, '/settings/data-subjects', 'Data subjects', 'Personal data requests (UU PDP)', 'DATA_SUBJECT_VIEW'),
    one(ClockCounterClockwise, '/settings/audit-logs', 'Audit log', 'Who did what, and when', 'AUDIT_LOG_VIEW'),
  ),
  group(
    'Data and setup', Database, 'Move data, connect other apps',
    one(UploadSimple, '/settings/import', 'Import data', 'Load data from a file', 'DATA_IMPORT'),
    one(DownloadSimple, '/settings/export', 'Export data', 'Download all your data', 'DATA_IMPORT'),
    one(FileCsv, '/bank-reconciliation/parser-configs', 'Bank file formats', 'How Numa reads bank statement files', 'BANK_RECONCILIATION_CONFIG', 'BANK_RECONCILIATION_VIEW'),
    one(PaperPlaneTilt, '/settings/telegram', 'Telegram', 'Send receipts from Telegram', 'SETTINGS_VIEW'),
    one(Info, '/settings/about', 'About', 'Version and licence', 'SETTINGS_VIEW'),
  ),
]

export const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.rows.flatMap((r) => r.pages.map((p) => ({ ...p, group: g.title }))))

type Can = (...any: string[]) => boolean

/** Groups and rows this user can open; a row opens `href`, its first allowed page. A tool without `perm` is for everyone. */
export function toolGroups(can: Can) {
  return TOOL_GROUPS.map((g) => ({
    ...g,
    rows: g.rows.flatMap((r) => {
      const first = r.pages.find((p) => can(...p.perm))
      return first ? [{ ...r, href: first.href }] : []
    }),
  })).filter((g) => g.rows.length > 0)
}

/** Pages this user can open that match the typed text, best first. */
export function searchTools(can: Can, text: string) {
  const query = parse(text)
  return ALL_TOOLS.filter((t) => can(...t.perm))
    .map((t) => ({ tool: t, points: score(query, { ...t, title: t.name }) }))
    .filter((s) => s.points >= GOOD)
    .sort((a, b) => b.points - a.points)
    .map((s) => s.tool)
}

const RECENT = 'numa-tools-recent'

function recentHrefs(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]')
    return Array.isArray(stored) ? stored.filter((h) => typeof h === 'string') : []
  } catch {
    return []
  }
}

/** The last tools this user opened and may still open. */
export const recentTools = (can: Can) =>
  recentHrefs()
    .flatMap((href) => ALL_TOOLS.filter((t) => t.href === href && can(...t.perm)))
    .slice(0, 4)

export function rememberTool(href: string) {
  if (!ALL_TOOLS.some((t) => t.href === href)) return
  try {
    localStorage.setItem(RECENT, JSON.stringify([href, ...recentHrefs().filter((h) => h !== href)].slice(0, 8)))
  } catch {
    // Storage is full or blocked: no Recent list, the link still works.
  }
}

