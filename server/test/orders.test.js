import Stripe from 'stripe'
import { describe, expect, it, vi } from 'vitest'
import { Order, Payment, Product } from '../src/models/index.js'
import { gateway } from '../src/payments/index.js'
import { releaseExpiredOrders } from '../src/services/checkout.js'
import { ADDRESS, DECLINED_CARD, api, openSlot, placeOrder, product, signIn, startOrder, until } from './helpers.js'

const stockOf = async (slug) => (await product(slug)).stock

const sendEvent = (type, object, { id = 'evt_test_1', secret = 'whsec_demo_payments_only' } = {}) => {
  const payload = JSON.stringify({ id, object: 'event', type, data: { object } })
  return api.post('/api/webhooks/stripe').set('content-type', 'application/json')
    .set('stripe-signature', Stripe.webhooks.generateTestHeaderString({ payload, secret })).send(payload)
}
const succeeded = (payment, extra) => ({ id: payment.intentId, object: 'payment_intent', amount_received: payment.amount, currency: payment.currency, ...extra })

describe('checkout', () => {
  it('holds stock, then places the order when the payment event arrives', async () => {
    const me = await signIn()
    const before = await stockOf('eggs')
    const { body, status } = await startOrder(me, { eggs: 2, sourdough: 1 })
    expect(status).toBe(201)
    expect(body.order).toMatchObject({ status: 'pending', subtotal: 1607, deliveryFee: 499, total: 2106 })
    expect(await stockOf('eggs')).toBe(before - 2)

    await me.post('/checkout/demo-pay').send({ order: body.order.id, cardNumber: '4242424242424242' }).expect(200)
    const { body: after } = await me.get(`/orders/${body.order.number}`)
    expect(after.order).toMatchObject({ status: 'placed', payment: { status: 'paid', card: { brand: 'visa', last4: '4242' } } })
    expect((await me.get('/cart')).body.cart.count).toBe(0)
  })

  it('keeps the order open after a declined card so it can be tried again', async () => {
    const me = await signIn()
    const { body } = await startOrder(me, { eggs: 1 })
    const declined = await me.post('/checkout/demo-pay').send({ order: body.order.id, cardNumber: DECLINED_CARD }).expect(402)
    expect(declined.body.error.message).toBe('Your card was declined.')
    expect((await me.get(`/orders/${body.order.number}`)).body.order).toMatchObject({ status: 'pending', payment: { status: 'failed' } })
    await me.post('/checkout/demo-pay').send({ order: body.order.id, cardNumber: '4242424242424242' }).expect(200)
  })

  it('sells the last one only once', async () => {
    await Product.updateOne({ slug: 'camembert' }, { stock: 1 })
    const [a, b] = [await signIn('casey'), await signIn('admin')]
    const id = (await product('camembert')).id
    await Promise.all([a, b].map((me) => me.put(`/cart/items/${id}`).send({ qty: 1 }).expect(200)))
    const slot = await openSlot()
    const results = await Promise.all([a, b].map((me) => me.post('/checkout').send({ address: ADDRESS, slot })))
    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect(results.find((r) => r.status === 409).body.error.details.short).toEqual([id])
    expect(await stockOf('camembert')).toBe(0)
  })

  it('puts nothing on hold when one line is short', async () => {
    const me = await signIn()
    const before = await stockOf('eggs')
    await me.put(`/cart/items/${(await product('eggs')).id}`).send({ qty: 2 })
    await me.put(`/cart/items/${(await product('camembert')).id}`).send({ qty: 4 })
    await Product.updateOne({ slug: 'camembert' }, { stock: 1 })
    await me.post('/checkout').send({ address: ADDRESS, slot: await openSlot() }).expect(409)
    expect(await stockOf('eggs')).toBe(before)
    expect(await Order.countDocuments()).toBe(0)
  })

  it('gives stock back when an order is not paid in time, or checkout restarts', async () => {
    const me = await signIn()
    const before = await stockOf('eggs')
    const first = await startOrder(me, { eggs: 2 })
    await startOrder(me, { eggs: 3 })
    expect(await stockOf('eggs')).toBe(before - 3)
    expect((await Order.findById(first.body.order.id)).status).toBe('cancelled')
    expect(await releaseExpiredOrders(new Date(Date.now() + 31 * 60_000))).toBe(1)
    expect(await stockOf('eggs')).toBe(before)
  })

  it('says so, and gives the stock back, when the payment service is down', async () => {
    const me = await signIn()
    const before = await stockOf('eggs')
    vi.spyOn(gateway, 'createIntent').mockRejectedValueOnce(new Error('connect ETIMEDOUT 10.0.0.1'))
    const { status, body } = await startOrder(me, { eggs: 2 })
    expect([status, body.error.message]).toEqual([502, 'We could not reach the payment service. You have not been charged. Try again.'])
    expect(await stockOf('eggs')).toBe(before)
  })

  it('refuses a delivery time that is closed', async () => {
    const me = await signIn()
    await me.put(`/cart/items/${(await product('eggs')).id}`).send({ qty: 1 })
    await me.post('/checkout').send({ address: ADDRESS, slot: { date: '2020-01-01', window: '08:00-10:00' } }).expect(409)
  })

  it('does not show one shopper another shopper’s order', async () => {
    const order = await placeOrder(await signIn(), { eggs: 1 })
    await (await signIn('admin')).get(`/orders/${order.number}`).expect(404)
  })
})

