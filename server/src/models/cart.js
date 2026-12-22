import { Schema, model } from 'mongoose'

const cartSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  items: [new Schema({
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    qty: { type: Number, min: 1, required: true },
  }, { _id: false })],
}, { timestamps: true })

export const Cart = model('Cart', cartSchema)
