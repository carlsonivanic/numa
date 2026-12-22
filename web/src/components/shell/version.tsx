import { useSession } from '@/lib/session'
import { cn } from '@/lib/utils'

/** The running app build, set in vite.config.ts from git. The server pages show the same line for the server build. */
export function VersionLine({ className }: { className?: string }) {
  const { can } = useSession()
  const text = `Version ${__APP_VERSION__}`
  const classes = cn('num block truncate text-label text-muted', className)
  return can('SETTINGS_VIEW') ? (
    <a href="/settings/about" className={cn(classes, 'hover:text-ink')}>
      {text}
    </a>
  ) : (
    <p className={classes}>{text}</p>
  )
}
