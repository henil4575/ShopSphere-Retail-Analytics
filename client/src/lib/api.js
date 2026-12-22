let accessToken = null
let onSignedOut = () => {}
const HINT = 'shopsphere.signed-in' // saves asking the server on every visit from people without an account

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message)
    this.status = status
    this.details = details ?? {}
  }
}

export const session = {
  set(token) {
    accessToken = token
    localStorage.setItem(HINT, '1')
  },
  clear() {
    accessToken = null
    localStorage.removeItem(HINT)
  },
  exists: () => localStorage.getItem(HINT) === '1',
  onEnd(fn) { onSignedOut = fn },
}

async function send(method, path, body) {
  const form = body instanceof FormData
  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body && !form && { 'content-type': 'application/json' }),
        ...(accessToken && { authorization: `Bearer ${accessToken}` }),
      },
      body: form ? body : body && JSON.stringify(body),
    })
  } catch {
    throw new ApiError('You seem to be offline. Check your connection and try again.', 0)
  }
  return res
}

async function read(res) {
  if (res.status === 204) return null
  if (res.headers.get('content-type')?.includes('text/csv')) return res.blob()
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(data?.error?.message ?? 'The store is not answering. Try again in a moment.', res.status, data?.error?.details)
  return data
}

let refreshing
/** One refresh at a time in this tab, and across tabs where the browser can lock. */
export function refreshSession() {
  const run = async () => {
    const data = await read(await send('POST', '/auth/refresh'))
    session.set(data.accessToken)
    return data.user
  }
  refreshing ??= (navigator.locks ? navigator.locks.request('shopsphere-refresh', run) : run()).finally(() => { refreshing = undefined })
  return refreshing
}

async function call(method, path, body) {
  let res = await send(method, path, body)
  if (res.status === 401 && accessToken && !path.startsWith('/auth/')) {
    try {
      await refreshSession()
    } catch (err) {
      if (err.status === 401) {
        session.clear()
        onSignedOut()
      }
      throw err
    }
    res = await send(method, path, body)
  }
  return read(res)
}

export const api = {
  get: (path) => call('GET', path),
  post: (path, body) => call('POST', path, body),
  put: (path, body) => call('PUT', path, body),
  patch: (path, body) => call('PATCH', path, body),
  delete: (path) => call('DELETE', path),
}
