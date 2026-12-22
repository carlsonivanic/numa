import { CalendarBlank, FunnelSimple, MagnifyingGlass, X } from '@phosphor-icons/react'
import { type ReactNode, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { fieldStyles } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatDate, type Range, type RangePreset, rangeFor } from '@/lib/format'
import { cn, useIsMobile } from '@/lib/utils'
import { Popup } from './popup'
import { Segmented } from './tabs'

/** Label, control and field error. Pass the id to the control. */
export function Field({
  label,
  error,
  hint,
  className,
  children,
}: {
  label: ReactNode
  error?: string
  hint?: string
  className?: string
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <label htmlFor={id} className="text-caption font-medium text-muted">
        {label}
      </label>
      {children(id)}
      {error ? (
        <p role="alert" className="text-caption text-bad">
          {error}
        </p>
      ) : (
        hint && <p className="text-caption text-muted">{hint}</p>
      )}
    </div>
  )
}

/** A date (ISO string). Calendar popover on desktop, the system date wheel on phones. */
export function DateField({
  value,
  onChange,
  id,
  invalid,
  min,
  max,
}: {
  value: string
  onChange: (iso: string) => void
  id?: string
  invalid?: boolean
  min?: string
  max?: string
}) {
  const mobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const face = (
    <>
      <span className={cn('num', !value && 'text-muted')}>{value ? formatDate(value) : 'Choose date'}</span>
      <CalendarBlank size={18} className="text-muted" />
    </>
  )
  const style = cn(fieldStyles, 'flex items-center justify-between gap-2 text-left')
  if (mobile) {
    return (
      <div className="relative">
        <div aria-hidden="true" aria-invalid={invalid} className={style}>
          {face}
        </div>
        <input
          id={id}
          type="date"
          value={value}
          min={min}
          max={max}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 w-full appearance-none opacity-0"
        />
      </div>
    )
  }
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button type="button" id={id} aria-invalid={invalid} className={style}>
          {face}
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <Calendar
          value={value || undefined}
          onSelect={(iso) => {
            onChange(iso)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

const PRESETS: { value: Exclude<RangePreset, 'CUSTOM'>; label: string }[] = [
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'All' },
]

/** 1M 3M 6M 1Y All, plus a custom start and end. */
export function DateRange({ value, onChange, className }: { value: Range; onChange: (range: Range) => void; className?: string }) {
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const custom = value.preset === 'CUSTOM'
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <Segmented
        label="Period"
        options={PRESETS}
        value={custom ? null : (value.preset as Exclude<RangePreset, 'CUSTOM'>)}
        onChange={(preset) => onChange(rangeFor(preset))}
        className="min-w-0 flex-1"
      />
      <Popup
        open={open}
        onOpenChange={(next) => {
          if (next) {
            setFrom(value.from ?? '')
            setTo(value.to ?? rangeFor('1M').to!)
          }
          setOpen(next)
        }}
        title="Custom period"
        align="end"
        trigger={
          <Button
            variant={custom ? 'soft' : 'ghost'}
            size="icon"
            aria-label={custom && value.from && value.to ? `Period ${formatDate(value.from)} to ${formatDate(value.to)}` : 'Custom period'}
          >
            <CalendarBlank size={20} />
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="From">{(id) => <DateField id={id} value={from} onChange={setFrom} />}</Field>
          <Field label="To">{(id) => <DateField id={id} value={to} onChange={setTo} />}</Field>
          <Button
            disabled={!from || !to || from > to}
            onClick={() => {
              onChange({ preset: 'CUSTOM', from, to })
              setOpen(false)
            }}
          >
            Show period
          </Button>
        </div>
      </Popup>
    </div>
  )
}

/** Search box of a list. Filters live inside it, behind the filter button. */
export function SearchField({
  value,
  onChange,
  placeholder = 'Search',
  filters,
  filterCount = 0,
  onClearFilters,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  filters?: ReactNode
  filterCount?: number
  onClearFilters?: () => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <div
      className={cn(
        'flex h-11 items-center gap-2 rounded-md bg-subtle pr-1 pl-3 focus-within:bg-surface focus-within:shadow-[inset_0_0_0_2px_var(--color-primary)] md:h-10',
        className,
      )}
    >
      <MagnifyingGlass size={18} className="shrink-0 text-muted" />
      <input
        type="search"
        enterKeyHint="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full min-w-0 flex-1 appearance-none bg-transparent outline-none md:text-body [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <Button variant="ghost" size="icon-sm" aria-label="Clear search" onClick={() => onChange('')}>
          <X size={16} />
        </Button>
      )}
      {filters && (
        <Popup
          open={open}
          onOpenChange={setOpen}
          title="Filters"
          align="end"
          trigger={
            <Button
              variant={filterCount ? 'soft' : 'ghost'}
              size="icon-sm"
              aria-label={filterCount ? `Filters, ${filterCount} on` : 'Filters'}
              className={cn(filterCount && 'w-auto px-2')}
            >
              <FunnelSimple size={18} />
              {filterCount > 0 && <span className="num text-label">{filterCount}</span>}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            {filters}
            <div className="flex gap-2">
              {onClearFilters && (
                <Button variant="secondary" className="flex-1" disabled={!filterCount} onClick={onClearFilters}>
                  Clear
                </Button>
              )}
              <Button className="flex-1" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </Popup>
      )}
    </div>
  )
}
