import { useQuery } from '@tanstack/react-query'
import { CaretUpDown, Check, Plus } from '@phosphor-icons/react'
import { Command } from 'cmdk'
import { Fragment, useEffect, useState } from 'react'
import { fieldStyles } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Popup } from './popup'

export interface PickerOption {
  id: string
  label: string
  hint?: string
  /** Heading above the option. Options of one group must be next to each other. */
  group?: string
}

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

const itemStyle =
  'flex min-h-11 cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 select-none data-[selected=true]:bg-subtle md:min-h-9'

/** Searchable choice (account, category, customer, vendor, product). `load` gets the typed text. */
export function PickerField({
  value,
  onChange,
  load,
  queryKey,
  title,
  placeholder = 'Choose',
  onCreate,
  createLabel,
  id,
  invalid,
}: {
  value: PickerOption | null
  onChange: (option: PickerOption) => void
  load: (query: string) => Promise<PickerOption[]>
  queryKey: readonly string[]
  /** Sheet title and accessible name, e.g. "Customer". */
  title: string
  placeholder?: string
  onCreate?: (query: string) => void
  createLabel?: string
  id?: string
  invalid?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const search = useDebounced(query.trim(), 200)
  const options = useQuery({
    queryKey: ['picker', ...queryKey, search],
    queryFn: () => load(search),
    enabled: open,
    placeholderData: (previous) => previous,
  })
  const change = (next: boolean) => {
    setOpen(next)
    if (!next) setQuery('')
  }
  return (
    <Popup
      open={open}
      onOpenChange={change}
      title={title}
      tall
      className="w-[var(--radix-popover-trigger-width)] min-w-64 p-1.5"
      trigger={
        <button
          type="button"
          id={id}
          aria-label={`${title}: ${value?.label ?? placeholder}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-invalid={invalid}
          className={cn(fieldStyles, 'flex items-center justify-between gap-2 text-left')}
        >
          <span className={cn('truncate', !value && 'text-muted')}>{value?.label ?? placeholder}</span>
          <CaretUpDown size={16} className="shrink-0 text-muted" />
        </button>
      }
    >
      <Command shouldFilter={false} label={title}>
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Search"
          className="mb-1 h-11 w-full rounded-md bg-subtle px-3 outline-none md:h-9 md:text-body"
        />
        <Command.List className="overflow-y-auto overscroll-contain md:max-h-64">
          {options.isPending && <Command.Loading className="px-2.5 py-3 text-muted">Loading…</Command.Loading>}
          {options.isError && (
            <p role="alert" className="px-2.5 py-3 text-caption text-bad">
              {options.error.message}
            </p>
          )}
          {options.data?.length === 0 && <p className="px-2.5 py-3 text-muted">No match.</p>}
          {options.data?.map((option, i) => (
            <Fragment key={option.id}>
            {option.group && option.group !== options.data[i - 1]?.group && (
              <p className="px-2.5 pt-2 pb-1 text-label font-semibold text-muted">{option.group}</p>
            )}
            <Command.Item
              value={option.id}
              className={itemStyle}
              onSelect={() => {
                onChange(option)
                change(false)
              }}
            >
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.hint && <span className="num shrink-0 text-caption text-muted">{option.hint}</span>}
              <Check size={16} weight="bold" className={cn('shrink-0 text-primary', value?.id !== option.id && 'invisible')} />
            </Command.Item>
            </Fragment>
          ))}
          {onCreate && (
            <Command.Item
              value="__create"
              className={cn(itemStyle, 'font-medium text-primary')}
              onSelect={() => {
                onCreate(query.trim())
                change(false)
              }}
            >
              <Plus size={16} weight="bold" />
              <span className="truncate">
                {createLabel ?? 'Create new'}
                {query.trim() && ` “${query.trim()}”`}
              </span>
            </Command.Item>
          )}
        </Command.List>
      </Command>
    </Popup>
  )
}
