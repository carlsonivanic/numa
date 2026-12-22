import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'stock',
    handle: { perm: ['PRODUCT_VIEW', 'ASSET_VIEW'] },
    children: [
      { index: true, lazy: page },
      { path: 'movements', lazy: page },
      { path: 'equipment', lazy: page },
    ],
  },
]
