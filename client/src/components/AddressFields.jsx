import { Field } from './ui.jsx'

const RULES = {
  name: (v) => !v.trim() && 'Who is the delivery for?', line1: (v) => !v.trim() && 'Enter a street address.', city: (v) => !v.trim() && 'Enter a city.',
  state: (v) => !/^[a-z]{2}$/i.test(v.trim()) && 'Two letters, like NY.', zip: (v) => !/^\d{5}(-\d{4})?$/.test(v.trim()) && 'Enter a 5-digit ZIP code.',
}
export const checkAddress = (a) => Object.fromEntries(Object.entries(RULES).map(([k, rule]) => [k, rule(a[k] ?? '')]).filter(([, bad]) => bad))

export function AddressFields({ value, errors, onChange }) {
  const f = (name, extra) => ({ name, value: value[name] ?? '', error: errors[name], onChange: (e) => onChange({ ...value, [name]: e.target.value }), ...extra })
  return (
    <div className="grid grid-cols-6 gap-4">
      <Field label="Name" className="col-span-6" {...f('name', { autoComplete: 'name' })} />
      <Field label="Street address" className="col-span-6 sm:col-span-4" {...f('line1', { autoComplete: 'address-line1' })} />
      <Field label="Apartment" className="col-span-6 sm:col-span-2" {...f('line2', { autoComplete: 'address-line2' })} />
      <Field label="City" className="col-span-6 sm:col-span-3" {...f('city', { autoComplete: 'address-level2' })} />
      <Field label="State" className="col-span-2 sm:col-span-1" {...f('state', { autoComplete: 'address-level1', maxLength: 2 })} />
      <Field label="ZIP code" className="col-span-4 sm:col-span-2" {...f('zip', { autoComplete: 'postal-code', inputMode: 'numeric' })} />
      <Field label="Phone, in case we can’t find you" className="col-span-6" {...f('phone', { type: 'tel', autoComplete: 'tel' })} />
    </div>
  )
}
