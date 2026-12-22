import { useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { Alert, Button, Field } from './ui.jsx'

export function AuthForm({ start = 'in', onDone }) {
  const [mode, setMode] = useState(start)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const { signIn, register } = useAuth()
  const joining = mode === 'up'

  const submit = async (e) => {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError(null)
    try {
      const user = await (joining ? register(form) : signIn(form))
      onDone?.(user)
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  const wrong = error?.details ?? {}
  const unplaced = error && !['name', 'email', 'password'].some((f) => wrong[f])

  return (
    <div>
      <div className="mb-6 flex gap-6" role="group" aria-label="Sign in or create an account">
        {[['in', 'Sign in'], ['up', 'Create an account']].map(([value, name]) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => { setMode(value); setError(null) }} className={`display border-b-4 pb-1.5 text-2xl ${mode === value ? 'border-beet' : 'border-transparent opacity-65 hover:opacity-100'}`}>{name}</button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {joining && <Field label="Your name" name="name" autoComplete="name" error={wrong.name} />}
        <Field label="Email" name="email" type="email" autoComplete="email" error={wrong.email} />
        <Field label="Password" name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} error={wrong.password} hint={joining ? 'At least 8 characters.' : undefined} />
        {unplaced && <Alert>{error.message}</Alert>}
        <Button type="submit" size="lg" busy={busy} className="w-full">{joining ? 'Create account' : 'Sign in'}</Button>
      </form>
    </div>
  )
}
