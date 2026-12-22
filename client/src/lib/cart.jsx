import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'
import { useAuth } from './auth.jsx'
import { useToast } from './toast.jsx'

const STORE = 'shopsphere.basket'
const EMPTY = { lines: [], count: 0, subtotal: 0, deliveryFee: 0, total: 0, freeDeliveryOver: 3500, problems: false }
const DELIVERY = 499
export const MOST = 24

const readGuest = () => {
  try {
    const items = JSON.parse(localStorage.getItem(STORE))
    return Array.isArray(items) ? items.filter((i) => i.product && i.qty > 0) : []
  } catch {
    return []
  }
}
const writeGuest = (items) => (items.length ? localStorage.setItem(STORE, JSON.stringify(items)) : localStorage.removeItem(STORE))

/** Works the totals out again so the basket reacts before the server answers. */
export function withQty(cart, product, qty) {
  const known = cart.lines.find((l) => l.product.id === product.id)
  let lines = cart.lines
  if (qty <= 0) lines = lines.filter((l) => l !== known)
  else if (known) lines = lines.map((l) => (l === known ? { ...l, qty, lineTotal: l.product.price * qty, problem: l.problem === 'short' && qty <= l.inStock ? null : l.problem } : l))
  else lines = [...lines, { product, qty, inStock: product.left ?? MOST, problem: null, lineTotal: product.price * qty }]
  const subtotal = lines.filter((l) => l.problem !== 'gone').reduce((sum, l) => sum + l.lineTotal, 0)
  const deliveryFee = subtotal === 0 || subtotal >= cart.freeDeliveryOver ? 0 : DELIVERY
  return {
    ...cart, lines, subtotal, deliveryFee, total: subtotal + deliveryFee, count: lines.reduce((n, l) => n + l.qty, 0), problems: lines.some((l) => l.problem),
  }
}

const CartContext = createContext(null)
export const useCart = () => use(CartContext)

export function CartProvider({ children }) {
  const { user, ready } = useAuth()
  const queries = useQueryClient()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const key = useMemo(() => ['cart', user?.id ?? 'guest'], [user?.id])
  const waiting = useRef(new Map())
  const timer = useRef()
  const merged = useRef(null)

  const { data: cart = EMPTY, isLoading } = useQuery({
    queryKey: key,
    enabled: ready,
    queryFn: async () => {
      if (!user) {
        const items = readGuest()
        return items.length ? (await api.post('/cart/quote', { items })).cart : EMPTY
      }
      const guest = readGuest()
      if (guest.length && merged.current !== user.id) {
        merged.current = user.id
        const { cart: joined } = await api.post('/cart/merge', { items: guest })
        writeGuest([])
        return joined
      }
      return (await api.get('/cart')).cart
    },
  })

  const flush = useCallback(async () => {
    const changes = [...waiting.current]
    waiting.current.clear()
    try {
      let latest
      for (const [product, qty] of changes) latest = (await api.put(`/cart/items/${product}`, { qty })).cart
      // A newer click is already on its way, so its answer is the one to show.
      if (latest && !waiting.current.size) queries.setQueryData(key, latest)
    } catch (err) {
      toast(err.message, 'bad')
      queries.invalidateQueries({ queryKey: key })
    }
  }, [key, queries, toast])

  const setQty = useCallback((product, qty) => {
    qty = Math.max(0, Math.min(qty, product.left ?? MOST, MOST))
    queries.cancelQueries({ queryKey: key })
    const next = withQty(queries.getQueryData(key) ?? EMPTY, product, qty)
    queries.setQueryData(key, next)
    if (!user) return writeGuest(next.lines.map((l) => ({ product: l.product.id, qty: l.qty })))
    waiting.current.set(product.id, qty)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 220)
  }, [flush, key, queries, user])

  const addMany = useCallback((list) => {
    for (const { product, qty } of list) {
      const have = (queries.getQueryData(key) ?? EMPTY).lines.find((l) => l.product.id === product.id)?.qty ?? 0
      setQty(product, have + qty)
    }
  }, [key, queries, setQty])

  useEffect(() => () => clearTimeout(timer.current), [])

  const value = useMemo(() => ({
    cart, isLoading, open, setOpen, setQty, addMany,
    qtyOf: (id) => cart.lines.find((l) => l.product.id === id)?.qty ?? 0,
    /** Sends anything still queued, then re-reads the basket. Call before relying on the server's copy. */
    async sync() {
      clearTimeout(timer.current)
      if (waiting.current.size) await flush()
      return queries.refetchQueries({ queryKey: key })
    },
    replace: (next) => queries.setQueryData(key, next),
  }), [cart, isLoading, open, setQty, addMany, flush, queries, key])

  return <CartContext value={value}>{children}</CartContext>
}
