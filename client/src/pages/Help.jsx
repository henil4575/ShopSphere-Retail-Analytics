import { useRouteError } from 'react-router'
import { useTitle } from '../components/Layout.jsx'
import { Roller } from '../components/Roller.jsx'
import { Button } from '../components/ui.jsx'
import { useEffect, useState } from 'react'

const ANSWERS = [
  ['delivery', 'Delivery', 'You choose a two-hour window at checkout, up to a week ahead. We need three hours’ notice for anything on the same day. It costs $4.99, or nothing once your groceries come to $35. We don’t drive on Christmas Day or New Year’s Day.'],
  ['cancel', 'Changing your mind', 'You can cancel from the order page until we start packing, and the full amount goes straight back to your card. Once it’s packed, it’s coming to you.'],
  ['refunds', 'Refunds', 'If something arrives bruised, broken or not at all, open the order in your account and tell us, and we’ll refund that item. Refunds go to the card you paid with. We send them the same day, and banks usually take 5 to 10 days to show them.'],
  ['missing', 'If something runs out', 'Stock is held for you while you pay, so this is rare. When it does happen, we either swap in something close or leave it out and refund it. You decide which at checkout.'],
  ['cards', 'Your card details', 'Payments go through Stripe. Your card number goes from your browser to them and never touches our servers.'],
]

export function Help() {
  useTitle('Help')
  return (
    <div className="wrap pb-24 pt-10">
      <h1 className="text-6xl sm:text-8xl">Good to know</h1>
      <div className="mt-12 max-w-3xl">
        {ANSWERS.map(([id, title, text]) => <section key={id} id={id} className="scroll-mt-40 border-t-4 border-beet py-7 sm:grid sm:grid-cols-[14rem_1fr] sm:gap-8"><h2 className="mb-3 text-3xl">{title}</h2><p className="text-lg">{text}</p></section>)}
      </div>
    </div>
  )
}

export function NotFound() {
  useTitle('Page not found')
  const [at, setAt] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setAt(1), 350)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="wrap pb-28 pt-16">
      <h1 className="text-7xl sm:text-9xl">This shelf is empty</h1>
      <p className="mt-5 max-w-md text-lg">The page you wanted has rolled off somewhere. The rest of the store is where it always was.</p>
      <div className="mt-6"><Button to="/shop">Back to the shelves</Button></div>
      <Roller at={at} size={90} fruit="grapefruit-half" className="mt-16" />
    </div>
  )
}

export function Crashed() {
  const error = useRouteError()
  console.error(error)
  return (
    <div className="wrap grid justify-items-start gap-5 py-24">
      <h1 className="text-6xl">Something fell over</h1>
      <p className="max-w-md text-lg">That was us, not you. Loading the page again usually fixes it, and your basket is safe.</p>
      <Button onClick={() => window.location.reload()}>Load it again</Button>
    </div>
  )
}
