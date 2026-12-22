import { Schema, model } from 'mongoose'
import { addressFields } from './user.js'

export const ORDER_STATUSES = ['pending', 'placed', 'packed', 'on_the_way', 'delivered', 'cancelled']

/** Which way an order can move. Anything not listed is refused. */
export const NEXT_STATUS = { placed: 'packed', packed: 'on_the_way', on_the_way: 'delivered' }

const orderSchema = new Schema({
  number: { type: String, required: true, unique: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
  // Name and price are copied on purpose: a receipt must not change when the shelf price does.
  items: [new Schema({
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    size: String,
    price: { type: Number, required: true },
    qty: { type: Number, min: 1, required: true },
    refundedQty: { type: Number, default: 0 },
  }, { _id: false })],
  subtotal: { type: Number, required: true },
  deliveryFee: { type: Number, required: true },
  total: { type: Number, required: true },
  address: addressFields,
  slot: { date: { type: String, required: true }, window: { type: String, required: true } },
  substitutions: { type: String, enum: ['similar', 'skip'], default: 'similar' },
  note: { type: String, default: '' },
  history: [new Schema({
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    note: String,
  }, { _id: false })],
  // What the customer said was wrong. Open until sortedAt is set.
  problem: { note: String, items: [{ type: Schema.Types.ObjectId, ref: 'Product' }], at: Date, sortedAt: Date },
  placedAt: Date,
  expiresAt: Date, // when an unpaid order gives its stock back
}, { timestamps: true })

orderSchema.index({ status: 1, placedAt: -1 })
orderSchema.index({ status: 1, expiresAt: 1 })
orderSchema.index({ 'slot.date': 1, 'slot.window': 1 })

export const Order = model('Order', orderSchema)
