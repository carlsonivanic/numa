// What Sales and Purchases share: types, status words and the few lists every form needs.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { Tone } from '@/components/kit'
import { api } from '@/lib/api'
import { formatDate, toISODate } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Account, BillRow, Page, SalesDetail, SalesRow } from '@/lib/types'

export type DocKind = 'quote' | 'invoice' | 'bill'
export type Side = 'sales' | 'purchases'
export type PartyType = 'client' | 'vendor'

/** A quote, invoice or bill in one shape. */
export type Doc = Omit<SalesDetail, 'kind' | 'clientId' | 'clientName' | 'client' | 'stage' | 'terms' | 'signerName' | 'signerTitle' | 'printUrl'> & {
  kind: DocKind
  stage: string
  partyId: string
  partyName: string
  vendorInvoiceNumber?: string
  terms?: string | null
  signerName?: string | null
  signerTitle?: string | null
  printUrl?: string
}
export type BillDetail = Omit<Doc, 'kind' | 'partyId' | 'partyName'> & { vendorId: string; vendorName: string }

export const SALES_TABS = [
  { to: '/sales', label: 'Quotes and invoices', end: true },
  { to: '/sales/customers', label: 'Customers' },
  { to: '/sales/owed', label: 'Owed to you' },
  { to: '/sales/projects', label: 'Projects' },
]
export const PURCHASE_TABS = [
  { to: '/purchases', label: 'Bills', end: true },
  { to: '/purchases/vendors', label: 'Vendors' },
  { to: '/purchases/owe', label: 'You owe' },
]

export const KIND_WORD: Record<DocKind, string> = { quote: 'Quote', invoice: 'Invoice', bill: 'Bill' }

const STAGES: Record<string, [string, Tone]> = {
  QUOTE_DRAFT: ['Draft', 'neutral'],
  QUOTE_SENT: ['Sent', 'primary'],
  QUOTE_ACCEPTED: ['Accepted', 'good'],
  QUOTE_REJECTED: ['Rejected', 'bad'],
  QUOTE_EXPIRED: ['Expired', 'warn'],
  INVOICE_DRAFT: ['Draft', 'neutral'],
  INVOICE_SENT: ['Sent', 'primary'],
  DRAFT: ['Draft', 'neutral'],
  TO_PAY: ['To pay', 'primary'],
  PARTLY_PAID: ['Partly paid', 'warn'],
  OVERDUE: ['Overdue', 'bad'],
  PAID: ['Paid', 'good'],
  CANCELLED: ['Cancelled', 'neutral'],
}
export function stageInfo(stage: string, invoiced?: string): { word: string; tone: Tone } {
  const [word, tone] = invoiced ? ['Invoiced', 'good' as const] : (STAGES[stage] ?? [stage, 'neutral' as const])
  return { word, tone }
}

export const docPath = (kind: DocKind, id: string) => (kind === 'bill' ? `/purchases/bill/${id}` : `/sales/${kind}/${id}`)
export const docApi = (kind: DocKind, id?: string) =>
  `${kind === 'bill' ? '/api/numa/bills' : `/api/numa/sales/${kind}s`}${id ? `/${id}` : ''}`

export const today = () => toISODate(new Date())
export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number)
  return toISODate(new Date(y, m - 1, d + days))
}

export function daysLate(due?: string) {
  if (!due) return 0
  return Math.max(0, Math.round((Date.parse(today()) - Date.parse(due)) / 86_400_000))
}

/** "3 days late" or "Due 5 Jan 2027". */
export function dueText(due: string | undefined, stage: string) {
  if (!due) return ''
  if (stage === 'OVERDUE') {
    const late = daysLate(due)
    return `${late} ${late === 1 ? 'day' : 'days'} late`
  }
  return `Due ${formatDate(due)}`
}

export function useDoc(kind: DocKind, id: string) {
  return useQuery({
    queryKey: ['doc', kind, id],
    queryFn: async (): Promise<Doc> => {
      if (kind === 'bill') {
        const bill = await api<BillDetail>(docApi(kind, id))
        return { ...bill, kind, partyId: bill.vendorId, partyName: bill.vendorName }
      }
      const doc = await api<SalesDetail>(docApi(kind, id))
      return { ...doc, kind, partyId: doc.clientId, partyName: doc.clientName }
    },
  })
}

/** Every page of a list, for screens that add up or join on the client. */
export async function fetchAll<T>(url: string): Promise<T[]> {
  // shortcut: loads all pages; add server fields (last invoice per customer) past a few thousand documents.
  const join = url.includes('?') ? '&' : '?'
  const all: T[] = []
  for (let page = 0; ; page++) {
    const next = await api<Page<T> & { totalPages?: number }>(`${url}${join}page=${page}&size=100`)
    all.push(...next.items)
    if (next.items.length === 0 || (next.totalPages !== undefined ? page + 1 >= next.totalPages : all.length >= next.total)) return all
  }
}

/** The list row of a document that we only know by number (quote to invoice link). */
export function useLinked(kind: 'quote' | 'invoice', number?: string) {
  return useQuery({
    queryKey: ['linked', kind, number],
    enabled: !!number,
    queryFn: async () => {
      const group = kind === 'quote' ? 'QUOTES' : 'ALL'
      const page = await api<Page<SalesRow>>(`/api/numa/sales?group=${group}&q=${encodeURIComponent(number!)}&size=20`)
      return page.items.find((r) => r.kind === kind.toUpperCase() && r.number === number) ?? null
    },
  })
}

export type Row = SalesRow | BillRow

export function useAccounts() {
  const { can } = useSession()
  return useQuery({ queryKey: ['accounts'], queryFn: () => api<Account[]>('/api/numa/accounts'), enabled: can('ACCOUNT_VIEW') })
}

export const usable = (accounts: Account[]) => accounts.filter((a) => a.active && !a.isHeader)

/** After a write every figure can be stale. */
export function useRefresh() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
}

/** Remount a form each time it opens, so it starts clean, but keep it while it closes. */
export function useOpenKey(open: boolean) {
  const [state, setState] = useState({ open: false, key: 0 })
  if (state.open !== open) setState({ open, key: state.key + (open ? 1 : 0) })
  return state.key
}
