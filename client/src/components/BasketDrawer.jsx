import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router'
import { useCart } from '../lib/cart.jsx'
import { money } from '../lib/format.js'
import { Roller } from './Roller.jsx'
import { Stepper } from './Shelf.jsx'
import { Button, Icon } from './ui.jsx'

export function FreeDelivery({ cart }) {
  const short = cart.freeDeliveryOver - cart.subtotal
  return (
    <div>
      <p className="mb-2 font-medium">{short > 0 ? <>Add <b className="nums">{money(short)}</b> more and delivery is free.</> : 'Delivery is free on this one.'}</p>
      <Roller at={cart.subtotal / cart.freeDeliveryOver} tone={short > 0 ? 'bg-beet' : 'bg-leaf'} />
    </div>
  )
}

export function Totals({ cart }) {
  const row = 'nums flex justify-between'
  return (
    <dl className="space-y-1">
      <div className={row}><dt>Groceries</dt><dd>{money(cart.subtotal)}</dd></div>
      <div className={row}><dt>Delivery</dt><dd>{cart.deliveryFee ? money(cart.deliveryFee) : 'Free'}</dd></div>
      <div className={`${row} display pt-2 text-3xl`}><dt>Total</dt><dd>{money(cart.total)}</dd></div>
    </dl>
  )
}

export function BasketLine({ line, onNavigate }) {
  const { setQty } = useCart()
  const { product, qty, problem, inStock } = line
  return (
    <motion.li layout initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }} className="flex gap-4 py-4">
      <Link to={`/product/${product.slug}`} onClick={onNavigate} className="size-20 shrink-0 rounded-lg" style={{ background: product.category?.tint }} tabIndex={-1} aria-hidden="true">
        <img src={product.image} alt="" className={`size-full object-contain ${problem === 'gone' ? 'opacity-40 grayscale' : ''}`} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-3">
          <Link to={`/product/${product.slug}`} onClick={onNavigate} className="font-semibold leading-snug hover:underline">{product.name}</Link>
          <span className={`nums font-semibold ${problem === 'gone' ? 'line-through' : ''}`}>{money(line.lineTotal)}</span>
        </div>
        <p className="text-sm text-beet-soft">{product.size}</p>
        <div className="mt-2 flex items-center justify-between gap-3">
          {problem === 'gone'
            ? <span className="font-medium text-tomato">Sold out</span>
            : <Stepper product={{ ...product, available: true, left: Math.min(inStock || 24, 24) }} />}
          {problem === 'short' && <button type="button" className="text-sm font-medium text-tomato underline" onClick={() => setQty({ ...product, left: inStock }, inStock)}>Only {inStock} left. Take {inStock}</button>}
          {(problem === 'gone' || (qty > 1 && !problem)) && <button type="button" onClick={() => setQty(product, 0)} className="text-sm text-beet-soft underline underline-offset-4 hover:text-beet">Remove</button>}
        </div>
      </div>
    </motion.li>
  )
}

export function BasketDrawer() {
  const { cart, open, setOpen } = useCart()
  const dialog = useRef(null)
  const { pathname } = useLocation()

  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal()
    if (!open && dialog.current.open) dialog.current.close()
  }, [open])
  useEffect(() => setOpen(false), [pathname, setOpen])

  const close = () => setOpen(false)
  return (
    <dialog ref={dialog} className="drawer bg-white" aria-label="Your basket" onClose={close} onClick={(e) => e.target === dialog.current && close()}>
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between px-6 pb-3 pt-6">
          <h2 className="text-4xl">Your basket</h2>
          <button type="button" onClick={close} aria-label="Close basket" className="grid size-11 place-items-center rounded-full hover:bg-beet-wash"><Icon name="close" /></button>
        </header>
        {cart.lines.length === 0 ? (
          <div className="grid flex-1 content-center justify-items-center gap-5 px-8 pb-20 text-center">
            <img src="/products/hero/lemon.webp" alt="" className="w-24 -rotate-12" />
            <p className="max-w-64">Nothing in here yet. Bread and milk are usually a good start.</p>
            <Button to="/shop" onClick={close}>Go to the shelves</Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y-2 divide-beet-wash overflow-y-auto overflow-x-hidden px-6">
              <AnimatePresence initial={false}>
                {cart.lines.map((line) => <BasketLine key={line.product.id} line={line} onNavigate={close} />)}
              </AnimatePresence>
            </ul>
            <footer className="space-y-5 bg-sky px-6 pb-6 pt-5">
              <FreeDelivery cart={cart} />
              <Totals cart={cart} />
              {cart.problems
                ? <p className="font-medium text-tomato">Something above has run low. Sort that out and you can check out.</p>
                : <Button to="/checkout" size="lg" className="w-full" onClick={close}>Check out</Button>}
            </footer>
          </>
        )}
      </div>
    </dialog>
  )
}
