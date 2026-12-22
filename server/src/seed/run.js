import { config } from '../config.js'
import { connect, disconnect } from '../db.js'
import { Order, Product } from '../models/index.js'
import { DEMO_PASSWORD, seed } from './seed.js'

if (!config.mongoUri) {
  console.error('Set MONGODB_URI first. Without one, `npm run dev` fills its own temporary database.')
  process.exit(1)
}
if (config.production && !process.env.SEED_PASSWORD) {
  console.error('Set SEED_PASSWORD before seeding a production database.')
  process.exit(1)
}
await connect()
if (process.argv.includes('--if-empty') && (await Product.exists({}))) {
  console.log('This database already has a shop in it. Left alone.')
  await disconnect()
  process.exit(0)
}
if ((await Order.exists({})) && !process.argv.includes('--force')) {
  console.error('This database already has orders in it. Seeding wipes everything. Run again with --force if you are sure.')
  await disconnect()
  process.exit(1)
}
await seed()
console.log(`Added ${await Product.countDocuments()} products and ${await Order.countDocuments()} demo orders.`)
console.log(`Sign in as admin@shopsphere.example or casey@shopsphere.example with ${process.env.SEED_PASSWORD ? 'your SEED_PASSWORD' : `"${DEMO_PASSWORD}"`}.`)
await disconnect()
