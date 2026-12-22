import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { AddressFields, checkAddress } from '../components/AddressFields.jsx'
import { AuthForm } from '../components/AuthForm.jsx'
import { useTitle } from '../components/Layout.jsx'
import { EmptyShelf, Shelf } from '../components/Shelf.jsx'
import { Alert, Button, Field, LoadError } from '../components/ui.jsx'
import { api, session } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useToast } from '../lib/toast.jsx'
import { OrderSummary, useReorder } from './Order.jsx'

export function SignIn() {
  useTitle('Sign in')
  const { user, ready } = useAuth()
  const { state } = useLocation()
  if (ready && user) return <Navigate to={state?.from ?? (user.role === 'admin' ? '/admin' : '/account')} replace />
  return (
    <div className="grid lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ticket lg:block">
        <h1 className="absolute left-16 top-16 max-w-md text-8xl">Same as last week?</h1>
        <p className="absolute left-16 top-[23rem] max-w-sm text-xl">Your past orders are one tap away from being your next one.</p>
        <img src="/products/lemons.webp" alt="" className="absolute -bottom-4 -right-10 w-[30rem]" />
      </div>
      <div className="mx-auto w-full max-w-lg px-5 py-14 lg:min-h-[44rem] lg:py-24"><AuthForm /></div>
    </div>
  )
}

/** Sends people to sign in, then back to where they were going. */
export function SignedInOnly({ role }) {
  const { user, ready } = useAuth()
  const { pathname, search } = useLocation()
  if (!ready) return <div className="h-[60vh]" />
  if (!user) return <Navigate to="/sign-in" replace state={{ from: pathname + search }} />
  if (role && user.role !== role) return <LoadError error={{ message: 'Your account can’t open this page.' }} />
  return <Outlet />
}

export function Account() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const tab = ({ isActive }) => `display border-b-4 pb-1 text-2xl sm:text-3xl ${isActive ? 'border-beet' : 'border-transparent opacity-65 hover:opacity-100'}`
  return (
    <div className="wrap min-h-[60vh] pb-20 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><h1 className="text-6xl sm:text-8xl">Hello, {user.name.split(' ')[0]}</h1><Button look="outline" size="sm" onClick={async () => { await signOut(); navigate('/') }}>Sign out</Button></div>
      <nav aria-label="Account" className="mb-8 mt-10 flex flex-wrap gap-x-8 gap-y-3"><NavLink to="/account" end className={tab}>Orders</NavLink><NavLink to="/account/saved" className={tab}>Saved</NavLink><NavLink to="/account/details" className={tab}>Details</NavLink></nav>
      <Outlet />
    </div>
  )
}

export function Orders() {
  useTitle('Your orders')
  const reorder = useReorder()
  const { data, error, refetch } = useQuery({ queryKey: ['orders'], queryFn: () => api.get('/orders') })
  if (error) return <Alert>{error.message} <button type="button" className="underline" onClick={() => refetch()}>Try again</button></Alert>
  if (!data) return <div className="waiting h-40 rounded-2xl bg-beet-wash" />
  if (!data.orders.length) return <div className="grid justify-items-start gap-5"><p className="max-w-md text-lg">No orders yet. After your first one, you can repeat it from here in one tap.</p><Button to="/shop">Start with the shelves</Button></div>
  return <ul>{data.orders.map((o) => <OrderSummary key={o.id} order={o} onReorder={reorder.mutate} />)}</ul>
}

export function Saved() {
  useTitle('Saved')
  const { data } = useQuery({ queryKey: ['saved'], queryFn: () => api.get('/account/saved') })
  if (!data) return <EmptyShelf count={4} />
  if (!data.products.length) return <p className="max-w-md text-lg">Tap the heart on anything and it will wait for you here.</p>
  return <Shelf products={data.products} animated />
}

