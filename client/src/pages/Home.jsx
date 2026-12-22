import { AnimatePresence, motion } from 'motion/react'
import { Suspense, lazy, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { RecipeBuyer } from '../components/RecipeBuyer.jsx'
import { EmptyShelf, Shelf, Stepper, Ticket } from '../components/Shelf.jsx'
import { Button } from '../components/ui.jsx'
import { useAisles, useTitle } from '../components/Layout.jsx'
import { nextOpenSlot, useOptions, useProducts, useRecipes } from '../lib/data.js'
import { MONTHS, dayAndMonth, dayName, slotName, windowName } from '../lib/format.js'
import { shopMonth } from '../lib/season.js'

// The physics arrives after the words, so the page can be read and used straight away.
const Tumble = lazy(() => import('../components/Tumble.jsx').then((m) => ({ default: m.Tumble })))

/** The label that follows a piece of fruit around once you have tapped it. */
function FruitLabel({ product, fruit }) {
  const box = useRef(null)
  useLayoutEffect(() => {
    fruit.follow(() => {
      const { x, y, r, width } = fruit.where()
      const half = box.current.offsetWidth / 2
      box.current.style.transform = `translate(${Math.max(half + 8, Math.min(width - half - 8, x)) - half}px, ${Math.max(8, y - r - box.current.offsetHeight - 14)}px)`
    })
    return () => fruit.follow(null)
  }, [fruit])
  return (
    <div ref={box} data-over className="absolute left-0 top-0 z-20">
      <motion.div initial={{ scale: 0.6, opacity: 0, y: 16 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 26 }} className="origin-bottom rounded-2xl bg-white p-4 shadow-[0_14px_30px_-12px_rgb(20_60_90/0.55)]">
        <Link to={`/product/${product.slug}`} className="block font-semibold hover:underline">{product.name}</Link>
        <p className="mb-2 text-sm text-beet-soft">{product.size}</p>
        <div className="flex items-center gap-4"><Ticket product={product} /><Stepper product={product} /></div>
      </motion.div>
    </div>
  )
}

function Hero({ products }) {
  const { data } = useOptions()
  const slot = nextOpenSlot(data?.days)
  const [picked, setPicked] = useState(null)
  const onPick = useCallback((slug, fruit) => setPicked(slug ? { slug, fruit, id: Math.random() } : null), [])
  const product = picked && products.find((p) => p.slug === picked.slug)

  return (
    <section className="relative isolate h-[min(calc(100svh-7.5rem),50rem)] min-h-[38rem] touch-pan-y select-none overflow-hidden bg-sky">
      <Suspense><Tumble onPick={onPick} /></Suspense>
      <div className="wrap pointer-events-none relative z-10 pt-[clamp(2rem,7vh,5rem)] [&_a]:pointer-events-auto">
        <h1 className="text-[clamp(3.4rem,10.2vw,9.4rem)] leading-[0.84]">
          {['The corner', 'store, without', 'the corners.'].map((line) => <span key={line} className="block"><span data-solid="type" className="inline-block whitespace-nowrap">{line}</span></span>)}
        </h1>
        <div data-solid className="mt-7 w-fit max-w-[25rem] sm:mt-9">
          <p className="text-lg leading-snug">Fresh food and cupboard staples, brought to your door in the two hours you pick.</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button to="/shop" size="lg">Fill a basket</Button>
            {slot && <p className="text-sm font-medium leading-tight">Next delivery<br /><b>{slotName(slot)}</b></p>}
          </div>
        </div>
      </div>
      <AnimatePresence>{product && <FruitLabel key={picked.id} product={product} fruit={picked.fruit} />}</AnimatePresence>
    </section>
  )
}

function AisleBalls() {
  const aisles = useAisles()
  return (
    <section aria-labelledby="aisles" className="wrap pt-16">
      <h2 id="aisles" className="text-5xl sm:text-6xl">Pick an aisle</h2>
      <ul className="no-bar -mx-5 mt-8 flex snap-x scroll-px-5 gap-5 overflow-x-auto px-5 pb-4 pt-6 lg:mx-0 lg:justify-between lg:gap-4 lg:overflow-visible lg:px-0">
        {aisles.map((a) => (
          <li key={a.slug} className="w-36 shrink-0 snap-start sm:w-40 lg:w-auto lg:flex-1">
            <Link to={`/shop/${a.slug}`} className="group block text-center">
              <span className="relative block aspect-square rounded-full" style={{ background: a.tint }}>
                <img src={`/products/${a.cover}.webp`} alt="" loading="lazy" className="photo absolute inset-x-0 bottom-[6%] mx-auto w-[88%] transition-transform duration-300 ease-[cubic-bezier(0.3,1.6,0.5,1)] group-hover:-translate-y-3 group-hover:scale-105" />
              </span>
              <span className="mt-3 block text-lg font-semibold leading-tight">{a.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Row({ title, note, products, loading, more }) {
  if (!loading && !products?.length) return null
  return (
    <section className="pt-16">
      <div className="wrap mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div><h2 className="text-5xl sm:text-6xl">{title}</h2>{note && <p className="mt-3 max-w-xl text-lg">{note}</p>}</div>
        {more && <Button to={more.to} look="outline">{more.text}</Button>}
      </div>
      {loading ? <EmptyShelf count={4} /> : <Shelf products={products.slice(0, 4)} />}
    </section>
  )
}

function DeliveryBoard() {
  const { data } = useOptions()
  const days = data?.days.slice(0, 4) ?? []
  return (
    <section id="times" className="bg-ticket" aria-labelledby="van">
      <div className="wrap grid gap-10 py-16 lg:grid-cols-[1fr_1.5fr] lg:items-center">
        <div>
          <h2 id="van" className="text-5xl sm:text-6xl">When we’re out driving</h2>
          <p className="mt-4 max-w-md text-lg">These are the real gaps on the van right now. Pick yours at checkout. Delivery is $4.99, or free once your basket passes $35.</p>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Open delivery times">
          <table className="w-full min-w-[34rem] border-separate border-spacing-1.5">
            <thead><tr><td />{days.map((d) => <th key={d.date} scope="col" className="pb-1 text-left font-semibold">{dayName(d.date, { short: true })}<span className="block text-sm font-normal">{dayAndMonth(d.date)}</span></th>)}</tr></thead>
            <tbody>
              {days[0]?.windows.map((w, i) => (
                <tr key={w.window}>
                  <th scope="row" className="whitespace-nowrap pr-3 text-left text-sm font-medium">{windowName(w.window)}</th>
                  {days.map((d) => {
                    const cell = d.windows[i]
                    return <td key={d.date} className={`rounded-full px-4 py-2 text-sm font-medium ${cell.open ? 'bg-white' : 'text-beet/75'}`}>{d.closed ? 'Closed' : cell.open ? (cell.left < 5 ? `${cell.left} left` : 'Open') : cell.left ? 'Gone' : 'Full'}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

export function Home() {
  useTitle()
  const { data, isLoading } = useProducts('limit=100')
  const { data: food } = useRecipes()
  const all = data?.products ?? []
  const month = shopMonth()
  const season = all.filter((p) => p.available && p.season.includes(month))
  const offers = all.filter((p) => p.wasPrice)

  return (
    <>
      <Hero products={all} />
      <AisleBalls />
      <Row title={`Good in ${MONTHS[month - 1]}`} note="What’s being picked right now, so it’s cheap and it tastes of something." products={season} loading={isLoading} more={{ to: '/shop?season=1', text: `See all ${season.length || ''}` }} />
      {food && <RecipeBuyer recipes={food.recipes} />}
      <Row title="Cheaper this week" products={offers} loading={isLoading} />
      <DeliveryBoard />
    </>
  )
}
