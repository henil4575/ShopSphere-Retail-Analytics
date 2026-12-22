import { Router } from 'express'
import { z } from 'zod'
import { signedIn } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { addItems, getCart, priceLines, setItem } from '../services/cart.js'
import { cartItems, id } from './schemas.js'

export const cart = Router()

// Prices a basket that only exists in the browser, for shoppers who have not signed in.
cart.post('/quote', validate({ body: z.object({ items: cartItems.or(z.array(z.never())) }) }), async (req, res) => {
  res.json({ cart: await priceLines(req.valid.body.items) })
})

cart.use(signedIn)
cart.get('/', async (req, res) => res.json({ cart: await getCart(req.user.id) }))

cart.put('/items/:product', validate({ params: z.object({ product: id }), body: z.object({ qty: z.number().int().min(0).max(99) }) }), async (req, res) => {
  res.json({ cart: await setItem(req.user.id, req.valid.params.product, req.valid.body.qty) })
})

cart.post('/items', validate({ body: z.object({ items: cartItems }) }), async (req, res) => {
  res.json(await addItems(req.user.id, req.valid.body.items))
})

// After signing in: whichever quantity is larger wins, so nothing is lost or doubled.
cart.post('/merge', validate({ body: z.object({ items: cartItems }) }), async (req, res) => {
  res.json(await addItems(req.user.id, req.valid.body.items, { keepLarger: true }))
})
