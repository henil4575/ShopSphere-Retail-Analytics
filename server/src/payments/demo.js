import { randomBytes } from 'node:crypto'
import Stripe from 'stripe'

/**
 * Stands in for Stripe until keys are added. No money and no network, but it
 * sends the same signed webhook events, so orders, refunds and retries run
 * through exactly the code that real payments will use.
 */
const id = (prefix) => `${prefix}_demo_${randomBytes(12).toString('hex')}`

export const TEST_CARDS = {
  4242424242424242: { brand: 'visa' },
  5555555555554444: { brand: 'mastercard' },
  4000000000000002: { brand: 'visa', error: 'Your card was declined.' },
  4000000000009995: { brand: 'visa', error: 'Your card has insufficient funds.' },
}

export function demoGateway({ webhookSecret }) {
  let deliver = async () => {}

  const send = (type, object) => {
    const payload = JSON.stringify({
      id: id('evt'), object: 'event', type, created: Math.floor(Date.now() / 1000), data: { object },
    })
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret })
    return deliver(Buffer.from(payload), signature)
  }

  return {
    provider: 'demo',
    publicConfig: { provider: 'demo' },
    onEvent: (handler) => { deliver = handler },

    async createIntent() {
      const intentId = id('pi')
      return { id: intentId, clientSecret: `${intentId}_secret_${randomBytes(8).toString('hex')}` }
    },
    cancelIntent: async () => true,

    async refund({ intentId, amount, key, orderId }) {
      const refund = { id: id('re'), object: 'refund', payment_intent: intentId, amount, status: 'succeeded', metadata: { refundKey: key, orderId } }
      setTimeout(() => send('refund.updated', refund).catch(() => {}), 400).unref()
      return { id: refund.id, status: 'pending' }
    },

    /** What the test card form calls. */
    async pay({ intentId, amount, currency, cardNumber }) {
      const number = cardNumber.replace(/\D/g, '')
      const card = TEST_CARDS[number]
      if (!card) return { error: 'Use one of the test cards. This form never takes a real one.' }
      const details = { brand: card.brand, last4: number.slice(-4) }
      if (card.error) {
        await send('payment_intent.payment_failed', { id: intentId, object: 'payment_intent', amount, currency, last_payment_error: { message: card.error } })
        return { error: card.error }
      }
      await send('payment_intent.succeeded', {
        id: intentId, object: 'payment_intent', amount, amount_received: amount, currency, status: 'succeeded',
        latest_charge: { payment_method_details: { card: details } },
      })
      return { ok: true }
    },

    readEvent: (rawBody, signature) => Stripe.webhooks.constructEvent(rawBody, signature, webhookSecret),
  }
}
