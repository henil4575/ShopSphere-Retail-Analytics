import { Router } from 'express'
import { z } from 'zod'
import { signedIn } from '../middleware/auth.js'
import { conflict, notFound, unauthorized } from '../middleware/errors.js'
import { validate } from '../middleware/validate.js'
import { Product, User } from '../models/index.js'
import { address, email, id, password, personName } from './schemas.js'

export const account = Router()
account.use(signedIn)

const me = async (req, extra) => {
  const user = await User.findById(req.user.id).select(extra)
  if (!user) throw unauthorized()
  return user
}

account.patch('/', validate({ body: z.object({ name: personName, email }) }), async (req, res) => {
  const user = await me(req)
  if (await User.exists({ email: req.valid.body.email, _id: { $ne: user.id } })) throw conflict('Another account uses that email.')
  await user.set(req.valid.body).save()
  res.json({ user: user.toPublic() })
})

account.put('/password', validate({ body: z.object({ current: z.string().min(1, 'Enter your current password.'), next: password }) }), async (req, res) => {
  const user = await me(req, '+passwordHash +sessions')
  if (!(await user.checkPassword(req.valid.body.current))) throw conflict('Your current password is not right.')
  user.passwordHash = await User.hashPassword(req.valid.body.next)
  user.sessions = [] // sign out everywhere
  await user.save()
  res.status(204).end()
})

account.post('/addresses', validate({ body: address }), async (req, res) => {
  const user = await me(req)
  user.addresses.push(req.valid.body)
  await user.save()
  res.status(201).json({ user: user.toPublic() })
})

account.delete('/addresses/:id', validate({ params: z.object({ id }) }), async (req, res) => {
  const user = await me(req)
  if (!user.addresses.id(req.valid.params.id)) throw notFound('That address is already gone.')
  user.addresses.pull(req.valid.params.id)
  await user.save()
  res.json({ user: user.toPublic() })
})

account.get('/saved', async (req, res) => {
  const user = await me(req)
  const products = await Product.find({ _id: { $in: user.saved }, active: true }).populate('category')
  res.json({ products: products.map((p) => p.toCard()) })
})

account.put('/saved/:id', validate({ params: z.object({ id }), body: z.object({ saved: z.boolean() }) }), async (req, res) => {
  const { id: product } = req.valid.params
  if (req.valid.body.saved && !(await Product.exists({ _id: product, active: true }))) throw notFound('That product is no longer sold.')
  const change = req.valid.body.saved ? { $addToSet: { saved: product } } : { $pull: { saved: product } }
  const user = await User.findByIdAndUpdate(req.user.id, change, { returnDocument: 'after' })
  res.json({ saved: user.saved })
})
