import { type ClassValue, clsx } from 'clsx'
import { useSyncExternalStore } from 'react'
import { extendTailwindMerge } from 'tailwind-merge'

// Custom type sizes must be known, or tailwind-merge treats `text-row` as a colour and drops it.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['label', 'caption', 'body', 'row', 'section', 'stat', 'title', 'large', 'hero', 'hero-lg', 'input'],
    },
  },
})

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

export function useMedia(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

/** Below the md breakpoint: bottom sheets and tab bar instead of popovers and sidebar. */
export const useIsMobile = () => useMedia('(max-width: 767px)')