function useSave() {
  const [state, setState] = useState({})
  const toast = useToast()
  return {
    ...state,
    run: async (work, done) => {
      setState({ busy: true })
      try {
        await work()
        setState({})
        toast(done)
        return true
      } catch (error) {
        setState({ error })
        return false
      }
    },
  }
}

export function Details() {
  useTitle('Your details')
  const { user, setUser, signIn } = useAuth()
  const [address, setAddress] = useState({ name: user.name })
  const [adding, setAdding] = useState(false)
  const [errors, setErrors] = useState({})
  const you = useSave(), pass = useSave(), place = useSave()
  const form = (e) => Object.fromEntries(new FormData(e.currentTarget))

  const saveYou = (e) => {
    e.preventDefault()
    const body = form(e)
    you.run(async () => setUser((await api.patch('/account', body)).user), 'Your details are saved.')
  }
  const savePassword = async (e) => {
    e.preventDefault()
    const el = e.currentTarget
    const body = form(e)
    const ok = await pass.run(async () => {
      await api.put('/account/password', body)
      session.clear()
      await signIn({ email: user.email, password: body.next })
    }, 'Password changed. Other devices have been signed out.')
    if (ok) el.reset()
  }
  const saveAddress = async (e) => {
    e.preventDefault()
    const wrong = checkAddress(address)
    setErrors(wrong)
    if (Object.keys(wrong).length) return
    if (await place.run(async () => setUser((await api.post('/account/addresses', address)).user), 'Address added.')) {
      setAdding(false)
      setAddress({ name: user.name })
    }
  }
  const drop = (id) => place.run(async () => setUser((await api.delete(`/account/addresses/${id}`)).user), 'Address removed.')

  return (
    <div className="grid gap-x-16 gap-y-14 lg:grid-cols-2">
      <form onSubmit={saveYou} className="max-w-lg space-y-4" noValidate>
        <h2 className="text-3xl">You</h2>
        <Field label="Name" name="name" defaultValue={user.name} autoComplete="name" error={you.error?.details.name} />
        <Field label="Email" name="email" type="email" defaultValue={user.email} autoComplete="email" error={you.error?.details.email} />
        {you.error && !Object.keys(you.error.details).length && <Alert>{you.error.message}</Alert>}
        <Button type="submit" busy={you.busy}>Save changes</Button>
      </form>
      <form onSubmit={savePassword} className="max-w-lg space-y-4" noValidate>
        <h2 className="text-3xl">Password</h2>
        <Field label="Current password" name="current" type="password" autoComplete="current-password" error={pass.error?.details.current} />
        <Field label="New password" name="next" type="password" autoComplete="new-password" hint="At least 8 characters." error={pass.error?.details.next} />
        {pass.error && !Object.keys(pass.error.details).length && <Alert>{pass.error.message}</Alert>}
        <Button type="submit" busy={pass.busy}>Change password</Button>
      </form>
      <section className="max-w-lg">
        <h2 className="mb-4 text-3xl">Addresses</h2>
        <ul>{user.addresses.map((a) => <li key={a._id} className="flex items-start justify-between gap-4 border-t-2 border-beet-wash py-4"><p>{a.name}<br />{a.line1}{a.line2 && `, ${a.line2}`}<br />{a.city}, {a.state} {a.zip}</p><button type="button" onClick={() => drop(a._id)} className="text-sm font-medium underline underline-offset-4">Remove</button></li>)}</ul>
        {adding
          ? <form onSubmit={saveAddress} className="space-y-5 border-t-2 border-beet-wash pt-5" noValidate><AddressFields value={address} errors={errors} onChange={setAddress} />{place.error && <Alert>{place.error.message}</Alert>}<div className="flex gap-3"><Button type="submit" busy={place.busy}>Add address</Button><Button look="outline" onClick={() => setAdding(false)}>Never mind</Button></div></form>
          : <Button look="outline" className="mt-2" onClick={() => setAdding(true)}>Add an address</Button>}
      </section>
    </div>
  )
}
