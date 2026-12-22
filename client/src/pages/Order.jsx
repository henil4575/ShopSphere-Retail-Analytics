import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useTitle } from '../components/Layout.jsx'
import { Receipt } from '../components/Receipt.jsx'
import { Roller } from '../components/Roller.jsx'
import { Alert, Button, Field, LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { useCart } from '../lib/cart.jsx'
import { PAYMENT, STATUS, clock, dayName, dayOf, shortDate, slotName } from '../lib/format.js'
import { useToast } from '../lib/toast.jsx'

const STOPS = ['placed', 'packed', 'on_the_way', 'delivered']
const HEADLINE = {
  pending: 'Waiting for your payment', placed: 'Got it, thank you', packed: 'Packed and ready', on_the_way: 'It’s on the van', delivered: 'Delivered', cancelled: 'This order was cancelled',
}

export function useReorder() {
  const { replace, setOpen } = useCart()
  const toast = useToast()
  return useMutation({
    mutationFn: (number) => api.post(`/orders/${number}/reorder`),
    onSuccess: ({ cart, missing }) => {
      replace(cart)
      setOpen(true)
      if (missing.length) toast(`We’re out of ${missing.join(' and ')}. The rest is in your basket.`, 'bad')
    },
    onError: (err) => toast(err.message, 'bad'),
  })
}

export function Track({ order }) {
  const at = Math.max(0, STOPS.indexOf(order.status))
  const when = (s) => order.history.find((h) => h.status === s)?.at
  return (
    <div>
      <Roller at={at / 3} size={56} tone="bg-leaf" />
      <ol className="mt-4 grid grid-cols-4 text-sm sm:text-base">
        {STOPS.map((s, i) => (
          <li key={s} className={`leading-tight ${i === 0 ? '' : i === 3 ? 'text-right' : 'text-center'} ${i <= at ? '' : 'text-beet-soft'}`} aria-current={i === at ? 'step' : undefined}>
            <b className="block">{STATUS[s]}</b>{when(s) && i <= at && <span className="nums text-sm">{clock(when(s))}</span>}
          </li>
        ))}
      </ol>
    </div>
  )
}

function ProblemDialog({ order, dialog }) {
  const queries = useQueryClient()
  const [items, setItems] = useState([])
  const [note, setNote] = useState('')
  const send = useMutation({
    mutationFn: () => api.post(`/orders/${order.number}/problem`, { items, note }),
    onSuccess: (d) => { queries.setQueryData(['order', order.number], d); dialog.current.close() },
  })
  return (
    <dialog ref={dialog} className="popup max-h-[92dvh] w-[min(94vw,32rem)] rounded-3xl bg-white p-6 sm:p-8" aria-labelledby="problem">
      <form noValidate onSubmit={(e) => { e.preventDefault(); send.mutate() }}>
        <h2 id="problem" className="text-4xl">What went wrong?</h2>
        <fieldset className="mt-5"><legend className="mb-2 font-semibold">Which things?</legend>
          {order.items.map((i) => (
            <label key={i.product} className="flex cursor-pointer items-center gap-3 border-t border-beet-line py-2">
              <input type="checkbox" className="size-5 accent-beet" checked={items.includes(i.product)} onChange={(e) => setItems((l) => (e.target.checked ? [...l, i.product] : l.filter((x) => x !== i.product)))} />
              <img src={i.image} alt="" className="size-11 object-contain" />{i.name}
            </label>
          ))}
        </fieldset>
        <Field as="textarea" rows={3} maxLength={500} label="What happened?" className="mt-5" placeholder="Two of the oranges were bruised." value={note} onChange={(e) => setNote(e.target.value)} error={send.error?.details.note} />
        {send.error && !send.error.details.note && <div className="mt-4"><Alert>{send.error.message}</Alert></div>}
        <div className="mt-6 flex flex-wrap gap-3"><Button type="submit" busy={send.isPending}>Tell the store</Button><Button look="outline" onClick={() => dialog.current.close()}>Never mind</Button></div>
      </form>
    </dialog>
  )
}

export function Order() {
  const { number } = useParams()
  const [params] = useSearchParams()
  const queries = useQueryClient()
  const toast = useToast()
  const reorder = useReorder()
  const sure = useRef(null)
  const wrong = useRef(null)
  const fresh = params.get('new') === '1'
  useTitle(`Order ${number}`)

  const { data, error, refetch } = useQuery({
    queryKey: ['order', number],
    queryFn: () => api.get(`/orders/${number}`),
    // Watch closely until it is settled, then stop asking.
    refetchInterval: (q) => {
      const s = q.state.data?.order.status
      const waiting = q.state.data?.order.problem?.sorted === false
      return s === 'pending' ? 1500 : ['delivered', 'cancelled'].includes(s) && !waiting ? false : 8000
    },
  })
  const cancel = useMutation({
    mutationFn: () => api.post(`/orders/${number}/cancel`),
    onSuccess: (d) => {
      queries.setQueryData(['order', number], d)
      queries.invalidateQueries({ queryKey: ['orders'] })
      toast('Cancelled. Your money is on its way back.')
    },
    onError: (err) => { toast(err.message, 'bad'); refetch() },
    onSettled: () => sure.current?.close(),
  })

  if (error) return <LoadError error={error} retry={error.status === 404 ? null : refetch} />
  if (!data) return <div className="h-[60vh] bg-sky" />
  const { order } = data
  const live = STOPS.includes(order.status)
  const paying = order.status === 'pending' && fresh

  return (
    <div className="bg-sky">
      <div className="wrap grid gap-x-16 gap-y-12 pb-24 pt-10 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div>
          <motion.h1 key={order.status} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-6xl sm:text-8xl" aria-live="polite">{paying ? 'Checking your payment' : HEADLINE[order.status]}</motion.h1>
          <p className="mt-5 text-lg">
            Order <b className="nums">{order.number}</b>, {order.placedAt ? `placed ${shortDate(order.placedAt)}` : 'not paid yet'}.{' '}
            {live && order.status !== 'delivered' && <>Coming <b>{slotName(order.slot)}</b>.</>}
          </p>
          {live && <div className="mt-12"><Track order={order} /></div>}
          {order.status === 'cancelled' && <p className="mt-6 max-w-lg text-lg">{order.payment?.refundedAmount ? 'We’ve sent the money back to your card. Banks usually take 5 to 10 days to show it.' : 'You were not charged.'}</p>}
          {order.status === 'pending' && !fresh && <p className="mt-6 max-w-lg text-lg">This one was never paid for, so we’ll put the food back shortly. Your basket is still full if you want to try again.</p>}

          {order.problem && <p className="mt-8 max-w-lg rounded-2xl bg-white px-5 py-4">{order.problem.sorted ? 'The store has sorted out the problem you told us about.' : 'We’ve got your message and we’re looking into it. Any refund goes back to your card.'}</p>}

          <dl className="mt-12 grid max-w-2xl gap-x-10 gap-y-6 sm:grid-cols-2">
            <div><dt className="font-semibold">Going to</dt><dd>{order.address.name}<br />{order.address.line1}{order.address.line2 && `, ${order.address.line2}`}<br />{order.address.city}, {order.address.state} {order.address.zip}</dd></div>
            <div><dt className="font-semibold">Payment</dt><dd>{PAYMENT[order.payment?.status]}{order.payment?.card && <><br /><span className="capitalize">{order.payment.card.brand}</span> ending {order.payment.card.last4}</>}</dd></div>
            <div><dt className="font-semibold">If something runs out</dt><dd>{order.substitutions === 'similar' ? 'We’ll swap it for something close.' : 'We’ll leave it out and refund you.'}</dd></div>
            {order.note && <div><dt className="font-semibold">Note for the driver</dt><dd>{order.note}</dd></div>}
          </dl>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            {order.status !== 'pending' && <Button onClick={() => reorder.mutate(order.number)} busy={reorder.isPending}>Buy all this again</Button>}
            {order.canCancel && <Button look="outline" onClick={() => sure.current.showModal()}>Cancel order</Button>}
            {order.status === 'delivered' && order.problem?.sorted !== false && <Button look="outline" onClick={() => wrong.current.showModal()}>Something was wrong</Button>}
            <Button look="quiet" to="/account">All your orders</Button>
          </div>
        </div>
        <div className="overflow-hidden pb-2 lg:sticky lg:top-36">
          <div className={fresh ? 'printing' : ''}>
            <Receipt {...order} items={order.items.map((i) => ({ ...i, id: i.product }))} refunded={order.payment?.refundedAmount}>
              <p className="mt-6 text-center text-sm">{order.placedAt ? `${dayName(dayOf(order.placedAt))}, ${clock(order.placedAt)}. ` : ''}Thank you. Eat well.</p>
            </Receipt>
          </div>
        </div>
      </div>
      {order.status === 'delivered' && <ProblemDialog order={order} dialog={wrong} />}
      <dialog ref={sure} className="popup w-[min(92vw,28rem)] rounded-3xl bg-white p-7" aria-labelledby="sure">
        <h2 id="sure" className="text-4xl">Cancel this order?</h2>
        <p className="mt-3">We’ll put everything back on the shelf and refund the full amount to your card.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Button look="danger" busy={cancel.isPending} onClick={() => cancel.mutate()}>Cancel order</Button><Button look="outline" onClick={() => sure.current.close()}>Keep it</Button></div>
      </dialog>
    </div>
  )
}

export const OrderSummary = ({ order, onReorder }) => (
  <li className="grid items-center gap-x-6 gap-y-3 border-t-2 border-beet-wash py-5 sm:grid-cols-[1fr_auto_auto]">
    <Link to={`/orders/${order.number}`} className="group min-w-0">
      <span className="flex -space-x-3">{order.items.slice(0, 6).map((i) => <span key={i.product} className="grid size-14 place-items-center rounded-full border-2 border-white" style={{ background: i.tint }}><img src={i.image} alt="" className="size-12 object-contain" /></span>)}{order.items.length > 6 && <span className="nums grid size-14 place-items-center rounded-full border-2 border-white bg-beet-wash text-sm font-semibold">+{order.items.length - 6}</span>}</span>
      <span className="mt-2 block font-semibold decoration-2 underline-offset-4 group-hover:underline">{shortDate(order.placedAt)}, order {order.number}</span>
    </Link>
    <span className={`w-fit rounded-full px-4 py-1.5 text-sm font-semibold ${order.status === 'cancelled' ? 'bg-beet-wash' : order.status === 'delivered' ? 'bg-leaf-wash text-leaf' : 'bg-sky'}`}>{STATUS[order.status]}</span>
    <Button look="outline" size="sm" onClick={() => onReorder(order.number)}>Buy again</Button>
  </li>
)
