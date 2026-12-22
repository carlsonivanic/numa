// Hand-written types of docs/numa/CONTRACT.md Part A.

export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
}

export type SessionStatus = 'ANONYMOUS' | 'MFA_VERIFY' | 'MFA_ENROLL' | 'PASSWORD_CHANGE' | 'OK'
export interface Csrf {
  headerName: string
  parameterName: string
  token: string
}
export interface Session {
  status: SessionStatus
  csrf: Csrf
  user?: { username: string; fullName: string; email: string | null; roles: string[] }
  permissions: string[]
  company?: { name: string; logoUrl: string | null; npwp: string | null; isPkp: boolean | null }
  passwordResetEnabled: boolean
}

// ---- Home
export type TaskType =
  | 'OVERDUE_INVOICES'
  | 'BILLS_DUE'
  | 'DRAFTS'
  | 'BANK_MATCHING'
  | 'TAX_DEADLINE'
  | 'SCHEDULE_ENTRIES'
  | 'ALERTS'
export interface HomeTask {
  type: TaskType
  count: number
  amount?: number
  label: string
  dueDate?: string
}
export interface DueSummary {
  total: number
  count: number
  overdue: number
  overdueCount: number
}
export interface Home {
  asOf: string
  cash: {
    total: number
    change30d: number
    accounts: { id: string; code: string; name: string; balance: number }[]
    series: { date: string; balance: number }[]
  }
  months: { month: string; moneyIn: number; moneyOut: number; income: number; expense: number; profit: number }[]
  /** `ledgerBalance` is the account in the books; `total` is the open documents. */
  receivable: DueSummary & { ledgerBalance: number }
  payable: DueSummary & { ledgerBalance: number }
  tasks: HomeTask[]
  recent: TransactionRow[]
}

// ---- Accounts and Explore
export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
export type AccountRole = 'RECEIVABLE' | 'PAYABLE' | 'OUTPUT_TAX' | 'INPUT_TAX'
export interface Account {
  id: string
  code: string
  name: string
  type: AccountType
  parentId: string | null
  isHeader: boolean
  active: boolean
  isCashBank: boolean
  normalBalance: 'DEBIT' | 'CREDIT'
  balance: number
  balance12m: number[]
  role: AccountRole | null
  lastEntryDate: string | null
}
export interface AccountOverview {
  account: Account
  from: string
  to: string
  opening: number
  closing: number
  increase: number
  decrease: number
  series: { date: string; balance: number; increase: number; decrease: number }[]
  breakdown: { kind: 'ACCOUNT' | 'CLIENT' | 'VENDOR'; id: string; label: string; amount: number; count: number }[]
  parties?: { kind: 'CLIENT' | 'VENDOR'; id: string; label: string; amount: number; count: number }[]
  entryCount: number
}
export interface SourceRef {
  type: string
  id: string
  number: string
}
export interface AccountEntry {
  entryId: string
  transactionId: string
  date: string
  number: string
  description: string
  increase: number
  decrease: number
  runningBalance: number
  counterAccounts: string[]
  source?: SourceRef
}

// ---- Transactions
export type TransactionStatus = 'DRAFT' | 'POSTED' | 'VOID'
export type Direction = 'IN' | 'OUT' | 'TRANSFER' | 'NONE'
export interface TransactionRow {
  id: string
  number: string
  date: string
  description: string
  status: TransactionStatus
  direction: Direction
  amount: number
  accountName: string
  categoryName: string
  source?: SourceRef
  hasDocuments: boolean
}
export type TransactionPage = Page<TransactionRow> & { summary: { in: number; out: number } }
export interface DocumentRef {
  id: string
  name: string
  contentType: string
  size: number
}
export interface TransactionDetail extends TransactionRow {
  notes: string | null
  referenceNumber: string | null
  lines: { accountId: string; code: string; name: string; debit: number; credit: number; memo: string | null }[]
  documents: DocumentRef[]
  createdBy: string
  createdAt: string
  postedBy: string | null
  postedAt: string | null
  void?: { reason: string; at: string; by: string }
  bankMatch?: { reconciliationId: string; matched: boolean }
  canEdit: boolean
  canVoid: boolean
}
export interface MoneyRequest {
  kind: 'IN' | 'OUT' | 'TRANSFER'
  date: string
  amount: number
  accountId: string
  categoryId?: string
  toAccountId?: string
  description: string
  notes?: string
  referenceNumber?: string
  saveAsDraft?: boolean
}

