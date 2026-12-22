import { CalendarBlank, CaretDown, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { DateField, Field } from '@/components/kit'
import { Popup } from '@/components/kit/popup'
import { Button } from '@/components/ui/button'
import { today } from '@/features/sales/shared/data'
import { formatMonth } from '@/lib/format'
import { cn } from '@/lib/utils'
import { periodKey, periodLabel, periodRange, QUARTERS, rangeText } from './period'

/** Period choice kept in the URL: `period`, plus `from`/`to` for custom dates. */
export function usePeriod(params: URLSearchParams) {
  if (params.get('period') === 'custom') return { key: 'custom', from: params.get('from') || today(), to: params.get('to') || today() }
  const key = periodKey(params.get('period'))
  return { key, ...periodRange(key) }
}

/** One year at a time: the full year, a quarter or a month. */
export function PeriodPicker({
  value,
  onChange,
}: {
  value: ReturnType<typeof usePeriod>
  onChange: (changes: Record<string, string | null>) => void
}) {
  const [open, setOpen] = useState(false)
  const shown = Number(value.to.slice(0, 4))
  const [year, setYear] = useState(shown)
  const custom = value.key === 'custom'
  const change = (next: boolean) => {
    if (next) setYear(shown)
    setOpen(next)
  }
  const choice = (key: string, label: string, className?: string) => (
    <button
      key={key}
      type="button"
      aria-label={periodLabel(key)}
      aria-pressed={value.key === key}
      // A period that has not started has no numbers.
      disabled={periodRange(key).from > today()}
      onClick={() => {
        onChange({ period: key, from: null, to: null })
        setOpen(false)
      }}
      className={cn(
        'press h-11 rounded-md font-medium disabled:opacity-45 md:h-9',
        value.key === key ? 'bg-primary text-white' : 'bg-subtle text-ink [@media(hover:hover)]:enabled:hover:bg-primary-soft',
        className,
      )}
    >
      {label}
    </button>
  )
  return (
    <Popup
      open={open}
      onOpenChange={change}
      title="Period"
      className="w-80"
      trigger={
        <Button variant="secondary" aria-label={`Period: ${custom ? rangeText(value.from, value.to) : periodLabel(value.key)}`} className="max-md:w-full">
          <CalendarBlank size={18} className="text-muted" />
          <span className="num">{custom ? rangeText(value.from, value.to) : periodLabel(value.key)}</span>
          <CaretDown size={14} className="text-muted max-md:ml-auto" />
        </Button>
      }
    >
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" aria-label="Year before" onClick={() => setYear(year - 1)}>
          <CaretLeft size={18} />
        </Button>
        <p aria-live="polite" className="num text-section">
          {year}
        </p>
        <Button variant="ghost" size="icon" aria-label="Year after" disabled={`${year + 1}-01-01` > today()} onClick={() => setYear(year + 1)}>
          <CaretRight size={18} />
        </Button>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {choice(String(year), 'Full year', 'col-span-4')}
        {QUARTERS.map((q) => choice(`${year}-${q}`, q))}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1.5">
        {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map((m) => choice(m, formatMonth(m)))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
        <Field label="From">{(id) => <DateField id={id} value={value.from} max={value.to} onChange={(from) => onChange({ period: 'custom', from, to: value.to })} />}</Field>
        <Field label="To">{(id) => <DateField id={id} value={value.to} min={value.from} onChange={(to) => onChange({ period: 'custom', from: value.from, to })} />}</Field>
      </div>
    </Popup>
  )
}
