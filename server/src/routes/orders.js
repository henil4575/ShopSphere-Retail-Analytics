import { Router } from 'express'
import { z } from 'zod'
import { signedIn } from '../middleware/auth.js'
import { conflict, notFound } from '../middleware/errors.js'
import { validate } from '../middleware/validate.js'
import { Order } from '../models/index.js'
import { addItems } from '../services/cart.js'
import { cancelOrder, presentOrder } from '../services/orders.js'
import { id } from './schemas.js'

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

orders.post('/:number/problem', validate({
  body: z.object({ items: z.array(id).max(60).default([]), note: z.string().trim().min(1, 'Tell us what went wrong.').max(500) }),
}), async (req, res) => {
  const order = await mine(req)
  if (order.status !== 'delivered') throw conflict('You can tell us about a problem once the order has been delivered.')
  const { items, note } = req.valid.body
  order.problem = { note, items: items.filter((i) => order.items.some((line) => String(line.product) === i)), at: new Date() }
  await order.save()
  res.status(201).json({ order: await presentOrder(order) })
})

orders.post('/:number/reorder', async (req, res) => {
  const order = await mine(req)
  const { cart, skipped } = await addItems(req.user.id, order.items.map((i) => ({ product: i.product, qty: i.qty })))
  res.json({ cart, missing: order.items.filter((i) => skipped.includes(String(i.product))).map((i) => i.name) })
})
