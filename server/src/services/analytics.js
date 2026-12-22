import { config } from '../config.js'
import { Order, Payment, Product } from '../models/index.js'
import { addDays, dayStart, shopTime } from './slots.js'

const tz = config.store.timezone
const SOLD = { status: { $in: ['placed', 'packed', 'on_the_way', 'delivered'] } }

export const OPEN_PROBLEM = { 'problem.at': { $exists: true }, 'problem.sortedAt': { $exists: false } }

const percent = (now, before) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null)

async function totals(from, to) {
  const [[sales], [refunds]] = await Promise.all([
    Order.aggregate([
      { $match: { ...SOLD, placedAt: { $gte: from, $lt: to } } },
      { $group: { _id: null, revenue: { $sum: '$total' }, orders: { $sum: 1 }, items: { $sum: { $sum: '$items.qty' } } } },
    ]),
    Payment.aggregate([
      { $unwind: '$refunds' },
      { $match: { 'refunds.at': { $gte: from, $lt: to }, 'refunds.status': { $ne: 'failed' } } },
      { $group: { _id: null, amount: { $sum: '$refunds.amount' }, count: { $sum: 1 } } },
    ]),
  ])
  const { revenue = 0, orders = 0, items = 0 } = sales ?? {}
  return { revenue, orders, items, average: orders ? Math.round(revenue / orders) : 0, refunded: refunds?.amount ?? 0 }
}

/** Whole shop days up to now, set against the same stretch before it, stopped at the same time of day. */
export async function salesReport(days, now = new Date()) {
  const today = shopTime(now).date
  const from = dayStart(addDays(today, 1 - days))
  const before = dayStart(addDays(today, 1 - days * 2))
  const sameTimeBefore = new Date(dayStart(addDays(today, -days)).getTime() + (now - dayStart(today)))
  const match = { $match: { ...SOLD, placedAt: { $gte: from, $lte: now } } }
  const withProduct = [
    { $unwind: '$items' },
    { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'product' } },
    { $unwind: '$product' },
  ]
  const lineTotal = { $multiply: ['$items.price', '$items.qty'] }

  const [current, previous, byDay, topProducts, byAisle, byWeekday] = await Promise.all([
    totals(from, now),
    totals(before, sameTimeBefore),
    Order.aggregate([match, {
      $group: {
        _id: { $dateToString: { date: '$placedAt', format: '%Y-%m-%d', timezone: tz } }, revenue: { $sum: '$total' }, orders: { $sum: 1 },
      },
    }]),
    Order.aggregate([match, ...withProduct,
      { $group: { _id: '$product._id', name: { $first: '$product.name' }, slug: { $first: '$product.slug' }, image: { $first: '$product.image' }, units: { $sum: '$items.qty' }, revenue: { $sum: lineTotal } } },
      { $sort: { revenue: -1 } }, { $limit: 8 }]),
    Order.aggregate([match, ...withProduct,
      { $lookup: { from: 'categories', localField: 'product.category', foreignField: '_id', as: 'aisle' } },
      { $unwind: '$aisle' },
      { $group: { _id: '$aisle.name', revenue: { $sum: lineTotal }, units: { $sum: '$items.qty' } } },
      { $sort: { revenue: -1 } }]),
    Order.aggregate([match, { $group: { _id: { $isoDayOfWeek: { date: '$placedAt', timezone: tz } }, orders: { $sum: 1 } } }]),
  ])

  // Days with no sales still need a point on the chart.
  const found = new Map(byDay.map((d) => [d._id, d]))
  const series = Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i + 1 - days)
    return { date, revenue: found.get(date)?.revenue ?? 0, orders: found.get(date)?.orders ?? 0 }
  })

  return {
    days,
    totals: current,
    change: { revenue: percent(current.revenue, previous.revenue), orders: percent(current.orders, previous.orders), average: percent(current.average, previous.average), refunded: percent(current.refunded, previous.refunded) },
    series,
    topProducts: topProducts.map(({ _id, ...p }) => ({ id: _id, ...p })),
    byAisle: byAisle.map((a) => ({ name: a._id, revenue: a.revenue, units: a.units })),
    byWeekday: Array.from({ length: 7 }, (_, i) => ({ day: i + 1, orders: byWeekday.find((w) => w._id === i + 1)?.orders ?? 0 })),
  }
}

export async function shopFloor() {
  const { date: today, hour } = shopTime()
  const [problems, queue, low, vans] = await Promise.all([
    Order.countDocuments(OPEN_PROBLEM),
    Order.aggregate([{ $match: { status: { $in: ['placed', 'packed', 'on_the_way'] } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Product.find({ active: true, $expr: { $lte: ['$stock', '$reorderAt'] } }).sort({ stock: 1 }).limit(8).select('name slug image stock reorderAt size'),
    Order.aggregate([
      { $match: { 'slot.date': { $gte: today }, status: { $in: ['placed', 'packed', 'on_the_way'] } } },
      { $group: { _id: { date: '$slot.date', window: '$slot.window' }, orders: { $sum: 1 } } },
      { $sort: { '_id.date': 1, '_id.window': 1 } },
    ]),
  ])
  return {
    problems,
    queue: Object.fromEntries(['placed', 'packed', 'on_the_way'].map((s) => [s, queue.find((q) => q._id === s)?.count ?? 0])),
    lowStock: low.map((p) => ({ id: p.id, name: p.name, slug: p.slug, image: p.image, stock: p.stock, reorderAt: p.reorderAt, size: p.size })),
    nextVans: vans.filter((v) => v._id.date > today || Number(v._id.window.slice(6, 8)) > hour).slice(0, 6).map((v) => ({ ...v._id, orders: v.orders, capacity: config.store.slotCapacity })),
  }
}
