import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'me',
    handle: { perm: ['OWN_PAYSLIP_VIEW'] },
    children: [
      { index: true, lazy: page },
    ],
  },
]
