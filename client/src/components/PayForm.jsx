import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js/pure'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api.js'
import { money } from '../lib/format.js'
import { Alert, Button, Field } from './ui.jsx'

let stripePromise
const theme = {
  theme: 'flat',
  variables: { colorPrimary: '#4b0f23', colorText: '#4b0f23', colorDanger: '#d42f1a', colorBackground: '#ffffff', fontFamily: 'Hanken Grotesk, Helvetica, Arial, sans-serif', borderRadius: '12px', fontSizeBase: '17px' },
  rules: { '.Input': { border: '2px solid #e6d9dd' }, '.Input:focus': { border: '2px solid #2a4fb0', boxShadow: 'none' } },
}

function StripeForm({ order, onPaid }) {
  const stripe = useStripe()
  const elements = useElements()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pay = async (e) => {
    e.preventDefault()
    if (!stripe || !elements) return
    setBusy(true)
    setError('')
    const result = await stripe.confirmPayment({
      elements, redirect: 'if_required', confirmParams: { return_url: `${location.origin}/orders/${order.number}?new=1` },
    })
    if (result.error) {
      setError(result.error.message)
      setBusy(false)
    } else onPaid()
  }
  return (
    <form onSubmit={pay} className="space-y-5">
      <PaymentElement />
      <Alert>{error}</Alert>
      <Button type="submit" size="lg" busy={busy || !stripe} className="w-full">Pay {money(order.total)}</Button>
    </form>
  )
}

const CARDS = [['4242 4242 4242 4242', 'goes through'], ['4000 0000 0000 0002', 'is declined'], ['4000 0000 0000 9995', 'has no money on it']]

/** Shown until Stripe keys are added on the server. */
function DemoForm({ order, onPaid }) {
  const [card, setCard] = useState(CARDS[0][0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pay = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/checkout/demo-pay', { order: order.id, cardNumber: card })
      onPaid()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form onSubmit={pay} className="space-y-5">
      <p className="rounded-xl bg-ticket px-4 py-3 font-medium">Practice mode. No Stripe keys are set, so nothing is charged. Never type a real card here.</p>
      <Field label="Test card number" value={card} inputMode="numeric" autoComplete="off" onChange={(e) => setCard(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {CARDS.map(([number, what]) => <button key={number} type="button" onClick={() => { setCard(number); setError('') }} className={`rounded-full border-2 px-3.5 py-1.5 text-sm font-medium ${card === number ? 'border-beet' : 'border-beet-line hover:border-beet'}`}>One that {what}</button>)}
      </div>
      <Alert>{error}</Alert>
      <Button type="submit" size="lg" busy={busy} className="w-full">Pay {money(order.total)}</Button>
    </form>
  )
}

function StripeCheckout({ order, clientSecret, publishableKey, onPaid }) {
  const [blocked, setBlocked] = useState(false)
  const options = useMemo(() => ({ clientSecret, appearance: theme }), [clientSecret])
  stripePromise ??= loadStripe(publishableKey)
  useEffect(() => {
    let here = true
    stripePromise.catch(() => {
      stripePromise = undefined
      if (here) setBlocked(true)
    })
    return () => { here = false }
  }, [])
  if (blocked) return <Alert>The card form didn’t load. Check your connection, or pause your ad blocker for this page, then reload. Your basket is safe.</Alert>
  return <Elements stripe={stripePromise} options={options}><StripeForm order={order} onPaid={onPaid} /></Elements>
}

export function PayForm({ checkout, onPaid }) {
  const { order, clientSecret, payments } = checkout
  if (payments.provider !== 'stripe') return <DemoForm order={order} onPaid={onPaid} />
  return <StripeCheckout order={order} clientSecret={clientSecret} publishableKey={payments.publishableKey} onPaid={onPaid} />
}
