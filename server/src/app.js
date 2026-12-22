import path from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import { pinoHttp } from 'pino-http'
import { config } from './config.js'
import { log } from './log.js'
import { errorHandler, unknownRoute } from './middleware/errors.js'
import { apiLimit } from './middleware/limits.js'
import { account } from './routes/account.js'
import { admin } from './routes/admin.js'
import { auth } from './routes/auth.js'
import { cart } from './routes/cart.js'
import { catalogue } from './routes/catalogue.js'
import { checkout } from './routes/checkout.js'
import { orders } from './routes/orders.js'
import { webhooks } from './routes/webhooks.js'

export function createApp() {
  const app = express()
  app.set('trust proxy', config.trustProxy)
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }))
  if (config.env !== 'test') app.use(pinoHttp({ logger: log, autoLogging: { ignore: (req) => req.url === '/api/health' }, customLogLevel: (req, res) => (res.statusCode >= 500 ? 'error' : 'debug') }))

  app.use('/api/webhooks', webhooks)
  app.use(express.json({ limit: '100kb' }))
  app.use(cookieParser())

  app.get('/api/health', (req, res) => {
    const up = mongoose.connection.readyState === 1
    res.status(up ? 200 : 503).json({ ok: up, payments: config.payments.provider })
  })
  app.use('/uploads', express.static(path.resolve(config.uploadDir), { immutable: true, maxAge: '365d', index: false }))

  app.use('/api', apiLimit)
  app.use('/api/auth', auth)
  app.use('/api/cart', cart)
  app.use('/api/checkout', checkout)
  app.use('/api/orders', orders)
  app.use('/api/account', account)
  app.use('/api/admin', admin)
  app.use('/api', catalogue)

  app.use(unknownRoute)
  app.use(errorHandler)
  return app
}
