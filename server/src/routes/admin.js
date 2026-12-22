import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { config } from '../config.js'
import { role } from '../middleware/auth.js'
import { badRequest, conflict, notFound } from '../middleware/errors.js'
import { validate } from '../middleware/validate.js'
import { ALLERGENS, Category, DIETS, ORDER_STATUSES, Order, Payment, Product, UNITS, User } from '../models/index.js'
import { OPEN_PROBLEM, salesReport, shopFloor } from '../services/analytics.js'
import { advanceOrder, cancelOrder, presentOrder } from '../services/orders.js'
import { refundOrder } from '../services/payments.js'
import { shopTime } from '../services/slots.js'
import { matching } from './catalogue.js'
import { id, paging } from './schemas.js'

export const admin = Router()
admin.use(role('admin'))

const byId = validate({ params: z.object({ id }) })

// --- sales ---

admin.get('/overview', validate({ query: z.object({ days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).default(30) }) }), async (req, res) => {
  const [sales, floor] = await Promise.all([salesReport(req.valid.query.days), shopFloor()])
  res.json({ sales, floor })
})

// --- orders ---

const orderFilter = z.object({ status: z.enum([...ORDER_STATUSES, 'problem']).optional(), q: z.string().trim().max(60).optional(), ...paging })

const findOrders = async ({ status, q }) => {
  const filter = status === 'problem' ? { ...OPEN_PROBLEM } : status ? { status } : { placedAt: { $exists: true } }
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    const people = await User.find({ $or: [{ name: re }, { email: re }] }).distinct('_id')
    filter.$or = [{ number: re }, { user: { $in: people } }]
  }
  return filter
}

