import { type ComponentProps, lazy, Suspense } from 'react'
import { SkeletonChart } from './feedback'
import type * as Impl from './charts-impl'

// Imported from '@/components/kit/charts' (not the kit index). Recharts loads after the page is on screen.
const load = () => import('./charts-impl')
const Area = lazy(() => load().then((m) => ({ default: m.BalanceArea })))
const Bars = lazy(() => load().then((m) => ({ default: m.InOutBars })))

export function BalanceArea(props: ComponentProps<typeof Impl.BalanceArea>) {
  return (
    <Suspense fallback={<SkeletonChart height={props.height ?? 220} />}>
      <Area {...props} />
    </Suspense>
  )
}

export function InOutBars(props: ComponentProps<typeof Impl.InOutBars>) {
  return (
    <Suspense fallback={<SkeletonChart height={props.height ?? 200} />}>
      <Bars {...props} />
    </Suspense>
  )
}
