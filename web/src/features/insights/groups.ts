import type { Account } from '@/lib/types'

/** Plain groups of the account tree (SPEC 2 words). Order = order on screen. */
export const GROUPS = [
  'Cash and bank',
  'Owed to you',
  'Stock',
  'Equipment',
  'Other things you own',
  'You owe',
  'Debts',
  "Owner's money",
  'Income',
  'Expenses',
] as const
export type Group = (typeof GROUPS)[number]

// shortcut: the chart of accounts has no group field, so names decide inside assets and liabilities.
export function groupOf(a: Pick<Account, 'type' | 'name' | 'isCashBank' | 'role'>): Group {
  if (a.isCashBank) return 'Cash and bank'
  if (a.type === 'EQUITY') return "Owner's money"
  if (a.type === 'REVENUE') return 'Income'
  if (a.type === 'EXPENSE') return 'Expenses'
  if (a.type === 'ASSET') {
    // Only the customer account: the total must equal "Owed to you" on Home. Loans to people are other things you own.
    if (a.role === 'RECEIVABLE') return 'Owed to you'
    if (/persediaan|inventory|stock/i.test(a.name)) return 'Stock'
    if (/peralatan|kendaraan|bangunan|perangkat|hardware|inventaris|penyusutan|equipment|vehicle/i.test(a.name)) return 'Equipment'
    return 'Other things you own'
  }
  return a.role === 'PAYABLE' ? 'You owe' : 'Debts'
}

export const isProfitAndLoss = (a: Pick<Account, 'type'>) => a.type === 'REVENUE' || a.type === 'EXPENSE'

/** Accounts you can look at: no headers, and no switched-off account without money. Grouped, biggest first stays by code. */
export function grouped(accounts: Account[], query = '') {
  const q = query.trim().toLowerCase()
  const usable = accounts.filter((a) => !a.isHeader && (a.active || !!a.balance) && `${a.code} ${a.name}`.toLowerCase().includes(q))
  return GROUPS.map((group) => {
    const items = usable.filter((a) => groupOf(a) === group)
    return { group, items, total: items.reduce((sum, a) => sum + (a.balance ?? 0), 0) }
  }).filter((g) => g.items.length > 0)
}
