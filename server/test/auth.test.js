import { describe, expect, it } from 'vitest'
import { User } from '../src/models/index.js'
import { api, signIn } from './helpers.js'

const cookieOf = (res) => res.headers['set-cookie']?.[0].split(';')[0]

describe('accounts', () => {
  it('registers a customer and never returns or stores the password', async () => {
    const res = await api.post('/api/auth/register').send({ name: 'Ada', email: 'ADA@example.com', password: 'long enough', role: 'admin' }).expect(201)
    expect(res.body.user).toMatchObject({ email: 'ada@example.com', role: 'customer' })
    expect(JSON.stringify(res.body)).not.toMatch(/long enough|passwordHash/)
    const stored = await User.findOne({ email: 'ada@example.com' }).select('+passwordHash')
    expect(stored.passwordHash).toMatch(/^\$2/)
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i)
    expect(res.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i)
  })

  it('says which field is wrong', async () => {
    const res = await api.post('/api/auth/register').send({ name: 'Ada', email: 'nope', password: 'short' }).expect(400)
    expect(Object.keys(res.body.error.details)).toEqual(['email', 'password'])
  })

  it('refuses a second account on one email, and a wrong password', async () => {
    await api.post('/api/auth/register').send({ name: 'C', email: 'casey@shopsphere.example', password: 'long enough' }).expect(409)
    const wrong = await api.post('/api/auth/login').send({ email: 'casey@shopsphere.example', password: 'wrong' }).expect(401)
    const unknown = await api.post('/api/auth/login').send({ email: 'nobody@example.com', password: 'wrong' }).expect(401)
    expect(wrong.body).toEqual(unknown.body)
  })

  it('does not treat a query object as an email', async () => {
    await api.post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } }).expect(400)
  })
})

describe('refresh tokens', () => {
  it('swaps the cookie each time, and forgives two tabs racing', async () => {
    const { cookie } = await signIn()
    const first = await api.post('/api/auth/refresh').set('cookie', cookie).expect(200)
    expect(cookieOf(first)).not.toBe(cookie)
    const again = await api.post('/api/auth/refresh').set('cookie', cookie).expect(200)
    expect(cookieOf(again)).toBeUndefined()
    await api.post('/api/auth/refresh').set('cookie', cookieOf(first)).expect(200)
  })

  it('ends the session when an old token comes back later', async () => {
    const { cookie, user } = await signIn()
    const first = await api.post('/api/auth/refresh').set('cookie', cookie).expect(200)
    await User.updateOne({ _id: user.id }, { $set: { 'sessions.$[].rotatedAt': new Date(Date.now() - 60_000) } })
    await api.post('/api/auth/refresh').set('cookie', cookie).expect(401)
    await api.post('/api/auth/refresh').set('cookie', cookieOf(first)).expect(401)
  })

  it('lets one person sign in on several devices at the same moment', async () => {
    const devices = await Promise.all(Array.from({ length: 6 }, () => signIn()))
    for (const { cookie } of devices) await api.post('/api/auth/refresh').set('cookie', cookie).expect(200)
  })

  it('stops working after signing out', async () => {
    const { cookie } = await signIn()
    await api.post('/api/auth/logout').set('cookie', cookie).expect(204)
    await api.post('/api/auth/refresh').set('cookie', cookie).expect(401)
  })
})

describe('roles', () => {
  const adminOnly = ['/overview', '/orders', '/orders.csv', '/products', '/customers']

  it.each(adminOnly)('keeps customers and strangers out of /admin%s', async (path) => {
    await api.get(`/api/admin${path}`).expect(401)
    await (await signIn()).get(`/admin${path}`).expect(403)
    await (await signIn('admin')).get(`/admin${path}`).expect(200)
  })

  it('takes effect straight away when admin is removed', async () => {
    const admin = await signIn('admin')
    await User.updateOne({ _id: admin.user.id }, { role: 'customer' })
    await admin.get('/admin/orders').expect(403)
  })

  it('does not let an admin change their own role', async () => {
    const admin = await signIn('admin')
    await admin.patch(`/admin/customers/${admin.user.id}/role`).send({ role: 'customer' }).expect(409)
  })
})
