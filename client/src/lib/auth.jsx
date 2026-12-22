import { useQueryClient } from '@tanstack/react-query'
import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react'
import { api, refreshSession, session } from './api.js'

const AuthContext = createContext(null)
export const useAuth = () => use(AuthContext)

export function AuthProvider({ children }) {
  const queries = useQueryClient()
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(() => !session.exists())

  const forget = useCallback(() => {
    session.clear()
    setUser(null)
    queries.removeQueries({ predicate: (q) => ['orders', 'order', 'saved', 'admin'].includes(q.queryKey[0]) })
  }, [queries])

  useEffect(() => {
    session.onEnd(forget)
    if (!session.exists()) return
    refreshSession().then(setUser, (err) => { if (err.status === 401) forget() }).finally(() => setReady(true))
  }, [forget])

  const value = useMemo(() => {
    const enter = (path) => async (details) => {
      const data = await api.post(path, details)
      session.set(data.accessToken)
      setUser(data.user)
      return data.user
    }
    return {
      user,
      ready,
      setUser,
      signIn: enter('/auth/login'),
      register: enter('/auth/register'),
      async signOut() {
        await api.post('/auth/logout').catch(() => {})
        forget()
      },
    }
  }, [user, ready, forget])

  return <AuthContext value={value}>{children}</AuthContext>
}