describe('payment webhooks', () => {
  it('rejects a bad signature', async () => {
    await sendEvent('payment_intent.succeeded', {}, { secret: 'whsec_wrong' }).expect(400)
  })

  it('acts on a repeated event once', async () => {
    const me = await signIn()
    const { body } = await startOrder(me, { eggs: 1 })
    const payment = await Payment.findOne({ order: body.order.id })
    const results = await Promise.all([1, 2, 3].map(() => sendEvent('payment_intent.succeeded', succeeded(payment))))
    expect(results.every((r) => r.status === 200)).toBe(true)
    expect(results.filter((r) => r.body.result === 'placed')).toHaveLength(1)
    expect((await Order.findById(body.order.id)).history.map((h) => h.status)).toEqual(['pending', 'placed'])
  })

  it('does not accept a payment for the wrong amount', async () => {
    const { body } = await startOrder(await signIn(), { eggs: 1 })
    const payment = await Payment.findOne({ order: body.order.id })
    const res = await sendEvent('payment_intent.succeeded', succeeded(payment, { amount_received: 1 })).expect(200)
    expect(res.body.result).toBe('mismatch')
    expect((await Order.findById(body.order.id)).status).toBe('pending')
  })

  it('refunds a payment that lands after the order expired', async () => {
    const { body } = await startOrder(await signIn(), { eggs: 1 })
    await releaseExpiredOrders(new Date(Date.now() + 31 * 60_000))
    const payment = await Payment.findOne({ order: body.order.id })
    await sendEvent('payment_intent.succeeded', succeeded(payment)).expect(200)
    await until(async () => (await Payment.findById(payment.id)).refunds[0]?.status === 'succeeded')
    expect((await Payment.findById(payment.id)).status).toBe('refunded')
    expect((await Order.findById(body.order.id)).status).toBe('cancelled')
  })
})

describe('refunds and cancelling', () => {
  it('refunds one item, puts it back, and settles when the event arrives', async () => {
    const order = await placeOrder(await signIn(), { eggs: 2, sourdough: 1 })
    const admin = await signIn('admin')
    const before = await stockOf('eggs')
    const eggs = (await product('eggs')).id
    const { body } = await admin.post(`/admin/orders/${order.id}/refunds`).send({ items: [{ product: eggs, qty: 1 }], reason: 'Cracked', putBack: true }).expect(201)
    expect(body.order.payment).toMatchObject({ status: 'partially_refunded', refundedAmount: 479 })
    expect(await stockOf('eggs')).toBe(before + 1)
    await until(async () => (await Payment.findOne({ order: order.id })).refunds[0].status === 'succeeded')
    await admin.post(`/admin/orders/${order.id}/refunds`).send({ items: [{ product: eggs, qty: 2 }] }).expect(400)
  })

  it('cannot send back more than was paid, even from two clicks at once', async () => {
    const order = await placeOrder(await signIn(), { eggs: 1 })
    const admin = await signIn('admin')
    const both = await Promise.all([1, 2].map(() => admin.post(`/admin/orders/${order.id}/refunds`).send({ amount: 700 })))
    expect(both.map((r) => r.status).sort()).toEqual([201, 400])
    expect((await Payment.findOne({ order: order.id })).refundedAmount).toBe(700)
  })

  it('takes the money off the total again when a bank bounces the refund', async () => {
    const order = await placeOrder(await signIn(), { eggs: 1 })
    const admin = await signIn('admin')
    await admin.post(`/admin/orders/${order.id}/refunds`).send({ amount: 100 }).expect(201)
    const payment = await until(async () => {
      const p = await Payment.findOne({ order: order.id })
      return p.refunds[0].status === 'succeeded' && p
    })
    const refund = payment.refunds[0]
    await sendEvent('refund.failed', { id: refund.refundId, payment_intent: payment.intentId, status: 'failed', metadata: { refundKey: refund.key } }, { id: 'evt_bounce' }).expect(200)
    expect(await Payment.findById(payment.id)).toMatchObject({ status: 'paid', refundedAmount: 0 })
  })

  it('lets a customer cancel until packing starts', async () => {
    const me = await signIn()
    const admin = await signIn('admin')
    const before = await stockOf('eggs')
    const one = await placeOrder(me, { eggs: 1 })
    const { body } = await me.post(`/orders/${one.number}/cancel`).expect(200)
    expect(body.order).toMatchObject({ status: 'cancelled', payment: { status: 'refunded' } })
    expect(await stockOf('eggs')).toBe(before)

    const two = await placeOrder(me, { eggs: 1 })
    await admin.post(`/admin/orders/${two.id}/status`).send({ status: 'packed' }).expect(200)
    await me.post(`/orders/${two.number}/cancel`).expect(409)
  })
})

