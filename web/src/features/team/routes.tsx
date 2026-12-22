import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'team',
    handle: { perm: ['EMPLOYEE_VIEW', 'PAYROLL_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'payroll', lazy: page },
    ],
  },
]
