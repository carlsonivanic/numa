import { useMutation, useQuery } from '@tanstack/react-query'
import { Percent, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  Attachments, type Column, ConfirmDialog, DataList, DateField, DetailPanel, EmptyState, ErrorState, Field, FormSheet, KeyValue,
  MoneyInput, SkeletonRows, StatusDot, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input, Textarea } from '@/components/ui/input'
import { today, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { DOC_TYPES, type Filing, type FilingDocument, type FilingStatus, monthName, periodText, STATUS, TAX_TYPES, type TaxType } from './data'

const result = (f: Filing) =>
  f.nihil ? 'Nihil' : f.kurangBayar ? `${formatRp(f.kurangBayar)} to pay` : f.lebihBayar ? `${formatRp(f.lebihBayar)} paid too much` : ''

function FilingForm({ filing, open, onClose, onSaved }: { filing?: Filing; open: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const refresh = useRefresh()
  const last = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)
  const [type, setType] = useState<TaxType>(filing?.taxType ?? 'PPH21')
  const [year, setYear] = useState(Number(filing?.period.slice(0, 4) ?? last.getFullYear()))
  const [month, setMonth] = useState(Number(filing?.period.slice(5) || last.getMonth() + 1))
  const [form, setForm] = useState({
    status: filing?.status ?? ('FILED' as FilingStatus),
    filedDate: filing?.filedDate ?? today(),
    bpeNumber: filing?.bpeNumber ?? '',
    bpeDate: filing?.bpeDate ?? '',
    result: filing?.lebihBayar ? 'lebih' : filing?.nihil ? 'nihil' : 'kurang',
    billingCode: filing?.billingCode ?? '',
    ntpn: filing?.ntpn ?? '',
    paidDate: filing?.paidDate ?? '',
    notes: filing?.notes ?? '',
    pembetulanNo: String(filing?.pembetulanNo ?? 0),
  })
  const [amount, setAmount] = useState<number | null>(filing?.kurangBayar ?? filing?.lebihBayar ?? null)
  const [dirty, setDirty] = useState(false)
  const patch = (next: Partial<typeof form>) => {
    setForm({ ...form, ...next })
    setDirty(true)
  }
  const save = useMutation({
    mutationFn: () =>
      api<{ filing: Filing }>(filing ? `/api/tax-filings/${filing.id}` : '/api/tax-filings', {
        method: filing ? 'PUT' : 'POST',
        body: {
          taxType: type,
          period: TAX_TYPES[type].monthly ? `${year}-${String(month).padStart(2, '0')}` : String(year),
          pembetulanNo: Number(form.pembetulanNo) || 0,
          status: form.status,
          filedDate: form.status === 'NOT_FILED' ? null : form.filedDate || null,
          bpeNumber: form.bpeNumber || null,
          bpeDate: form.bpeDate || null,
          kurangBayar: form.result === 'kurang' ? amount : null,
          lebihBayar: form.result === 'lebih' ? amount : null,
          nihil: form.result === 'nihil',
          billingCode: form.billingCode || null,
          ntpn: form.ntpn || null,
          paidDate: form.paidDate || null,
          notes: form.notes || null,
          // The update replaces everything: keep what this form does not show.
          paymentTransactionId: filing?.paymentTransactionId ?? null,
          reportedLines: filing?.reportedLines ?? null,
        },
      }),
    onSuccess: async (saved) => {
      await refresh()
      toast.success('Saved')
      onClose()
      onSaved(saved.filing.id)
    },
  })
  const text = (key: 'bpeNumber' | 'billingCode' | 'ntpn', label: string) => (
    <Field label={label}>{(id) => <Input id={id} value={form[key]} onChange={(e) => patch({ [key]: e.target.value })} />}</Field>
  )
  const select = (label: string, value: string | number, onChange: (v: string) => void, options: [string | number, string][]) => (
    <Field label={label}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={fieldStyles}>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
  const years = [0, 1, 2, 3, 4, 5].map((back) => new Date().getFullYear() - back)
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={filing ? 'Edit filing' : 'New filing'}
      dirty={dirty}
      busy={save.isPending}
      error={save.error?.message}
      onSubmit={() => save.mutate()}
    >
      {select('Tax', type, (v) => (setType(v as TaxType), setDirty(true)), Object.entries(TAX_TYPES).map(([v, t]) => [v, t.label]))}
      <div className="grid grid-cols-2 gap-3">
        {TAX_TYPES[type].monthly &&
          select('Month', month, (v) => (setMonth(Number(v)), setDirty(true)), Array.from({ length: 12 }, (_, i) => [i + 1, monthName(i + 1)]))}
        {select('Year', year, (v) => (setYear(Number(v)), setDirty(true)), years.map((y) => [y, String(y)]))}
      </div>
      {select('Status', form.status, (v) => patch({ status: v as FilingStatus }), Object.entries(STATUS).map(([v, s]) => [v, s.word]))}
      {form.status !== 'NOT_FILED' && (
        <>
          <Field label="Sent on">{(id) => <DateField id={id} value={form.filedDate} onChange={(v) => patch({ filedDate: v })} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            {text('bpeNumber', 'BPE number')}
            <Field label="BPE date">{(id) => <DateField id={id} value={form.bpeDate} onChange={(v) => patch({ bpeDate: v })} />}</Field>
          </div>
        </>
      )}
      {select('Result of the report', form.result, (v) => patch({ result: v }), [
        ['kurang', 'Kurang bayar (you pay)'],
        ['lebih', 'Lebih bayar (paid too much)'],
        ['nihil', 'Nihil (nothing to pay)'],
      ])}
      {form.result !== 'nihil' && (
        <Field label="Amount">{(id) => <MoneyInput id={id} value={amount} onChange={(v) => (setAmount(v), setDirty(true))} />}</Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        {text('billingCode', 'Kode billing')}
        {text('ntpn', 'NTPN')}
      </div>
      <Field label="Paid on">{(id) => <DateField id={id} value={form.paidDate} onChange={(v) => patch({ paidDate: v })} />}</Field>
      <Field label="Correction number" hint="0 for the first report.">
        {(id) => <Input id={id} inputMode="numeric" value={form.pembetulanNo} onChange={(e) => patch({ pembetulanNo: e.target.value.replace(/\D/g, '') })} />}
      </Field>
      <Field label="Note">{(id) => <Textarea id={id} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />}</Field>
    </FormSheet>
  )
}

function FilingDetail({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const manage = can('TAX_CALENDAR_MANAGE')
  const query = useQuery({
    queryKey: ['filing', id],
    queryFn: () => api<{ filing: Filing; documents: FilingDocument[] }>(`/api/tax-filings/${id}`),
  })
  const [editing, setEditing] = useState(false)
  const editKey = useOpenKey(editing)
  const [docType, setDocType] = useState('BPE')
  const [asking, setAsking] = useState<{ doc?: string } | null>(null)
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const body = new FormData()
        body.set('file', file)
        body.set('docType', docType)
        await api(`/api/tax-filings/${id}/documents`, { method: 'POST', body })
      }
    },
    onSuccess: () => toast.success('File added'),
    onError: (e) => toast.error(e.message),
    onSettled: () => refresh(),
  })
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
  if (!query.data) return <SkeletonRows rows={5} />
  const { filing: f, documents } = query.data
  const items = [
    { label: 'Period', value: periodText(f.period) },
    { label: 'Status', value: <StatusDot tone={STATUS[f.status].tone}>{STATUS[f.status].word}</StatusDot> },
    { label: 'Sent on', value: f.filedDate && formatDate(f.filedDate) },
    { label: 'Result', value: result(f) },
    { label: 'BPE number', value: f.bpeNumber },
    { label: 'Kode billing', value: f.billingCode },
    { label: 'NTPN', value: f.ntpn },
    { label: 'Paid on', value: f.paidDate && formatDate(f.paidDate) },
    { label: 'Payment entry', value: f.paymentTransactionNumber },
    { label: 'Correction', value: f.pembetulanNo || null },
    { label: 'Note', value: f.notes },
  ].filter((i) => i.value)
  return (
    <>
      <p className="text-section">{TAX_TYPES[f.taxType].label}</p>
      <KeyValue className="mt-2" items={items} />
      <h3 className="mt-5 mb-1 text-section">Files</h3>
      {documents.length === 0 && !manage && <p className="text-muted">No files.</p>}
      {manage && (
        <Field label="Kind of the next file">
          {(fid) => (
            <select id={fid} value={docType} onChange={(e) => setDocType(e.target.value)} className={fieldStyles}>
              {Object.entries(DOC_TYPES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Attachments
        files={documents.map((d) => ({ id: d.id, name: `${DOC_TYPES[d.docType]?.split(',')[0] ?? d.docType}: ${d.file.originalFilename}`, contentType: d.file.contentType, size: d.file.fileSize }))}
        href={(file) => `/api/tax-filings/${id}/documents/${file.id}/download`}
        onAdd={manage ? (files) => upload.mutate(files) : undefined}
        onRemove={manage ? (file) => setAsking({ doc: file.id }) : undefined}
        busy={upload.isPending}
      />
      {manage && (
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit filing
          </Button>
          <Button variant="ghost" className="text-bad" onClick={() => setAsking({})}>
            Delete filing
          </Button>
        </div>
      )}
      {editKey > 0 && <FilingForm key={editKey} filing={f} open={editing} onClose={() => setEditing(false)} onSaved={() => {}} />}
      <ConfirmDialog
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive
        title={asking?.doc ? 'Delete this file?' : 'Delete this filing?'}
        description={asking?.doc ? 'The file is removed from this filing.' : 'The record of this tax report and its files are removed. The books do not change.'}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (asking?.doc) await api(`/api/tax-filings/${id}/documents/${asking.doc}`, { method: 'DELETE' })
          else {
            await api(`/api/tax-filings/${id}`, { method: 'DELETE' })
            onDeleted()
          }
          toast.success('Deleted')
          await refresh()
        }}
      />
    </>
  )
}

export function Filings() {
  const { can } = useSession()
  const detail = useDetailParam('filing')
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const addKey = useOpenKey(adding)
  const year = params.get('year') ?? ''
  const query = useQuery({ queryKey: ['filings', year || 'all'], queryFn: () => api<Filing[]>(`/api/tax-filings${year && `?year=${year}`}`) })
  const rows = [...(query.data ?? [])].sort((a, b) => b.period.localeCompare(a.period))
  const columns: Column<Filing>[] = [
    { key: 'tax', header: 'Tax', slot: 'title', cell: (f) => <span className="font-medium">{TAX_TYPES[f.taxType].label}</span> },
    { key: 'period', header: 'Period', slot: 'subtitle', cell: (f) => periodText(f.period) },
    { key: 'status', header: 'Status', slot: 'meta', cell: (f) => <StatusDot tone={STATUS[f.status].tone}>{STATUS[f.status].word}</StatusDot> },
    { key: 'result', header: 'Result', slot: 'value', align: 'right', cell: result },
  ]
  const add = can('TAX_CALENDAR_MANAGE') && (
    <Button variant="soft" onClick={() => setAdding(true)}>
      <Plus size={16} weight="bold" /> New filing
    </Button>
  )
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => setParams(e.target.value ? { year: e.target.value } : {}, { replace: true })}
          className={`${fieldStyles} w-36`}
        >
          <option value="">All years</option>
          {[0, 1, 2, 3, 4, 5].map((back) => {
            const y = new Date().getFullYear() - back
            return (
              <option key={y} value={y}>
                {y}
              </option>
            )
          })}
        </select>
        {rows.length > 0 && add}
      </div>
      <DataList
        label="Tax filings"
        columns={columns}
        rows={rows}
        loading={query.isPending}
        error={query.error?.message}
        onRetry={() => void query.refetch()}
        rowKey={(f) => f.id}
        selectedKey={detail.id}
        onRowClick={(f) => detail.open(f.id)}
        empty={<EmptyState icon={Percent} title="No filings yet" body="Record each tax report you sent, with its receipt." action={add || undefined} />}
      />
      <DetailPanel param="filing" title="Tax filing">
        {(id) => <FilingDetail key={id} id={id} onDeleted={detail.close} />}
      </DetailPanel>
      {addKey > 0 && <FilingForm key={addKey} open={adding} onClose={() => setAdding(false)} onSaved={detail.open} />}
    </>
  )
}