// ---- Owed to you / You owe
export interface AgeBuckets {
  current: number
  d1_30: number
  d31_60: number
  d61_90: number
  over90: number
}
export interface OpenDocument {
  id: string
  number: string
  date: string
  due: string
  total: number
  paid: number
  balance: number
  daysOverdue: number
  status: string
}
export interface Aging {
  total: number
  buckets: AgeBuckets
  ledgerBalance: number
  difference: number
  parties: {
    id: string
    code: string
    name: string
    total: number
    overdue: number
    oldestDue: string | null
    buckets: AgeBuckets
    documents: OpenDocument[]
  }[]
}
export interface PartyOverview {
  billed: number
  paid: number
  open: number
  overdue: number
  avgDaysToPay: number | null
  months: { month: string; billed: number; paid: number }[]
}
export type ClientOverview = PartyOverview & { client: Record<string, unknown> & { id: string; name: string }; documents: SalesRow[] }
export type VendorOverview = PartyOverview & { vendor: Record<string, unknown> & { id: string; name: string }; documents: BillRow[] }

// ---- Sales
export type SalesKind = 'QUOTE' | 'INVOICE'
export type SalesStage =
  | 'QUOTE_DRAFT'
  | 'QUOTE_SENT'
  | 'QUOTE_ACCEPTED'
  | 'QUOTE_REJECTED'
  | 'QUOTE_EXPIRED'
  | 'INVOICE_DRAFT'
  | 'INVOICE_SENT'
  | 'PARTLY_PAID'
  | 'OVERDUE'
  | 'PAID'
  | 'CANCELLED'
export type SalesGroup = 'ALL' | 'QUOTES' | 'TO_PAY' | 'OVERDUE' | 'PAID' | 'DRAFTS'
export interface SalesRow {
  kind: SalesKind
  id: string
  number: string
  clientId: string
  clientName: string
  title: string
  date: string
  due?: string
  validUntil?: string
  total: number
  balance: number
  stage: SalesStage
  linkedQuoteNumber?: string
  linkedInvoiceNumber?: string
}
export type SalesPage = Page<SalesRow> & {
  counts: Record<SalesGroup, number>
  totals: { open: number; overdue: number; paidThisMonth: number }
}
export interface DocumentLine {
  description: string
  quantity: number
  unitPrice: number
  taxRate?: number
  taxAmount?: number
  amount?: number
  productId?: string
  incomeAccountId?: string
  expenseAccountId?: string
}
export interface Payment {
  id: string
  date: string
  amount: number
  pph23Withheld?: number
  method: string
  reference: string | null
  transactionId?: string
}
export interface SalesDetail extends SalesRow {
  client: { id: string; name: string } & Record<string, unknown>
  lines: DocumentLine[]
  subtotal: number
  tax: number
  notes: string | null
  terms: string | null
  signerName: string | null
  signerTitle: string | null
  projectId?: string
  payments: Payment[]
  entries: { transactionId: string; number: string; status: TransactionStatus; date: string; amount: number }[]
  documents: DocumentRef[]
  timeline: { at: string; type: string; text: string }[]
  faktur?: { number: string; date: string }
  printUrl: string
  actions: string[]
}
export interface SalesInput {
  number?: string
  clientId: string
  date: string
  dueDate?: string
  validUntil?: string
  projectId?: string
  notes: string
  terms: string
  signerName: string
  signerTitle: string
  lines: DocumentLine[]
}
export interface PaymentInput {
  date: string
  amount: number
  accountId?: string
  alreadyInBooks: boolean
  method: string
  pph23Withheld?: number
  reference?: string
  notes?: string
}

// ---- Purchases
export type BillGroup = 'ALL' | 'DRAFTS' | 'TO_PAY' | 'OVERDUE' | 'PAID'
export type BillStage = 'DRAFT' | 'TO_PAY' | 'PARTLY_PAID' | 'OVERDUE' | 'PAID' | 'CANCELLED'
export interface BillRow {
  id: string
  number: string
  vendorInvoiceNumber?: string
  vendorId: string
  vendorName: string
  title: string
  date: string
  due?: string
  total: number
  balance: number
  stage: BillStage
}
