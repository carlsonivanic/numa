import { useLocation, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/kit'
import { useOpenKey } from '@/features/sales/shared/data'
import { DocPanel } from '@/features/sales/shared/doc-detail'
import { useSession } from '@/lib/session'
import { Accounts } from './accounts'
import { Activity } from './activity'
import { Matching } from './matching'
import { JournalForm, type MoneyKind, MoneyForm } from './money-form'
import { Scheduled } from './scheduled'
import { TxPanel } from './txn'

const KINDS: Record<string, MoneyKind> = { in: 'IN', out: 'OUT', transfer: 'TRANSFER' }

export default function MoneyPage() {
  const { pathname } = useLocation()
  const view = pathname.split('/')[2]
  const { can } = useSession()
  const [params, setParams] = useSearchParams()
  const kind = can('TRANSACTION_CREATE') ? KINDS[params.get('new') ?? ''] : undefined
  const formKey = useOpenKey(!!kind)
  const journal = can('TRANSACTION_CREATE') && params.get('new') === 'journal'
  const journalKey = useOpenKey(journal)
  const tabs = [
    { to: '/money', label: 'All', end: true },
    ...(can('ACCOUNT_VIEW') ? [{ to: '/money/accounts', label: 'Accounts' }] : []),
    ...(can('BANK_RECONCILIATION_VIEW') ? [{ to: '/money/matching', label: 'Bank matching' }] : []),
    ...(can('RECURRING_VIEW', 'AMORTIZATION_VIEW') ? [{ to: '/money/scheduled', label: 'Scheduled' }] : []),
  ]
  const close = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('new')
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  // Keeps the title of the form while it closes.
  const shown = params.get('new')

  return (
    <>
      <PageHeader title="Transactions" tabs={tabs} />
      {view === 'accounts' ? <Accounts /> : view === 'matching' ? <Matching /> : view === 'scheduled' ? <Scheduled /> : <Activity />}
      {/* Account detail brings its own panels. */}
      {!(view === 'accounts' && params.get('account')) && (
        <>
          <TxPanel />
          <DocPanel />
        </>
      )}
      {formKey > 0 && <MoneyForm key={`${formKey}-${shown ?? ''}`} open={!!kind} onOpenChange={(o) => !o && close()} preset={{ kind: kind ?? 'OUT' }} />}
      {journalKey > 0 && <JournalForm key={`journal-${journalKey}`} open={journal} onOpenChange={(o) => !o && close()} />}
    </>
  )
}
