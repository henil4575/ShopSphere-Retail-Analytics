import { z } from 'zod'

export const id = z.string().regex(/^[0-9a-f]{24}$/i, 'That id is not valid.')
export const email = z.email('Enter an email address like name@example.com.').max(200).transform((v) => v.toLowerCase().trim())
export const password = z.string().min(8, 'Use at least 8 characters.').max(72, 'Use 72 characters or fewer.')
export const personName = z.string().trim().min(1, 'Enter your name.').max(80)

const required = (message, max = 120) => z.string({ error: message }).trim().min(1, message).max(max)

export const address = z.object({
  name: required('Who is the delivery for?', 80),
  line1: required('Enter a street address.'),
  line2: z.string().trim().max(120).default(''),
  city: required('Enter a city.', 80),
  state: z.string().trim().regex(/^[A-Za-z]{2}$/, 'Use the two-letter state, like NY.').transform((v) => v.toUpperCase()),
  zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/, 'Enter a 5-digit ZIP code.'),
  phone: z.string().trim().max(30).default(''),
})

export const cartItems = z.array(z.object({ product: id, qty: z.number().int().min(1).max(99) })).min(1).max(60)
export const paging = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(24) }
