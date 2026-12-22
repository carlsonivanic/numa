import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'sales',
    handle: { perm: ['INVOICE_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'customers', lazy: page },
      { path: 'owed', lazy: page },
      { path: 'projects', lazy: page },
    ],
  },
]
