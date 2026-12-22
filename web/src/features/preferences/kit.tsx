// Dev only: every kit piece with made-up data. Route /preferences/kit.
import { FileText, Plus, Receipt } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Mark, Wordmark } from '@/components/brand'
import {
  AgeBar, type AgeKey, Attachments, BreakdownBars, type Column, ConfirmDialog, DataList, DateField, DateRange, DetailPanel,
  EmptyState, ErrorState, Field, FormSheet, Group, KeyValue, ListRow, Money, MoneyInput, PageHeader, PickerField,
  type PickerOption, SearchField, Section, Segmented, SkeletonChart, SkeletonRows, Sparkline, StatusDot, Stepper, Term,
  type Tone, UnderTabs, useDetailParam,
} from '@/components/kit'
import { BalanceArea, InOutBars } from '@/components/kit/charts'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { formatDate, type Range, rangeFor, toISODate } from '@/lib/format'

interface Sample {
  id: string
  number: string
  customer: string
  due: string
  total: number
  status: string
  tone: Tone
}

const day = (back: number) => {
  const d = new Date()
  d.setDate(d.getDate() - back)
  return toISODate(d)
}
const SAMPLES: Sample[] = [
  { id: '1', number: 'INV-0104', customer: 'Sample Coffee House', due: day(12), total: 4_250_000, status: 'Overdue', tone: 'bad' },
  { id: '2', number: 'INV-0103', customer: 'Example Studio', due: day(-6), total: 12_800_000, status: 'Sent', tone: 'primary' },
  { id: '3', number: 'INV-0102', customer: 'Demo Workshop with a very long company name', due: day(-20), total: 850_000, status: 'Partly paid', tone: 'warn' },
  { id: '4', number: 'INV-0101', customer: 'Sample Bakery', due: day(30), total: 2_100_000, status: 'Paid', tone: 'good' },
]
const SERIES = Array.from({ length: 366 }, (_, i) => ({
  date: day(365 - i),
  balance: Math.round(32_000_000 + i * 70_000 + Math.sin(i / 17) * 6_000_000 + (i % 30 > 24 ? -5_000_000 : 0)),
}))
const MONTHS = Array.from({ length: 6 }, (_, i) => {
  const d = new Date(new Date().getFullYear(), new Date().getMonth() - 5 + i, 1)
  return { month: toISODate(d).slice(0, 7), in: 18_000_000 + ((i * 7) % 5) * 2_400_000, out: 14_000_000 + ((i * 3) % 4) * 2_000_000 }
})
const OPTIONS: PickerOption[] = SAMPLES.map((s) => ({ id: s.id, label: s.customer }))
const loadOptions = async (q: string) => OPTIONS.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))

const columns: Column<Sample>[] = [
  { key: 'customer', header: 'Customer', slot: 'title', cell: (r) => <span className="font-medium">{r.customer}</span> },
  { key: 'number', header: 'Number', slot: 'subtitle', cell: (r) => <span className="num text-muted">{r.number}</span> },
  { key: 'due', header: 'Due', cell: (r) => <span className="num whitespace-nowrap">{formatDate(r.due)}</span> },
  { key: 'status', header: 'Status', slot: 'meta', cell: (r) => <StatusDot tone={r.tone}>{r.status}</StatusDot> },
  { key: 'total', header: 'Amount', slot: 'value', align: 'right', cell: (r) => <Money value={r.total} /> },
]

