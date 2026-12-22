import { useQuery } from '@tanstack/react-query'
import { fetchAll } from '@/features/sales/shared/data'
import type { SalesRow } from '@/lib/types'

export interface Project {
  id: string
  code: string
  name: string
  clientId: string | null
  clientName: string | null
  status: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED'
  contractValue: number | null
  budgetAmount: number | null
  startDate: string | null
  endDate: string | null
  progress: number
}
export interface InvoiceRef {
  id: string
  number: string
  status: 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'CANCELLED'
  total: number
  date: string
}
export interface Milestone {
  id: string
  sequence: number
  name: string
  description: string | null
  weightPercent: number
  targetDate: string | null
  actualDate: string | null
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
}
export interface Term {
  id: string
  sequence: number
  name: string
  percentage: number | null
  amount: number | null
  calculatedAmount: number
  dueTrigger: keyof typeof TRIGGER
  milestoneId: string | null
  dueDate: string | null
  invoices: InvoiceRef[]
}
export interface ProjectDetail {
  project: Project
  description: string | null
  milestones: Milestone[]
  paymentTerms: Term[]
  invoices: InvoiceRef[]
}

export const PROJECT_STATUS = { ACTIVE: ['Running', 'primary'], COMPLETED: ['Done', 'good'], ARCHIVED: ['Archived', 'neutral'] } as const
export const TRIGGER = {
  ON_SIGNING: 'When you sign',
  ON_MILESTONE: 'When a step is done',
  ON_COMPLETION: 'When the project is done',
  FIXED_DATE: 'On a date',
}

/** Invoices do not say how much was paid; the sales list does. */
export const useSalesRows = () =>
  useQuery({ queryKey: ['sales', 'all-rows'], queryFn: () => fetchAll<SalesRow>('/api/numa/sales?group=ALL') })

/** Billed = sent invoices. Paid = what is no longer open on them. */
export function billedAndPaid(invoices: InvoiceRef[], rows: Pick<SalesRow, 'id' | 'balance'>[]) {
  const open = new Map(rows.map((r) => [r.id, r.balance]))
  const sent = invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'CANCELLED')
  const billed = sent.reduce((s, i) => s + i.total, 0)
  const paid = sent.reduce((s, i) => s + i.total - (open.get(i.id) ?? (i.status === 'PAID' ? 0 : i.total)), 0)
  return { billed, paid }
}
