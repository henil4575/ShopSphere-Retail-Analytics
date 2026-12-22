import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AddressFields, checkAddress } from '../components/AddressFields.jsx'
import { AuthForm } from '../components/AuthForm.jsx'
import { useTitle } from '../components/Layout.jsx'
import { PayForm } from '../components/PayForm.jsx'
import { Receipt } from '../components/Receipt.jsx'
import { Alert, Button, Field, Icon } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useCart } from '../lib/cart.jsx'
import { useOptions } from '../lib/data.js'
import { dayAndMonth, dayName, slotName, windowName } from '../lib/format.js'

function Step({ n, title, state, summary, onEdit, children }) {
  const box = useRef(null)
  const before = useRef(state)
  useEffect(() => {
    if (state === 'now' && before.current !== 'now') box.current.scrollIntoView({ block: 'start' })
    before.current = state
  }, [state])
  return (
    <section ref={box} className="scroll-mt-20 border-t-4 border-beet py-7 md:scroll-mt-32" aria-current={state === 'now' ? 'step' : undefined}>
      <div className="flex items-start justify-between gap-4">
        <h2 className={`flex items-baseline gap-4 text-3xl sm:text-4xl ${state === 'later' ? 'text-beet-soft' : ''}`}>
          <span className="nums w-7">{state === 'done' ? <Icon name="check" className="size-7 translate-y-1" /> : n}</span>{title}
        </h2>
        {state === 'done' && onEdit && <button type="button" onClick={onEdit} className="font-semibold underline decoration-2 underline-offset-4">Change</button>}
      </div>
      {state === 'done' && summary && <p className="mt-2 pl-11">{summary}</p>}
      {state === 'now' && <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mt-6 sm:pl-11">{children}</motion.div>}
    </section>
  )
}

const BLANK = { name: '', line1: '', line2: '', city: '', state: '', zip: '', phone: '' }
function SlotPicker({ days, value, onPick }) {
  const [date, setDate] = useState(value?.date ?? days.find((d) => d.windows.some((w) => w.open))?.date)
  const day = days.find((d) => d.date === date)
  return (
    <div>
      <div className="no-bar -mx-1 flex gap-2 overflow-x-auto p-1" role="group" aria-label="Day">
        {days.map((d) => {
          const free = d.windows.some((w) => w.open)
          return (
            <button key={d.date} type="button" disabled={!free} aria-pressed={d.date === date} onClick={() => setDate(d.date)} className={`grid aspect-square w-24 shrink-0 content-center rounded-full text-center leading-tight transition-colors disabled:opacity-35 ${d.date === date ? 'bg-beet text-white' : 'bg-sky hover:bg-sky-deep'}`}>
              <span className="font-semibold">{dayName(d.date, { short: true })}</span><span className="text-sm">{d.closed ? 'Closed' : free ? dayAndMonth(d.date) : 'Full'}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Time">
        {day?.windows.map((w) => {
          const on = value?.date === date && value.window === w.window
          return (
            <button key={w.window} type="button" role="radio" aria-checked={on} disabled={!w.open} onClick={() => onPick({ date, window: w.window })} className={`flex min-h-13 items-center justify-between rounded-full border-2 px-6 font-semibold disabled:border-transparent disabled:bg-beet-wash disabled:text-beet-soft ${on ? 'border-beet bg-beet text-white' : 'border-beet-line hover:border-beet'}`}>
              {windowName(w.window)}<span className="text-sm font-medium">{w.open ? (w.left < 5 ? `${w.left} left` : '') : w.left ? 'Gone' : 'Full'}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Checkout() {
  useTitle('Checkout')
  const { user, ready, setUser } = useAuth()
  const { cart, isLoading, sync, setOpen } = useCart()
  const { data: options, refetch: refetchSlots } = useOptions()
  const queries = useQueryClient()
  const navigate = useNavigate()
  const [step, setStep] = useState('address')
  const [address, setAddress] = useState(BLANK)
  const [errors, setErrors] = useState({})
  const [remember, setRemember] = useState(true)
  const [slot, setSlot] = useState(null)
  const [substitutions, setSubstitutions] = useState('similar')
  const [note, setNote] = useState('')
  const [checkout, setCheckout] = useState(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const filled = useRef(false)

  useEffect(() => {
    if (!user || filled.current) return
    filled.current = true
    setAddress(user.addresses[0] ? { ...BLANK, ...user.addresses[0] } : { ...BLANK, name: user.name })
  }, [user])

  const now = !user ? 'you' : checkout ? 'pay' : step
  const order = ['you', 'address', 'time', 'pay']
  const stateOf = (s) => (s === now ? 'now' : order.indexOf(s) < order.indexOf(now) ? 'done' : 'later')

  if (!ready || (isLoading && !checkout)) return <div className="h-[60vh]" />
  if (!cart.lines.length && !checkout) {
    return (
      <div className="wrap grid justify-items-start gap-5 py-20"><h1 className="text-6xl">Your basket is empty</h1><p className="text-lg">Put something in it and come back.</p><Button to="/shop">Go to the shelves</Button></div>
    )
  }

  const saveAddress = (e) => {
    e.preventDefault()
    const wrong = checkAddress(address)
    setErrors(wrong)
    if (!Object.keys(wrong).length) setStep('time')
    else document.querySelector(`[name=${Object.keys(wrong)[0]}]`)?.focus()
  }

  const start = async () => {
    setBusy(true)
    setProblem('')
    try {
      await sync()
      const { name, line1, line2, city, state, zip, phone } = address
      const made = await api.post('/checkout', { address: { name, line1, line2, city, state, zip, phone }, saveAddress: remember, slot, substitutions, note })
      setCheckout(made)
      if (remember) api.get('/auth/me').then((d) => setUser(d.user), () => {})
    } catch (err) {
      setProblem(err.message)
      if (err.details.slot) {
        setSlot(null)
        refetchSlots()
      }
      if (err.details.short) {
        sync()
        setOpen(true)
      }
    } finally {
      setBusy(false)
    }
  }

  const goBack = (to) => {
    setCheckout(null) // the unpaid order is dropped, and its stock returned, when the next one starts
    setProblem('')
    setStep(to)
  }
  const paid = () => {
    queries.invalidateQueries({ queryKey: ['cart'] })
    queries.invalidateQueries({ queryKey: ['orders'] })
    queries.invalidateQueries({ queryKey: ['options'] })
    navigate(`/orders/${checkout.order.number}?new=1`, { replace: true })
  }

  const receipt = checkout
    ? { ...checkout.order, items: checkout.order.items.map((i) => ({ ...i, id: i.product })) }
    : { ...cart, items: cart.lines.map((l) => ({ id: l.product.id, name: l.product.name, price: l.product.price, qty: l.qty })) }

  return (
    <div className="bg-sky">
      <div className="wrap grid gap-x-14 gap-y-10 pb-20 pt-10 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <div className="bg-white px-5 pb-6 pt-8 sm:px-10">
          <h1 className="mb-8 text-6xl sm:text-7xl">Checkout</h1>
          <Step n={1} title={stateOf('you') === 'done' ? user.name : 'Who’s this for?'} state={stateOf('you')} summary={user?.email}>
            <AuthForm start="up" />
          </Step>
          <Step n={2} title="Where to?" state={stateOf('address')} summary={`${address.line1}${address.line2 ? `, ${address.line2}` : ''}, ${address.city}`} onEdit={() => goBack('address')}>
            {user?.addresses.length > 1 && (
              <div className="mb-5 flex flex-wrap gap-2">{user.addresses.map((a) => <button key={a._id} type="button" onClick={() => { setAddress({ ...BLANK, ...a }); setErrors({}) }} className={`rounded-full border-2 px-4 py-2 font-medium ${a.line1 === address.line1 ? 'border-beet' : 'border-beet-line hover:border-beet'}`}>{a.line1}</button>)}</div>
            )}
            <form onSubmit={saveAddress} className="space-y-6" noValidate>
              <AddressFields value={address} errors={errors} onChange={setAddress} />
              <label className="flex items-center gap-3 font-medium"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-5 accent-beet" />Remember this address</label>
              <Button type="submit" size="lg">Choose a time</Button>
            </form>
          </Step>
          <Step n={3} title="When suits you?" state={stateOf('time')} summary={slot && slotName(slot)} onEdit={() => goBack('time')}>
            {options && <SlotPicker days={options.days} value={slot} onPick={setSlot} />}
            <fieldset className="mt-8"><legend className="mb-2 font-semibold">If something runs out before we pack it</legend>
              {[['similar', 'Swap it for something close'], ['skip', 'Leave it out and refund me']].map(([v, name]) => <label key={v} className="flex items-center gap-3 py-1.5"><input type="radio" name="substitutions" checked={substitutions === v} onChange={() => setSubstitutions(v)} className="size-5 accent-beet" />{name}</label>)}
            </fieldset>
            <Field as="textarea" rows={2} maxLength={300} label="Anything the driver should know?" className="mb-6 mt-6" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Buzzer 4. The dog is friendly." />
            {problem && <div className="mb-5"><Alert>{problem}</Alert></div>}
            <Button size="lg" busy={busy} disabled={!slot || cart.problems} onClick={start}>{slot ? 'Go to payment' : 'Pick a time first'}</Button>
          </Step>
          <Step n={4} title="Pay" state={stateOf('pay')}>{checkout && <PayForm checkout={checkout} onPaid={paid} />}</Step>
        </div>
        <Receipt {...receipt} heading="Your basket" className="lg:sticky lg:top-36">
          {!checkout && <button type="button" onClick={() => setOpen(true)} className="mt-5 font-semibold underline decoration-2 underline-offset-4">Change something</button>}
        </Receipt>
      </div>
    </div>
  )
}
