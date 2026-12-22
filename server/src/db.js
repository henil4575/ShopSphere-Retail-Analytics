import mongoose from 'mongoose'
import { config } from './config.js'
import { log } from './log.js'

mongoose.set('strictQuery', true)

let local

/**
 * Connects to MONGODB_URI. In development, with no URI set, starts a throwaway
 * database so the shop runs with nothing installed. Orders need transactions,
 * so either way MongoDB has to be a replica set.
 */
export async function connect(uri = config.mongoUri) {
  if (!uri) {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server-core')
    log.info('No MONGODB_URI set, starting a temporary database (the first run downloads MongoDB)')
    local = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } })
    uri = local.getUri('shopsphere')
  }
  await mongoose.connect(uri)
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
  return { temporary: Boolean(local) }
}

export async function disconnect() {
  await mongoose.disconnect()
  await local?.stop()
  local = undefined
}

/** Runs fn inside a transaction, passing the session along. */
export const transaction = (fn) => mongoose.connection.transaction(fn)
