import { type ComponentType, createElement } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { NotFound, RouteError } from '@/components/shell/pages'
import { Splash } from '@/components/shell/splash'
import { routes as home } from '@/features/home/routes'
import { routes as insights } from '@/features/insights/routes'
import { routes as me } from '@/features/me/routes'
import { routes as money } from '@/features/money/routes'
import { routes as preferences } from '@/features/preferences/routes'
import { routes as purchases } from '@/features/purchases/routes'
import { routes as sales } from '@/features/sales/routes'
import { routes as search } from '@/features/search/routes'
import { routes as stock } from '@/features/stock/routes'
import { routes as taxes } from '@/features/taxes/routes'
import { routes as team } from '@/features/team/routes'
import { useAmountsHidden } from '@/lib/privacy'

/** formatRp reads the hidden state while it renders, so each page renders again when the eye changes. Forms keep their input. */
const withAmounts = (route: RouteObject): RouteObject => {
  const load = route.lazy as (() => Promise<{ Component: ComponentType }>) | undefined
  if (route.children) return { ...route, children: route.children.map(withAmounts) } as RouteObject
  if (!load) return route
  return {
    ...route,
    lazy: async () => {
      const { Component } = await load()
      return {
        Component: function Page() {
          useAmountsHidden()
          return createElement(Component)
        },
      }
    },
  } as RouteObject
}

export const router = createBrowserRouter([
  {
    path: '/signin',
    lazy: () => import('@/features/signin').then((m) => ({ Component: m.default })),
    HydrateFallback: Splash,
    ErrorBoundary: RouteError,
  },
  {
    path: '/',
    // Lazy, so sign-in does not load the navigation, sheets and menus.
    lazy: () => import('@/components/shell/app-shell').then((m) => ({ Component: m.AppShell })),
    HydrateFallback: Splash,
    ErrorBoundary: RouteError,
    children: [
      {
        // Errors inside a page keep the navigation on screen.
        ErrorBoundary: RouteError,
        children: [
          ...[...home, ...money, ...sales, ...purchases, ...stock, ...team, ...taxes, ...insights, ...preferences, ...me, ...search].map(withAmounts),
          { path: 'more', lazy: () => import('@/components/shell/more').then((m) => ({ Component: m.default })) },
          { path: '*', Component: NotFound },
        ],
      },
    ],
  },
])
