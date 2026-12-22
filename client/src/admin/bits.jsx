import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { Button, Icon } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { STATUS, plural } from '../lib/format.js'

const TAG = {
  pending: 'border-2 border-beet-line', placed: 'bg-ticket', packed: 'bg-sky', on_the_way: 'bg-sky-deep', delivered: 'bg-leaf-wash text-leaf', cancelled: 'bg-beet-wash text-beet-soft',
}
export const StatusTag = ({ status }) => <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${TAG[status]}`}>{STATUS[status]}</span>

export const NEXT = {
  placed: { to: 'packed', label: 'Mark packed', done: 'Packed' },
  packed: { to: 'on_the_way', label: 'Send out', done: 'On its way' },
  on_the_way: { to: 'delivered', label: 'Mark delivered', done: 'Delivered' },
}

/** Filters live in the address bar, so a list can be bookmarked and Back works. */
export function useFilters(defaults) {
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, params.get(k) ?? v]))
  const set = (changes) => setParams((old) => {
    const next = new URLSearchParams(old)
    for (const [k, v] of Object.entries({ page: '', ...changes })) v && v !== defaults[k] ? next.set(k, v) : next.delete(k)
    return next
  }, { replace: !changes.page, preventScrollReset: !changes.page })
  const search = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString()
  return [filters, set, search]
}

export const useAdminList = (what, search, options) => useQuery({
  queryKey: ['admin', what, search], queryFn: () => api.get(`/admin/${what}?${search}`), placeholderData: keepPreviousData, ...options,
})

export const Search = ({ value, onChange, label }) => (
  <label className="relative block w-full sm:w-80">
    <span className="sr-only">{label}</span>
    <Icon name="search" className="pointer-events-none absolute left-4 top-3 size-5" />
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} className="h-11 w-full rounded-full border-2 border-beet-line bg-white pl-11 pr-4 placeholder:text-beet-soft focus:border-ink-blue focus:outline-none" />
  </label>
)

export const Choices = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="no-bar -mx-5 flex gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
    {options.map(([key, text]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={`h-11 whitespace-nowrap rounded-full px-4 font-medium transition-colors ${value === key ? 'bg-beet text-white' : 'bg-beet-wash hover:bg-beet-line'}`}>{text}</button>
    ))}
  </div>
)

export function Pager({ data, onPage, noun, nouns }) {
  if (!data) return null
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
      <p className="text-beet-soft">{plural(data.total, noun, nouns)}{data.pages > 1 && `, page ${data.page} of ${data.pages}`}</p>
      {data.pages > 1 && (
        <div className="flex gap-2">
          <Button size="sm" look="outline" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Back</Button>
          <Button size="sm" look="outline" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>Next</Button>
        </div>
      )}
    </div>
  )
}

export const Thumb = ({ src, className = 'size-12' }) => src
  ? <img src={src} alt="" className={`${className} shrink-0 object-contain`} loading="lazy" />
  : <span className={`${className} shrink-0 rounded-lg bg-beet-wash`} />
