import { useId } from 'react'
import { Link } from 'react-router'

const LOOK = {
  solid: 'bg-beet text-white hover:bg-[#64182f] active:bg-[#390a19] disabled:bg-beet-line disabled:text-beet-soft',
  outline: 'border-2 border-beet text-beet hover:bg-beet hover:text-white disabled:border-beet-line disabled:text-beet-soft disabled:hover:bg-transparent',
  ticket: 'bg-ticket text-beet hover:bg-[#ffe26a] active:bg-[#f2c91f]',
  danger: 'bg-tomato text-white hover:bg-[#b82411] disabled:opacity-50',
  quiet: 'text-beet underline decoration-2 underline-offset-4 hover:decoration-tomato !px-0',
}
const SIZE = { md: 'min-h-12 px-6 text-base', sm: 'min-h-10 px-4 text-sm', lg: 'min-h-14 px-8 text-lg' }

export function Button({ to, look = 'solid', size = 'md', busy, className = '', children, ...rest }) {
  const cls = `inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors ${LOOK[look]} ${SIZE[size]} ${className}`
  if (to) return <Link to={to} className={cls} {...rest}>{children}</Link>
  return <button type="button" className={cls} disabled={busy || rest.disabled} {...rest}>{busy ? <Dots /> : children}</button>
}

export const Dots = () => (
  <span className="inline-flex gap-1" role="img" aria-label="Working">
    {[0, 1, 2].map((i) => <i key={i} className="waiting size-2 rounded-full bg-current" style={{ animationDelay: `${i * 0.16}s` }} />)}
  </span>
)

export const Logo = ({ className = '' }) => <span className={`sticker bg-beet text-white ${className}`}>ShopSphere</span>

const fieldBox = 'w-full rounded-xl border-2 bg-white px-4 py-2.5 transition-colors placeholder:text-beet-soft/70 focus:border-ink-blue focus:outline-none'

export function Field({ label, error, hint, className = '', as: Tag = 'input', children, ...input }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      <Tag
        id={id} aria-invalid={Boolean(error)} aria-describedby={error || hint ? `${id}-note` : undefined}
        className={`${fieldBox} ${error ? 'border-tomato' : 'border-beet-line'}`} {...input}
      >{children}</Tag>
      {(error || hint) && <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'text-tomato' : 'text-beet-soft'}`}>{error || hint}</p>}
    </div>
  )
}

export const Alert = ({ children }) => children && <p role="alert" className="rounded-xl bg-tomato-wash px-4 py-3 font-medium text-tomato">{children}</p>

export function LoadError({ error, retry }) {
  return (
    <div className="wrap grid justify-items-start gap-4 py-20">
      <h1 className="text-4xl">That didn’t load</h1>
      <p className="max-w-prose">{error.message}</p>
      {retry && <Button onClick={() => retry()}>Try again</Button>}
    </div>
  )
}

export const Icon = ({ name, className = 'size-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {{
      search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
      plus: <path d="M12 5v14M5 12h14" />,
      minus: <path d="M5 12h14" />,
      close: <path d="m6 6 12 12M18 6 6 18" />,
      person: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6" /></>,
      heart: <path d="M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11Z" />,
      basket: <><path d="M3.5 10h17l-1.800 8.300a2 2 0 0 1-2 1.700H7.300a2 2 0 0 1-2-1.700L3.5 10Z" /><path d="m8 10 3-6M16 10l-3-6" /></>,
      check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
      down: <path d="m6 9 6 6 6-6" />,
    }[name]}
  </svg>
)
