import { config } from '../config.js'
import { Cart, Category, Order, Payment, Product, User } from '../models/index.js'
import { deliveryFor } from '../services/cart.js'
import { orderNumber } from '../services/checkout.js'
import { dayStart, shopTime } from '../services/slots.js'
import { aisles, products } from './catalogue.js'

export const DEMO_PASSWORD = 'shopsphere-demo'
const DAY = 86_400_000
const HOUR = DAY / 24

/** Same numbers every time, so the demo dashboard looks the same on every machine. */
function dice(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST = ['Amara', 'Ben', 'Carla', 'Dev', 'Elena', 'Farid', 'Grace', 'Hugo', 'Imani', 'Jonas', 'Keiko', 'Luis', 'Maya', 'Noor', 'Oscar', 'Priya', 'Quinn', 'Rosa', 'Sam', 'Tess', 'Uma', 'Viktor', 'Wen', 'Yusuf']
const LAST = ['Abbott', 'Banerjee', 'Castillo', 'Dunn', 'Eriksen', 'Fofana', 'Goldberg', 'Haddad', 'Ito', 'Jensen', 'Kowalski', 'Lam', 'Moreau', 'Nakamura', 'Okafor', 'Petrov']
const STREETS = ['Maple Street', 'Court Street', 'Vernon Avenue', 'Hill Road', 'Bergen Street', 'Water Street', 'Union Avenue', 'Prospect Place']

/** Wipes the shop and fills it with the demo catalogue, people and about six months of orders. */
export async function seed({ orders: withOrders = true, now = new Date() } = {}) {
  await Promise.all([Cart, Category, Order, Payment, Product, User].map((m) => m.deleteMany({})))

  const categories = await Category.insertMany(aisles.map((a, order) => ({ ...a, order })))
  const byAisle = new Map(categories.map((c) => [c.slug, c.id]))
  const stocked = await Product.insertMany(products.map(({ aisle, ...p }) => ({ ...p, category: byAisle.get(aisle) })))

  const passwordHash = await User.hashPassword(process.env.SEED_PASSWORD || DEMO_PASSWORD)
  const home = { name: 'Casey Shopper', line1: '18 Maple Street', line2: 'Apt 4', city: 'Brooklyn', state: 'NY', zip: '11201', phone: '' }
  await User.create([
    { name: 'Store Admin', email: 'admin@shopsphere.example', role: 'admin', passwordHash },
    { name: 'Casey Shopper', email: 'casey@shopsphere.example', passwordHash, addresses: [home] },
  ])
  if (!withOrders) return

  const roll = dice(2612)
  const pick = (list) => list[Math.floor(roll() * list.length)]
  const people = await User.insertMany(Array.from({ length: 60 }, (_, i) => {
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7 + 3) % LAST.length]}`
    return {
      name, email: `${name.toLowerCase().replace(' ', '.')}${i}@example.com`, passwordHash, createdAt: new Date(now - (100 - i) * DAY),
      addresses: [{ name, line1: `${10 + Math.floor(roll() * 480)} ${pick(STREETS)}`, city: 'Brooklyn', state: 'NY', zip: `112${String(1 + Math.floor(roll() * 38)).padStart(2, '0')}` }],
    }
  }))
  const casey = await User.findOne({ email: 'casey@shopsphere.example' })

  const weights = stocked.map((p) => p.popularity ** 2)
  const allWeight = weights.reduce((a, b) => a + b, 0)
  const pickProduct = () => {
    let r = roll() * allWeight
    return stocked[weights.findIndex((w) => (r -= w) <= 0)] ?? stocked[0]
  }

  const orders = []
  const payments = []
  const busy = [1.05, 0.8, 0.75, 0.9, 1.15, 1.45, 1.5] // Monday to Sunday
  for (let ago = 180; ago >= 0; ago--) {
    const day = new Date(now - ago * DAY)
    const weekday = (day.getUTCDay() + 6) % 7
    const growth = 0.55 + 0.45 * (1 - ago / 180)
    const count = Math.round(9 * busy[weekday] * growth * (0.8 + 0.4 * roll()) * (ago === 0 ? 0.5 : 1))
    for (let n = 0; n < count; n++) {
      const user = ago < 30 && roll() < 0.02 ? casey : people[Math.floor(roll() ** 1.6 * people.length)]
      const placedAt = new Date(Math.min(now - (n + 1) * 7 * 60_000, day - roll() * 0.55 * DAY))
      const basket = new Map()
      const lines = 3 + Math.floor(roll() * 8)
      while (basket.size < lines) {
        const p = pickProduct()
        basket.set(p.id, { product: p.id, name: p.name, size: p.size, price: p.price, qty: roll() < 0.72 ? 1 : 2, refundedQty: 0 })
      }
      const items = [...basket.values()]
      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
      const deliveryFee = deliveryFor(subtotal)
      const total = subtotal + deliveryFee
      const slot = { date: shopTime(new Date(placedAt.getTime() + DAY)).date, window: pick(config.store.slotWindows) }
      const leaves = dayStart(slot.date).getTime() + Number(slot.window.slice(0, 2)) * HOUR
      const at = { placed: placedAt.getTime(), packed: Math.max(placedAt.getTime() + HOUR / 3, leaves - (1 + roll()) * HOUR), on_the_way: leaves - HOUR / 6, delivered: leaves + (0.2 + 1.6 * roll()) * HOUR }
      // Packing happens on the day, so the work waiting depends on what time it is now.
      const status = Object.keys(at).findLast((s) => at[s] <= now)
      const history = [{ status: 'pending', at: new Date(placedAt - 90_000) },
        ...Object.entries(at).filter(([, t]) => t <= now).map(([s, t]) => ({ status: s, at: new Date(t) }))]
      const order = new Order({
        number: orderNumber(), user: user.id, status, items, subtotal, deliveryFee, total, address: user.addresses[0], placedAt, createdAt: placedAt,
        slot, substitutions: pick(['similar', 'similar', 'skip']), history,
      })
      const payment = {
        order: order.id, user: user.id, provider: 'demo', intentId: `pi_seed_${order.id}`, amount: total, currency: config.store.currency, status: 'paid',
        paidAt: placedAt, createdAt: placedAt, card: { brand: pick(['visa', 'visa', 'mastercard']), last4: pick(['4242', '4444', '1881']) }, refundedAmount: 0, refunds: [],
      }
      if (status === 'delivered' && roll() < 0.035) {
        const line = pick(order.items)
        line.refundedQty = 1
        payment.refundedAmount = line.price
        payment.status = 'partially_refunded'
        payment.refunds.push({ key: `seed-${order.id}`, refundId: `re_seed_${order.id}`, amount: line.price, reason: pick(['Arrived bruised', 'Missing from the bag', 'Wrong item packed']), status: 'succeeded', items: [{ product: line.product, qty: 1 }], at: new Date(Math.min(now, at.delivered + 3 * HOUR)) })
      }
      orders.push(order)
      payments.push(payment)
    }
  }
  const unhappy = orders.findLast((o) => o.status === 'delivered' && o.items.every((i) => !i.refundedQty))
  unhappy.problem = { note: 'This one was squashed under the heavy things.', items: [unhappy.items[0].product], at: new Date(now - HOUR) }
  await Order.insertMany(orders)
  await Payment.insertMany(payments)
}
