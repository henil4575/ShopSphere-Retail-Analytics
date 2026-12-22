import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useTitle } from '../components/Layout.jsx'
import { useDebounced } from '../components/SearchBox.jsx'
import { Button, LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { PAYMENT, clock, dayName, dayOf, money, plural, shortDate, slotName } from '../lib/format.js'
import { useToast } from '../lib/toast.jsx'
import { Choices, NEXT, Pager, Search, StatusTag, useAdminList, useFilters } from './bits.jsx'

const FILTERS = [['', 'All'], ['placed', 'To pack'], ['packed', 'Packed'], ['on_the_way', 'On the way'], ['delivered', 'Delivered'], ['problem', 'Problems'], ['cancelled', 'Cancelled'], ['pending', 'Not paid']]

export function useAdvance() {
  const queries = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, to }) => api.post(`/admin/orders/${id}/status`, { status: to }),
    onSuccess: ({ order }, { done }) => toast(`${order.number}: ${done.toLowerCase()}`),
    onError: (err) => toast(err.message, 'bad'),
    onSettled: () => queries.invalidateQueries({ queryKey: ['admin'] }),
  })
}

function Row({ order }) {
  const advance = useAdvance()
  const next = NEXT[order.status]
  return (
    <motion.li layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: 60 }} transition={{ duration: 0.22 }} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-t border-beet-line py-4 lg:grid-cols-[8rem_1.3fr_1.5fr_10rem_6rem_9.5rem]">
      <Link to={`/admin/orders/${order.id}`} className="nums font-bold underline decoration-2 underline-offset-4">{order.number}</Link>
      <span className="min-w-0 max-lg:order-3"><b className="block truncate font-semibold">{order.customer?.name ?? 'Deleted account'}</b><span className="text-sm text-beet-soft">{plural(order.items, 'item')}{order.placedAt && `, ordered ${dayName(dayOf(order.placedAt), { short: true }).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())} ${clock(order.placedAt)}`}</span></span>
      <span className="max-lg:order-5"><span className="text-sm text-beet-soft lg:hidden">Deliver </span>{['delivered', 'cancelled'].includes(order.status) ? shortDate(`${order.slot.date}T12:00:00`) : slotName(order.slot)}</span>
      <span className="max-lg:row-start-1 max-lg:col-start-2 max-lg:justify-self-end">{order.problem ? <span className="inline-block rounded-full bg-tomato px-3 py-1 text-sm font-semibold text-white">Problem</span> : <StatusTag status={order.status} />}</span>
      <span className="nums font-semibold max-lg:order-4 max-lg:justify-self-end lg:text-right">{money(order.total)}{order.payment?.includes('refunded') && <span className="block text-sm font-normal text-tomato">{PAYMENT[order.payment]}</span>}</span>
      <span className="max-lg:order-6 lg:justify-self-end">{next && <Button size="sm" busy={advance.isPending} onClick={() => advance.mutate({ id: order.id, ...next })}>{next.label}</Button>}</span>
    </motion.li>
  )
}

export function AdminOrders() {
  useTitle('Orders')
  const toast = useToast()
  const [filters, set, search] = useFilters({ status: '', q: '', page: '' })
  const [text, setText] = useState(filters.q)
  const q = useDebounced(text.trim(), 250)
  useEffect(() => { if (q !== filters.q) set({ q }) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps -- only typing should move the filter
  const { data, error, refetch, isPlaceholderData } = useAdminList('orders', search, { refetchInterval: 15_000 })

  const download = async () => {
    try {
      const file = await api.get(`/admin/orders.csv?${search}`)
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: `shopsphere-orders-${dayOf(new Date())}.csv` })
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } catch (err) {
      toast(err.message, 'bad')
    }
  }

  if (error && !data) return <LoadError error={error} retry={refetch} />
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4"><h1 className="text-6xl sm:text-7xl">Orders</h1><Button look="outline" size="sm" onClick={download}>Download as a spreadsheet</Button></div>
      <div className="mb-6 mt-8 flex flex-wrap items-center justify-between gap-4">
        <Choices label="Show" value={filters.status} onChange={(status) => set({ status })} options={FILTERS} />
        <Search label="Order number, name or email" value={text} onChange={setText} />
      </div>
      {data?.total === 0 && <p className="border-t border-beet-line py-10 text-lg">{filters.q ? `Nothing matches “${filters.q}”.` : 'No orders here right now.'}</p>}
      <ul className={isPlaceholderData ? 'opacity-60' : ''}>
        <AnimatePresence initial={false} mode="popLayout">{data?.orders.map((o) => <Row key={o.id} order={o} />)}</AnimatePresence>
      </ul>
      <Pager data={data} noun="order" onPage={(page) => set({ page: String(page) })} />
    </>
  )
}
