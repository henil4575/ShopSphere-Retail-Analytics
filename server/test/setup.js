import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { afterAll, beforeAll, beforeEach, inject } from 'vitest'
import { connect, disconnect } from '../src/db.js'
import { seed } from '../src/seed/seed.js'

beforeAll(async () => {
  const uri = new URL(inject('mongo'))
  uri.pathname = `/test-${randomUUID()}`
  await connect(uri.href)
})
beforeEach(() => seed({ orders: false }))
afterAll(async () => {
  await mongoose.connection.dropDatabase()
  await disconnect()
})
