import { Schema, model } from 'mongoose'

const categorySchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  blurb: { type: String, default: '' },
  tint: { type: String, default: '#BFE0F3' },
  cover: { type: String, default: '' }, // slug of the product pictured on the aisle
  order: { type: Number, default: 0 },
})

export const Category = model('Category', categorySchema)
