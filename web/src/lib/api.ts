import { useState } from 'react'
import type { Csrf } from './types'

export class ApiError extends Error {
  status: number
  code: string
  fieldErrors: Record<string, string>
  constructor(status: number, code: string, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

let csrf: Csrf | null = null
export const setCsrf = (next: Csrf) => {
  csrf = next
}
export const getCsrf = () => csrf

const FALLBACK: Record<number, string> = {
  0: 'No connection. Check your internet and try again.',
  401: 'Your session ended. Sign in again.',
  403: 'You do not have access to this.',
  404: 'This item does not exist or was deleted.',
  409: 'Someone changed this item. Reload and try again.',
  413: 'The file is too large.',
  429: 'Too many attempts. Wait a few minutes, then try again.',
}

/** Where a session problem sends the user. Returns false when the error is not about the session. */
function redirectFor(status: number, code: string) {
  if (status === 401 || code === 'mfa_required') {
    if (location.pathname !== '/signin') {
      location.assign(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`)
    }
    return true
  }
  if (code === 'mfa_enrollment_required') location.assign('/settings/mfa?required=true')
  else if (code === 'password_change_required') location.assign('/account/password')
  else return false
  return true
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  /** Sent as JSON. A FormData is sent as it is (uploads). */
  body?: unknown
  idempotencyKey?: string
  signal?: AbortSignal
}

/** `api<Home>('/api/numa/home')`. Throws ApiError with a message you can show to the user. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK === '1') {
    const { mockApi } = await import('./mock')
    return mockApi<T>(path, options)
  }
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (method !== 'GET' && csrf) headers[csrf.headerName] = csrf.token
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey
  let body: BodyInit | undefined
  if (options.body instanceof FormData) body = options.body
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(path, { method, headers, body, signal: options.signal, credentials: 'same-origin' })
  } catch (cause) {
    if (options.signal?.aborted) throw cause
    throw new ApiError(0, 'offline', FALLBACK[0])
  }
  if (response.ok) {
    if (response.status === 204) return undefined as T
    const text = await response.text()
    return (text ? JSON.parse(text) : undefined) as T
  }
  const data = (await response.json().catch(() => null)) as {
    error?: string
    message?: string
    fieldErrors?: Record<string, string>
  } | null
  const code = data?.error ?? String(response.status)
  redirectFor(response.status, code)
  const message =
    response.status >= 500
      ? 'The server has a problem. Try again in a moment.'
      : (response.status !== 401 && response.status !== 403 && data?.message) ||
        FALLBACK[response.status] ||
        'The request did not work. Try again.'
  throw new ApiError(response.status, code, message, data?.fieldErrors ?? {})
}

/** Spring form posts (/login, /mfa-verify, /logout). The answer is a redirect, so read the session after. */
export async function postForm(path: string, fields: Record<string, string>) {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK === '1') {
    const { mockForm } = await import('./mock')
    return mockForm(path, fields)
  }
  const form = new URLSearchParams(fields)
  if (csrf) form.set(csrf.parameterName, csrf.token)
  let response: Response
  try {
    response = await fetch(path, { method: 'POST', body: form, redirect: 'manual', credentials: 'same-origin' })
  } catch {
    throw new ApiError(0, 'offline', FALLBACK[0])
  }
  if (response.status === 429) throw new ApiError(429, 'too_many', FALLBACK[429])
  if (response.status === 403) throw new ApiError(403, 'csrf', 'This page was open too long. Try again.')
  if (response.status >= 500) throw new ApiError(response.status, 'server', 'The server has a problem. Try again in a moment.')
}

// crypto.randomUUID needs https; the dev server is also opened by LAN address.
export const newIdempotencyKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

/** One key per form, kept across retries. Call `renew` after a successful save. */
export function useIdempotencyKey() {
  const [key, setKey] = useState(newIdempotencyKey)
  return { key, renew: () => setKey(newIdempotencyKey()) }
}
