import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { useEffect } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useCart } from '../lib/cart.jsx'
import { money } from '../lib/format.js'
import { BasketDrawer } from './BasketDrawer.jsx'
import { SearchBox } from './SearchBox.jsx'
import { Icon, Logo } from './ui.jsx'

export const useAisles = () => useQuery({ queryKey: ['aisles'], queryFn: () => api.get('/aisles'), staleTime: 300_000 }).data?.aisles ?? []

function BasketButton() {
  const { cart, setOpen } = useCart()
  return (
    <button type="button" data-basket onClick={() => setOpen(true)} aria-label={`Open basket, ${cart.count} items, ${money(cart.total)}`} className="flex h-12 items-center gap-2.5 rounded-full bg-beet px-4 font-semibold sm:pr-5 text-white hover:bg-[#64182f]">
      <span className="relative">
        <Icon name="basket" />
        {cart.count > 0 && <motion.span key={cart.count} initial={{ scale: 1.7 }} animate={{ scale: 1 }} className="nums absolute -right-2 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-ticket px-1 text-xs font-bold text-beet">{cart.count}</motion.span>}
      </span>
      <span className={`nums ${cart.count ? '' : 'max-sm:sr-only'}`}>{cart.count ? money(cart.subtotal) : 'Basket'}</span>
    </button>
  )
}

function Header() {
  const aisles = useAisles()
  const { user } = useAuth()
  const link = ({ isActive }) => `relative whitespace-nowrap py-3 font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:rounded-full after:transition-transform ${isActive ? 'after:bg-beet' : 'after:scale-x-0 after:bg-beet/40 hover:after:scale-x-100'}`
  return (
    // On a phone only the top row stays put; search and aisles scroll away with the page.
    <header className="bg-white max-md:contents md:sticky md:top-0 md:z-30">
      <div className="bg-white max-md:sticky max-md:top-0 max-md:z-30">
        <div className="wrap flex items-center gap-x-3 pb-3 pt-4 sm:gap-x-5 md:pb-0">
          <Link to="/" aria-label="ShopSphere home" className="text-[1.1rem] sm:text-[1.35rem]"><Logo /></Link>
          <SearchBox className="max-w-xl flex-1 max-md:hidden" />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link to={user ? '/account' : '/sign-in'} className="flex h-12 items-center gap-2 rounded-full px-2.5 font-medium hover:bg-beet-wash sm:px-4">
              <Icon name="person" /><span className="max-w-32 truncate max-sm:sr-only">{user ? user.name.split(' ')[0] : 'Sign in'}</span>
            </Link>
            <BasketButton />
          </div>
        </div>
      </div>
      <SearchBox className="wrap md:hidden" />
      <nav aria-label="Aisles" className="border-b-2 border-beet-wash">
        <div className="wrap no-bar flex gap-6 overflow-x-auto sm:gap-7">
          <NavLink to="/shop" end className={link}>Everything</NavLink>
          {aisles.map((a) => <NavLink key={a.slug} to={`/shop/${a.slug}`} className={link}>{a.name}</NavLink>)}
          <NavLink to="/recipes" className={(s) => `${link(s)} sm:ml-auto`}>Recipes</NavLink>
          {user?.role === 'admin' && <NavLink to="/admin" className={link}>Run the store</NavLink>}
        </div>
      </nav>
    </header>
  )
}

function Footer() {
  const aisles = useAisles()
  const list = 'space-y-2 [&_a:hover]:underline [&_a]:decoration-2 [&_a]:underline-offset-4'
  return (
    <footer className="mt-auto bg-beet text-white">
      <div className="wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div>
          <span className="sticker bg-ticket text-3xl text-beet">ShopSphere</span>
          <p className="mt-6 max-w-sm">A small grocery store that comes to you. We buy from people we can call, and we pack every order by hand.</p>
        </div>
        <nav aria-label="Aisles in the footer"><h2 className="mb-3 text-xl">Aisles</h2><ul className={list}>{aisles.map((a) => <li key={a.slug}><Link to={`/shop/${a.slug}`}>{a.name}</Link></li>)}</ul></nav>
        <nav aria-label="Your account"><h2 className="mb-3 text-xl">Yours</h2><ul className={list}><li><Link to="/account">Orders</Link></li><li><Link to="/account/saved">Saved things</Link></li><li><Link to="/account/details">Your details</Link></li></ul></nav>
        <nav aria-label="Help"><h2 className="mb-3 text-xl">Help</h2><ul className={list}><li><Link to="/help#delivery">Delivery</Link></li><li><Link to="/help#refunds">Refunds</Link></li><li><Link to="/help#missing">If something runs out</Link></li><li><Link to="/recipes">Recipes</Link></li></ul></nav>
      </div>
    </footer>
  )
}

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} | ShopSphere` : 'ShopSphere | Groceries, brought round' }, [title])
}

export function Layout() {
  const { hash, pathname } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [hash, pathname])
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="fixed left-4 top-2 z-50 -translate-y-20 rounded-full bg-ticket px-5 py-3 font-semibold focus:translate-y-0">Skip to the groceries</a>
      <Header />
      <main id="main" className="flex-1" tabIndex={-1}><Outlet /></main>
      <Footer />
      <BasketDrawer />
      <ScrollRestoration />
    </div>
  )
}