export default function Kit() {
  const detail = useDetailParam('invoice')
  const [form, setForm] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [amount, setAmount] = useState<number | null>(1_250_000)
  const [customer, setCustomer] = useState<PickerOption | null>(null)
  const [date, setDate] = useState(day(0))
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<'quote' | 'invoice'>('invoice')
  const [tab, setTab] = useState('lines')
  const [range, setRange] = useState<Range>(rangeFor('6M'))
  const [age, setAge] = useState<AgeKey | null>(null)
  const [month, setMonth] = useState<string | null>(null)
  const [part, setPart] = useState<string | null>(null)
  const sample = SAMPLES.find((s) => s.id === detail.id)

  return (
    <>
      <PageHeader
        title="Kit"
        back="/preferences"
        actions={
          <Button onClick={() => setForm(true)}>
            <Plus size={16} weight="bold" /> Money out
          </Button>
        }
      />

      <div className="grid gap-x-6 lg:grid-cols-2">
        <Section title="Brand">
          <Group className="flex items-center gap-6 p-4">
            <Mark className="size-12" />
            <Wordmark className="h-8" />
          </Group>
        </Section>
        <Section title="Buttons">
          <Group className="flex flex-wrap items-center gap-2 p-4">
            <Button>Save</Button>
            <Button variant="secondary">Cancel</Button>
            <Button variant="soft">Mark as sent</Button>
            <Button variant="ghost">Skip</Button>
            <Button variant="destructive" onClick={() => setConfirm(true)}>Delete</Button>
            <Button size="sm" variant="secondary" onClick={() => toast.success('Saved')}>Show toast</Button>
          </Group>
        </Section>
      </div>

      <Section title="Balance">
        <Group className="p-4">
          <BalanceArea
            title="Cash in bank"
            data={SERIES.filter((p) => (!range.from || p.date >= range.from) && (!range.to || p.date <= range.to))}
            range={range}
            onRangeChange={setRange}
            onPointClick={(p) => toast(`Entries of ${formatDate(p.date)}`)}
          />
        </Group>
      </Section>

      <div className="grid gap-x-6 lg:grid-cols-2">
        <Section title="Money in and out">
          <Group className="p-4">
            <InOutBars data={MONTHS} selected={month} onSelect={setMonth} />
          </Group>
        </Section>
        <Section title={<Term accounting="accounts receivable aging">Owed to you</Term>}>
          <Group className="p-4">
            <Money value={20_000_000} size="hero" className="mb-3 block" />
            <AgeBar buckets={{ current: 12_800_000, d1_30: 4_250_000, d31_60: 1_900_000, d61_90: 0, over90: 1_050_000 }} selected={age} onSelect={setAge} />
          </Group>
        </Section>
        <Section title="Where the money went">
          <Group className="p-4">
            <BreakdownBars
              selectedId={part}
              onSelect={setPart}
              items={[
                { id: 'a', label: 'Salaries', amount: 14_500_000 },
                { id: 'b', label: 'Rent', amount: 6_000_000 },
                { id: 'c', label: 'Internet and phone', amount: 1_150_000 },
                { id: 'd', label: 'Office supplies', amount: 420_000 },
              ]}
            />
          </Group>
        </Section>
        <Section title="Rows">
          <Group>
            <ListRow leading={<Receipt size={22} />} title="Overdue invoices" subtitle="Oldest is 12 days late" value="3" chevron onClick={() => {}} />
            <ListRow leading={<FileText size={22} />} title="Drafts to finish" value="2" chevron onClick={() => {}} />
            <ListRow title="Sample bank" subtitle="Current account" value={<Money value={48_250_000} />} meta={<Sparkline values={[3, 5, 4, 8, 7, 10]} label="Balance goes up" />} />
          </Group>
        </Section>
      </div>

      <Section title="List">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Search invoices"
            className="w-full md:w-80"
            filterCount={customer ? 1 : 0}
            onClearFilters={() => setCustomer(null)}
            filters={
              <Field label="Customer">{(id) => <PickerField id={id} title="Customer" queryKey={['kit']} load={loadOptions} value={customer} onChange={setCustomer} />}</Field>
            }
          />
          <Segmented label="Document type" value={kind} onChange={setKind} options={[{ value: 'quote', label: 'Quotes' }, { value: 'invoice', label: 'Invoices' }]} />
        </div>
        <DataList
          label="Invoices"
          columns={columns}
          rows={SAMPLES.filter((s) => s.customer.toLowerCase().includes(search.toLowerCase()))}
          rowKey={(r) => r.id}
          selectedKey={detail.id}
          onRowClick={(r) => detail.open(r.id)}
          empty={<EmptyState title="No invoice matches" body="Try another word." />}
        />
      </Section>

      <div className="grid gap-x-6 lg:grid-cols-2">
        <Section title="Stepper and tabs">
          <Group className="p-4">
            <Stepper steps={['Quote', 'Accepted', 'Invoice', 'Paid']} current={2} />
            <UnderTabs label="Invoice parts" className="mt-4" value={tab} onChange={setTab} items={[{ value: 'lines', label: 'Lines' }, { value: 'payments', label: 'Payments' }, { value: 'entries', label: 'Book entries' }]} />
          </Group>
        </Section>
        <Section title="Range">
          <Group className="p-4">
            <DateRange value={range} onChange={setRange} />
          </Group>
        </Section>
        <Section title="Loading">
          <Group>
            <SkeletonRows rows={3} leading />
          </Group>
          <Group className="mt-3">
            <SkeletonChart height={80} />
          </Group>
        </Section>
        <Section title="Empty and error">
          <Group>
            <EmptyState icon={Receipt} title="No bills yet" body="Add a bill to see what you have to pay." action={<Button>Add bill</Button>} />
          </Group>
          <Group className="mt-3">
            <ErrorState message="No connection. Check your internet and try again." onRetry={() => {}} />
          </Group>
        </Section>
      </div>

      <DetailPanel
        param="invoice"
        title={sample?.number ?? 'Invoice'}
        footer={() => (
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setForm(true)}>Record payment</Button>
            <Button variant="secondary">Print</Button>
          </div>
        )}
      >
        {(id) => {
          const row = SAMPLES.find((s) => s.id === id)
          if (!row) return <EmptyState title="This invoice does not exist" />
          return (
            <>
              <p className="text-muted">{row.customer}</p>
              <Money value={row.total} size="hero" />
              <div><StatusDot tone={row.tone}>{row.status}</StatusDot></div>
              <Stepper steps={['Quote', 'Accepted', 'Invoice', 'Paid']} current={row.status === 'Paid' ? 4 : 2} className="my-5" />
              <KeyValue
                items={[
                  { label: 'Number', value: row.number },
                  { label: 'Due', value: formatDate(row.due) },
                  { label: <Term accounting="accounts receivable">Owed to you</Term>, value: <Money value={row.status === 'Paid' ? 0 : row.total} /> },
                ]}
              />
              <h3 className="mt-5 mb-1 text-section">Files</h3>
              <Attachments files={[{ id: 'f', name: 'sample-order.pdf', contentType: 'application/pdf', size: 84_000 }]} onAdd={() => toast('Sample only')} onRemove={() => setConfirm(true)} />
            </>
          )
        }}
      </DetailPanel>

      <FormSheet
        open={form}
        onOpenChange={(o) => { setForm(o); setTried(false) }}
        title="Money out"
        dirty={note !== ''}
        onSubmit={() => {
          setTried(true)
          if (!amount || !customer) return
          setForm(false)
          setNote('')
          toast.success('Saved')
        }}
      >
        <Field label="Amount" error={tried && !amount ? 'Enter an amount.' : undefined}>
          {(id) => <MoneyInput id={id} big value={amount} onChange={setAmount} aria-invalid={tried && !amount} />}
        </Field>
        <Field label="Vendor" error={tried && !customer ? 'Choose a vendor.' : undefined}>
          {(id) => (
            <PickerField id={id} title="Vendor" invalid={tried && !customer} queryKey={['kit']} load={loadOptions} value={customer} onChange={setCustomer} createLabel="New vendor" onCreate={(q) => toast(`Create ${q}`)} />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">{(id) => <DateField id={id} value={date} onChange={setDate} />}</Field>
          <Field label="Reference">{(id) => <Input id={id} />}</Field>
        </div>
        <Field label="Note">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </FormSheet>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this file?"
        description="The file is removed from the invoice. You can not get it back."
        confirmLabel="Delete file"
        destructive
        onConfirm={() => toast('Sample only')}
      />
    </>
  )
}
