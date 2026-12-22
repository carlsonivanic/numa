import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { Toaster } from 'sonner'
import { UpdatePrompt } from '@/components/shell/status'
import { ApiError } from '@/lib/api'
import { useIsMobile } from '@/lib/utils'
import { router } from './router'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    // Offline, fail with a message at once. The default waits in silence, and would send a saved form later.
    mutations: { networkMode: 'always' },
    queries: {
      networkMode: 'always',
      refetchOnReconnect: true,
      staleTime: 30_000,
      // Retry only when a retry can help: network and server errors.
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

function Toasts() {
  const mobile = useIsMobile()
  return (
    <Toaster
      position={mobile ? 'top-center' : 'bottom-right'}
      // Phone: one at a time, in the strip above a sheet, so no title or button is covered.
      visibleToasts={mobile ? 1 : 3}
      mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 6px)' }}
      toastOptions={{ style: { fontFamily: 'var(--font-sans)', borderRadius: 'var(--radius-lg)', color: 'var(--color-ink)' } }}
    />
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toasts />
      <UpdatePrompt />
    </QueryClientProvider>
  </StrictMode>,
)
