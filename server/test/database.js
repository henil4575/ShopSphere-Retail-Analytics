import { MongoMemoryReplSet } from 'mongodb-memory-server-core'

// One database server for the whole run. Each test file gets its own database on it.
export default async function start({ provide }) {
  if (process.env.TEST_MONGODB_URI) return provide('mongo', process.env.TEST_MONGODB_URI)
  const server = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } })
  provide('mongo', server.getUri())
  return () => server.stop()
}
