import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const TEAM_TABS = [
  { to: '/team', label: 'People', end: true },
  { to: '/team/payroll', label: 'Payroll' },
]

export interface SalaryPart {
  id: string
  salaryComponentId: string
  componentName: string
  amount: number
  effectiveDate: string
  endDate: string | null
}
export interface Person {
  id: string
  employeeId: string
  name: string
  email: string | null
  phone: string | null
  npwp: string | null
  nikKtp: string | null
  ptkpStatus: string
  hireDate: string
  resignDate: string | null
  employmentType: keyof typeof EMPLOYMENT
  employmentStatus: keyof typeof STATUS
  jobTitle: string | null
  department: string | null
  bpjsKesehatanNumber: string | null
  bpjsKetenagakerjaanNumber: string | null
  salaryComponents: SalaryPart[]
  /** Not returned by the server today. When it is, the app can edit a person safely. */
  address?: string | null
  active: boolean
}

export const EMPLOYMENT = { PERMANENT: 'Permanent', CONTRACT: 'Contract', PROBATION: 'Trial period', FREELANCE: 'Freelance' }
export const STATUS = { ACTIVE: 'Working', RESIGNED: 'Resigned', TERMINATED: 'Let go', RETIRED: 'Retired' }

/** PTKP = the yearly income that is free of tax, set by marriage and dependants. */
export function ptkpWords(code: string) {
  const [kind, ...rest] = code.split('_')
  const n = Number(rest.at(-1))
  const who = kind === 'TK' ? 'Single' : rest[0] === 'I' ? 'Married, joint income' : 'Married'
  return `${who}, ${n === 0 ? 'no dependants' : `${n} ${n === 1 ? 'dependant' : 'dependants'}`}`
}
export const PTKP = ['TK_0', 'TK_1', 'TK_2', 'TK_3', 'K_0', 'K_1', 'K_2', 'K_3', 'K_I_0', 'K_I_1', 'K_I_2', 'K_I_3']

export const mask = (value: string) => `•••• ${value.replace(/\D/g, '').slice(-4)}`

/** The list endpoint hides inactive people unless asked by status, and does not say who is active. */
export async function fetchPeople(): Promise<Person[]> {
  const [active, ...byStatus] = await Promise.all(
    ['', ...Object.keys(STATUS).map((s) => `?status=${s}`)].map((q) => api<Omit<Person, 'active'>[]>(`/api/employees${q}`)),
  )
  const activeIds = new Set(active.map((p) => p.id))
  const all = new Map([...active, ...byStatus.flat()].map((p) => [p.id, { ...p, active: activeIds.has(p.id) }]))
  return [...all.values()].sort((a, b) => a.name.localeCompare(b.name))
}
export const usePeople = () => useQuery({ queryKey: ['people'], queryFn: fetchPeople })
