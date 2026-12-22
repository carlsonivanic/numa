import { createElement } from 'react'
import type { RouteObject } from 'react-router'

const page = (load: () => Promise<{ default: React.ComponentType }>) => () => load().then((m) => ({ Component: m.default }))
const document = (kind: 'quote' | 'invoice') => () =>
  import('./document').then((m) => ({ Component: () => createElement(m.default, { kind }) }))

export const routes: RouteObject[] = [
  {
    path: 'sales',
    handle: { perm: ['INVOICE_VIEW'] },
    children: [
      { index: true, lazy: page(() => import('./page')) },
      { path: 'customers', lazy: page(() => import('./customers')) },
      { path: 'customers/:id', lazy: page(() => import('./customer')) },
      { path: 'owed', lazy: page(() => import('./owed')) },
      { path: 'projects', lazy: page(() => import('./projects/list')) },
      { path: 'projects/:id', lazy: page(() => import('./projects/project')) },
      { path: 'invoice/:id', lazy: document('invoice') },
      { path: 'quote/:id', lazy: document('quote') },
    ],
  },
]
