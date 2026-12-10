import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const apiUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '')
const publicKey = key && !key.startsWith('sb_secret_') &&
  (key.startsWith('sb_publishable_') || isLegacyAnonKey(key))

function isLegacyAnonKey(value: string) {
  try {
    return JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon'
  } catch { return false }
}

export const auth = url && publicKey && apiUrl ? createClient(url, key) : null

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

type ApiRequest = RequestInit & { expectedUserId?: string }

export async function apiResponse(path: string, { expectedUserId, ...init }: ApiRequest = {}): Promise<Response> {
  const { data } = await auth!.auth.getSession()
  if (!data.session || (expectedUserId !== undefined && data.session.user.id !== expectedUserId)) throw new ApiError('Tu sesión venció. Volvé a iniciar sesión.', 401)
  const send = (token: string) => {
    const headers = new Headers(init.headers)
    headers.set('Authorization', 'Bearer ' + token)
    if (typeof init.body === 'string') headers.set('Content-Type', 'application/json')
    return fetch(apiUrl + path, { ...init, headers, cache: 'no-store' })
  }
  let response = await send(data.session.access_token)
  if (response.status === 401) {
    const renewed = await auth!.auth.refreshSession()
    if (renewed.data.session?.user.id === data.session.user.id) response = await send(renewed.data.session.access_token)
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { message?: string }
    throw new ApiError(error.message ?? 'No se pudo completar la operación.', response.status)
  }
  return response
}

export async function api<T>(path: string, init: ApiRequest = {}, as: 'json' | 'blob' = 'json'): Promise<T> {
  const response = await apiResponse(path, init)
  if (response.status === 204) return undefined as T
  return (as === 'blob' ? await response.blob() : await response.json()) as T
}

export function messageOf(error: unknown) {
  if (error instanceof TypeError) return 'No se pudo conectar a la API. Revisá la conexión y volvé a intentar.'
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

