import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config.js'

const secrets = { JWT_ACCESS_SECRET: 'a'.repeat(32), JWT_REFRESH_SECRET: 'b'.repeat(32) }
const production = { NODE_ENV: 'production', MONGODB_URI: 'mongodb://db/shop', ...secrets }
const stripe = { STRIPE_SECRET_KEY: 'sk_test_1', STRIPE_PUBLISHABLE_KEY: 'pk_test_1', STRIPE_WEBHOOK_SECRET: 'whsec_1' }

describe('settings', () => {
  it('runs with nothing set in development', () => {
    expect(loadConfig({}).payments.provider).toBe('demo')
  })
  it('will not start production without secrets or a payment decision', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/MONGODB_URI[\s\S]*JWT_ACCESS_SECRET[\s\S]*Stripe/)
    expect(loadConfig({ ...production, ...stripe }).payments.provider).toBe('stripe')
    expect(loadConfig({ ...production, ALLOW_DEMO_PAYMENTS: 'true' }).payments.provider).toBe('demo')
  })
  it('catches half-set Stripe keys and live keys', () => {
    expect(() => loadConfig({ STRIPE_SECRET_KEY: 'sk_test_1' })).toThrow(/all three/)
    expect(() => loadConfig({ ...stripe, STRIPE_SECRET_KEY: 'sk_live_1' })).toThrow(/ALLOW_LIVE_PAYMENTS/)
  })
})
