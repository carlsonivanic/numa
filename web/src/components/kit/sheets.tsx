import { X } from '@phosphor-icons/react'
import { AlertDialog, Dialog } from 'radix-ui'
import { createContext, type FormEvent, type ReactElement, type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Drawer } from 'vaul'
import { Button } from '@/components/ui/button'
import { cn, useIsMobile } from '@/lib/utils'
import { AmountsToggle } from './amounts-toggle'

const InDrawer = createContext(false)

/**
 * Dialogs here open from rows and URLs, not from a Dialog.Trigger, so Radix has nowhere to put focus on
 * close. Remember what had it when `open` turned on; give the result to `onCloseAutoFocus`.
 */
export function useReturnFocus(open: boolean) {
  const from = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (open) from.current = document.activeElement as HTMLElement | null
  }, [open])
  return (e: Event) => {
    if (!from.current?.isConnected || from.current === document.body) return
    e.preventDefault()
    from.current.focus()
  }
}

/** Draggable bottom sheet (phones). Nests correctly inside another sheet. */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  trigger,
  header,
  footer,
  tall,
  children,
  bodyClassName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  trigger?: ReactElement
  /** Replaces the default centered title row. Must contain a Drawer.Title. */
  header?: ReactNode
  footer?: ReactNode
  tall?: boolean
  children: ReactNode
  bodyClassName?: string
}) {
  const Root = useContext(InDrawer) ? Drawer.NestedRoot : Drawer.Root
  const returnFocus = useReturnFocus(open)
  return (
    <Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Drawer.Trigger asChild>{trigger}</Drawer.Trigger>}
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <Drawer.Content
          aria-describedby={undefined}
          onCloseAutoFocus={returnFocus}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-xl bg-surface outline-none',
            tall && 'h-[92dvh]',
          )}
        >
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line" />
          {header ?? (
            <Drawer.Title className="shrink-0 px-4 pt-3 pb-2 text-center text-section">{title}</Drawer.Title>
          )}
          <InDrawer.Provider value={true}>
            <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-4', !footer && 'pb-[max(1rem,env(safe-area-inset-bottom))]', bodyClassName)}>
              {children}
            </div>
            {footer && (
              <div className="shrink-0 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
            )}
          </InDrawer.Provider>
        </Drawer.Content>
      </Drawer.Portal>
    </Root>
  )
}

/** A detail panel or sheet that lives in the URL (`?invoice=42`), so back closes it and the link can be shared. */
export function useDetailParam(name: string) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const id = params.get(name)
  const set = (next: string | null, options: Parameters<typeof setParams>[1]) => {
    const copy = new URLSearchParams(params)
    if (next === null) copy.delete(name)
    else copy.set(name, next)
    setParams(copy, { preventScrollReset: true, ...options })
  }
  const pushed = (location.state as { panel?: string } | null)?.panel === name
  return {
    id,
    open: (next: string) => set(next, id ? { replace: true, state: location.state } : { state: { panel: name } }),
    close: () => (pushed ? void navigate(-1) : set(null, { replace: true })),
  }
}

