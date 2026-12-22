import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useTitle } from '../components/Layout.jsx'
import { Receipt } from '../components/Receipt.jsx'
import { Alert, Button, Field, Icon, LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { PAYMENT, clock, money, plural, shortDate, slotName } from '../lib/format.js'
import { useToast } from '../lib/toast.jsx'
import { Track } from '../pages/Order.jsx'
import { NEXT, StatusTag, Thumb } from './bits.jsx'
import { useAdvance } from './Orders.jsx'

const saved = (id) => { try { return JSON.parse(sessionStorage.getItem(`packing.${id}`)) ?? [] } catch { return [] } }

/** Tick things off as they go in the bag. Ticks survive a reload, because phones lock in cold rooms. */
function PackingList({ order }) {
  const [ticked, setTicked] = useState(() => saved(order.id))
  const packing = order.status === 'placed'
  const toggle = (id) => setTicked((old) => {
    const next = old.includes(id) ? old.filter((x) => x !== id) : [...old, id]
    sessionStorage.setItem(`packing.${order.id}`, JSON.stringify(next))
    return next
  })
  const left = order.items.filter((i) => !ticked.includes(i.product)).length
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-4"><h2 className="text-3xl">{packing ? 'Pack these' : 'In the bag'}</h2>{packing && <span className="print:hidden" aria-live="polite">{left ? `${left} to go` : 'All in the bag'}</span>}</div>
      <ul>
        {order.items.map((i) => {
          const done = packing && ticked.includes(i.product)
          const line = (
            <>
              <Thumb src={i.image} className="size-16" />
              <span className="flex-1 leading-snug"><b className="relative">{i.name}{packing && <motion.i initial={false} animate={{ scaleX: done ? 1 : 0 }} transition={{ duration: 0.2 }} className="absolute inset-x-0 top-1/2 h-0.5 origin-left bg-beet" />}</b><span className="block text-beet-soft">{i.size}{i.refundedQty > 0 && `, ${i.refundedQty} refunded`}</span></span>
              <span className="nums display text-3xl">{i.qty}</span>
            </>
          )
          return (
            <li key={i.product} className="border-t border-beet-line">
              {packing ? (
                <label className={`flex cursor-pointer items-center gap-4 py-2 pr-2 transition-opacity ${done ? 'opacity-50' : 'hover:bg-beet-wash'}`}>
                  <input type="checkbox" className="peer sr-only" checked={done} onChange={() => toggle(i.product)} />
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg border-2 border-beet peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink-blue ${done ? 'bg-beet text-white' : ''}`}>{done && <Icon name="check" className="size-5" />}</span>
                  {line}
                </label>
              ) : <div className="flex items-center gap-4 py-2 pr-2">{line}</div>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function RefundDialog({ order, dialog }) {
  const queries = useQueryClient()
  const toast = useToast()
  const [qty, setQty] = useState({})
  const [extra, setExtra] = useState('')
  const [reason, setReason] = useState('')
  const [putBack, setPutBack] = useState(false)
  const items = order.items.filter((i) => qty[i.product] > 0).map((i) => ({ product: i.product, qty: qty[i.product] }))
  const worth = order.items.reduce((n, i) => n + (qty[i.product] ?? 0) * i.price, 0)
  const amount = worth + Math.round((Number.parseFloat(extra) || 0) * 100)
  const left = order.total - order.payment.refundedAmount

  const refund = useMutation({
    mutationFn: () => api.post(`/admin/orders/${order.id}/refunds`, { items, amount, reason, putBack: putBack && items.length > 0 }),
    onSuccess: () => {
      toast(`${money(amount)} is on its way back to the customer`)
      setQty({}); setExtra(''); setReason(''); setPutBack(false)
      dialog.current.close()
      queries.invalidateQueries({ queryKey: ['admin'] })
    },
  })

  return (
    <dialog ref={dialog} className="popup max-h-[92dvh] w-[min(94vw,34rem)] rounded-3xl bg-white p-6 sm:p-8" aria-labelledby="refund">
      <form onSubmit={(e) => { e.preventDefault(); refund.mutate() }}>
        <h2 id="refund" className="text-4xl">Refund</h2>
        <p className="mt-2 text-beet-soft">Up to {money(left)} can go back to the card.</p>
        <ul className="mt-5">
          {order.items.map((i) => {
            const most = i.qty - i.refundedQty
            const n = qty[i.product] ?? 0
            const step = (by) => setQty((q) => ({ ...q, [i.product]: Math.max(0, Math.min(most, n + by)) }))
            return (
              <li key={i.product} className="flex items-center gap-3 border-t border-beet-line py-2">
                <span className="flex-1 leading-snug">{i.name}<span className="nums block text-sm text-beet-soft">{most ? `${money(i.price)} each, ${most} bought` : 'Already refunded'}</span></span>
                {most > 0 && (
                  <span className="flex items-center">
                    <button type="button" className="grid size-10 place-items-center rounded-full hover:bg-beet-wash disabled:opacity-30" disabled={!n} onClick={() => step(-1)} aria-label={`Refund one fewer ${i.name}`}><Icon name="minus" className="size-5" /></button>
                    <b className="nums w-7 text-center" aria-live="polite">{n}</b>
                    <button type="button" className="grid size-10 place-items-center rounded-full hover:bg-beet-wash disabled:opacity-30" disabled={n >= most} onClick={() => step(1)} aria-label={`Refund one more ${i.name}`}><Icon name="plus" className="size-5" /></button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Extra amount, in dollars" hint="The delivery fee, or a goodwill sum" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value.replace(/[^\d.]/g, ''))} />
          <Field label="Reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </div>
        <label className="mt-4 flex items-center gap-3"><input type="checkbox" className="size-5 accent-beet" checked={putBack} onChange={(e) => setPutBack(e.target.checked)} />Put the refunded items back on the shelf</label>
        <div className="mt-5"><Alert>{refund.error?.message ?? (amount > left ? `That is more than the ${money(left)} left on this order.` : null)}</Alert></div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="submit" look="danger" busy={refund.isPending} disabled={!amount || amount > left || refund.isPending}>{amount ? `Refund ${money(amount)}` : 'Refund'}</Button>
          <Button look="outline" onClick={() => dialog.current.close()}>Close</Button>
        </div>
      </form>
    </dialog>
  )
}

export function AdminOrder() {
  const { id } = useParams()
  const refund = useRef(null)
  const sure = useRef(null)
  const advance = useAdvance()
  const queries = useQueryClient()
  const toast = useToast()
  const sorted = useMutation({
    mutationFn: () => api.post(`/admin/orders/${id}/problem-sorted`),
    onSuccess: () => { toast('Marked as sorted'); return queries.invalidateQueries({ queryKey: ['admin'] }) },
    onError: (err) => toast(err.message, 'bad'),
  })
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'order', id], queryFn: () => api.get(`/admin/orders/${id}`), refetchInterval: 15_000 })
  useTitle(data ? `Order ${data.order.number}` : 'Order')
  if (error && !data) return <LoadError error={error} retry={refetch} />
  if (!data) return <div className="h-[70vh]" />
  const { order } = data
  const next = NEXT[order.status]
  const paid = ['paid', 'partially_refunded'].includes(order.payment?.status)

  return (
    <>
      <Link to="/admin/orders" className="font-medium underline decoration-2 underline-offset-4 print:hidden">All orders</Link>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3"><h1 className="nums text-5xl sm:text-7xl">{order.number}</h1><StatusTag status={order.status} /></div>
      <p className="mt-3 text-lg">{order.customer?.name ?? 'Deleted account'}, {plural(order.items.reduce((n, i) => n + i.qty, 0), 'item')} for <b>{slotName(order.slot)}</b></p>
      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        {next && <Button busy={advance.isPending} onClick={() => advance.mutate({ id, ...next })}>{next.label}</Button>}
        {order.status !== 'pending' && <Button look="outline" onClick={() => window.print()}>Print packing slip</Button>}
        {paid && <Button look="outline" onClick={() => refund.current.showModal()}>Refund</Button>}
        {order.canCancel && <Button look="quiet" className="ml-2" onClick={() => sure.current.showModal()}>Cancel order</Button>}
      </div>
      {order.problem && !order.problem.sorted && (
        <section className="mt-8 max-w-3xl rounded-3xl bg-tomato-wash p-6 print:hidden" aria-labelledby="problem">
          <h2 id="problem" className="text-3xl">{order.customer?.name ?? 'The customer'} says</h2>
          <p className="mt-3 text-lg">“{order.problem.note}”</p>
          {order.problem.items.length > 0 && <p className="mt-2">About: <b>{order.items.filter((i) => order.problem.items.includes(i.product)).map((i) => i.name).join(', ')}</b></p>}
          <div className="mt-5 flex flex-wrap gap-3">
            {paid && <Button onClick={() => refund.current.showModal()}>Refund</Button>}
            <Button look="outline" busy={sorted.isPending} onClick={() => sorted.mutate()}>Mark as sorted</Button>
          </div>
        </section>
      )}
      {!['pending', 'cancelled'].includes(order.status) && <div className="mt-12 max-w-3xl print:hidden"><Track order={order} /></div>}

      <div className="mt-12 grid gap-x-16 gap-y-12 lg:grid-cols-[1.4fr_1fr] lg:items-start print:mt-6">
        <div>
          <PackingList key={order.id} order={order} />
          <dl className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            <div><dt className="font-semibold">Deliver to</dt><dd>{order.address.name}<br />{order.address.line1}{order.address.line2 && `, ${order.address.line2}`}<br />{order.address.city}, {order.address.state} {order.address.zip}{order.address.phone && <><br />{order.address.phone}</>}</dd></div>
            <div><dt className="font-semibold">If something runs out</dt><dd>{order.substitutions === 'similar' ? 'Swap it for something close' : 'Leave it out and refund it'}</dd></div>
            {order.note && <div className="sm:col-span-2"><dt className="font-semibold">Note for the driver</dt><dd>{order.note}</dd></div>}
            <div className="print:hidden"><dt className="font-semibold">Customer</dt><dd>{order.customer ? <a className="underline decoration-2 underline-offset-4" href={`mailto:${order.customer.email}`}>{order.customer.email}</a> : 'Deleted account'}</dd></div>
            <div className="print:hidden"><dt className="font-semibold">Payment</dt><dd>{PAYMENT[order.payment?.status] ?? 'None'}{order.payment?.card && <>, <span className="capitalize">{order.payment.card.brand}</span> ending {order.payment.card.last4}</>}{order.payment?.provider === 'demo' && <span className="block text-beet-soft">Practice payment, no real money</span>}</dd></div>
          </dl>
        </div>
        <div className="grid gap-8 print:hidden">
          <div className="rounded-3xl bg-sky p-6"><Receipt {...order} items={order.items.map((i) => ({ ...i, id: i.product }))} refunded={order.payment?.refundedAmount} /></div>
          {order.payment?.refunds.length > 0 && (
            <section>
              <h2 className="mb-2 text-2xl">Refunds</h2>
              <ul>{order.payment.refunds.map((r) => <li key={r.at + r.amount} className="flex justify-between gap-4 border-t border-beet-line py-2.5"><span>{r.reason || 'No reason given'}<span className="block text-sm text-beet-soft">{shortDate(r.at)}, {clock(r.at)}{r.status !== 'succeeded' && `, ${r.status === 'failed' ? 'failed' : 'on its way'}`}</span></span><b className={`nums ${r.status === 'failed' ? 'line-through' : ''}`}>{money(r.amount)}</b></li>)}</ul>
            </section>
          )}
        </div>
      </div>

      {order.payment && <RefundDialog order={order} dialog={refund} />}
      <dialog ref={sure} className="popup w-[min(92vw,28rem)] rounded-3xl bg-white p-7" aria-labelledby="cancel-order">
        <h2 id="cancel-order" className="text-4xl">Cancel {order.number}?</h2>
        <p className="mt-3">Everything goes back into stock and {order.customer?.name ?? 'the customer'} gets {money(order.total - (order.payment?.refundedAmount ?? 0))} back.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button look="danger" busy={advance.isPending} onClick={() => advance.mutate({ id, to: 'cancelled', done: 'Cancelled' }, { onSettled: () => sure.current?.close() })}>Cancel order</Button>
          <Button look="outline" onClick={() => sure.current.close()}>Keep it</Button>
        </div>
      </dialog>
    </>
  )
}
