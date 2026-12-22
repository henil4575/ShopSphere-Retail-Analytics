import { transaction } from '../db.js'
import { conflict, notFound } from '../middleware/errors.js'
import { NEXT_STATUS, Order, Payment, Product } from '../models/index.js'
import { refundOrder } from './payments.js'

/** An order the way its owner sees it. */
export async function presentOrder(order) {
  const [payment, products] = await Promise.all([
    Payment.findOne({ order: order.id }),
    Product.find({ _id: { $in: order.items.map((i) => i.product) } }).select('slug image category').populate('category', 'tint'),
  ])
  const byId = new Map(products.map((p) => [p.id, p]))
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    items: order.items.map((i) => {
      const p = byId.get(String(i.product))
      return {
        product: String(i.product), name: i.name, size: i.size, price: i.price, qty: i.qty, refundedQty: i.refundedQty,
        slug: p?.slug, image: p?.image, tint: p?.category?.tint,
      }
    }),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    address: order.address,
    slot: order.slot,
    substitutions: order.substitutions,
    note: order.note,
    history: order.history,
    placedAt: order.placedAt,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    canCancel: order.status === 'placed',
    problem: order.problem?.at ? { note: order.problem.note, items: order.problem.items.map(String), at: order.problem.at, sorted: Boolean(order.problem.sortedAt) } : null,
    payment: payment && {
      provider: payment.provider,
      status: payment.status,
      card: payment.card?.last4 ? payment.card : null,
      lastError: payment.lastError,
      refundedAmount: payment.refundedAmount,
      refunds: payment.refunds.map(({ amount, reason, status, at }) => ({ amount, reason, status, at })),
    },
  }
}

/** Moves an order one step along: placed, packed, on the way, delivered. */
export async function advanceOrder(id, to) {
  const from = Object.keys(NEXT_STATUS).find((s) => NEXT_STATUS[s] === to)
  const order = await Order.findOneAndUpdate(
    { _id: id, status: from },
    { status: to, $push: { history: { status: to } } },
    { returnDocument: 'after' },
  )
  if (order) return order
  const current = await Order.findById(id)
  if (!current) throw notFound('That order does not exist.')
  throw conflict(`This order is ${current.status.replaceAll('_', ' ')}, so it cannot be marked ${to.replaceAll('_', ' ')}.`)
}

/** Cancels a paid order that has not been packed yet, returns the stock and the money. */
export async function cancelOrder(order, { note, by }) {
  await transaction(async (session) => {
    const moved = await Order.findOneAndUpdate(
      { _id: order.id, status: 'placed' },
      { status: 'cancelled', $push: { history: { status: 'cancelled', note } } },
      { session },
    )
    if (!moved) throw conflict('This order is already being packed, so it can no longer be cancelled.')
    const back = order.items.filter((i) => i.qty > i.refundedQty).map((i) => ({ product: i.product, qty: i.qty - i.refundedQty }))
    if (back.length) {
      await Product.bulkWrite(back.map((i) => ({ updateOne: { filter: { _id: i.product }, update: { $inc: { stock: i.qty } } } })), { session })
    }
  })
  const payment = await Payment.findOne({ order: order.id })
  const left = payment.amount - payment.refundedAmount
  if (left > 0) await refundOrder({ orderId: order.id, amount: left, reason: note, by })
  return Order.findById(order.id)
}
