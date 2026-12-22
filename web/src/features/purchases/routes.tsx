import type { RouteObject } from 'react-router'

const page = (load: () => Promise<{ default: React.ComponentType }>) => () => load().then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'purchases',
    handle: { perm: ['BILL_VIEW'] },
    children: [
      { index: true, lazy: page(() => import('./page')) },
      { path: 'vendors', lazy: page(() => import('./vendors')) },
      { path: 'vendors/:id', lazy: page(() => import('./vendor')) },
      { path: 'owe', lazy: page(() => import('./owe')) },
      { path: 'bill/:id', lazy: page(() => import('./bill')) },
    ],
  },
]
