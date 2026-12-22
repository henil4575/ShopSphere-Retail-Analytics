import { randomInt } from 'node:crypto'
import { config } from '../config.js'
import { log } from '../log.js'
import { transaction } from '../db.js'
import { badRequest, conflict } from '../middleware/errors.js'
import { Cart, Order, Payment, Product } from '../models/index.js'
import { gateway } from '../payments/index.js'
import { deliveryFor } from './cart.js'
import { slotIsOpen } from './slots.js'

// No 0/O or 1/I, so a number can be read out over the phone.
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const orderNumber = () => `SS-${Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`

/**
 * Turns the basket into an unpaid order. The stock is held for half an hour
 * while the shopper pays. Everything is priced here, from the database.
 */
export async function startCheckout({ user, address, slot, substitutions, note }) {
  if (!(await slotIsOpen(slot))) throw conflict('That delivery time has just gone. Pick another one.', { slot: 'gone' })
  await dropUnpaidOrders(user.id)

  const order = await transaction(async (session) => {
    const cart = await Cart.findOne({ user: user.id }).session(session)
    if (!cart?.items.length) throw badRequest('Your basket is empty.')

    const items = []
    const short = []
    for (const { product: productId, qty } of cart.items) {
      const product = await Product.findOneAndUpdate(
        { _id: productId, active: true, stock: { $gte: qty } },
        { $inc: { stock: -qty } },
        { session, returnDocument: 'after' },
      )
      if (product) items.push({ product: product.id, name: product.name, size: product.size, price: product.price, qty })
      else short.push(String(productId))
    }
    if (short.length) throw conflict('Something in your basket sold out while you were shopping.', { short })

    const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0)
    const deliveryFee = deliveryFor(subtotal)
    const [created] = await Order.create([{
      number: orderNumber(),
      user: user.id,
      items,
      subtotal,
      deliveryFee,
      total: subtotal + deliveryFee,
      address,
      slot,
      substitutions,
      note,
      history: [{ status: 'pending' }],
      expiresAt: new Date(Date.now() + config.payments.holdMinutes * 60_000),
    }], { session })
    await Payment.create([{
      order: created.id, user: user.id, provider: gateway.provider, amount: created.total, currency: config.store.currency,
    }], { session })
    return created
  })

  try {
    const intent = await gateway.createIntent({
      amount: order.total, currency: config.store.currency, orderId: order.id, orderNumber: order.number, email: user.email,
    })
    await Payment.updateOne({ order: order.id }, { intentId: intent.id })
    return { order, clientSecret: intent.clientSecret }
  } catch (err) {
    log.error({ err, order: order.number }, 'could not start a payment')
    await releaseOrder(order.id, 'Payment could not be started')
    throw Object.assign(new Error('We could not reach the payment service. You have not been charged. Try again.'), { status: 502 })
  }
}

/** Cancels an unpaid order and puts its stock back. Safe to call twice. */
export async function releaseOrder(orderId, note, session) {
  const work = async (s) => {
    const order = await Order.findOneAndUpdate(
      { _id: orderId, status: 'pending' },
      { status: 'cancelled', $push: { history: { status: 'cancelled', note } }, $unset: { expiresAt: 1 } },
      { session: s, returnDocument: 'after' },
    )
    if (!order) return null
    await restock(order.items, s)
    await Payment.updateOne({ order: orderId, status: { $in: ['pending', 'failed'] } }, { status: 'cancelled' }, { session: s })
    return order
  }
  return session ? work(session) : transaction(work)
}

export async function restock(items, session) {
  if (!items.length) return
  await Product.bulkWrite(
    items.map(({ product, qty }) => ({ updateOne: { filter: { _id: product }, update: { $inc: { stock: qty } } } })),
    { session },
  )
}

async function closeUnpaid(order, note) {
  const payment = await Payment.findOne({ order: order.id })
  // If the money has already moved, the webhook will finish the order instead.
  if (payment?.intentId && !(await gateway.cancelIntent(payment.intentId))) return
  await releaseOrder(order.id, note)
}

async function dropUnpaidOrders(userId) {
  for (const order of await Order.find({ user: userId, status: 'pending' })) await closeUnpaid(order, 'Checkout was started again')
}

export async function releaseExpiredOrders(now = new Date()) {
  const expired = await Order.find({ status: 'pending', expiresAt: { $lt: now } }).limit(100)
  for (const order of expired) {
    await closeUnpaid(order, 'Not paid in time').catch((err) => log.error({ err, order: order.number }, 'could not release order'))
  }
  return expired.length
}
