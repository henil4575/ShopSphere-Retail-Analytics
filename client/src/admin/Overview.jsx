import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useTitle } from '../components/Layout.jsx'
import { Button, LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { count, dayAndMonth, money, plural, roundMoney, slotName } from '../lib/format.js'
import { useToast } from '../lib/toast.jsx'
import { Choices, Thumb } from './bits.jsx'
import { Bars, Trend, Week } from './charts.jsx'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const compactMoney = (cents) => (cents >= 1_000_000 ? `$${(cents / 100_000).toFixed(cents % 100_000 ? 1 : 0)}K` : roundMoney(cents))
const MEASURES = {
  revenue: { name: 'Revenue', format: money, big: roundMoney, axis: compactMoney, of: (d) => d.revenue },
  orders: { name: 'Orders', format: (n) => plural(n, 'order'), big: count, axis: count, of: (d) => d.orders },
  average: { name: 'Average order', format: money, big: money, axis: roundMoney, of: (d) => (d.orders ? Math.round(d.revenue / d.orders) : 0) },
}

export function useRestock() {
  const queries = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, change }) => api.post(`/admin/products/${id}/stock`, { change }),
    onSuccess: ({ stock }, { name }) => {
      toast(`${name}: ${stock} in stock now`)
      queries.invalidateQueries({ queryKey: ['admin'] })
      queries.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (err) => toast(err.message, 'bad'),
  })
}

function LowStock({ product }) {
  const [amount, setAmount] = useState(String(Math.max(6, product.reorderAt * 2 - product.stock)))
  const restock = useRestock()
  return (
    <motion.li layout exit={{ opacity: 0, x: 40 }} className="flex items-center gap-3 border-t border-beet-line py-3">
      <Thumb src={product.image} />
      <div className="min-w-0 flex-1 leading-snug"><b className="block truncate">{product.name}</b><span className={product.stock ? '' : 'font-semibold text-tomato'}>{product.stock ? `${product.stock} left` : 'Sold out'}</span></div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (Number(amount) > 0) restock.mutate({ id: product.id, name: product.name, change: Number(amount) }) }}>
        <input aria-label={`How many ${product.name} came in`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 5))} className="nums h-10 w-16 rounded-full border-2 border-beet-line text-center" />
        <Button type="submit" size="sm" busy={restock.isPending}>Add</Button>
      </form>
    </motion.li>
  )
}

const Change = ({ value, upIsGood = true }) => {
  if (value === null) return <span className="text-sm text-beet-soft">Nothing to compare yet</span>
  if (!value) return <span className="text-sm text-beet-soft">No change</span>
  return <span className={`text-sm font-semibold ${value > 0 === upIsGood ? 'text-leaf' : 'text-tomato'}`}>{value > 0 ? 'Up' : 'Down'} {Math.abs(value)}%</span>
}

/** A van drawn as the crates it can carry. */
function Van({ van }) {
  return (
    <li className="border-t border-beet/15 py-3">
      <div className="flex justify-between gap-4"><b>{slotName(van)}</b><span className="nums">{van.orders} of {van.capacity}</span></div>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {Array.from({ length: Math.max(van.capacity, van.orders) }, (_, i) => (
          <motion.i key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26, delay: 0.1 + i * 0.025 }} className={`h-4 flex-1 rounded-[3px] ${i < van.orders ? 'bg-beet' : 'bg-white'}`} />
        ))}
      </div>
    </li>
  )
}

