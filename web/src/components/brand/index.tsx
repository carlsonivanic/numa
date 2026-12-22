import { cn } from '@/lib/utils'
import { MARK_ARCH, MARK_LEFT, MARK_RIGHT } from './mark'

/** The "n": two equal stems joined by one arch, money in = money out. */
export function Mark({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-6', className)} aria-hidden="true">
      <path d={MARK_LEFT} className={inverted ? 'fill-white' : 'fill-primary'} />
      <path d={MARK_ARCH} className={inverted ? 'fill-white' : 'fill-primary'} />
      <path d={MARK_RIGHT} className="fill-secondary" />
    </svg>
  )
}

/** "numa" drawn with the same stroke as the mark. Set the height with a class. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="-7 -7 296 74"
      className={cn('h-5 w-auto', className)}
      fill="none"
      strokeWidth="13"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label="Numa"
    >
      <g className="stroke-primary">
        <path d="M0 0V60M0 22A22 22 0 0 1 44 22" />
        <path d="M66 0V38A22 22 0 0 0 110 38M110 0V60" />
        <path d="M132 0V60M132 17A17 17 0 0 1 166 17V60M166 17A17 17 0 0 1 200 17V60" />
        <circle cx="252" cy="30" r="30" />
        <path d="M282 0V60" />
      </g>
      <path d="M37.500 22H50.500V60A6.500 6.500 0 0 1 37.500 60Z" className="fill-secondary" stroke="none" />
    </svg>
  )
}
