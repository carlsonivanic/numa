import type { RouteObject } from 'react-router'

const page = (load: () => Promise<{ default: React.ComponentType }>) => () => load().then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'team',
    handle: { perm: ['EMPLOYEE_VIEW', 'PAYROLL_VIEW'] },
    children: [
      { index: true, lazy: page(() => import('./people')) },
      { path: 'payroll', lazy: page(() => import('./payroll')) },
      { path: 'payroll/:id', lazy: page(() => import('./run')) },
    ],
  },
]
