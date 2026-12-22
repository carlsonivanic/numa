import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Wordmark } from '@/components/brand'
import { ErrorState } from '@/components/kit/feedback'
import { Splash } from '@/components/shell/splash'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { postForm } from '@/lib/api'
import { sessionQuery, useSession } from '@/lib/session'

/** Only a path of this app: never send the user to another site after sign-in. */
const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/')

export default function SignIn() {
  const { session, isPending, error: loadError, refetch } = useSession()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const next = safeNext(useSearchParams()[0].get('next'))
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [trust, setTrust] = useState(false)
  const [code, setCode] = useState('')
  const [recovery, setRecovery] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const status = session?.status

  useEffect(() => {
    document.title = 'Sign in · Numa'
  }, [])
  useEffect(() => {
    if (status === 'OK') void navigate(next, { replace: true })
    if (status === 'MFA_ENROLL') location.assign('/settings/mfa?required=true')
    if (status === 'PASSWORD_CHANGE') location.assign('/account/password')
  }, [status, next, navigate])

  if (isPending || status === 'OK') return <Splash />

  /** Posts the form, then reads the session: the server answers with a redirect either way. */
  const post = async (path: string, fields: Record<string, string>, stillAt: string, message: string) => {
    setBusy(true)
    setError('')
    try {
      await postForm(path, fields)
      const fresh = await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 })
      if (fresh.status === stillAt) setError(message)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in did not work. Try again.')
      // A new CSRF token for the next try.
      void refetch()
    } finally {
      setBusy(false)
    }
  }

  const signIn = (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) return setError('Enter your username and password.')
    void post('/login', { username: username.trim(), password, ...(trust && { rememberDevice: 'on' }) }, 'ANONYMOUS', 'Wrong username or password.')
  }
  const verify = (value = code) => {
    if (busy) return
    if (recovery ? !value.trim() : value.length !== 6) return setError(recovery ? 'Enter a recovery code.' : 'Enter the 6 digits of the code.')
    void post(
      '/mfa-verify',
      recovery ? { recoveryCode: value.trim() } : { code: value },
      'MFA_VERIFY',
      recovery ? 'This recovery code is wrong or already used.' : 'That code did not work. Check the time on your phone and try the next code.',
    )
  }

  const step = status === 'MFA_VERIFY' ? 'code' : 'password'
  const alert = error && (
    <p id="signin-error" role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-caption text-bad">
      {error}
    </p>
  )
  const label = 'mb-1 block text-caption font-medium text-muted'

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[360px]">
        <Wordmark className="mx-auto mb-8 h-7" />
        {loadError ? (
          <ErrorState title="Numa is not reachable" message={loadError.message} onRetry={() => void refetch()} />
        ) : (
          <div className="group-surface p-6">
            <h1 className="text-stat">{step === 'code' ? 'Enter your code' : 'Sign in'}</h1>
            {step === 'code' && (
              <p className="mt-1 text-muted">
                {recovery ? 'Use one of the recovery codes you saved.' : 'Open your authenticator app and type the 6 digits.'}
              </p>
            )}
            {step === 'password' ? (
              <form onSubmit={signIn} noValidate className="mt-5 flex flex-col gap-3.5">
                {alert}
                <div>
                  <label htmlFor="username" className={label}>Username</label>
                  <Input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" value={username} onChange={(e) => setUsername(e.target.value)} aria-describedby={error ? 'signin-error' : undefined} />
                </div>
                <div>
                  <label htmlFor="password" className={label}>Password</label>
                  <Input id="password" name="password" type="password" autoComplete="current-password" enterKeyHint="go" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <label className="flex min-h-11 items-center gap-2.5 md:min-h-8">
                  <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} className="size-4.5 accent-primary" />
                  Trust this device for 30 days
                </label>
                <Button type="submit" size="lg" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </Button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  verify()
                }}
                noValidate
                className="mt-5 flex flex-col gap-3.5"
              >
                {alert}
                <Input
                  key={recovery ? 'recovery' : 'code'}
                  autoFocus
                  aria-label={recovery ? 'Recovery code' : '6-digit code'}
                  inputMode={recovery ? 'text' : 'numeric'}
                  autoComplete={recovery ? 'off' : 'one-time-code'}
                  autoCapitalize="characters"
                  placeholder={recovery ? 'XXXX-XXXX-XXXX-XXXX' : '000000'}
                  value={code}
                  onChange={(e) => {
                    const value = recovery ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6)
                    setCode(value)
                    if (!recovery && value.length === 6 && code.length < 6) verify(value)
                  }}
                  className={recovery ? 'num text-center' : 'num h-14 text-center text-stat tracking-[0.35em] placeholder:text-line! md:h-14 md:text-stat'}
                />
                <Button type="submit" size="lg" disabled={busy}>
                  {busy ? 'Checking…' : 'Continue'}
                </Button>
                <div className="flex justify-between">
                  <Button variant="link" size="sm" className="px-0" onClick={() => { setRecovery(!recovery); setCode(''); setError('') }}>
                    {recovery ? 'Use the app code' : 'Use a recovery code'}
                  </Button>
                  <Button variant="link" size="sm" className="px-0" onClick={() => void post('/logout', {}, '', '').then(() => { setCode(''); setPassword('') })}>
                    Sign out
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
        {step === 'password' && session?.passwordResetEnabled && (
          <p className="mt-4 text-center">
            <a href="/forgot-password" className="inline-flex min-h-11 items-center font-medium text-primary">
              Forgot your password?
            </a>
          </p>
        )}
      </div>
    </main>
  )
}
