import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet, MoneyInput } from '@/components/kit'
import { fieldStyles, Input } from '@/components/ui/input'
import { today, useAccounts, usable, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatRp } from '@/lib/format'
import { type Asset, bookError } from './asset-data'

const TYPES = { SOLD: 'Sold', GIFTED: 'Given away', WRITTEN_OFF: 'Broken or thrown away', TRANSFERRED: 'Moved to another owner' }
type Type = keyof typeof TYPES

/** Sell or remove equipment, with the effect shown first. */
export function DisposeForm({ open, onClose, asset }: { open: boolean; onClose: () => void; asset: Asset }) {
  const refresh = useRefresh()
  const accounts = useAccounts()
  const [type, setType] = useState<Type>('SOLD')
  const [date, setDate] = useState(today)
  const [proceeds, setProceeds] = useState<number | null>(null)
  const [account, setAccount] = useState('')
  const [counterparty, setCounterparty] = useState('')
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const sold = type === 'SOLD'
  const cash = usable(accounts.data ?? []).filter((a) => a.isCashBank)
  const into = account || cash[0]?.id || ''

  const preview = useQuery({
    queryKey: ['disposal-preview', asset.id, type, sold ? proceeds : null],
    enabled: !sold || !!proceeds,
    queryFn: () =>
      api<{ bookValue: number; gainLoss: number; estimatedPpn: number | null }>(
        `/api/fixed-assets/${asset.id}/disposal/preview?type=${type}${sold ? `&proceeds=${proceeds}` : ''}`,
      ),
  })
  const save = useMutation({
    mutationFn: () =>
      api(`/api/fixed-assets/${asset.id}/disposal`, {
        method: 'POST',
        body: {
          type,
          date,
          proceeds: sold ? proceeds : null,
          proceedsAccountId: sold ? into : null,
          counterparty: counterparty.trim() || null,
          reason: reason.trim(),
        },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Draft made. Save it to the books to finish.')
      onClose()
    },
  })

  const problems: Record<string, string> = {}
  if (sold && !proceeds) problems.proceeds = 'Enter the price.'
  if (type !== 'WRITTEN_OFF' && !counterparty.trim()) problems.counterparty = 'Enter the name.'
  if (!reason.trim()) problems.reason = 'Enter a reason.'
  if (!date) problems.date = 'Choose a date.'
  const errors: Record<string, string> = { ...(save.error instanceof ApiError ? save.error.fieldErrors : {}), ...(tried ? problems : {}) }
  const effect = preview.data

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Sell or remove"
      amounts
      submitLabel="Make draft"
      onSubmit={() => {
        setTried(true)
        if (Object.keys(problems).length === 0) save.mutate()
      }}
      busy={save.isPending}
      error={bookError(save.error?.message)}
      dirty={!save.isSuccess && (proceeds !== null || reason !== '' || counterparty !== '')}
    >
      <Field label="What happened">
        {(id) => (
          <select id={id} value={type} onChange={(e) => setType(e.target.value as Type)} className={fieldStyles}>
            {Object.entries(TYPES).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        )}
      </Field>
      {sold && (
        <>
          <Field label="Price you got" error={errors.proceeds}>
            {(id) => <MoneyInput id={id} value={proceeds} onChange={setProceeds} aria-invalid={!!errors.proceeds} />}
          </Field>
          <Field label="Money went to">
            {(id) => (
              <select id={id} value={into} onChange={(e) => setAccount(e.target.value)} className={fieldStyles}>
                {cash.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </>
      )}
      {type !== 'WRITTEN_OFF' && (
        <Field label={sold ? 'Buyer' : 'Who gets it'} error={errors.counterparty}>
          {(id) => <Input id={id} value={counterparty} onChange={(e) => setCounterparty(e.target.value)} maxLength={255} />}
        </Field>
      )}
      <Field label="Date" error={errors.date}>
        {(id) => <DateField id={id} value={date} onChange={setDate} max={today()} />}
      </Field>
      <Field label="Reason" error={errors.reason}>
        {(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />}
      </Field>
      {preview.isError && (
        <p role="alert" className="rounded-md bg-bad-soft px-3 py-2.5 text-caption text-bad">
          {preview.error.message}
        </p>
      )}
      {effect && (
        <p aria-live="polite" className="rounded-md bg-primary-soft px-3 py-2.5">
          Value in the books now {formatRp(effect.bookValue)}.{' '}
          {effect.gainLoss === 0 ? 'No gain and no loss.' : `${effect.gainLoss > 0 ? 'Gain' : 'Loss'} ${formatRp(Math.abs(effect.gainLoss))}.`}
          {!!effect.estimatedPpn && ` PPN about ${formatRp(effect.estimatedPpn)}.`}
        </p>
      )}
    </FormSheet>
  )
}
