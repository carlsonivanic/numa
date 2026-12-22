import { useQueryClient } from '@tanstack/react-query'
import { DownloadSimple, Key, ShieldCheck, SignOut } from '@phosphor-icons/react'
import { useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/kit/sheets'
import { postForm } from '@/lib/api'
import { canPrompt, isInstalled, onInstallChange, promptInstall } from './install'

/** Name menu entries, shared by the desktop user menu and the phone More page. */
export function useAccountActions() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const promptable = useSyncExternalStore(onInstallChange, canPrompt)
  const [help, setHelp] = useState(false)
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)

  const signOut = async () => {
    try {
      await postForm('/logout', {})
      queryClient.clear()
      await navigate('/signin', { replace: true })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Sign out did not work. Try again.')
    }
  }

  const items = [
    { label: 'Password', icon: Key, href: '/account/password' },
    { label: 'Two-step login', icon: ShieldCheck, href: '/settings/mfa' },
    ...(isInstalled() ? [] : [{ label: 'Install app', icon: DownloadSimple, run: () => (promptable ? promptInstall() : setHelp(true)) }]),
    { label: 'Sign out', icon: SignOut, run: signOut },
  ] as { label: string; icon: typeof Key; href?: string; run?: () => unknown }[]

  const dialog = (
    <ConfirmDialog
      open={help}
      onOpenChange={setHelp}
      title="Install Numa"
      description={
        ios ? 'In Safari, tap the Share button. Then tap Add to Home Screen.' : 'Open the browser menu. Then choose Install app.'
      }
      confirmLabel="Done"
      cancelLabel="Close"
      onConfirm={() => {}}
    />
  )
  return { items, dialog }
}
