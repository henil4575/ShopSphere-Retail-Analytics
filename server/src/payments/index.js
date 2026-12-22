import { config } from '../config.js'
import { demoGateway } from './demo.js'
import { stripeGateway } from './stripe.js'

export const gateway = config.payments.provider === 'stripe' ? stripeGateway(config.payments) : demoGateway(config.payments)
