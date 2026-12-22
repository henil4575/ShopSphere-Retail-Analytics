import Stripe from 'stripe'

/** The real thing. Same shape as demo.js, so nothing else needs to know which is in use. */
export function stripeGateway({ secretKey, publishableKey, webhookSecret }) {
  const stripe = new Stripe(secretKey, { maxNetworkRetries: 2, timeout: 20_000 })
  return {
    provider: 'stripe',
    publicConfig: { provider: 'stripe', publishableKey },

    async createIntent({ amount, currency, orderId, orderNumber, email }) {
      const intent = await stripe.paymentIntents.create({
        amount,
        currency,
        receipt_email: email,
        description: `ShopSphere order ${orderNumber}`,
        automatic_payment_methods: { enabled: true },
        metadata: { orderId, orderNumber },
      }, { idempotencyKey: `intent_${orderId}` })
      return { id: intent.id, clientSecret: intent.client_secret }
    },

    /** Returns false when it is too late because the money has already moved. */
    async cancelIntent(id) {
      try {
        await stripe.paymentIntents.cancel(id)
        return true
      } catch (err) {
        if (err.code !== 'payment_intent_unexpected_state') throw err
        const intent = await stripe.paymentIntents.retrieve(id)
        return intent.status === 'canceled'
      }
    },

    async refund({ intentId, amount, key, orderId }) {
      const refund = await stripe.refunds.create({
        payment_intent: intentId, amount, metadata: { refundKey: key, orderId },
      }, { idempotencyKey: `refund_${key}` })
      return { id: refund.id, status: refund.status }
    },

    async cardFor(intentId) {
      const intent = await stripe.paymentIntents.retrieve(intentId, { expand: ['latest_charge'] })
      const card = intent.latest_charge?.payment_method_details?.card
      return card && { brand: card.brand, last4: card.last4 }
    },

    readEvent: (rawBody, signature) => stripe.webhooks.constructEvent(rawBody, signature, webhookSecret),
  }
}
