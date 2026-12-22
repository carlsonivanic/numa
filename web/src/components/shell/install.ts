// The browser offers installation once, early. Keep the event until the user asks for it.
type InstallEvent = Event & { prompt: () => Promise<void> }
let pending: InstallEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  pending = e as InstallEvent
  emit()
})

export const onInstallChange = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const canPrompt = () => pending !== null
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export async function promptInstall() {
  await pending?.prompt()
  pending = null
  emit()
}
