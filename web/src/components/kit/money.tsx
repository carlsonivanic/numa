import { type ChangeEvent, type ComponentProps, useLayoutEffect, useRef } from 'react'
import { fieldStyles } from '@/components/ui/input'
import { formatMoneyInput, formatRp, plainNumber } from '@/lib/format'
import { useAmountsHidden } from '@/lib/privacy'
import { cn } from '@/lib/utils'

const SIZES = { inherit: '', caption: 'text-caption', row: 'text-row', stat: 'text-stat', hero: 'text-hero md:text-hero-lg' }

/** Rupiah. `signed` shows + and colours money that comes in. Large sizes mute the "Rp". */
export function Money({
  value,
  size = 'inherit',
  signed,
  muted,
  className,
}: {
  value: number
  size?: keyof typeof SIZES
  signed?: boolean
  muted?: boolean
  className?: string
}) {
  const hidden = useAmountsHidden()
  const large = size === 'hero' || size === 'stat'
  const text = formatRp(value, signed)
  const [sign, digits] = text.split('Rp')
  return (
    <span className={cn('num whitespace-nowrap', SIZES[size], signed && value > 0 && !hidden && 'text-good', muted && 'text-muted', className)}>
      {large ? (
        <>
          {sign}
          <span className="mr-[0.15em] text-[0.6em] font-medium tracking-normal text-muted">Rp</span>
          {digits.trim()}
        </>
      ) : (
        text
      )}
    </span>
  )
}

/** Amount field that groups digits while you type (1.250.000). Whole rupiah. `big` is the first field of a money form. */
export function MoneyInput({
  value,
  onChange,
  big,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'size'> & {
  value: number | null
  onChange: (value: number | null) => void
  big?: boolean
}) {
  // shortcut: whole rupiah only, add decimals when a price needs sen.
  const ref = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  const text = value === null ? '' : plainNumber(value)
  useLayoutEffect(() => {
    if (caret.current !== null && ref.current === document.activeElement) ref.current?.setSelectionRange(caret.current, caret.current)
    caret.current = null
  })
  const change = (e: ChangeEvent<HTMLInputElement>) => {
    const next = formatMoneyInput(e.target.value, e.target.selectionStart ?? undefined)
    caret.current = next.caret
    // Write now too: when the value does not change (a letter was typed) React keeps the old DOM text.
    e.target.value = next.text
    e.target.setSelectionRange(next.caret, next.caret)
    onChange(next.value)
  }
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted', big ? 'left-4 text-section' : 'left-3')}
      >
        Rp
      </span>
      <input
        ref={ref}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        value={text}
        onChange={change}
        className={cn(fieldStyles, 'num pl-10', big && 'h-16 pl-12 text-hero tracking-tight md:h-16 md:text-hero', className)}
        {...props}
      />
    </div>
  )
}
