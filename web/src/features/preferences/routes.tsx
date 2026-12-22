import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))
const child = (path: string, ...perm: string[]): RouteObject => ({ path, lazy: page, handle: { perm } })

// The kit gallery exists on the dev server only.
const kit: RouteObject[] = import.meta.env.DEV
  ? [{ path: 'preferences/kit', lazy: () => import('./kit').then((m) => ({ Component: m.default })) }]
  : []

export const routes: RouteObject[] = [
  ...kit,
  {
    path: 'preferences',
    children: [
      { index: true, lazy: page },
      child('company', 'SETTINGS_VIEW'),
      child('bank-accounts', 'SETTINGS_VIEW'),
      child('categories', 'ACCOUNT_VIEW'),
      child('months', 'FISCAL_PERIOD_VIEW'),
      child('users', 'USER_VIEW'),
      child('alerts', 'ALERT_VIEW'),
      child('tags', 'TAG_VIEW'),
      child('tools'),
    ],
  },
]
