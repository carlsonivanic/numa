import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'insights',
    handle: { perm: ['REPORT_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'explore', lazy: page },
      { path: 'reports', lazy: page },
    ],
  },
]
