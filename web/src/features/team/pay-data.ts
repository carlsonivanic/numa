import { useQuery } from '@tanstack/react-query'
import type { Tone } from '@/components/kit'
import { api } from '@/lib/api'
import { parseDate } from '@/lib/format'
import { useSession } from '@/lib/session'

export type RunStatus = 'DRAFT' | 'CALCULATED' | 'APPROVED' | 'POSTED' | 'CANCELLED'
export interface Run {
  id: string
  payrollPeriod: string
  status: RunStatus
  totalGross: number
  totalNetPay: number
  totalDeductions: number
  totalCompanyBpjs: number
  totalPph21: number
  employeeCount: number
  warnings?: string[]
}
export interface PayLine {
  employeeId: string
  employeeName: string
  baseSalary: number
  bonus: number
  thr: number
  grossSalary: number
  pph21: number
  totalDeductions: number
  netPay: number
  bpjsKesCompany: number
  bpjsKesEmployee: number
  bpjsJkk: number
  bpjsJkm: number
  bpjsJhtCompany: number
  bpjsJhtEmployee: number
  bpjsJpCompany: number
  bpjsJpEmployee: number
  jkkRiskClass: number
}
export interface Extra {
  id: string
  employeeName: string
  type: 'BONUS' | 'THR'
  amount: number
  description: string | null
}
export interface RunDetail extends Pick<Run, 'id' | 'payrollPeriod' | 'status' | 'totalGross' | 'totalPph21' | 'employeeCount'> {
  details: PayLine[]
  additions: Extra[]
  warnings: string[]
}

export const RUN_STATUS: Record<RunStatus, [string, Tone]> = {
  DRAFT: ['Not calculated', 'neutral'],
  CALCULATED: ['To check', 'warn'],
  APPROVED: ['To save to books', 'warn'],
  POSTED: ['In the books', 'good'],
  CANCELLED: ['Cancelled', 'neutral'],
}

export const RISK = [
  [1, 'Very low (office, IT, services)'],
  [2, 'Low (shop, trading)'],
  [3, 'Medium (light manufacturing)'],
  [4, 'High (construction)'],
  [5, 'Very high (mining)'],
] as const

const LONG = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
/** "2026-12" -> "December 2026" */
export const monthName = (period: string) => LONG.format(parseDate(period))

export const TEMPLATE_NAME = 'Post Gaji Bulanan'
/** Saving to the books needs this journal template. undefined = not known. */
export function useTemplateMissing() {
  const { can } = useSession()
  const templates = useQuery({
    queryKey: ['templates'],
    queryFn: () => api<{ name: string }[]>('/api/templates'),
    enabled: can('TEMPLATE_VIEW'),
  })
  return templates.data && !templates.data.some((t) => t.name === TEMPLATE_NAME)
}
