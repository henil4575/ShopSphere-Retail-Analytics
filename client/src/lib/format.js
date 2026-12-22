const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const wholeDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export const money = (cents) => dollars.format(cents / 100)
export const roundMoney = (cents) => wholeDollars.format(cents / 100)
export const count = (n) => n.toLocaleString('en-US')
export const plural = (n, one, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`

/** "$1.66 per lb". Small amounts are shown in cents, the way shelf labels do it. */
export function unitPrice(perUnit) {
  if (!perUnit) return ''
  const { cents, unit } = perUnit
  const price = cents < 99.5 ? `${cents < 10 ? cents.toFixed(1).replace(/\.0$/, '') : Math.round(cents)}¢` : money(cents)
  return unit === 'each' ? `${price} each` : `${price} per ${unit}`
}

const at = (ymd) => new Date(`${ymd}T12:00:00`)
/** The calendar day of a moment, where the reader is. */
export const dayOf = (moment) => {
  const d = new Date(moment)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const today = () => dayOf(new Date())
const daysAway = (ymd) => Math.round((at(ymd) - at(today())) / 86_400_000)

export function dayName(ymd, { short = false } = {}) {
  const away = daysAway(ymd)
  if (away === 0) return 'Today'
  if (away === 1) return 'Tomorrow'
  if (away === -1) return 'Yesterday'
  return at(ymd).toLocaleDateString('en-US', { weekday: short ? 'short' : 'long' })
}
export const dayAndMonth = (ymd) => at(ymd).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const shortDate = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const clock = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

const hour = (hhmm) => {
  const h = Number(hhmm.slice(0, 2))
  return { n: h % 12 || 12, half: h < 12 ? 'am' : 'pm' }
}
/** "08:00-10:00" becomes "8 to 10 am"; "10:00-12:00" becomes "10 am to 12 pm". */
export function windowName(window) {
  const [a, b] = window.split('-').map(hour)
  return a.half === b.half ? `${a.n} to ${b.n} ${b.half}` : `${a.n} ${a.half} to ${b.n} ${b.half}`
}
export function slotName({ date, window }) {
  const name = dayName(date)
  return `${name}, ${['Today', 'Tomorrow'].includes(name) ? '' : `${dayAndMonth(date)}, `}${windowName(window)}`
}

export const STATUS = {
  pending: 'Waiting for payment', placed: 'Order received', packed: 'Packed', on_the_way: 'On its way', delivered: 'Delivered', cancelled: 'Cancelled',
}
export const PAYMENT = {
  pending: 'Not paid yet', failed: 'Payment failed', paid: 'Paid', partially_refunded: 'Part refunded', refunded: 'Refunded', cancelled: 'Cancelled',
}
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
