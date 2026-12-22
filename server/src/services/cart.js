import { config } from '../config.js'
import { badRequest } from '../middleware/errors.js'
import { Cart, Product } from '../models/index.js'

const { deliveryFee, freeDeliveryOver, maxPerItem } = config.store

export const deliveryFor = (subtotal) => (subtotal === 0 || subtotal >= freeDeliveryOver ? 0 : deliveryFee)

/**
 * Prices a list of { product, qty } from the database. Prices sent by a browser
 * are never used. Lines that can't be bought as asked come back with a problem.
 */
export async function priceLines(items) {
  const ids = items.map((i) => i.product)
  const products = await Product.find({ _id: { $in: ids } }).populate('category')
  const byId = new Map(products.map((p) => [p.id, p]))
  const lines = items.flatMap(({ product, qty }) => {
    const p = byId.get(String(product))
    if (!p) return []
    const problem = !p.active || p.stock === 0 ? 'gone' : p.stock < qty ? 'short' : null
    return [{ product: p.toCard(), qty, inStock: p.active ? Math.min(p.stock, maxPerItem) : 0, problem, lineTotal: p.price * qty }]
  })
  const subtotal = lines.filter((l) => l.problem !== 'gone').reduce((sum, l) => sum + l.lineTotal, 0)
  const fee = deliveryFor(subtotal)
  return {
    lines,
    count: lines.reduce((n, l) => n + l.qty, 0),
    subtotal,
    deliveryFee: fee,
    total: subtotal + fee,
    freeDeliveryOver,
    problems: lines.some((l) => l.problem),
  }
}

export async function getCart(userId) {
  const cart = await Cart.findOne({ user: userId })
  return priceLines(cart?.items ?? [])
}

export async function setItem(userId, productId, qty) {
  if (qty > 0) {
    const product = await Product.findOne({ _id: productId, active: true })
    if (!product) throw badRequest('That product is no longer sold.')
    qty = Math.min(qty, product.stock, maxPerItem)
  }
  await Cart.updateOne({ user: userId }, { $setOnInsert: { items: [] } }, { upsert: true })
  if (qty <= 0) {
    await Cart.updateOne({ user: userId }, { $pull: { items: { product: productId } } })
  } else {
    const changed = await Cart.updateOne({ user: userId, 'items.product': productId }, { $set: { 'items.$.qty': qty } })
    if (!changed.matchedCount) {
      await Cart.updateOne(
        { user: userId, 'items.product': { $ne: productId } },
        { $push: { items: { product: productId, qty } } },
      )
    }
  }
  return getCart(userId)
}

/** Adds several things at once: a recipe, an old order, or a basket filled before signing in. */
export async function addItems(userId, items, { keepLarger = false } = {}) {
  const cart = (await Cart.findOne({ user: userId })) ?? new Cart({ user: userId, items: [] })
  const products = new Map((await Product.find({ _id: { $in: items.map((i) => i.product) }, active: true })).map((p) => [p.id, p]))
  const skipped = []
  for (const { product, qty } of items) {
    const p = products.get(String(product))
    if (!p || p.stock === 0) {
      skipped.push(String(product))
      continue
    }
    const line = cart.items.find((i) => String(i.product) === p.id)
    const wanted = keepLarger ? Math.max(line?.qty ?? 0, qty) : (line?.qty ?? 0) + qty
    const allowed = Math.min(wanted, p.stock, maxPerItem)
    if (line) line.qty = allowed
    else cart.items.push({ product: p.id, qty: allowed })
  }
  await cart.save()
  return { cart: await getCart(userId), skipped }
}
