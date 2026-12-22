import { createApp } from './app.js'
import { config } from './config.js'
import { connect, disconnect } from './db.js'
import { log } from './log.js'
import { Product } from './models/index.js'
import { seed } from './seed/seed.js'
import { releaseExpiredOrders } from './services/checkout.js'

const { temporary } = await connect()
if (temporary && !(await Product.exists({}))) {
  await seed()
  log.info('Filled the temporary database with the demo shop')
}

const server = createApp().listen(config.port, () => {
  log.info(`ShopSphere API on http://localhost:${config.port} (${config.payments.provider} payments)`)
})

const sweep = setInterval(() => releaseExpiredOrders().catch((err) => log.error({ err }, 'expiry sweep failed')), 60_000)

let closing = false
const stop = async () => {
  if (closing) return
  closing = true
  clearInterval(sweep)
  server.close()
  await disconnect()
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
