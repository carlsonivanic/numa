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
  /** Sent invoices, and what the customer paid on them. */
  billed: number
  paid: number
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
