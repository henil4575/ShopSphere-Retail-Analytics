import { z } from 'zod'
import { readEnvFile } from './env.js'

const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true')

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  MONGODB_URI: z.string().optional(),
  CLIENT_URL: z.url().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_REFRESH_SECRET: z.string().min(32).optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  ALLOW_LIVE_PAYMENTS: flag,
  ALLOW_DEMO_PAYMENTS: flag,
  STORE_TIMEZONE: z.string().default('America/New_York'),
  UPLOAD_DIR: z.string().default('uploads'),
  TRUST_PROXY: z.coerce.number().int().default(0),
  LOG_LEVEL: z.string().default('info'),
})

export function loadConfig(env = process.env) {
  // An empty line in .env means "not set", not "set to nothing".
  const given = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''))
  const parsed = schema.safeParse(given)
  if (!parsed.success) {
    throw new Error(`Check your environment settings.\n${z.prettifyError(parsed.error)}`)
  }
  const c = parsed.data
  const production = c.NODE_ENV === 'production'
  const problems = []

  if (production) {
    if (!c.MONGODB_URI) problems.push('MONGODB_URI is required in production.')
    if (!c.JWT_ACCESS_SECRET || !c.JWT_REFRESH_SECRET) {
      problems.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required in production.')
    }
  }
  if (c.JWT_ACCESS_SECRET && c.JWT_ACCESS_SECRET === c.JWT_REFRESH_SECRET) {
    problems.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different.')
  }

  const stripeKeys = [c.STRIPE_SECRET_KEY, c.STRIPE_PUBLISHABLE_KEY, c.STRIPE_WEBHOOK_SECRET]
  const stripe = stripeKeys.every(Boolean)
  if (!stripe && stripeKeys.some(Boolean)) {
    problems.push('Set all three Stripe values (secret key, publishable key, webhook secret) or none of them.')
  }
  if (stripe && !/^(sk|rk)_test_/.test(c.STRIPE_SECRET_KEY) && !c.ALLOW_LIVE_PAYMENTS) {
    problems.push('STRIPE_SECRET_KEY is not a test key. Set ALLOW_LIVE_PAYMENTS=true to charge real cards.')
  }
  if (!stripe && production && !c.ALLOW_DEMO_PAYMENTS) {
    problems.push('Add Stripe keys, or set ALLOW_DEMO_PAYMENTS=true to run production without real payments.')
  }
  if (problems.length) throw new Error(`Check your environment settings.\n- ${problems.join('\n- ')}`)

  return {
    env: c.NODE_ENV,
    production,
    port: c.PORT,
    mongoUri: c.MONGODB_URI,
    clientUrl: c.CLIENT_URL,
    jwt: {
      accessSecret: c.JWT_ACCESS_SECRET ?? 'development-only-access-secret-do-not-deploy',
      refreshSecret: c.JWT_REFRESH_SECRET ?? 'development-only-refresh-secret-do-not-deploy',
      accessMinutes: 15,
      refreshDays: 30,
    },
    payments: {
      provider: stripe ? 'stripe' : 'demo',
      secretKey: c.STRIPE_SECRET_KEY,
      publishableKey: c.STRIPE_PUBLISHABLE_KEY,
      webhookSecret: c.STRIPE_WEBHOOK_SECRET ?? 'whsec_demo_payments_only',
      holdMinutes: 30,
    },
    store: {
      timezone: c.STORE_TIMEZONE,
      currency: 'usd',
      deliveryFee: 499,
      freeDeliveryOver: 3500,
      slotWindows: ['08:00-10:00', '10:00-12:00', '12:00-14:00', '16:00-18:00', '18:00-20:00'],
      slotCapacity: 12,
      slotDays: 7,
      slotNoticeHours: 3,
      closedOn: ['12-25', '01-01'],
      maxPerItem: 24,
    },
    uploadDir: c.UPLOAD_DIR,
    trustProxy: c.TRUST_PROXY,
    logLevel: c.NODE_ENV === 'test' ? 'silent' : c.LOG_LEVEL,
  }
}

// Tests never read .env, so they can't reach a real database or a real Stripe account.
if (process.env.NODE_ENV !== 'test') readEnvFile()

export const config = loadConfig()
