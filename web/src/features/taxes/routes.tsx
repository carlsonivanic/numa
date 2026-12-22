import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'taxes',
    handle: { perm: ['TAX_REPORT_VIEW', 'TAX_CALENDAR_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'filings', lazy: page },
      { path: 'ppn', lazy: page },
      { path: 'pph', lazy: page },
    ],
  },
]