/** Detail of one list item: right panel on desktop (the list stays usable), bottom sheet on phones. */
export function DetailPanel({
  param,
  title,
  footer,
  children,
}: {
  param: string
  title: string
  footer?: (id: string) => ReactNode
  children: (id: string) => ReactNode
}) {
  const { id, close } = useDetailParam(param)
  const mobile = useIsMobile()
  // Keep the last item on screen while the panel closes.
  const [shown, setShown] = useState(id)
  if (id && id !== shown) setShown(id)
  const open = id !== null
  const returnFocus = useReturnFocus(open)

  useEffect(() => {
    if (!open || mobile) return
    document.documentElement.dataset.panel = ''
    return () => void delete document.documentElement.dataset.panel
  }, [open, mobile])

  if (mobile) {
    return (
      <BottomSheet open={open} onOpenChange={(o) => !o && close()} title={title} footer={shown && footer?.(shown)}>
        {shown && children(shown)}
      </BottomSheet>
    )
  }
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && close()} modal={false}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onInteractOutside={(e) => e.preventDefault()}
          onCloseAutoFocus={returnFocus}
          className="slide-panel fixed top-2 right-2 bottom-2 z-30 flex w-[420px] flex-col rounded-xl bg-surface shadow-float outline-none"
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 pr-3 pl-5">
            <Dialog.Title className="truncate text-section">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close">
                <X size={18} />
              </Button>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{shown && children(shown)}</div>
          {footer && shown && <div className="shrink-0 border-t border-line px-5 py-3">{footer(shown)}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/**
 * A form in a dialog (desktop) or a full-height sheet (phones). The action stays above the keyboard.
 * Set `dirty` to ask before unsaved input is thrown away.
 */
export function FormSheet({
  open,
  onOpenChange,
  title,
  submitLabel = 'Save',
  onSubmit,
  busy,
  error,
  dirty,
  wide,
  amounts,
  secondary,
  summary,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  submitLabel?: string
  onSubmit: () => void
  busy?: boolean
  error?: string | null
  dirty?: boolean
  /** A wider dialog, for documents with lines. */
  wide?: boolean
  /** The form shows amounts outside its fields: puts the eye in the header, as the page is out of reach. */
  amounts?: boolean
  /** A second save button, left of the main one. */
  secondary?: { label: string; onClick: () => void }
  /** Stays visible above the buttons, e.g. the total. */
  summary?: ReactNode
  children: ReactNode
}) {
  const mobile = useIsMobile()
  const [asking, setAsking] = useState(false)
  const returnFocus = useReturnFocus(open)
  const change = (next: boolean) => {
    if (!next && dirty) setAsking(true)
    else onOpenChange(next)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!busy) onSubmit()
  }
  const formId = `form-${title.replace(/\W+/g, '-').toLowerCase()}`
  const form = (
    <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4 py-1">
      {error && (
        <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-caption text-bad">
          {error}
        </p>
      )}
      {children}
    </form>
  )
  const action = (
    <Button type="submit" form={formId} size="lg" disabled={busy} className="max-md:w-full md:h-10">
      {busy ? 'Saving…' : submitLabel}
    </Button>
  )
  const other = secondary && (
    <Button variant="secondary" size="lg" disabled={busy} onClick={secondary.onClick} className="max-md:w-full md:h-10">
      {secondary.label}
    </Button>
  )
  return (
    <>
      {mobile ? (
        <BottomSheet
          open={open}
          onOpenChange={change}
          title={title}
          tall
          header={
            <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center px-2 pt-1 pb-2">
              <Button variant="link" onClick={() => change(false)} className="justify-self-start px-2 font-medium">
                Cancel
              </Button>
              <Drawer.Title className="text-section">{title}</Drawer.Title>
              {amounts && <AmountsToggle size="icon" iconSize={22} className="justify-self-end text-primary" />}
            </div>
          }
          footer={
            <div className="flex flex-col gap-2">
              {summary}
              {action}
              {other}
            </div>
          }
          bodyClassName="pb-4"
        >
          {form}
        </BottomSheet>
      ) : (
        <Dialog.Root open={open} onOpenChange={change}>
          <Dialog.Portal>
            <Dialog.Overlay className="fade fixed inset-0 z-40 bg-scrim" />
            <Dialog.Content
              aria-describedby={undefined}
              onCloseAutoFocus={returnFocus}
              className={cn(
                'pop fixed inset-0 z-50 m-auto flex h-fit max-h-[88dvh] w-[calc(100%-2rem)] flex-col rounded-xl bg-surface shadow-float outline-none',
                wide ? 'max-w-[720px]' : 'max-w-[460px]',
              )}
            >
              <div className="flex h-14 shrink-0 items-center justify-between pr-3 pl-5">
                <Dialog.Title className="text-section">{title}</Dialog.Title>
                {amounts && <AmountsToggle className="mr-1 ml-auto" />}
                <Dialog.Close asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Close">
                    <X size={18} />
                  </Button>
                </Dialog.Close>
              </div>
              <div className="min-h-0 overflow-y-auto px-5 pb-4">{form}</div>
              <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
                {summary && <div className="mr-auto min-w-0">{summary}</div>}
                <Button variant="ghost" onClick={() => change(false)}>
                  Cancel
                </Button>
                {other}
                {action}
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Discard your changes?"
        description="The information you typed is not saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => onOpenChange(false)}
      />
    </>
  )
}

/** Ask before a destructive action. `description` says what happens. A thrown error stays in the dialog. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: ReactNode
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => unknown
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const returnFocus = useReturnFocus(open)
  const confirm = async () => {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The request did not work. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(o) => {
        setError('')
        onOpenChange(o)
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fade fixed inset-0 z-[60] bg-scrim" />
        <AlertDialog.Content onCloseAutoFocus={returnFocus} className="pop pointer-events-auto fixed inset-0 z-[70] m-auto h-fit w-[calc(100%-3rem)] max-w-[360px] rounded-xl bg-surface p-5 shadow-float outline-none">
          <AlertDialog.Title className="text-section">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-1.5 text-body text-muted">{description}</AlertDialog.Description>
          {error && (
            <p role="alert" className="mt-3 text-caption text-bad">
              {error}
            </p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </AlertDialog.Cancel>
            <Button variant={destructive ? 'destructive' : 'primary'} disabled={busy} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
