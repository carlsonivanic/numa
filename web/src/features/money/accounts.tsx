import { ArrowDownLeft, ArrowsLeftRight, ArrowUpRight, Bank } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ErrorState, Group, ListRow, Money, Section, SkeletonRows, Sparkline } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { useAccounts, useOpenKey } from '@/features/sales/shared/data'
import { useSession } from '@/lib/session'
import type { Account } from '@/lib/types'
import { AccountDetail } from '../insights/account-detail'
import { grouped } from '../insights/groups'
import { type MoneyKind, MoneyForm } from './money-form'

/** Name on its own line, so long bank names stay readable in a narrow column. */
export function AccountRow({
  name,
  balance,
  history,
  to,
  selected,
  onClick,
}: {
  name: string
  balance: number | null
  history?: number[] | null
  to?: string
  selected?: boolean
  onClick?: () => void
}) {
  return (
    <ListRow
      to={to}
      onClick={onClick}
      selected={selected}
      title={<span title={name}>{name}</span>}
      subtitle={balance !== null && <Money value={balance} className="text-body text-ink" />}
      // A flat line says nothing.
      value={history?.some((v) => v !== history[0]) && <Sparkline values={history} label={`Last 12 months of ${name}`} className="w-16" />}
      chevron={!!to}
    />
  )
}

export function Accounts() {
  const { can } = useSession()
  const accounts = useAccounts()
  const [params, setParams] = useSearchParams()
  const id = params.get('account')
  const [kind, setKind] = useState<MoneyKind | null>(null)
  const formKey = useOpenKey(kind !== null)
  const [last, setLast] = useState<MoneyKind>('OUT')
  if (kind && kind !== last) setLast(kind)

  if (accounts.isError)
    return (
      <Group>
        <ErrorState message={accounts.error.message} onRetry={() => void accounts.refetch()} />
      </Group>
    )
  if (!accounts.data)
    return (
      <Group>
        <SkeletonRows rows={6} />
      </Group>
    )

  const current = accounts.data.find((a) => a.id === id)
  if (current)
    return (
      <>
        <Button variant="link" className="mb-2 px-1" onClick={() => setParams({})}>
          ← All accounts
        </Button>
        <AccountDetail
          key={current.id}
          account={current}
          actions={
            current.isCashBank && (
              <>
                {can('TRANSACTION_CREATE') && (
                  <>
                    <Button variant="soft" onClick={() => setKind('IN')}>
                      <ArrowDownLeft size={16} weight="bold" /> Money in
                    </Button>
                    <Button variant="soft" onClick={() => setKind('OUT')}>
                      <ArrowUpRight size={16} weight="bold" /> Money out
                    </Button>
                    <Button variant="secondary" onClick={() => setKind('TRANSFER')}>
                      <ArrowsLeftRight size={16} weight="bold" /> Move
                    </Button>
                  </>
                )}
                {can('BANK_RECONCILIATION_VIEW') && (
                  <Button variant="secondary" asChild>
                    <a href="/money/matching">
                      <Bank size={16} /> Match bank
                    </a>
                  </Button>
                )}
              </>
            )
          }
        />
        {formKey > 0 && <MoneyForm key={formKey} open={kind !== null} onOpenChange={(o) => !o && setKind(null)} preset={{ kind: last, accountId: current.id }} />}
      </>
    )

  const groups = grouped(accounts.data)
  const cash = groups.find((g) => g.group === 'Cash and bank')
  const others = groups.filter((g) => g.group !== 'Cash and bank' && g.group !== 'Income' && g.group !== 'Expenses')
  const link = (a: Account) => (can('REPORT_VIEW') ? `/insights/explore?account=${a.id}` : undefined)
  return (
    <div className="grid items-start gap-x-6 lg:grid-cols-2">
      <Section title="Cash and bank" action={cash && <Money value={cash.total} className="text-section" />}>
        <Group>
          {cash?.items.map((a) => <AccountRow key={a.id} name={a.name} balance={a.balance} history={a.balance12m} to={`/money/accounts?account=${a.id}`} />)}
          {!cash && <p className="px-4 py-6 text-muted">No bank or cash account yet. Add one in Settings, Bank accounts.</p>}
        </Group>
      </Section>
      <div>
        {others.map((g) => {
          const shown = g.items.filter((a) => a.balance)
          if (!shown.length) return null
          return (
            <Section key={g.group} title={g.group} action={<Money value={g.total} className="text-section" />}>
              <Group>
                {shown.map((a) => (
                  <AccountRow key={a.id} name={a.name} balance={a.balance} history={a.balance12m} to={link(a)} />
                ))}
              </Group>
            </Section>
          )
        })}
      </div>
    </div>
  )
}
