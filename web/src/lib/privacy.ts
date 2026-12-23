import { useSyncExternalStore } from 'react'

// Amounts start hidden each time the app opens. The server pages read the same key (static/js/tools/privacy.js).
const KEY = 'numa-amounts'
const AWAY_MS = 60_000
const listeners = new Set<() => void>()
const read = () => {
  try {
    return sessionStorage.getItem(KEY) !== 'shown'
  } catch {
    return true
  }
}
let hidden = read()

export const amountsHidden = () => hidden

export function setAmountsHidden(next: boolean) {
  hidden = next
  try {
    sessionStorage.setItem(KEY, next ? 'hidden' : 'shown')
  } catch {
    // Storage off: the choice lasts until the page reloads.
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const useAmountsHidden = () => useSyncExternalStore(subscribe, amountsHidden)

// A phone resumes the app instead of opening it again: hide after a minute away.
if (typeof document !== 'undefined') {
  let left = 0
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now()
    else if (left && Date.now() - left > AWAY_MS) setAmountsHidden(true)
  })
  // Back from a server page can restore this page with an old choice.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && read() !== hidden) setAmountsHidden(read())
  })
}
