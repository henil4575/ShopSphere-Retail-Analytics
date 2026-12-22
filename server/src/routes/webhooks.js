import express, { Router } from 'express'
import { handleWebhook } from '../services/payments.js'

export const webhooks = Router()

// Stripe signs the exact bytes it sends, so this route reads the body raw.
// It has to be mounted before express.json().
webhooks.post('/stripe', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
  const result = await handleWebhook(req.body, req.get('stripe-signature'))
  res.json({ received: true, result })
})
