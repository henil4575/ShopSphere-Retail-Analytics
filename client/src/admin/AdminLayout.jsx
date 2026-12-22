import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { Logo } from '../components/ui.jsx'

const tab = ({ isActive }) => `border-b-4 py-3 font-semibold ${isActive ? 'border-beet' : 'border-transparent hover:border-beet/30'}`

/** Yellow all the way across, so nobody mistakes the back of the store for the front. */
export function AdminLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-ticket md:sticky md:top-0 md:z-30 print:hidden">
        <div className="wrap flex flex-wrap items-center gap-x-8 pt-3 md:pt-0">
          <Link to="/admin" aria-label="Store overview" className="text-[1.1rem]"><Logo /></Link>
          <nav aria-label="Store" className="flex gap-x-6 max-md:order-last max-md:w-full sm:gap-x-8">
            <NavLink to="/admin" end className={tab}>Today</NavLink>
            <NavLink to="/admin/orders" className={tab}>Orders</NavLink>
            <NavLink to="/admin/stock" className={tab}>Stock</NavLink>
            <NavLink to="/admin/customers" className={tab}>Customers</NavLink>
          </nav>
          <Link to="/" className="ml-auto font-semibold underline decoration-2 underline-offset-4">Go to the shop</Link>
        </div>
      </header>
      <main className="wrap flex-1 pb-24 pt-10"><Outlet /></main>
      <ScrollRestoration />
    </div>
  )
}
