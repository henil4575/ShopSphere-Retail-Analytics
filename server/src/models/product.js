import { Schema, model } from 'mongoose'

export const DIETS = ['vegan', 'vegetarian', 'gluten-free', 'dairy-free']
export const ALLERGENS = ['wheat', 'milk', 'eggs', 'peanuts', 'tree nuts', 'sesame', 'soy']
export const UNITS = ['lb', 'oz', 'fl oz', 'each']

const cents = { type: Number, min: 0, validate: { validator: (v) => v === null || Number.isInteger(v), message: 'Prices are whole cents.' } }

const productSchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true },
  category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
  price: { ...cents, required: true },
  wasPrice: { ...cents, default: null },
  size: { type: String, required: true },
  measure: { value: { type: Number, min: 0, required: true }, unit: { type: String, enum: UNITS, required: true } },
  description: { type: String, default: '' },
  image: { type: String, default: '' },
  imageAbove: { type: String, default: '' },
  stock: { type: Number, min: 0, default: 0 },
  reorderAt: { type: Number, min: 0, default: 10 },
  origin: { type: String, default: '' },
  storage: { type: String, default: '' },
  ingredients: { type: String, default: '' },
  allergens: [{ type: String, enum: ALLERGENS }],
  diets: [{ type: String, enum: DIETS }],
  season: [{ type: Number, min: 1, max: 12 }], // months; empty means all year
  tags: [String],
  popularity: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true })

productSchema.index({ active: 1, category: 1, price: 1 })
productSchema.index({ active: 1, popularity: -1 })

/** What shoppers see. Exact stock stays private until it is low enough to matter. */
productSchema.methods.toCard = function () {
  const { value, unit } = this.measure
  return {
    id: this.id,
    slug: this.slug,
    name: this.name,
    category: this.category?.slug ? { slug: this.category.slug, name: this.category.name, tint: this.category.tint } : undefined,
    price: this.price,
    wasPrice: this.wasPrice > this.price ? this.wasPrice : null,
    size: this.size,
    perUnit: unit === 'each' && value <= 1 ? null : { cents: this.price / (value || 1), unit },
    image: this.image,
    imageAbove: this.imageAbove,
    available: this.active && this.stock > 0,
    left: this.stock <= 5 ? this.stock : null,
    diets: this.diets,
    season: this.season,
  }
}
productSchema.methods.toDetail = function () {
  return {
    ...this.toCard(),
    description: this.description,
    origin: this.origin,
    storage: this.storage,
    ingredients: this.ingredients,
    allergens: this.allergens,
  }
}

export const Product = model('Product', productSchema)
