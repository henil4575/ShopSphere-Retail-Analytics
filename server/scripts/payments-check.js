/**
 * Puts 120 orders through the whole payment path and checks that the money adds up.
 *
 *   npm run payments:check
 *
 * It starts its own copy of the shop with a temporary database, so it never
 * touches real orders. Without Stripe keys it uses practice payments. With
 * Stripe test keys in .env it makes real test-mode payments, and needs Stripe's
 * events sent to it from another terminal:
 *
 *   stripe listen --forward-to localhost:4242/api/webhooks/stripe
 */
import { readEnvFile } from '../src/env.js'

const PORT = 4242
const ORDERS = Number(process.argv[2]) || 120
const AT_ONCE = 6

readEnvFile()
// An empty MONGODB_URI means a temporary database, and "test" lifts the request limits.
Object.assign(process.env, { NODE_ENV: 'test', PORT: String(PORT), MONGODB_URI: '' })
if (process.env.STRIPE_SECRET_KEY && !/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY)) {
  console.error('This only runs with Stripe test keys. The key in .env is a live one.')
  process.exit(1)
}

const { config } = await import('../src/config.js')
const { connect, disconnect } = await import('../src/db.js')
const { createApp } = await import('../src/app.js')
const { Payment, Product } = await import('../src/models/index.js')
const { DEMO_PASSWORD, seed } = await import('../src/seed/seed.js')
const real = config.payments.provider === 'stripe'
const stripe = real && new (await import('stripe')).default(config.payments.secretKey)

await connect()
await seed()
await Product.updateMany({}, { stock: 1000 })
const server = createApp().listen(PORT)

async function call(token, method, path, body) {
  const res = await fetch(`http://localhost:${PORT}/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error?.message ?? res.statusText), { status: res.status })
  return data
}

const CARDS = {
  visa: { number: '4242424242424242', method: 'pm_card_visa' },
  mastercard: { number: '5555555555554444', method: 'pm_card_mastercard' },
  declined: { number: '4000000000000002', method: 'pm_card_visa_chargeDeclined' },
  broke: { number: '4000000000009995', method: 'pm_card_visa_chargeDeclinedInsufficientFunds' },
}

/** True when the card went through, false when it was turned down. */
async function pay(token, order, clientSecret, card) {
  try {
    if (real) {
      const intent = await stripe.paymentIntents.confirm(clientSecret.split('_secret')[0], { payment_method: CARDS[card].method, return_url: 'http://localhost' })
      return intent.status === 'succeeded'
    }
    await call(token, 'POST', '/checkout/demo-pay', { order: order.id, cardNumber: CARDS[card].number })
    return true
  } catch (err) {
    if (err.status === 402 || err.type === 'StripeCardError') return false
    throw err
  }
}

async function until(check, what) {
  const end = Date.now() + 30_000
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error(`${what} never happened.${real ? ' Is `stripe listen` running, and does its secret match STRIPE_WEBHOOK_SECRET?' : ''}`)
    await new Promise((r) => setTimeout(r, real ? 500 : 60))
  }
}

const tally = { paid: 0, declined: 0, partRefunds: 0, cancelled: 0, taken: 0, returned: 0 }
const problems = []
const expect = (ok, what) => { if (!ok) problems.push(what) }

const products = await Product.find({})
const admin = (await call(null, 'POST', '/auth/login', { email: 'admin@shopsphere.example', password: DEMO_PASSWORD })).accessToken

async function shop(n) {
  const { accessToken: token } = await call(null, 'POST', '/auth/register', { name: `Check ${n}`, email: `check-${n}@example.com`, password: 'payments check' })
  for (let i = 0; i <= n % 4; i++) await call(token, 'PUT', `/cart/items/${products[(n * 7 + i * 5) % products.length].id}`, { qty: 1 + ((n + i) % 3) })
  const { days } = await call(token, 'GET', '/checkout/options')
  const open = days.flatMap((d) => d.windows.filter((w) => w.open).map((w) => ({ date: d.date, window: w.window })))
  const { order, clientSecret } = await call(token, 'POST', '/checkout', {
    address: { name: `Check ${n}`, line1: `${n + 1} Test Street`, city: 'Brooklyn', state: 'NY', zip: '11201' },
    slot: open[n % open.length],
  })

  // One order in five meets a bad card first, then pays with a good one.
  if (n % 5 === 0) {
    expect(!(await pay(token, order, clientSecret, n % 2 ? 'declined' : 'broke')), `${order.number}: a bad card was accepted`)
    tally.declined++
  }
  expect(await pay(token, order, clientSecret, n % 3 ? 'visa' : 'mastercard'), `${order.number}: a good card was refused`)
  await until(async () => (await call(token, 'GET', `/orders/${order.number}`)).order.status === 'placed', `${order.number} being confirmed`)
  tally.paid++
  tally.taken += order.total

  const settled = (status) => until(async () => {
    const { payment } = (await call(token, 'GET', `/orders/${order.number}`)).order
    return payment.status === status && payment.refunds.every((r) => r.status === 'succeeded')
  }, `The refund for ${order.number}`)

  if (n % 5 === 1) { // send one item back
    const { product, price } = order.items[0]
    await call(admin, 'POST', `/admin/orders/${order.id}/refunds`, { items: [{ product, qty: 1 }], reason: 'Payments check', putBack: true })
    await settled(price === order.total ? 'refunded' : 'partially_refunded')
    tally.partRefunds++
    tally.returned += price
  } else if (n % 10 === 2) { // the customer cancels
    await call(token, 'POST', `/orders/${order.number}/cancel`)
    await settled('refunded')
    tally.cancelled++
    tally.returned += order.total
  }
}

console.log(`${real ? 'Stripe test mode' : 'Practice payments (no Stripe keys set)'}: ${ORDERS} orders`)
const started = new Date()
const queue = Array.from({ length: ORDERS }, (_, n) => n)
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (queue.length) {
    const n = queue.shift()
    await shop(n).catch((err) => problems.push(`Order ${n + 1}: ${err.message}`))
  }
}))

// Count the same money again from the database, leaving out the demo orders that were there before.
const [money] = await Payment.aggregate([
  { $match: { paidAt: { $gte: started } } },
  { $group: { _id: null, taken: { $sum: '$amount' }, returned: { $sum: '$refundedAmount' }, count: { $sum: 1 } } },
])
expect(money?.count === tally.paid && money.taken === tally.taken, 'The database and this script disagree about how much was taken.')
expect(money?.returned === tally.returned, 'The database and this script disagree about how much was refunded.')

const dollars = (cents) => `$${(cents / 100).toFixed(2)}`
console.table({
  'Payments confirmed by webhook': tally.paid,
  'Declined cards turned away': tally.declined,
  'Single items refunded': tally.partRefunds,
  'Orders cancelled and refunded': tally.cancelled,
  'Money in': dollars(tally.taken),
  'Money back': dollars(tally.returned),
})
if (problems.length) console.error(`${problems.length} problems:\n- ${problems.slice(0, 20).join('\n- ')}`)
else console.log(`Everything adds up. ${tally.paid + tally.declined + tally.partRefunds + tally.cancelled} transactions in ${Math.round((Date.now() - started) / 1000)} s.`)

server.close()
await disconnect()
process.exit(problems.length ? 1 : 0)
