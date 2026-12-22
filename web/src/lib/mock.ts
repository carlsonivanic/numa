// Dev only (VITE_MOCK=1): session and home with made-up sample data, until the backend runs.
import { ApiError, type RequestOptions } from './api'
import { toISODate } from './format'
import type { Home, Session, SessionStatus } from './types'

const status = () => (sessionStorage.getItem('mock-status') as SessionStatus | null) ?? 'ANONYMOUS'

const permissions = [
  'DASHBOARD_VIEW', 'TRANSACTION_VIEW', 'TRANSACTION_CREATE', 'TRANSACTION_POST', 'INVOICE_VIEW', 'INVOICE_CREATE',
  'BILL_VIEW', 'BILL_CREATE', 'CLIENT_VIEW', 'CLIENT_CREATE', 'VENDOR_VIEW', 'VENDOR_CREATE', 'PRODUCT_VIEW',
  'EMPLOYEE_VIEW', 'TAX_REPORT_VIEW', 'TAX_CALENDAR_VIEW', 'REPORT_VIEW', 'SETTINGS_VIEW', 'USER_VIEW',
]

function session(): Session {
  const s = status()
  const base: Session = {
    status: s,
    csrf: { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'mock' },
    permissions: [],
    passwordResetEnabled: true,
  }
  if (s !== 'OK') return base
  return {
    ...base,
    permissions,
    user: { username: 'sample', fullName: 'Sample Owner', email: 'sample@example.com', roles: ['OWNER'] },
    company: { name: 'Contoh Sample Co', logoUrl: null, npwp: null, isPkp: false },
  }
}

function home(): Home {
  const now = new Date()
  const day = (back: number) => toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back))
  const month = (back: number) => toISODate(new Date(now.getFullYear(), now.getMonth() - back, 1)).slice(0, 7)
  const series = Array.from({ length: 365 }, (_, i) => ({ date: day(364 - i), balance: 40_000_000 + i * 90_000 }))
  return {
    asOf: day(0),
    cash: {
      total: series.at(-1)!.balance,
      change30d: 2_700_000,
      accounts: [{ id: '1', code: '1.1.01', name: 'Sample bank', balance: series.at(-1)!.balance }],
      series,
    },
    months: Array.from({ length: 12 }, (_, i) => {
      const moneyIn = 20_000_000 + i * 1_000_000
      const moneyOut = 17_000_000 + (i % 3) * 2_000_000
      return { month: month(11 - i), moneyIn, moneyOut, income: moneyIn, expense: moneyOut, profit: moneyIn - moneyOut }
    }),
    receivable: { total: 12_000_000, ledgerBalance: 12_000_000, count: 3, overdue: 4_000_000, overdueCount: 1 },
    payable: { total: 5_000_000, ledgerBalance: 5_000_000, count: 2, overdue: 0, overdueCount: 0 },
    tasks: [{ type: 'OVERDUE_INVOICES', count: 1, amount: 4_000_000, label: 'Sample overdue invoice' }],
    recent: [],
  }
}

export async function mockApi<T>(path: string, _options: RequestOptions): Promise<T> {
  await new Promise((r) => setTimeout(r, 120))
  if (path === '/api/numa/session') return session() as T
  if (path === '/api/numa/home') return home() as T
  throw new ApiError(404, 'NOT_FOUND', 'Mock mode has data for the session and Home only.')
}

/** Password "wrong" fails. User "mfa" gets the code step; code 000000 fails. */
export async function mockForm(path: string, fields: Record<string, string>) {
  await new Promise((r) => setTimeout(r, 250))
  if (path === '/login' && fields.password !== 'wrong') {
    sessionStorage.setItem('mock-status', fields.username === 'mfa' ? 'MFA_VERIFY' : 'OK')
  }
  if (path === '/mfa-verify' && fields.code !== '000000') sessionStorage.setItem('mock-status', 'OK')
  if (path === '/logout') sessionStorage.removeItem('mock-status')
}
