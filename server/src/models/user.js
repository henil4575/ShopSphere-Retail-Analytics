import bcrypt from 'bcryptjs'
import { Schema, model } from 'mongoose'

export const addressFields = {
  name: { type: String, required: true, trim: true },
  line1: { type: String, required: true, trim: true },
  line2: { type: String, trim: true, default: '' },
  city: { type: String, required: true, trim: true },
  state: { type: String, required: true, trim: true, uppercase: true },
  zip: { type: String, required: true, trim: true },
  phone: { type: String, trim: true, default: '' },
}

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer', index: true },
  addresses: [new Schema(addressFields)],
  saved: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
  // One entry per signed-in device. Only hashes are kept, never the tokens.
  sessions: {
    type: [new Schema({
      tokenHash: { type: String, required: true },
      previousHash: String,
      rotatedAt: Date,
      expiresAt: { type: Date, required: true },
    })],
    select: false,
  },
}, { timestamps: true })

userSchema.statics.hashPassword = (password) => bcrypt.hash(password, 11)
userSchema.methods.checkPassword = function (password) {
  return bcrypt.compare(password, this.passwordHash)
}
userSchema.methods.toPublic = function () {
  return {
    id: this.id, name: this.name, email: this.email, role: this.role, addresses: this.addresses, saved: this.saved,
  }
}

export const User = model('User', userSchema)
