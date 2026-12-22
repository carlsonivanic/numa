import { DateField, Field } from '@/components/kit'
import { fieldStyles } from '@/components/ui/input'
import { today } from '@/features/sales/shared/data'
import { cn } from '@/lib/utils'
import { PERIODS, type PeriodKey, periodRange } from './period'

/** Period choice kept in the URL: `period`, plus `from`/`to` for custom dates. */
export function usePeriod(params: URLSearchParams, fallback: Exclude<PeriodKey, 'custom'> = 'this-year') {
  const key = (params.get('period') as PeriodKey | null) ?? fallback
  const range = key === 'custom' ? { from: params.get('from') || today(), to: params.get('to') || today() } : periodRange(key)
  return { key, ...range }
}

export function PeriodPicker({
  value,
  onChange,
}: {
  value: ReturnType<typeof usePeriod>
  onChange: (changes: Record<string, string | null>) => void
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <select
        aria-label="Period"
        value={value.key}
        onChange={(e) => {
          const period = e.target.value
          onChange({ period, from: period === 'custom' ? value.from : null, to: period === 'custom' ? value.to : null })
        }}
        className={cn(fieldStyles, 'w-44 bg-surface max-md:w-full')}
      >
        {PERIODS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {value.key === 'custom' && (
        <div className="grid grid-cols-2 gap-2 max-md:w-full md:w-80">
          <Field label="From">{(id) => <DateField id={id} value={value.from} onChange={(v) => onChange({ from: v })} />}</Field>
          <Field label="To">{(id) => <DateField id={id} value={value.to} onChange={(v) => onChange({ to: v })} />}</Field>
        </div>
      )}
    </div>
  )
}
