import { describe, expect, it } from 'vitest'
import { withQty } from './cart.jsx'

const empty = { lines: [], count: 0, subtotal: 0, deliveryFee: 0, total: 0, freeDeliveryOver: 3500, problems: false }
const eggs = { id: 'eggs', price: 479, left: null }
const oil = { id: 'oil', price: 1399, left: 2 }

describe('the basket, before the server answers', () => {
  it('adds, changes and removes lines', () => {
    const one = withQty(empty, eggs, 2)
    expect(one).toMatchObject({ count: 2, subtotal: 958, deliveryFee: 499, total: 1457 })
    expect(withQty(one, eggs, 1)).toMatchObject({ count: 1, subtotal: 479 })
    expect(withQty(one, eggs, 0)).toMatchObject({ count: 0, subtotal: 0, deliveryFee: 0, total: 0 })
  })
  it('drops the delivery fee at the free delivery line', () => {
    expect(withQty(empty, { id: 'x', price: 3499 }, 1).deliveryFee).toBe(499)
    expect(withQty(empty, { id: 'x', price: 3500 }, 1).deliveryFee).toBe(0)
  })
  it('clears a shortage once the amount fits, and leaves out what is gone', () => {
    const short = { ...empty, lines: [{ product: oil, qty: 5, inStock: 2, problem: 'short', lineTotal: 6995 }, { product: eggs, qty: 1, inStock: 0, problem: 'gone', lineTotal: 479 }] }
    const fixed = withQty(short, oil, 2)
    expect(fixed.lines[0].problem).toBeNull()
    expect(fixed).toMatchObject({ subtotal: 2798, problems: true })
  })
})
