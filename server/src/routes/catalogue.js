import { Router } from 'express'
import { z } from 'zod'
import { recipes } from '../content/recipes.js'
import { notFound } from '../middleware/errors.js'
import { validate } from '../middleware/validate.js'
import { Category, DIETS, Product } from '../models/index.js'
import { shopTime } from '../services/slots.js'
import { paging } from './schemas.js'

export const catalogue = Router()

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const listOf = (values) => z.string().transform((v) => v.split(',').filter(Boolean)).pipe(z.array(z.enum(values))).optional()

const SORTS = {
  popular: { popularity: -1, name: 1 },
  'price-low': { price: 1, name: 1 },
  'price-high': { price: -1, name: 1 },
  name: { name: 1 },
}

const listQuery = z.object({
  aisle: z.string().max(40).optional(),
  q: z.string().trim().max(60).optional(),
  diet: listOf(DIETS),
  offers: z.enum(['1']).optional(),
  season: z.enum(['1']).optional(),
  sort: z.enum(Object.keys(SORTS)).default('popular'),
  ...paging,
  limit: z.coerce.number().int().min(1).max(100).default(60),
})

/** Every word has to appear somewhere in the name or tags, in any order. */
export const matching = (q) => q.split(/\s+/).filter(Boolean).map((word) => {
  const re = new RegExp(escape(word), 'i')
  return { $or: [{ name: re }, { tags: re }] }
})

catalogue.get('/aisles', async (req, res) => {
  const [aisles, counts] = await Promise.all([
    Category.find().sort('order'),
    Product.aggregate([{ $match: { active: true } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
  ])
  res.json({
    aisles: aisles.map((a) => ({
      id: a.id, slug: a.slug, name: a.name, blurb: a.blurb, tint: a.tint, cover: a.cover,
      count: counts.find((c) => String(c._id) === a.id)?.count ?? 0,
    })),
  })
})

catalogue.get('/products', validate({ query: listQuery }), async (req, res) => {
  const { aisle, q, diet, offers, season, sort, page, limit } = req.valid.query
  const and = [{ active: true }]
  if (aisle) {
    const category = await Category.findOne({ slug: aisle })
    if (!category) throw notFound('There is no aisle by that name.')
    and.push({ category: category.id })
  }
  if (q) and.push(...matching(q))
  if (diet?.length) and.push({ diets: { $all: diet } })
  if (offers) and.push({ $expr: { $gt: ['$wasPrice', '$price'] } })
  if (season) and.push({ season: shopTime().month })

  const filter = { $and: and }
  const [products, total] = await Promise.all([
    Product.find(filter).sort(SORTS[sort]).skip((page - 1) * limit).limit(limit).populate('category'),
    Product.countDocuments(filter),
  ])
  res.json({ products: products.map((p) => p.toCard()), total, page, pages: Math.max(1, Math.ceil(total / limit)) })
})

catalogue.get('/products/:slug', async (req, res) => {
  const product = await Product.findOne({ slug: req.params.slug, active: true }).populate('category')
  if (!product) throw notFound('We do not sell that, or we have stopped.')
  const nearby = await Product.find({ active: true, category: product.category.id, _id: { $ne: product.id } })
    .sort('-popularity').limit(4).populate('category')
  res.json({
    product: product.toDetail(),
    nearby: nearby.map((p) => p.toCard()),
    recipes: recipes.filter((r) => r.items.some((i) => i.slug === product.slug)).map(({ slug, name, minutes, serves }) => ({ slug, name, minutes, serves })),
  })
})

const withProducts = async (list) => {
  const slugs = [...new Set(list.flatMap((r) => r.items.map((i) => i.slug)))]
  const products = await Product.find({ slug: { $in: slugs }, active: true }).populate('category')
  const bySlug = new Map(products.map((p) => [p.slug, p.toCard()]))
  return list.map((r) => ({ ...r, items: r.items.flatMap((i) => (bySlug.has(i.slug) ? [{ ...i, product: bySlug.get(i.slug) }] : [])) }))
}

catalogue.get('/recipes', async (req, res) => res.json({ recipes: await withProducts(recipes) }))
catalogue.get('/recipes/:slug', async (req, res) => {
  const recipe = recipes.find((r) => r.slug === req.params.slug)
  if (!recipe) throw notFound('We do not have that recipe.')
  res.json({ recipe: (await withProducts([recipe]))[0] })
})