describe('running the store', () => {
  it('moves an order one step at a time', async () => {
    const order = await placeOrder(await signIn(), { eggs: 1 })
    const admin = await signIn('admin')
    await admin.post(`/admin/orders/${order.id}/status`).send({ status: 'delivered' }).expect(409)
    for (const status of ['packed', 'on_the_way', 'delivered']) await admin.post(`/admin/orders/${order.id}/status`).send({ status }).expect(200)
  })

  it('takes a problem report after delivery, and shows it to the store until it is sorted', async () => {
    const [me, admin] = [await signIn(), await signIn('admin')]
    const order = await placeOrder(me, { eggs: 1 })
    await me.post(`/orders/${order.number}/problem`).send({ note: 'Broken' }).expect(409)
    for (const status of ['packed', 'on_the_way', 'delivered']) await admin.post(`/admin/orders/${order.id}/status`).send({ status }).expect(200)
    await me.post(`/orders/${order.number}/problem`).send({ note: ' ' }).expect(400)
    await me.post(`/orders/${order.number}/problem`).send({ note: 'Two were broken', items: [order.items[0].product] }).expect(201)
    expect((await admin.get('/admin/orders?status=problem').expect(200)).body.orders.map((o) => o.number)).toEqual([order.number])
    await admin.post(`/admin/orders/${order.id}/problem-sorted`).expect(200)
    expect((await admin.get('/admin/overview').expect(200)).body.floor.problems).toBe(0)
    expect((await me.get(`/orders/${order.number}`)).body.order.problem).toMatchObject({ note: 'Two were broken', sorted: true })
  })

  it('reports sales net of nothing it should not count', async () => {
    const me = await signIn()
    await placeOrder(me, { eggs: 1 })
    await startOrder(me, { eggs: 1 }) // never paid
    const { body } = await (await signIn('admin')).get('/admin/overview?days=7').expect(200)
    expect(body.sales.totals).toMatchObject({ orders: 1, revenue: 978, average: 978 })
    expect(body.sales.series).toHaveLength(7)
    expect(body.sales.series.at(-1).revenue).toBe(978)
  })

  it('adds, edits and restocks a product without wiping other fields', async () => {
    const admin = await signIn('admin')
    const eggs = await product('eggs')
    const { body } = await admin.patch(`/admin/products/${eggs.id}`).send({ price: 505 }).expect(200)
    expect(body.product).toMatchObject({ price: 505, stock: eggs.stock, origin: 'Pennsylvania', allergens: ['eggs'] })
    await admin.post(`/admin/products/${eggs.id}/stock`).send({ change: 5 }).expect(200)
    await admin.post(`/admin/products/${eggs.id}/stock`).send({ change: -9999 }).expect(409)
    const made = await admin.post('/admin/products').send({ name: 'Blood oranges', category: eggs.category, price: 599, size: '2 lb', measure: { value: 2, unit: 'lb' }, stock: 5 }).expect(201)
    expect(made.body.product.slug).toBe('blood-oranges')
  })

  it('accepts real images only', async () => {
    const admin = await signIn('admin')
    await admin.post('/admin/uploads').attach('image', Buffer.from('<script>alert(1)</script>'), 'cute.png').expect(400)
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)])
    const { body } = await admin.post('/admin/uploads').attach('image', png, 'x.exe').expect(201)
    expect(body.url).toMatch(/^\/uploads\/[\w-]+\.png$/)
  })

  it('exports orders without letting a name become a formula', async () => {
    const me = await signIn()
    await me.patch('/account').send({ name: '=HYPERLINK("x")', email: 'casey@shopsphere.example' }).expect(200)
    await placeOrder(me, { eggs: 1 })
    const { text } = await (await signIn('admin')).get('/admin/orders.csv').expect(200)
    expect(text).toContain(`"'=HYPERLINK(""x"")"`)
  })

  it('buys an old order again and says what is missing', async () => {
    const me = await signIn()
    const order = await placeOrder(me, { eggs: 1, sourdough: 1 })
    await Product.updateOne({ slug: 'sourdough' }, { stock: 0 })
    const { body } = await me.post(`/orders/${order.number}/reorder`).expect(200)
    expect(body.missing).toEqual(['Sourdough loaf'])
    expect(body.cart.count).toBe(1)
  })
})
