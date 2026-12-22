import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'money',
    handle: { perm: ['TRANSACTION_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'accounts', lazy: page },
      { path: 'matching', lazy: page },
      { path: 'scheduled', lazy: page },
    ],
  },
]
