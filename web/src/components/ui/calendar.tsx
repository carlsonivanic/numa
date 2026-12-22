import 'react-day-picker/style.css'
import { DayPicker } from 'react-day-picker'
import { parseDate, toISODate } from '@/lib/format'

export function Calendar({ value, onSelect }: { value?: string; onSelect: (iso: string) => void }) {
  const selected = value ? parseDate(value) : undefined
  return (
    <DayPicker
      mode="single"
      weekStartsOn={1}
      autoFocus
      selected={selected}
      defaultMonth={selected}
      onSelect={(date) => date && onSelect(toISODate(date))}
    />
  )
}
