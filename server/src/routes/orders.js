import { Router } from 'express'
import { signedIn } from '../middleware/auth.js'
import { notFound } from '../middleware/errors.js'
import { Order } from '../models/index.js'
import { addItems } from '../services/cart.js'
import { cancelOrder, presentOrder } from '../services/orders.js'

export const orders = Router()
orders.use(signedIn)

const mine = async (req) => {
  const order = await Order.findOne({ number: req.params.number, user: req.user.id })
  if (!order) throw notFound('We cannot find that order in your account.')
  return order
}

orders.get('/', async (req, res) => {
  const list = await Order.find({ user: req.user.id, placedAt: { $exists: true } }).sort('-placedAt').limit(50)
  res.json({ orders: await Promise.all(list.map(presentOrder)) })
})

orders.get('/:number', async (req, res) => res.json({ order: await presentOrder(await mine(req)) }))

orders.post('/:number/cancel', async (req, res) => {
  const order = await cancelOrder(await mine(req), { note: 'Cancelled by the customer', by: req.user.id })
  res.json({ order: await presentOrder(order) })
})

orders.post('/:number/reorder', async (req, res) => {
  const order = await mine(req)
  const { cart, skipped } = await addItems(req.user.id, order.items.map((i) => ({ product: i.product, qty: i.qty })))
  res.json({ cart, missing: order.items.filter((i) => skipped.includes(String(i.product))).map((i) => i.name) })
})
