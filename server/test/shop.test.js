import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Product } from '../src/models/index.js'
import { api, product, signIn } from './helpers.js'

describe('catalogue', () => {
  it('filters by aisle, diet, offers and search', async () => {
    const get = async (q) => (await api.get(`/api/products?${q}`).expect(200)).body.products
    expect((await get('aisle=bakery')).every((p) => p.category.slug === 'bakery')).toBe(true)
    expect((await get('aisle=dairy&diet=dairy-free')).map((p) => p.slug)).toEqual(['eggs'])
    expect((await get('offers=1')).every((p) => p.wasPrice > p.price)).toBe(true)
    expect((await get('q=tomato')).map((p) => p.slug).sort()).toEqual(['chopped-tomatoes', 'vine-tomatoes'])
    expect(await get('q=.*')).toEqual([])
    const prices = (await get('sort=price-low')).map((p) => p.price)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))
  })

  it('shows how many are left only when it is nearly gone', async () => {
    const left = async (slug) => (await api.get(`/api/products/${slug}`)).body.product.left
    expect(await left('camembert')).toBe(4)
    expect(await left('whole-milk')).toBeNull()
  })

  it('hides products that are switched off', async () => {
    await Product.updateOne({ slug: 'eggs' }, { active: false })
    await api.get('/api/products/eggs').expect(404)
  })

  it('has both photos of everything it sells', async () => {
    const files = (await Product.find()).flatMap((p) => [p.image, p.imageAbove])
    expect(files.filter((f) => !existsSync(new URL(`../../client/public${f}`, import.meta.url)))).toEqual([])
  })

  it('links every recipe to something on the shelf', async () => {
    const { body } = await api.get('/api/recipes').expect(200)
    for (const r of body.recipes) for (const i of r.items) expect(i.product.price, `${r.slug}: ${i.slug}`).toBeGreaterThan(0)
  })
})

describe('basket', () => {
  it('prices from the database and charges delivery under $35', async () => {
    const me = await signIn()
    const eggs = await product('eggs')
    const { body } = await me.put(`/cart/items/${eggs.id}`).send({ qty: 2, price: 1 }).expect(200)
    expect(body.cart).toMatchObject({ subtotal: 958, deliveryFee: 499, total: 1457, count: 2 })
    const more = await me.put(`/cart/items/${eggs.id}`).send({ qty: 8 }).expect(200)
    expect(more.body.cart).toMatchObject({ subtotal: 3832, deliveryFee: 0 })
    const none = await me.put(`/cart/items/${eggs.id}`).send({ qty: 0 }).expect(200)
    expect(none.body.cart).toMatchObject({ lines: [], total: 0 })
  })

  it('never lets the basket hold more than there is', async () => {
    const me = await signIn()
    const { body } = await me.put(`/cart/items/${(await product('camembert')).id}`).send({ qty: 20 }).expect(200)
    expect(body.cart.lines[0].qty).toBe(4)
  })

  it('merges a guest basket by keeping the larger quantity', async () => {
    const me = await signIn()
    const [eggs, milk] = [await product('eggs'), await product('whole-milk')]
    await me.put(`/cart/items/${eggs.id}`).send({ qty: 3 })
    const { body } = await me.post('/cart/merge').send({ items: [{ product: eggs.id, qty: 1 }, { product: milk.id, qty: 2 }] }).expect(200)
    expect(Object.fromEntries(body.cart.lines.map((l) => [l.product.slug, l.qty]))).toEqual({ eggs: 3, 'whole-milk': 2 })
  })

  it('quotes a basket for someone who is not signed in', async () => {
    const { body } = await api.post('/api/cart/quote').send({ items: [{ product: (await product('eggs')).id, qty: 1 }] }).expect(200)
    expect(body.cart.total).toBe(978)
  })
})

describe('account', () => {
  it('saves products and addresses', async () => {
    const me = await signIn()
    const eggs = await product('eggs')
    await me.put(`/account/saved/${eggs.id}`).send({ saved: true }).expect(200)
    expect((await me.get('/account/saved')).body.products.map((p) => p.slug)).toEqual(['eggs'])
    const bad = await me.post('/account/addresses').send({ name: 'C', line1: '1 A St', city: 'X', state: 'New York', zip: '1' }).expect(400)
    expect(Object.keys(bad.body.error.details)).toEqual(['state', 'zip'])
  })
})
