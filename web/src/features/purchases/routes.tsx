import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'purchases',
    handle: { perm: ['BILL_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'vendors', lazy: page },
      { path: 'owe', lazy: page },
    ],
  },
]
