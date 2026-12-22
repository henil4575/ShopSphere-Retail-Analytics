import { randomUUID } from 'node:crypto'
import { log } from '../log.js'
import { transaction } from '../db.js'
import { badRequest, conflict, notFound } from '../middleware/errors.js'
import { Cart, Order, Payment } from '../models/index.js'
import { gateway } from '../payments/index.js'
import { releaseOrder, restock } from './checkout.js'

/**
 * Every event is recorded in the same transaction as the change it causes.
 * A repeat finds its id already there and does nothing. A failure rolls both
 * back, and Stripe sends the event again.
 */
const once = (event, filter, fn) => transaction(async (session) => {
  const payment = await Payment.findOneAndUpdate(
    { ...filter, events: { $ne: event.id } },
    { $push: { events: event.id } },
    { session, returnDocument: 'after' },
  )
  return payment ? fn(payment, session) : 'ignored'
})

const handlers = {
  'payment_intent.succeeded': async (event) => {
    const intent = event.data.object
    const card = intent.latest_charge?.payment_method_details?.card
      ?? await gateway.cardFor?.(intent.id).catch(() => undefined)

    const result = await once(event, { intentId: intent.id }, async (payment, session) => {
      if (intent.amount_received !== payment.amount || intent.currency !== payment.currency) {
        log.error({ intent: intent.id, got: intent.amount_received, expected: payment.amount }, 'payment does not match its order')
        return 'mismatch'
      }
      payment.status = 'paid'
      payment.paidAt = new Date()
      payment.lastError = ''
      if (card) payment.card = { brand: card.brand, last4: card.last4 }
      await payment.save({ session })

      const order = await Order.findOneAndUpdate(
        { _id: payment.order, status: 'pending' },
        { status: 'placed', placedAt: new Date(), $push: { history: { status: 'placed' } }, $unset: { expiresAt: 1 } },
        { session, returnDocument: 'after' },
      )
      if (!order) return 'late'
      await Cart.updateOne({ user: order.user }, { $pull: { items: { product: { $in: order.items.map((i) => i.product) } } } }, { session })
      return 'placed'
    })

    if (result === 'late') {
      // Paid just after we gave the stock away. Send the money straight back.
      const payment = await Payment.findOne({ intentId: intent.id })
      const order = await Order.findById(payment.order)
      if (order.status === 'cancelled') await refundOrder({ orderId: order.id, amount: payment.amount, reason: 'Paid after the order had expired' })
    }
    return result
  },

  'payment_intent.payment_failed': (event) => once(event, { intentId: event.data.object.id }, async (payment, session) => {
    if (!['pending', 'failed'].includes(payment.status)) return 'ignored'
    payment.status = 'failed'
    payment.lastError = event.data.object.last_payment_error?.message ?? 'The payment did not go through.'
    await payment.save({ session })
    return 'failed'
  }),

  'payment_intent.canceled': (event) => once(event, { intentId: event.data.object.id }, async (payment, session) => {
    await releaseOrder(payment.order, 'Payment was cancelled', session)
    return 'cancelled'
  }),

  'refund.updated': settleRefund,
  'refund.failed': settleRefund,
}

function settleRefund(event) {
  const refund = event.data.object
  const status = { succeeded: 'succeeded', failed: 'failed', canceled: 'failed' }[refund.status]
  if (!status) return 'ignored'
  return once(event, { intentId: refund.payment_intent }, async (payment, session) => {
    const entry = payment.refunds.find((r) => r.key === refund.metadata?.refundKey || r.refundId === refund.id)
    if (!entry || entry.status === status) return 'ignored'
    // A bank can bounce a refund days after it looked fine, so failed wins over succeeded.
    if (entry.status === 'failed') return 'ignored'
    entry.status = status
    entry.refundId ??= refund.id
    if (status === 'failed') payment.refundedAmount -= entry.amount
    payment.status = statusAfterRefunds(payment)
    await payment.save({ session })
    return `refund ${status}`
  })
}

const statusAfterRefunds = (payment) =>
  payment.refundedAmount === 0 ? 'paid' : payment.refundedAmount >= payment.amount ? 'refunded' : 'partially_refunded'

/** Checks the signature, then acts on the event. Throws if the signature is wrong. */
export async function handleWebhook(rawBody, signature) {
  let event
  try {
    event = gateway.readEvent(rawBody, signature)
  } catch {
    throw badRequest('That signature does not match.')
  }
  const result = (await handlers[event.type]?.(event)) ?? 'ignored'
  log.info({ event: event.id, type: event.type, result }, 'payment event')
  return result
}
gateway.onEvent?.(handleWebhook)

/**
 * Refunds some items, or an amount. The amount is claimed in the database first,
 * so two people pressing Refund together can never send back more than was paid.
 */
export async function refundOrder({ orderId, items = [], amount, reason = '', putBack = false, by }) {
  const key = randomUUID()
  const claim = await transaction(async (session) => {
    const order = await Order.findById(orderId).session(session)
    if (!order) throw notFound('That order does not exist.')
    const payment = await Payment.findOne({ order: orderId }).session(session)
    if (!payment?.paidAt) throw conflict('This order has not been paid, so there is nothing to refund.')

    if (items.length) {
      let worth = 0
      for (const { product, qty } of items) {
        const line = order.items.find((i) => String(i.product) === String(product))
        if (!line || line.qty - line.refundedQty < qty) throw badRequest('That is more than was bought.')
        line.refundedQty += qty
        worth += line.price * qty
      }
      amount ??= worth
      await order.save({ session })
      if (putBack) await restock(items, session)
    }
    const left = payment.amount - payment.refundedAmount
    if (!(amount > 0)) throw badRequest('Choose what to refund.')
    if (amount > left) throw badRequest(`Only $${(left / 100).toFixed(2)} of this order is left to refund.`)

    payment.refundedAmount += amount
    payment.refunds.push({ key, amount, reason, items, by })
    payment.status = statusAfterRefunds(payment)
    await payment.save({ session })
    return payment
  })

  try {
    const refund = await gateway.refund({ intentId: claim.intentId, amount, key, orderId: String(orderId) })
    await Payment.updateOne({ _id: claim.id, 'refunds.key': key }, { $set: { 'refunds.$.refundId': refund.id } })
    if (refund.status === 'succeeded') {
      await Payment.updateOne({ _id: claim.id, refunds: { $elemMatch: { key, status: 'pending' } } }, { $set: { 'refunds.$.status': 'succeeded' } })
    }
  } catch (err) {
    log.error({ err, orderId }, 'refund was refused')
    await undoRefund(claim.id, key, orderId, items, putBack)
    throw Object.assign(new Error('The payment service refused that refund. Nothing has changed.'), { status: 502 })
  }
  return Payment.findById(claim.id)
}

const undoRefund = (paymentId, key, orderId, items, putBack) => transaction(async (session) => {
  const payment = await Payment.findById(paymentId).session(session)
  const entry = payment.refunds.find((r) => r.key === key)
  entry.status = 'failed'
  payment.refundedAmount -= entry.amount
  payment.status = statusAfterRefunds(payment)
  await payment.save({ session })
  if (!items.length) return
  const order = await Order.findById(orderId).session(session)
  for (const { product, qty } of items) order.items.find((i) => String(i.product) === String(product)).refundedQty -= qty
  await order.save({ session })
  if (putBack) await restock(items.map((i) => ({ product: i.product, qty: -i.qty })), session)
})