export function Overview() {
  useTitle('Today at the store')
  const [days, setDays] = useState('30')
  const [measure, setMeasure] = useState('revenue')
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['admin', 'overview', days], queryFn: () => api.get(`/admin/overview?days=${days}`), placeholderData: keepPreviousData, refetchInterval: 20_000,
  })
  if (error && !data) return <LoadError error={error} retry={refetch} />
  if (!data) return <div className="h-[70vh]" />
  const { floor, sales } = data
  const { placed, packed, on_the_way: out } = floor.queue
  const m = MEASURES[measure]
  const sold = sales.byAisle.reduce((n, a) => n + a.revenue, 0)

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-6xl sm:text-8xl">{placed ? `${plural(placed, 'order')} to pack` : 'Nothing to pack'}</h1>
          <p className="mt-4 text-lg">
            <Link className="underline decoration-2 underline-offset-4" to="/admin/orders?status=packed">{packed} packed</Link> and waiting for a van,{' '}
            <Link className="underline decoration-2 underline-offset-4" to="/admin/orders?status=on_the_way">{out} out</Link> for delivery.
            {floor.problems > 0 && <> <Link className="font-semibold text-tomato underline decoration-2 underline-offset-4" to="/admin/orders?status=problem">{plural(floor.problems, 'customer')} had a problem.</Link></>}
          </p>
        </div>
        {placed > 0 && <Button size="lg" to="/admin/orders?status=placed">Start packing</Button>}
      </div>

      <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-2">
        <section className="self-start rounded-3xl bg-sky p-6 sm:p-8">
          <h2 className="mb-4 text-3xl">Next vans</h2>
          {floor.nextVans.length ? <ul>{floor.nextVans.map((v) => <Van key={v.date + v.window} van={v} />)}</ul> : <p>No deliveries booked.</p>}
        </section>
        <section className="sm:py-8">
          <div className="mb-4 flex items-baseline justify-between"><h2 className="text-3xl">Running low</h2><Link to="/admin/stock?show=low" className="font-semibold underline decoration-2 underline-offset-4">See all</Link></div>
          {floor.lowStock.length
            ? <ul><AnimatePresence initial={false}>{floor.lowStock.slice(0, 6).map((p) => <LowStock key={p.id} product={p} />)}</AnimatePresence></ul>
            : <p>Every shelf has enough on it.</p>}
        </section>
      </div>

      <section className={`mt-20 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 className="text-5xl">Sales</h2><p className="mt-2 text-beet-soft">Compared with the {days} days before</p></div>
          <Choices label="Time range" value={days} onChange={setDays} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} />
        </div>

        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4" role="group" aria-label="What the chart shows">
          {Object.entries(MEASURES).map(([key, { name, big }]) => (
            <button key={key} type="button" aria-pressed={measure === key} onClick={() => setMeasure(key)} className={`border-t-4 pt-3 text-left transition-colors ${measure === key ? 'border-beet' : 'border-beet-line hover:border-beet/40'}`}>
              <span className="block font-medium">{name}</span>
              <span className="my-1 block text-3xl font-bold tracking-tight sm:text-4xl">{big(sales.totals[key])}</span>
              <Change value={sales.change[key]} />
            </button>
          ))}
          <div className="border-t-4 border-beet-line pt-3">
            <span className="block font-medium">Refunded</span>
            <span className="my-1 block text-3xl font-bold tracking-tight sm:text-4xl">{roundMoney(sales.totals.refunded)}</span>
            <Change value={sales.change.refunded} upIsGood={false} />
          </div>
        </div>
        <div className="mt-6">
          <Trend points={sales.series.map((d) => ({ key: d.date, value: m.of(d) }))} name={`${m.name} per day over the last ${sales.days} days`} format={m.format} axis={m.axis} label={dayAndMonth} />
        </div>
        <details className="mt-3">
          <summary className="w-fit font-medium underline decoration-2 underline-offset-4">Show the numbers as a table</summary>
          <div className="mt-4 max-h-80 overflow-y-auto">
            <table className="nums w-full max-w-xl text-left">
              <thead className="sticky top-0 bg-white"><tr>{['Day', 'Revenue', 'Orders', 'Average order'].map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}</tr></thead>
              <tbody>{sales.series.toReversed().map((d) => <tr key={d.date} className="border-t border-beet-line"><td className="py-2">{dayAndMonth(d.date)}</td><td>{money(d.revenue)}</td><td>{d.orders}</td><td>{money(MEASURES.average.of(d))}</td></tr>)}</tbody>
            </table>
          </div>
        </details>

        <div className="mt-16 grid grid-cols-1 gap-x-14 gap-y-16 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <h3 className="mb-6 text-3xl">Revenue by aisle</h3>
            <Bars rows={sales.byAisle.map((a) => ({ ...a, value: a.revenue }))} format={roundMoney} detail={(a) => `${plural(a.units, 'item')} sold, ${Math.round((a.revenue / sold) * 100)}% of groceries`} />
          </div>
          <div>
            <h3 className="mb-6 text-3xl">Orders by weekday</h3>
            <Week days={sales.byWeekday.map((d) => ({ name: WEEKDAYS[d.day - 1], value: d.orders }))} noun={(n) => plural(n, 'order')} />
          </div>
        </div>

        <h3 className="mb-4 mt-20 text-3xl">Best sellers</h3>
        <ol className="grid grid-cols-1 gap-x-14 lg:grid-cols-2 lg:[grid-auto-flow:column] lg:[grid-template-rows:repeat(4,auto)]">
          {sales.topProducts.map((p, i) => (
            <li key={p.id} className="border-t border-beet-line">
              <Link to={`/product/${p.slug}`} className="flex items-center gap-4 py-2.5 hover:bg-beet-wash">
                <span className="display w-6 text-2xl">{i + 1}</span><Thumb src={p.image} className="size-14" />
                <span className="min-w-0 flex-1 leading-snug"><b className="block truncate">{p.name}</b><span className="nums text-beet-soft">{count(p.units)} sold</span></span>
                <span className="nums font-semibold">{money(p.revenue)}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
