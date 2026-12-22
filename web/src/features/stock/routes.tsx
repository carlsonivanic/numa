import type { RouteObject } from 'react-router'

const page = (load: () => Promise<{ default: React.ComponentType }>) => () => load().then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [
  {
    path: 'stock',
    handle: { perm: ['PRODUCT_VIEW', 'ASSET_VIEW'] },
    children: [
      { index: true, lazy: page(() => import('./products')) },
      { path: 'movements', lazy: page(() => import('./movements')) },
      { path: 'equipment', lazy: page(() => import('./equipment')) },
    ],
  },
]
