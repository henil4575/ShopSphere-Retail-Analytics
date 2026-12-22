import { rateLimit } from 'express-rate-limit'
import { config } from '../config.js'

const limiter = (minutes, limit, message) => rateLimit({
  windowMs: minutes * 60_000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => config.env === 'test',
  handler: (req, res) => res.status(429).json({ error: { message } }),
})

export const apiLimit = limiter(1, 300, 'Too many requests. Wait a minute and try again.')
export const authLimit = limiter(15, 20, 'Too many attempts. Wait 15 minutes and try again.')
export const checkoutLimit = limiter(10, 30, 'Too many checkout attempts. Wait a few minutes and try again.')