admin.get('/orders', validate({ query: orderFilter }), async (req, res) => {
  const { page, limit } = req.valid.query
  const filter = await findOrders(req.valid.query)
  // Work still to do is listed by which van leaves first. Everything else is newest first.
  const open = ['placed', 'packed', 'on_the_way'].includes(req.valid.query.status)
  const [list, total] = await Promise.all([
    Order.find(filter).sort(open ? { 'slot.date': 1, 'slot.window': 1, placedAt: 1 } : { placedAt: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('user', 'name email'),
    Order.countDocuments(filter),
  ])
  const payments = new Map((await Payment.find({ order: { $in: list.map((o) => o.id) } })).map((p) => [String(p.order), p]))
  res.json({
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    orders: list.map((o) => ({
      id: o.id, number: o.number, status: o.status, customer: o.user && { name: o.user.name, email: o.user.email },
      items: o.items.reduce((n, i) => n + i.qty, 0), total: o.total, slot: o.slot, placedAt: o.placedAt, payment: payments.get(o.id)?.status,
      problem: Boolean(o.problem?.at && !o.problem.sortedAt),
    })),
  })
})

const cell = (value) => {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}` // keeps spreadsheets from running it as a formula
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

admin.get('/orders.csv', validate({ query: orderFilter }), async (req, res) => {
  const list = await Order.find(await findOrders(req.valid.query)).sort('-placedAt').limit(5000).populate('user', 'name email')
  const rows = [['Order', 'Placed', 'Status', 'Customer', 'Email', 'Items', 'Subtotal', 'Delivery', 'Total', 'Delivery date', 'Delivery window']]
  for (const o of list) {
    rows.push([o.number, o.placedAt?.toISOString(), o.status, o.user?.name, o.user?.email, o.items.reduce((n, i) => n + i.qty, 0),
      ...[o.subtotal, o.deliveryFee, o.total].map((c) => (c / 100).toFixed(2)), o.slot.date, o.slot.window])
  }
  res.attachment(`shopsphere-orders-${shopTime().date}.csv`).type('text/csv').send(rows.map((r) => r.map(cell).join(',')).join('\n'))
})

admin.get('/orders/:id', byId, async (req, res) => {
  const order = await Order.findById(req.valid.params.id).populate('user', 'name email createdAt')
  if (!order) throw notFound('That order does not exist.')
  res.json({ order: { ...(await presentOrder(order)), customer: order.user && { name: order.user.name, email: order.user.email } } })
})

admin.post('/orders/:id/status', validate({ params: z.object({ id }), body: z.object({ status: z.enum(['packed', 'on_the_way', 'delivered', 'cancelled']) }) }), async (req, res) => {
  const { status } = req.valid.body
  let order = await Order.findById(req.valid.params.id)
  if (!order) throw notFound('That order does not exist.')
  order = status === 'cancelled'
    ? await cancelOrder(order, { note: 'Cancelled by the store', by: req.user.id })
    : await advanceOrder(order.id, status)
  res.json({ order: await presentOrder(order) })
})

admin.post('/orders/:id/problem-sorted', byId, async (req, res) => {
  const order = await Order.findOneAndUpdate({ _id: req.valid.params.id, ...OPEN_PROBLEM }, { 'problem.sortedAt': new Date() }, { returnDocument: 'after' })
  if (!order) throw notFound('There is no open problem on that order.')
  res.json({ order: await presentOrder(order) })
})

admin.post('/orders/:id/refunds', validate({
  params: z.object({ id }),
  body: z.object({
    items: z.array(z.object({ product: id, qty: z.number().int().min(1) })).max(60).default([]),
    amount: z.number().int().min(1).optional(),
    reason: z.string().trim().max(200).default(''),
    putBack: z.boolean().default(false),
  }),
}), async (req, res) => {
  await refundOrder({ orderId: req.valid.params.id, ...req.valid.body, by: req.user.id })
  res.status(201).json({ order: await presentOrder(await Order.findById(req.valid.params.id)) })
})

// --- stock ---

const productBody = z.object({
  name: z.string().trim().min(1, 'Give the product a name.').max(80),
  category: id,
  price: z.number({ error: 'Enter a price.' }).int().min(1, 'Enter a price.').max(100_000),
  wasPrice: z.number().int().min(0).max(100_000).nullable().default(null),
  size: z.string().trim().min(1, 'Say how much is in the pack.').max(40),
  measure: z.object({ value: z.number().positive('Enter the pack size as a number.'), unit: z.enum(UNITS) }),
  description: z.string().trim().max(800).default(''),
  image: z.string().trim().max(300).regex(/^(\/(products|uploads)\/[\w./-]+)?$/, 'Upload a photo instead of linking one.').default(''),
  stock: z.number().int().min(0).max(100_000),
  reorderAt: z.number().int().min(0).max(100_000).default(10),
  origin: z.string().trim().max(120).default(''),
  storage: z.string().trim().max(300).default(''),
  ingredients: z.string().trim().max(800).default(''),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  diets: z.array(z.enum(DIETS)).default([]),
  season: z.array(z.number().int().min(1).max(12)).default([]),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  active: z.boolean().default(true),
})

admin.get('/products', validate({
  query: z.object({ q: z.string().trim().max(60).optional(), aisle: id.optional(), show: z.enum(['all', 'low', 'hidden']).default('all'), ...paging }),
}), async (req, res) => {
  const { q, aisle, show, page, limit } = req.valid.query
  const and = [show === 'hidden' ? { active: false } : show === 'low' ? { active: true, $expr: { $lte: ['$stock', '$reorderAt'] } } : {}]
  if (q) and.push(...matching(q))
  if (aisle) and.push({ category: aisle })
  const filter = { $and: and }
  const [products, total] = await Promise.all([
    Product.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).populate('category', 'name slug tint'),
    Product.countDocuments(filter),
  ])
  res.json({ products, total, page, pages: Math.max(1, Math.ceil(total / limit)) })
})

const slugify = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product'

admin.post('/products', validate({ body: productBody }), async (req, res) => {
  if (!(await Category.exists({ _id: req.valid.body.category }))) throw badRequest('Pick an aisle that exists.')
  let slug = slugify(req.valid.body.name)
  if (await Product.exists({ slug })) slug = `${slug}-${randomUUID().slice(0, 4)}`
  res.status(201).json({ product: await Product.create({ ...req.valid.body, slug }) })
})

admin.patch('/products/:id', validate({
  params: z.object({ id }),
  // Defaults belong to creating a product; an edit only touches what it was sent.
  body: z.object(Object.fromEntries(Object.entries(productBody.shape).map(([key, field]) => [key, (field.unwrap && field.def.type === 'default' ? field.unwrap() : field).optional()]))),
}), async (req, res) => {
  const changes = { ...req.valid.body }
  // A new photo replaces both views, so the old one from above has to go.
  if (changes.image !== undefined && !(await Product.exists({ _id: req.valid.params.id, image: changes.image }))) changes.imageAbove = ''
  const product = await Product.findByIdAndUpdate(req.valid.params.id, { $set: changes }, { returnDocument: 'after', runValidators: true }).populate('category', 'name slug tint')
  if (!product) throw notFound('That product does not exist.')
  res.json({ product })
})

/** Adds or removes stock. A delta can't trample a sale that happens at the same moment. */
admin.post('/products/:id/stock', validate({ params: z.object({ id }), body: z.object({ change: z.number().int().min(-100_000).max(100_000) }) }), async (req, res) => {
  const { change } = req.valid.body
  const product = await Product.findOneAndUpdate(
    { _id: req.valid.params.id, stock: { $gte: -change } }, { $inc: { stock: change } }, { returnDocument: 'after' },
  )
  if (!product) throw conflict('There is not that much stock to take away.')
  res.json({ stock: product.stock })
})

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } })

/** Goes by what the file contains, not what it calls itself. */
const imageType = (b) => {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  return null
}

admin.post('/uploads', upload.single('image'), async (req, res) => {
  const type = req.file && imageType(req.file.buffer)
  if (!type) throw badRequest('Upload a JPG, PNG or WebP photo.')
  const name = `${randomUUID()}.${type}`
  await mkdir(config.uploadDir, { recursive: true })
  await writeFile(path.join(config.uploadDir, name), req.file.buffer)
  res.status(201).json({ url: `/uploads/${name}` })
})

// --- people ---

admin.get('/customers', validate({ query: z.object({ q: z.string().trim().max(60).optional(), ...paging }) }), async (req, res) => {
  const { q, page, limit } = req.valid.query
  const re = q && new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
  const [result] = await User.aggregate([
    ...(re ? [{ $match: { $or: [{ name: re }, { email: re }] } }] : []),
    { $lookup: { from: 'orders', localField: '_id', foreignField: 'user', as: 'orders', pipeline: [{ $match: { status: { $nin: ['pending', 'cancelled'] } } }, { $project: { total: 1, placedAt: 1 } }] } },
    { $project: { name: 1, email: 1, role: 1, createdAt: 1, orders: { $size: '$orders' }, spent: { $sum: '$orders.total' }, lastOrder: { $max: '$orders.placedAt' } } },
    { $sort: { spent: -1, name: 1 } },
    { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], count: [{ $count: 'n' }] } },
  ])
  const total = result.count[0]?.n ?? 0
  res.json({ customers: result.rows.map(({ _id, ...c }) => ({ id: _id, ...c })), total, page, pages: Math.max(1, Math.ceil(total / limit)) })
})

admin.patch('/customers/:id/role', validate({ params: z.object({ id }), body: z.object({ role: z.enum(['customer', 'admin']) }) }), async (req, res) => {
  if (req.valid.params.id === req.user.id) throw conflict('You cannot change your own role. Ask another admin.')
  const user = await User.findByIdAndUpdate(req.valid.params.id, { role: req.valid.body.role }, { returnDocument: 'after' })
  if (!user) throw notFound('That person does not have an account.')
  res.json({ id: user.id, role: user.role })
})
