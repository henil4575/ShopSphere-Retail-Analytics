import { Router } from 'express'
import { z } from 'zod'
import { signedIn } from '../middleware/auth.js'
import { notFound } from '../middleware/errors.js'
import { checkoutLimit } from '../middleware/limits.js'
import { validate } from '../middleware/validate.js'
import { Payment, User } from '../models/index.js'
import { gateway } from '../payments/index.js'
import { startCheckout } from '../services/checkout.js'
import { presentOrder } from '../services/orders.js'
import { listSlots } from '../services/slots.js'
import { address, id } from './schemas.js'

export const checkout = Router()

checkout.get('/options', async (req, res) => res.json({ days: await listSlots(), payments: gateway.publicConfig }))

checkout.post('/', signedIn, checkoutLimit, validate({
  body: z.object({
    address,
    saveAddress: z.boolean().default(false),
    slot: z.object({ date: z.iso.date(), window: z.string().regex(/^\d\d:\d\d-\d\d:\d\d$/) }, { error: 'Pick a delivery time.' }),
    substitutions: z.enum(['similar', 'skip']).default('similar'),
    note: z.string().trim().max(300).default(''),
  }),
}), async (req, res) => {
  const { saveAddress, ...details } = req.valid.body
  const user = await User.findById(req.user.id)
  const { order, clientSecret } = await startCheckout({ user, ...details })
  if (saveAddress) {
    const same = user.addresses.some((a) => a.line1 === details.address.line1 && a.zip === details.address.zip && a.line2 === details.address.line2)
    if (!same) {
      user.addresses.push(details.address)
      await user.save()
    }
  }
  res.status(201).json({ order: await presentOrder(order), clientSecret, payments: gateway.publicConfig })
})

// Only exists while the shop runs without Stripe keys.
if (gateway.provider === 'demo') {
  checkout.post('/demo-pay', signedIn, checkoutLimit, validate({
    body: z.object({ order: id, cardNumber: z.string().max(30) }),
  }), async (req, res) => {
    const payment = await Payment.findOne({ order: req.valid.body.order, user: req.user.id, status: { $in: ['pending', 'failed'] } })
    if (!payment) throw notFound('This order is not waiting for a payment.')
    const result = await gateway.pay({ intentId: payment.intentId, amount: payment.amount, currency: payment.currency, cardNumber: req.valid.body.cardNumber })
    res.status(result.error ? 402 : 200).json(result.error ? { error: { message: result.error } } : { ok: true })
  })
}
