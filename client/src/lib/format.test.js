import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayName, dayOf, money, plural, slotName, unitPrice, windowName } from './format.js'

describe('prices', () => {
  it('shows small unit prices in cents, like a shelf label', () => {
    expect(unitPrice({ cents: 3.25, unit: 'fl oz' })).toBe('3.3¢ per fl oz')
    expect(unitPrice({ cents: 45.4, unit: 'oz' })).toBe('45¢ per oz')
    expect(unitPrice({ cents: 99.6, unit: 'oz' })).toBe('$1.00 per oz')
    expect(unitPrice({ cents: 166, unit: 'lb' })).toBe('$1.66 per lb')
    expect(unitPrice(null)).toBe('')
  })
  it('counts and writes money', () => {
    expect(money(123456)).toBe('$1,234.56')
    expect(plural(1, 'order')).toBe('1 order')
    expect(plural(1200, 'person', 'people')).toBe('1,200 people')
  })
})

describe('delivery times', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 22, 21, 30) }))
  afterEach(() => vi.useRealTimers())

  it('names a window the way people say it', () => {
    expect(windowName('08:00-10:00')).toBe('8 to 10 am')
    expect(windowName('10:00-12:00')).toBe('10 am to 12 pm')
    expect(windowName('18:00-20:00')).toBe('6 to 8 pm')
  })
  it('knows today from tomorrow, even late in the evening', () => {
    expect(dayName(dayOf(new Date()))).toBe('Today')
    expect(dayName('2026-12-21')).toBe('Yesterday')
    expect(slotName({ date: '2026-12-23', window: '16:00-18:00' })).toBe('Tomorrow, 4 to 6 pm')
    expect(slotName({ date: '2026-12-26', window: '16:00-18:00' })).toBe('Saturday, Dec 26, 4 to 6 pm')
  })
})
