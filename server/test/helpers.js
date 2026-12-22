import request from 'supertest'
import { createApp } from '../src/app.js'
import { Product } from '../src/models/index.js'
import { DEMO_PASSWORD } from '../src/seed/seed.js'

export const app = createApp()
export const api = request(app)

export const ADDRESS = { name: 'Casey Shopper', line1: '18 Maple Street', city: 'Brooklyn', state: 'ny', zip: '11201' }
export const GOOD_CARD = '4242 4242 4242 4242'
export const DECLINED_CARD = '4000 0000 0000 0002'

export async function signIn(who = 'casey') {
  const res = await api.post('/api/auth/login').send({ email: `${who}@shopsphere.example`, password: DEMO_PASSWORD }).expect(200)
  const call = (method) => (path) => api[method](`/api${path}`).set('authorization', `Bearer ${res.body.accessToken}`)
  return { ...Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((m) => [m, call(m)])), user: res.body.user, cookie: res.headers['set-cookie'][0].split(';')[0] }
}

export const product = (slug) => Product.findOne({ slug })

export async function openSlot() {
  const { body } = await api.get('/api/checkout/options').expect(200)
  for (const day of body.days) {
    const slot = day.windows.find((w) => w.open)
    if (slot) return { date: day.date, window: slot.window }
  }
  throw new Error('no open slot')
}

/** Fills the basket and starts a checkout. basket: { slug: qty } */
export async function startOrder(me, basket) {
  for (const [slug, qty] of Object.entries(basket)) {
    await me.put(`/cart/items/${(await product(slug)).id}`).send({ qty }).expect(200)
  }
  const res = await me.post('/checkout').send({ address: ADDRESS, slot: await openSlot() })
  return res
}

export async function placeOrder(me, basket) {
  const { body } = await startOrder(me, basket)
  await me.post('/checkout/demo-pay').send({ order: body.order.id, cardNumber: GOOD_CARD }).expect(200)
  return (await me.get(`/orders/${body.order.number}`).expect(200)).body.order
}

export async function until(check, ms = 3000) {
  const end = Date.now() + ms
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error('gave up waiting')
    await new Promise((r) => setTimeout(r, 50))
  }
}
