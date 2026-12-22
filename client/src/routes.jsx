import { createBrowserRouter } from 'react-router'
import { Layout } from './components/Layout.jsx'
import { Account, Details, Orders, Saved, SignIn, SignedInOnly } from './pages/Account.jsx'
import { Crashed, Help, NotFound } from './pages/Help.jsx'
import { Home } from './pages/Home.jsx'
import { Order } from './pages/Order.jsx'
import { Product } from './pages/Product.jsx'
import { Recipe, Recipes } from './pages/Recipes.jsx'
import { Shop } from './pages/Shop.jsx'

const Blank = () => <div className="h-screen" />
// Stripe and the store's back office are only downloaded by people who need them.
const admin = (name) => async () => ({ Component: (await import('./admin/index.jsx'))[name] })

export const router = createBrowserRouter([
  {
    Component: Layout,
    ErrorBoundary: Crashed,
    HydrateFallback: Blank,
    children: [
      { index: true, Component: Home },
      { path: 'shop/:aisle?', Component: Shop },
      { path: 'product/:slug', Component: Product },
      { path: 'recipes', Component: Recipes },
      { path: 'recipes/:slug', Component: Recipe },
      { path: 'help', Component: Help },
      { path: 'sign-in', Component: SignIn },
      { path: 'checkout', lazy: async () => ({ Component: (await import('./pages/Checkout.jsx')).Checkout }) },
      {
        Component: SignedInOnly,
        children: [
          { path: 'orders/:number', Component: Order },
          { path: 'account', Component: Account, children: [{ index: true, Component: Orders }, { path: 'saved', Component: Saved }, { path: 'details', Component: Details }] },
        ],
      },
      { path: '*', Component: NotFound },
    ],
  },
  {
    path: 'admin',
    element: <SignedInOnly role="admin" />,
    ErrorBoundary: Crashed,
    HydrateFallback: Blank,
    children: [{
      lazy: admin('AdminLayout'),
      children: [
        { index: true, lazy: admin('Overview') },
        { path: 'orders', lazy: admin('AdminOrders') },
        { path: 'orders/:id', lazy: admin('AdminOrder') },
        { path: 'stock', lazy: admin('Stock') },
        { path: 'customers', lazy: admin('Customers') },
      ],
    }],
  },
])
