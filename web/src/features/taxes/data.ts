import { formatDate, formatMonth } from '@/lib/format'

export interface Deadline {
  deadlineId: string
  name: string
  year: number
  month: number
  dueDate: string
  completed: boolean
  overdue: boolean
  dueSoon: boolean
  completionId: string | null
  completedDate: string | null
  referenceNumber: string | null
}
export interface TaxMonth {
  month: string
  bookedPphFinal: number
  invoicePaymentsReceived: number
  ppnOut: number
  ppnIn: number
  ppnNet: number
}
export interface TaxOverview {
  year: number
  deadlines: Deadline[]
  months: TaxMonth[]
}

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const monthName = (month: number) => LONG[month - 1]

const WHAT: Record<string, string> = {
  'PPh 21': 'the tax you held back from salaries in',
  'PPh 23': 'the tax you held back from services you paid in',
  'PPh 26': 'the tax you held back from payments abroad in',
  'PPh 4(2)': 'final tax for',
  'PPh 25': 'the monthly instalment of your yearly company tax for',
  PPN: 'PPN you collected minus PPN you paid in',
}

/** The server names are "Setor PPh 21" (pay) and "Lapor SPT PPh 21" (report). */
export function explain(d: Pick<Deadline, 'name' | 'month' | 'year' | 'dueDate'>) {
  const report = d.name.startsWith('Lapor')
  const tax = d.name.replace(/^(Setor|Lapor)\s+(SPT\s+)?/, '')
  const when = `${monthName(d.month)} ${d.year}`
  const due = formatDate(d.dueDate)
  return {
    tax,
    title: report ? `Report ${tax}` : `Pay ${tax}`,
    text: report
      ? `Send the monthly ${tax} report (SPT Masa) for ${when} before ${due}.`
      : `${tax}: ${WHAT[tax] ?? 'the tax for'} ${when}. Pay before ${due}.`,
  }
}

export const shortMonth = (iso: string) => formatMonth(iso)

// ---------- filings ----------

export const TAX_TYPES = {
  PPN: { label: 'PPN, monthly', monthly: true },
  PPH21: { label: 'PPh 21, monthly', monthly: true },
  PPH23_UNIFIKASI: { label: 'PPh Unifikasi, monthly', monthly: true },
  PPH25: { label: 'PPh 25, monthly', monthly: true },
  PPH_BADAN: { label: 'PPh Badan, yearly', monthly: false },
} as const
export type TaxType = keyof typeof TAX_TYPES

export const STATUS = {
  NOT_FILED: { word: 'Not sent', tone: 'warn' },
  FILED: { word: 'Sent', tone: 'good' },
  LATE: { word: 'Sent late', tone: 'bad' },
  CORRECTED: { word: 'Corrected', tone: 'primary' },
} as const
export type FilingStatus = keyof typeof STATUS

export const DOC_TYPES: Record<string, string> = {
  SPT: 'SPT',
  BPE: 'BPE, receipt of the report',
  KODE_BILLING: 'Kode billing',
  BPN: 'BPN, receipt of the payment',
  STP: 'STP, tax bill',
  TEGURAN: 'Surat Teguran',
  SP2DK: 'SP2DK',
  SKPLB: 'SKPLB',
  SKPKPP: 'SKPKPP',
  SURAT: 'Other letter',
}

export interface Filing {
  id: string
  taxType: TaxType
  period: string
  pembetulanNo: number
  status: FilingStatus
  filedDate: string | null
  bpeNumber: string | null
  bpeDate: string | null
  kurangBayar: number | null
  lebihBayar: number | null
  nihil: boolean
  billingCode: string | null
  ntpn: string | null
  paidDate: string | null
  paymentTransactionId: string | null
  paymentTransactionNumber: string | null
  notes: string | null
  reportedLines: Record<string, number>
}
export interface FilingDocument {
  id: string
  docType: string
  docNumber: string | null
  docDate: string | null
  file: { id: string; originalFilename: string; contentType: string; fileSize: number }
}

export const periodText = (period: string) => (period.length === 4 ? period : `${monthName(Number(period.slice(5)))} ${period.slice(0, 4)}`)
