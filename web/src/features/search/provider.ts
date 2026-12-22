import { api } from '@/lib/api'
import { toolGroups } from '../preferences/tools-data'

export interface SearchHit {
  id: string
  title: string
  subtitle?: string
  /** App route, or `href` for a server page. */
  to?: string
  href?: string
}
export interface SearchGroup {
  title: string
  hits: SearchHit[]
}

export interface Found {
  type: 'ACCOUNT' | 'TRANSACTION' | 'INVOICE' | 'BILL' | 'CLIENT' | 'VENDOR' | 'PRODUCT' | 'EMPLOYEE' | 'ASSET' | 'PROJECT' | 'TEMPLATE'
  id: string
  title: string
  subtitle: string | null
  url: string | null
}

const TYPES: Record<Found['type'], { title: string; to: (id: string, can: Can) => string | null }> = {
  INVOICE: { title: 'Invoices', to: (id) => `/sales?doc=invoice:${id}` },
  BILL: { title: 'Bills', to: (id) => `/purchases?doc=bill:${id}` },
  CLIENT: { title: 'Customers', to: (id) => `/sales/customers/${id}` },
  VENDOR: { title: 'Vendors', to: (id) => `/purchases/vendors/${id}` },
  TRANSACTION: { title: 'Transactions', to: (id) => `/money?tx=${id}` },
  PRODUCT: { title: 'Products', to: (id) => `/stock?product=${id}` },
  ACCOUNT: { title: 'Accounts', to: (id, can) => (can('REPORT_VIEW') ? `/insights/explore?account=${id}` : `/money/accounts?account=${id}`) },
  EMPLOYEE: { title: 'People', to: (id) => `/team?person=${id}` },
  ASSET: { title: 'Equipment', to: (id) => `/stock/equipment?asset=${id}` },
  PROJECT: { title: 'Projects', to: (id) => `/sales/projects/${id}` },
  TEMPLATE: { title: 'Entry templates', to: () => null },
}

type Can = (...any: string[]) => boolean

/** "PAID" -> "Paid", "PARTLY_PAID" -> "Partly paid": the server sends raw status words. */
export const plain = (text: string) =>
  text.replace(/\b(DRAFT|SENT|PARTIAL|PARTLY_PAID|PAID|OVERDUE|CANCELLED|APPROVED|POSTED|VOID|ACTIVE|INACTIVE|COMPLETED|ARCHIVED|DISPOSED)\b/g, (w) =>
    (w[0] + w.slice(1).toLowerCase()).replace('_', ' '),
  )

/** Results grouped by type, best group first, then the matching tool pages. */
export function group(found: Found[], query: string, can: Can): SearchGroup[] {
  const groups = new Map<string, SearchHit[]>()
  for (const item of found) {
    const type = TYPES[item.type]
    if (!type) continue
    const to = type.to(item.id, can)
    const hit: SearchHit = { id: `${item.type}-${item.id}`, title: item.title, subtitle: item.subtitle ? plain(item.subtitle) : undefined }
    if (to) hit.to = to
    else if (item.url) hit.href = item.url
    else continue
    groups.set(type.title, [...(groups.get(type.title) ?? []), hit])
  }
  const tools = toolGroups(can, query)
    .flatMap((g) => g.tools)
    .slice(0, 5)
    .map((t) => ({ id: t.href, title: t.name, subtitle: 'Tool', href: t.href }))
  if (tools.length) groups.set('Tools', tools)
  return [...groups].map(([title, hits]) => ({ title, hits }))
}

/** Results for Cmd+K. */
export async function searchProvider(query: string, can: Can): Promise<SearchGroup[]> {
  return group(await api<Found[]>(`/api/numa/search?q=${encodeURIComponent(query)}`), query, can)
}

const RECENT = 'numa-recent-search'
export function recentSearches(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]')
    return Array.isArray(stored) ? stored.filter((s) => typeof s === 'string') : []
  } catch {
    return []
  }
}
export function rememberSearch(query: string) {
  const q = query.trim()
  if (q.length > 1) localStorage.setItem(RECENT, JSON.stringify([q, ...recentSearches().filter((s) => s !== q)].slice(0, 5)))
}
export const forgetSearches = () => localStorage.removeItem(RECENT)
