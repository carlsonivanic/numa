import type { RouteObject } from 'react-router'

const page = () => import('./page').then((m) => ({ Component: m.default }))

export const routes: RouteObject[] = [{ index: true, lazy: page }]
