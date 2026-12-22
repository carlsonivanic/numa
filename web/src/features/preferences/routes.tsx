import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

// The kit gallery exists on the dev server only.
const kit: RouteObject[] = import.meta.env.DEV
  ? [{ path: 'preferences/kit', lazy: () => import('./kit').then((m) => ({ Component: m.default })) }]
  : []

export const routes: RouteObject[] = [
  ...kit,
  {
    path: 'preferences',
    handle: { perm: ['SETTINGS_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'bank-accounts', lazy: page },
      { path: 'categories', lazy: page },
      { path: 'months', lazy: page },
      { path: 'users', lazy: page },
      { path: 'tools', lazy: page },
    ],
  },
]
