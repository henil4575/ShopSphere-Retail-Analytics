import { Schema, model } from 'mongoose'

export const PAYMENT_STATUSES = ['pending', 'failed', 'paid', 'partially_refunded', 'refunded', 'cancelled']

const paymentSchema = new Schema({
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  provider: { type: String, enum: ['stripe', 'demo'], required: true },
  intentId: { type: String, unique: true, sparse: true },
  amount: { type: Number, required: true },
  currency: { type: String, required: true },
  status: { type: String, enum: PAYMENT_STATUSES, default: 'pending', index: true },
  card: { brand: String, last4: String },
  lastError: { type: String, default: '' },
  paidAt: Date,
  refundedAmount: { type: Number, default: 0 }, // includes refunds still in flight
  refunds: [new Schema({
    key: { type: String, required: true }, // ours; doubles as Stripe's idempotency key
    refundId: String,
    amount: { type: Number, required: true },
    reason: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'succeeded', 'failed'], default: 'pending' },
    items: [new Schema({ product: Schema.Types.ObjectId, qty: Number }, { _id: false })],
    by: { type: Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  }, { _id: false })],
  events: { type: [String], select: false }, // webhook events already handled
}, { timestamps: true })

export const Payment = model('Payment', paymentSchema)
