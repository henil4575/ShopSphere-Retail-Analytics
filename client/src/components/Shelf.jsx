import { AnimatePresence, motion } from 'motion/react'
import { useRef } from 'react'
import { Link, useHref, useViewTransitionState } from 'react-router'
import { useCart } from '../lib/cart.jsx'
import { throwIntoBasket } from '../lib/fly.js'
import { money, unitPrice } from '../lib/format.js'
import { shopMonth } from '../lib/season.js'
import { Icon } from './ui.jsx'

/** Plus button that opens out into a stepper once something is in the basket. */
export function Stepper({ product, imageRef, size = 'md', wide = false }) {
  const { qtyOf, setQty } = useCart()
  const qty = qtyOf(product.id)
  const most = product.left ?? 24
  const box = size === 'lg' ? 'h-14 min-w-14' : 'h-11 min-w-11'
  const face = 'bg-beet text-white hover:bg-[#64182f]'

  const add = () => {
    setQty(product, qty + 1)
    throwIntoBasket(imageRef?.current)
  }

  if (!product.available) return <span className="flex h-11 items-center text-sm font-medium text-beet-soft">Sold out</span>
  return (
    <motion.div layout transition={{ type: 'spring', stiffness: 520, damping: 36 }} className={`flex w-fit items-center overflow-hidden rounded-full bg-beet text-white ${box} ${wide ? 'max-sm:w-full max-sm:justify-between' : ''}`} style={{ borderRadius: 999 }}>
      <AnimatePresence initial={false} mode="popLayout">
        {qty > 0 && (
          <motion.div key="open" className={`flex items-center ${wide ? 'max-sm:flex-1 max-sm:justify-between' : ''}`} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 14 }}>
            <button type="button" onClick={() => setQty(product, qty - 1)} aria-label={`Remove one ${product.name}`} className={`grid place-items-center rounded-full ${box} ${face}`}><Icon name="minus" className="size-5" /></button>
            <motion.span key={qty} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="nums min-w-6 text-center font-bold" aria-label={`${qty} in your basket`}>{qty}</motion.span>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button layout="position" type="button" onClick={add} disabled={qty >= most} aria-label={qty ? `Add another ${product.name}` : `Add ${product.name} to basket`} className={`grid place-items-center gap-2 rounded-full disabled:opacity-40 ${box} ${face} ${size === 'lg' && !qty ? 'grid-flow-col !px-7 font-semibold' : ''} ${wide && !qty ? 'max-sm:w-full max-sm:grid-flow-col max-sm:content-center max-sm:justify-center max-sm:font-semibold' : ''}`}>
        {size === 'lg' && !qty && <span>Add to basket</span>}
        {wide && !qty && <span className="sm:hidden">Add</span>}
        <Icon name="plus" className="size-5" />
      </motion.button>
    </motion.div>
  )
}

/** The paper label clipped to the front of the shelf. Yellow means it costs less than usual. */
export function Ticket({ product, big = false }) {
  const offer = product.wasPrice
  return (
    <span className={`nums inline-flex flex-col ${offer ? 'bg-ticket' : 'bg-white'} ${big ? 'px-5 pb-3 pt-3.5' : 'px-3 pb-1.5 pt-2'} rounded-[3px] shadow-[0_1px_0_1px_rgb(75_15_35/0.12),0_5px_8px_-4px_rgb(75_15_35/0.35)]`}>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className={`display ${big ? 'text-5xl' : 'text-[1.7rem]'}`}>{money(product.price)}</span>
        {offer && <s className={`font-medium ${big ? 'text-lg' : 'text-sm'}`}><span className="sr-only">was </span>{money(product.wasPrice)}</s>}
      </span>
      <span className={`${big ? 'mt-1 text-sm' : 'text-[0.78rem] leading-tight'} text-beet-soft ${offer ? '!text-beet' : ''}`}>{unitPrice(product.perUnit) || product.size}</span>
    </span>
  )
}

export function Callout({ product }) {
  if (!product.available) return null
  if (product.left) return <span className="sticker bg-tomato text-[0.95rem] text-white">Last {product.left}</span>
  if (product.season.includes(shopMonth())) return <span className="sticker bg-leaf text-[0.95rem] text-white">In season</span>
  return null
}

function Tile({ product, motionKey }) {
  const image = useRef(null)
  const to = `/product/${product.slug}`
  const travelling = useViewTransitionState(useHref(to))
  return (
    <motion.li
      layout={motionKey ? 'position' : false} initial={false} exit={{ opacity: 0, scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 380, damping: 36 }} className="group relative flex flex-col"
    >
      <Link to={to} viewTransition className="block" tabIndex={-1} aria-hidden="true">
        <span className="relative block aspect-square" style={{ background: product.category?.tint }}>
          <img
            ref={image} src={product.image} alt="" loading="lazy" width="800" height="800"
            style={travelling ? { viewTransitionName: 'product-photo' } : undefined}
            className={`photo absolute inset-0 size-full ${product.available ? '' : 'opacity-45 grayscale'}`}
          />
          <span className="absolute left-3 top-4 sm:left-4"><Callout product={product} /></span>
        </span>
      </Link>
      {/* The front edge of the shelf runs unbroken from one product to the next. */}
      <span className="h-3 bg-beet/85" />
      <div className="relative z-10 -mt-6 grid flex-1 content-start gap-x-2 px-3 pb-9 sm:grid-cols-[1fr_auto] sm:px-4">
        <span className="min-w-0"><Ticket product={product} /></span>
        <div className="pt-3 max-sm:order-last sm:pt-9"><Stepper product={product} imageRef={image} wide /></div>
        <div className="min-w-0 pt-3 sm:col-span-2 sm:-mt-1">
          <h3 className="font-sans text-base font-semibold leading-snug tracking-normal">
            <Link to={to} viewTransition className="decoration-2 underline-offset-4 hover:underline">{product.name}</Link>
          </h3>
          <p className="text-sm text-beet-soft">{product.size}</p>
        </div>
      </div>
    </motion.li>
  )
}

export function Shelf({ products, animated = false, label, className = 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4' }) {
  return (
    <ul className={`grid ${className}`} aria-label={label}>
      <AnimatePresence mode="popLayout" initial={false}>
        {products.map((p) => <Tile key={p.id} product={p} motionKey={animated} />)}
      </AnimatePresence>
    </ul>
  )
}

export function EmptyShelf({ count = 8, className = 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4' }) {
  return (
    <ul className={`grid ${className}`} aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <div className="aspect-square bg-beet-wash" />
          <div className="h-3 bg-beet-line" />
          <div className="waiting space-y-2 px-4 pb-10 pt-4"><div className="h-7 w-20 rounded bg-beet-line" /><div className="h-4 w-32 rounded bg-beet-line" /></div>
        </li>
      ))}
    </ul>
  )
}
