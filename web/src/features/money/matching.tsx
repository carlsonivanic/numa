import { useMutation, useQuery } from '@tanstack/react-query'
import { CaretLeft, CaretRight, Printer, UploadSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  ConfirmDialog, DateField, EmptyState, ErrorState, Field, FormSheet, Group, ListRow, Money, Section, Segmented, SkeletonRows, StatusDot,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles } from '@/components/ui/input'
import { fetchAll, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { TransactionRow } from '@/lib/types'
import { cn, useIsMobile } from '@/lib/utils'
import { monthRange, rangeText } from '../insights/period'
import { MoneyForm } from './money-form'
import { TxAmount } from './txn'

interface Statement {
  id: string
  from: string
  to: string
  filename: string
  items: number
  unmatched: number
  reconciliationId: string | null
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED' | null
}
interface BankGroup {
  bankAccountId: string
  bankName: string
  accountName: string
  unmatched: number
  statements: Statement[]
}
interface BankLine {
  id: string
  lineNumber: number
  transactionDate: string
  description: string
  debitAmount: number | null
  creditAmount: number | null
  matchStatus: 'UNMATCHED' | 'MATCHED' | 'BANK_ONLY' | 'BOOK_ONLY'
}
interface ReconItem {
  id: string
  matchStatus: BankLine['matchStatus']
  statementItemId: string | null
  transactionId: string | null
}
interface BookEntry {
  id: string
  transactionDate: string
  description: string
  amount: number
  row?: TransactionRow
}

const API = '/api/bank-reconciliation'
const useBanks = () => useQuery({ queryKey: ['bank-matching'], queryFn: () => api<BankGroup[]>('/api/numa/bank-matching') })

/** Money in the bank's words: credit comes in, debit goes out. */
const signed = (line: BankLine) => (line.creditAmount ?? 0) - (line.debitAmount ?? 0)

/** Creates the matching of a statement if there is none, then matches what is clearly the same. */
async function start(statementId: string, existing: string | null) {
  const id = existing ?? (await api<{ id: string }>(`${API}/reconciliations`, { method: 'POST', body: { bankStatementId: statementId } })).id
  const { matchCount } = await api<{ matchCount: number }>(`${API}/reconciliations/${id}/auto-match`, { method: 'POST' })
  toast.success(matchCount ? `${matchCount} ${matchCount === 1 ? 'line' : 'lines'} matched` : 'No sure match. Match the lines yourself.')
}

export function Matching() {
  const [params] = useSearchParams()
  const banks = useBanks()
  const statementId = params.get('statement')

  if (banks.isError)
    return (
      <Group>
        <ErrorState message={banks.error.message} onRetry={() => void banks.refetch()} />
      </Group>
    )
  if (!banks.data)
    return (
      <Group>
        <SkeletonRows rows={5} />
      </Group>
    )
  const bank = banks.data.find((b) => b.statements.some((s) => s.id === statementId))
  const statement = bank?.statements.find((s) => s.id === statementId)
  return bank && statement ? <StatementScreen key={statement.id} bank={bank} statement={statement} /> : <StatementList banks={banks.data} />
}

function statementState(s: Statement) {
  if (s.status === 'COMPLETED') return <StatusDot tone="good">Finished</StatusDot>
  if (!s.unmatched) return <StatusDot tone="primary">Ready to finish</StatusDot>
  return <StatusDot tone="warn">{s.unmatched} to match</StatusDot>
}

function StatementList({ banks }: { banks: BankGroup[] }) {
  const { can } = useSession()
  const [, setParams] = useSearchParams()
  const [all, setAll] = useState<string[]>([])
  const [importing, setImporting] = useState(false)
  const key = useOpenKey(importing)
  const canImport = can('BANK_RECONCILIATION_IMPORT')
  return (
    <>
      {canImport && (
        <div className="mb-4 flex justify-end">
          <Button onClick={() => setImporting(true)} className="max-md:w-full">
            <UploadSimple size={18} /> Import statement
          </Button>
        </div>
      )}
      {banks.length === 0 && (
        <Group>
          <EmptyState title="No bank account yet" body="Add your bank account in Settings, Bank accounts. Then import its statement." />
        </Group>
      )}
      <div className="grid items-start gap-x-6 lg:grid-cols-2">
        {banks.map((b) => {
          const shown = all.includes(b.bankAccountId) ? b.statements : b.statements.slice(0, 6)
          return (
            <Section key={b.bankAccountId} title={`${b.bankName}, ${b.accountName}`} className="min-w-0 [&_h2]:truncate [&>div:first-child>h2]:min-w-0">
              <p className="px-1 pb-2 text-caption text-muted">{b.unmatched ? `${b.unmatched} lines to match` : 'All lines are matched'}</p>
              <Group>
                {shown.map((s) => (
                  <ListRow
                    key={s.id}
                    to={`/money/matching?statement=${s.id}`}
                    title={rangeText(s.from, s.to)}
                    subtitle={`${s.items} ${s.items === 1 ? 'line' : 'lines'}`}
                    value={statementState(s)}
                    chevron
                  />
                ))}
                {!b.statements.length && <p className="px-4 py-6 text-muted">No statement yet.</p>}
              </Group>
              {b.statements.length > shown.length && (
                <Button variant="link" className="px-1" onClick={() => setAll([...all, b.bankAccountId])}>
                  Show all {b.statements.length} statements
                </Button>
              )}
            </Section>
          )
        })}
      </div>
      {key > 0 && (
        <ImportForm
          key={key}
          open={importing}
          onOpenChange={setImporting}
          banks={banks}
          onDone={(statement) => setParams({ statement })}
        />
      )}
    </>
  )
}

function ImportForm({
  open,
  onOpenChange,
  banks,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  banks: BankGroup[]
  onDone: (statementId: string) => void
}) {
  const refresh = useRefresh()
  const formats = useQuery({ queryKey: ['bank-formats'], queryFn: () => api<{ id: string; configName: string }[]>(`${API}/parser-configs`) })
  const now = new Date()
  const last = monthRange(`${now.getMonth() ? now.getFullYear() : now.getFullYear() - 1}-${String(now.getMonth() || 12).padStart(2, '0')}`)
  const [bank, setBank] = useState(banks[0]?.bankAccountId ?? '')
  const [format, setFormat] = useState('')
  const [from, setFrom] = useState(last.from)
  const [to, setTo] = useState(last.to)
  const [file, setFile] = useState<File | null>(null)
  const [tried, setTried] = useState(false)
  const save = useMutation({
    mutationFn: async () => {
      const body = new FormData()
      body.append('bankAccountId', bank)
      body.append('parserConfigId', format || formats.data![0].id)
      body.append('periodStart', from)
      body.append('periodEnd', to)
      body.append('file', file!)
      const statement = await api<{ id: string }>(`${API}/statements/import`, { method: 'POST', body })
      // The statement is in: a failed auto match must not make the owner import it again.
      await start(statement.id, null).catch((e: Error) => toast.error(e.message))
      return statement.id
    },
    onSuccess: async (id) => {
      await refresh()
      onOpenChange(false)
      onDone(id)
    },
  })
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Import statement"
      submitLabel="Import"
      busy={save.isPending}
      error={save.error?.message ?? formats.error?.message}
      dirty={!!file && !save.isSuccess}
      onSubmit={() => {
        setTried(true)
        if (bank && file && from <= to && formats.data?.length) save.mutate()
      }}
    >
      <Field label="Bank account">
        {(id) => (
          <select id={id} value={bank} onChange={(e) => setBank(e.target.value)} className={fieldStyles}>
            {banks.map((b) => (
              <option key={b.bankAccountId} value={b.bankAccountId}>
                {b.bankName}, {b.accountName}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Statement file (CSV)" error={tried && !file ? 'Choose the file from your bank.' : undefined}>
        {(id) => <input id={id} type="file" accept=".csv,.txt,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="py-2" />}
      </Field>
      <Field label="Bank file format">
        {(id) => (
          <select id={id} value={format} onChange={(e) => setFormat(e.target.value)} className={fieldStyles}>
            {formats.data?.map((f) => (
              <option key={f.id} value={f.id}>
                {f.configName}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">{(id) => <DateField id={id} value={from} onChange={setFrom} />}</Field>
        <Field label="To" error={from > to ? 'Before the start date.' : undefined}>
          {(id) => <DateField id={id} value={to} onChange={setTo} />}
        </Field>
      </div>
    </FormSheet>
  )
}

function StatementScreen({ bank, statement }: { bank: BankGroup; statement: Statement }) {
  const { can } = useSession()
  const mobile = useIsMobile()
  const refresh = useRefresh()
  const recon = statement.reconciliationId
  const done = statement.status === 'COMPLETED'
  const canMatch = can('BANK_RECONCILIATION_MATCH') && !done
  const [tab, setTab] = useState<'todo' | 'done'>(done ? 'done' : 'todo')
  const [selected, setSelected] = useState<string | null>(null)
  const [making, setMaking] = useState<BankLine | null>(null)
  const formKey = useOpenKey(making !== null)
  const [finishing, setFinishing] = useState(false)

  const lines = useQuery({ queryKey: ['bank-lines', statement.id], queryFn: () => api<BankLine[]>(`${API}/statements/${statement.id}/items`) })
  const items = useQuery({ queryKey: ['bank-items', recon], enabled: !!recon, queryFn: () => api<ReconItem[]>(`${API}/reconciliations/${recon}/items`) })
  const books = useQuery({
    queryKey: ['bank-books', recon],
    enabled: !!recon,
    queryFn: async () => {
      const [open, rows] = await Promise.all([
        api<BookEntry[]>(`${API}/reconciliations/${recon}/unmatched-book`),
        // For the direction (in or out) and for the names of matched entries.
        fetchAll<TransactionRow>(`/api/numa/transactions?from=${statement.from}&to=${statement.to}&status=POSTED`),
      ])
      const byId = new Map(rows.map((r) => [r.id, r]))
      return { byId, open: open.map((e) => ({ ...e, row: byId.get(e.id) })) }
    },
  })
  const glAccounts = useQuery({
    queryKey: ['bank-accounts'],
    enabled: can('SETTINGS_VIEW'),
    queryFn: () => api<{ id: string; glAccountId: string | null }[]>('/api/numa/settings/bank-accounts'),
  })

  const act = useMutation({
    mutationFn: ({ path, body, method }: { path: string; body?: unknown; method?: 'DELETE' }) =>
      api(`${API}/reconciliations/${recon}/${path}`, { method: method ?? 'POST', body }),
    onSuccess: async () => {
      setSelected(null)
      await refresh()
    },
    onError: (e) => toast.error(e.message),
  })
  const begin = useMutation({
    mutationFn: () => start(statement.id, recon),
    onSettled: refresh,
    onError: (e) => toast.error(e.message),
  })

  const all = lines.data ?? []
  const todo = all.filter((l) => l.matchStatus === 'UNMATCHED')
  const current = todo.find((l) => l.id === selected) ?? todo[0]
  const at = current ? todo.indexOf(current) : 0
  const gl = glAccounts.data?.find((b) => b.id === bank.bankAccountId)?.glAccountId ?? undefined

  const value = current ? signed(current) : 0
  // An entry that moves the same money the same way, closest date first.
  const fits = (e: BookEntry) => !!current && e.amount === Math.abs(value) && (e.row?.direction !== (value > 0 ? 'OUT' : 'IN'))
  const distance = (e: BookEntry) => Math.abs(Date.parse(e.transactionDate) - Date.parse(current?.transactionDate ?? e.transactionDate))
  const candidates = [...(books.data?.open ?? [])].sort((a, b) => Number(fits(b)) - Number(fits(a)) || distance(a) - distance(b))

  const lineMoney = (line: BankLine) => <Money value={signed(line)} signed />
  const bookRow = (e: BookEntry) => (
    <li key={e.id} className="flex items-center gap-3 border-t border-line px-4 py-2.5 first:border-t-0">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-row" title={e.description}>{e.description}</span>
        <span className="block text-caption text-muted">
          {formatDate(e.transactionDate)}
          {fits(e) && <span className="font-semibold text-good"> · Same amount</span>}
        </span>
      </span>
      {e.row ? <TxAmount row={e.row} /> : <Money value={e.amount} />}
      {canMatch && (
        <span className="flex w-20 shrink-0 justify-end">
          {current && (
            <Button size="sm" variant={fits(e) ? 'primary' : 'secondary'} disabled={act.isPending} onClick={() => act.mutate({ path: 'match', body: { statementItemId: current.id, transactionId: e.id } })}>
              Match
            </Button>
          )}
          {!current && (
            <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: 'mark-book-only', body: { transactionId: e.id } })}>
              Book only
            </Button>
          )}
        </span>
      )}
    </li>
  )

  const lineActions = current && canMatch && (
    <div className="flex flex-wrap gap-2">
      {can('TRANSACTION_CREATE') && (
        <Button variant="soft" className="max-md:flex-1" onClick={() => setMaking(current)}>
          Make an entry
        </Button>
      )}
      <Button variant="secondary" className="max-md:flex-1" disabled={act.isPending} onClick={() => act.mutate({ path: 'mark-bank-only', body: { statementItemId: current.id } })}>
        Bank only
      </Button>
    </div>
  )

  const doneRows = () => {
    const rows = items.data ?? []
    if (!rows.length) return <EmptyState title="Nothing matched yet" />
    const byLine = new Map(all.map((l) => [l.id, l]))
    return (
      <ul>
        {rows.map((r) => {
          const line = r.statementItemId ? byLine.get(r.statementItemId) : undefined
          const entry = r.transactionId ? books.data?.byId.get(r.transactionId) : undefined
          return (
            <li key={r.id} className="flex items-center gap-3 border-t border-line px-4 py-2.5 first:border-t-0">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-row" title={line?.description ?? entry?.description}>{line?.description ?? entry?.description ?? 'Book entry'}</span>
                <span className="block truncate text-caption text-muted">
                  {formatDate(line?.transactionDate ?? entry?.date ?? statement.from)} ·{' '}
                  {r.matchStatus === 'MATCHED' ? `Matched with ${entry?.description ?? 'a book entry'}` : r.matchStatus === 'BANK_ONLY' ? 'Bank only' : 'Book only'}
                </span>
              </span>
              {line ? lineMoney(line) : entry && <TxAmount row={entry} />}
              {canMatch && (
                <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ path: `items/${r.id}`, method: 'DELETE' })}>
                  Undo
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  const header = (
    <>
      <Button variant="link" asChild className="mb-1 px-1">
        <Link to="/money/matching">← All statements</Link>
      </Button>
      <Group className="mb-4 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-section">{rangeText(statement.from, statement.to)}</h2>
            <p className="text-caption break-words text-muted">
              {bank.bankName}, {bank.accountName}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 max-md:w-full">
            {recon && (
              <Button variant="secondary" asChild>
                <a href={`/bank-reconciliation/reconciliations/${recon}/report/print`} target="_blank" rel="noreferrer">
                  <Printer size={18} /> Report
                </a>
              </Button>
            )}
            {recon && canMatch && (
              <Button variant="secondary" disabled={begin.isPending} onClick={() => begin.mutate()}>
                {begin.isPending ? 'Matching…' : 'Match automatically'}
              </Button>
            )}
            {recon && !done && can('BANK_RECONCILIATION_COMPLETE') && (
              <Button disabled={!lines.data || todo.length > 0} onClick={() => setFinishing(true)} className="max-md:flex-1">
                Finish
              </Button>
            )}
          </div>
        </div>
        {lines.data && (
          <div className="mt-3">
            <p className="num mb-1 text-caption">
              {done ? <StatusDot tone="good">Finished</StatusDot> : `${all.length - todo.length} of ${all.length} lines done`}
            </p>
            <div role="progressbar" aria-label="Lines done" aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={all.length - todo.length} className="h-1.5 overflow-hidden rounded-full bg-subtle">
              <div className="h-full bg-primary transition-[width]" style={{ width: `${all.length ? ((all.length - todo.length) / all.length) * 100 : 0}%` }} />
            </div>
          </div>
        )}
      </Group>
    </>
  )

  if (lines.isError || items.isError || books.isError)
    return (
      <>
        {header}
        <Group>
          <ErrorState message={(lines.error ?? items.error ?? books.error)!.message} onRetry={() => void refresh()} />
        </Group>
      </>
    )
  if (!lines.data)
    return (
      <>
        {header}
        <Group>
          <SkeletonRows rows={5} />
        </Group>
      </>
    )
  if (!recon)
    return (
      <>
        {header}
        <Group>
          <EmptyState
            title="Matching not started"
            body="Numa matches the lines that are clearly the same. You check the rest."
            action={
              can('BANK_RECONCILIATION_MATCH') && (
                <Button disabled={begin.isPending} onClick={() => begin.mutate()}>
                  {begin.isPending ? 'Matching…' : 'Start matching'}
                </Button>
              )
            }
          />
        </Group>
      </>
    )

  const bookList = (
    <Group>
      {!books.data ? (
        <SkeletonRows rows={3} />
      ) : candidates.length === 0 ? (
        <EmptyState title="No open book entry in this period" body={current ? 'Make an entry from the bank line.' : undefined} className="py-8" />
      ) : (
        <ul>{candidates.map(bookRow)}</ul>
      )}
    </Group>
  )

  return (
    <>
      {header}
      <Segmented
        label="Show"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'todo', label: `To do (${todo.length})` },
          { value: 'done', label: 'Done' },
        ]}
        className="mb-4 md:w-72"
      />
      {tab === 'done' ? (
        <Group>{items.data ? doneRows() : <SkeletonRows rows={4} />}</Group>
      ) : mobile ? (
        current ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <Button variant="ghost" size="icon" aria-label="Previous line" disabled={at === 0} onClick={() => setSelected(todo[at - 1].id)}>
                <CaretLeft size={20} />
              </Button>
              <p className="num text-caption text-muted">
                Bank line {at + 1} of {todo.length}
              </p>
              <Button variant="ghost" size="icon" aria-label="Next line" disabled={at === todo.length - 1} onClick={() => setSelected(todo[at + 1].id)}>
                <CaretRight size={20} />
              </Button>
            </div>
            <Group className="mb-4 p-4">
              <p className="text-caption text-muted">{formatDate(current.transactionDate)}</p>
              <Money value={value} signed size="hero" className="block" />
              <p className="mb-3 break-words">{current.description}</p>
              {lineActions}
            </Group>
            <Section title="Book entries that can match">{bookList}</Section>
          </>
        ) : (
          <>
            <p className="mb-4 px-1">All bank lines are done. {!done && 'You can finish.'}</p>
            {candidates.length > 0 && <Section title="In the books only">{bookList}</Section>}
          </>
        )
      ) : (
        <div className="grid grid-cols-2 items-start gap-x-6">
          <Section title="Bank lines">
            <Group>
              {todo.length === 0 ? (
                <EmptyState title="All bank lines are done" body={done ? undefined : 'You can finish.'} className="py-8" />
              ) : (
                <ul>
                  {todo.map((l) => (
                    <li key={l.id} className={cn('border-t border-line first:border-t-0', current?.id === l.id && 'bg-primary-soft')}>
                      <button type="button" aria-pressed={current?.id === l.id} onClick={() => setSelected(l.id)} className="press-row flex w-full items-center gap-3 px-4 py-2.5 text-left">
                        <span className="min-w-0 flex-1">
                          <span className={cn('block text-row', current?.id === l.id ? 'break-words' : 'truncate')}>{l.description}</span>
                          <span className="block text-caption text-muted">{formatDate(l.transactionDate)}</span>
                        </span>
                        {lineMoney(l)}
                      </button>
                      {current?.id === l.id && lineActions && <div className="px-4 pb-3">{lineActions}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </Group>
          </Section>
          <Section title={current ? 'Book entries' : 'In the books only'} className="sticky top-16">
            <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto">{bookList}</div>
          </Section>
        </div>
      )}

      {formKey > 0 && making && (
        <MoneyForm
          key={formKey}
          open
          onOpenChange={(o) => !o && setMaking(null)}
          preset={{
            kind: signed(making) > 0 ? 'IN' : 'OUT',
            amount: Math.abs(signed(making)),
            date: making.transactionDate,
            accountId: gl,
            description: making.description,
          }}
          onSaved={async (transactionId) => {
            await act.mutateAsync({ path: 'match', body: { statementItemId: making.id, transactionId } })
          }}
        />
      )}
      <ConfirmDialog
        open={finishing}
        onOpenChange={setFinishing}
        title="Finish this statement?"
        description="The matches are locked. You cannot change them after this."
        confirmLabel="Finish"
        onConfirm={async () => {
          await api(`${API}/reconciliations/${recon}/complete`, { method: 'POST' })
          await refresh()
          toast.success('Statement finished')
        }}
      />
    </>
  )
}
