import { config } from '../config.js'
import { Order } from '../models/index.js'

const { timezone, slotWindows, slotCapacity, slotDays, slotNoticeHours, closedOn } = config.store

/** The shop's own date and hour, whatever timezone the server runs in. */
export function shopTime(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((p) => [p.type, p.value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) + Number(parts.minute) / 60, month: Number(parts.month) }
}

/** The moment a shop day begins. The second pass covers the two days a year when the clocks change. */
export function dayStart(ymd) {
  let t = Date.parse(`${ymd}T12:00:00Z`)
  for (let pass = 0; pass < 2; pass++) {
    const there = shopTime(new Date(t))
    t -= Date.parse(there.date) - Date.parse(ymd) + Math.round(there.hour * 60) * 60_000
  }
  return new Date(t)
}

export const addDays = (ymd, n) => {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export async function listSlots(now = new Date()) {
  const today = shopTime(now)
  const dates = Array.from({ length: slotDays }, (_, i) => addDays(today.date, i))
  const booked = await Order.aggregate([
    { $match: { 'slot.date': { $in: dates }, status: { $ne: 'cancelled' } } },
    { $group: { _id: { date: '$slot.date', window: '$slot.window' }, count: { $sum: 1 } } },
  ])
  const taken = new Map(booked.map((b) => [`${b._id.date} ${b._id.window}`, b.count]))
  return dates.map((date) => {
    const closed = closedOn.includes(date.slice(5))
    return {
      date,
      closed,
      windows: slotWindows.map((window) => {
        const tooSoon = date === today.date && Number(window.slice(0, 2)) < today.hour + slotNoticeHours
        const left = Math.max(0, slotCapacity - (taken.get(`${date} ${window}`) ?? 0))
        return { window, open: !closed && !tooSoon && left > 0, left }
      }),
    }
  })
}

// Two people can take the last place in a window at the same moment. One extra
// bag on the van is fine, so this is checked but not locked.
export async function slotIsOpen({ date, window }) {
  const day = (await listSlots()).find((d) => d.date === date)
  return Boolean(day?.windows.find((w) => w.window === window)?.open)
}
