import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { api } from '../lib/api.js'
import { money } from '../lib/format.js'
import { Icon } from './ui.jsx'

export function useDebounced(value, ms = 140) {
  const [slow, setSlow] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSlow(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return slow
}

export function SearchBox({ className = '' }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const id = useId()
  const box = useRef(null)
  const input = useRef(null)
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const q = useDebounced(text.trim())

  const { data } = useQuery({
    queryKey: ['products', 'suggest', q], enabled: q.length > 1, placeholderData: (old) => old,
    queryFn: () => api.get(`/products?limit=6&q=${encodeURIComponent(q)}`),
  })
  const found = q.length > 1 && text.trim() ? data?.products ?? [] : []
  const showing = open && q.length > 1 && data

  useEffect(() => { setOpen(false); setActive(-1) }, [pathname, search])
  useEffect(() => {
    const away = (e) => !box.current?.contains(e.target) && setOpen(false)
    const slash = (e) => {
      if (e.key !== '/' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return
      e.preventDefault()
      input.current.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', slash)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', slash)
    }
  }, [])

  const go = (e) => {
    e?.preventDefault()
    const pick = found[active]
    setOpen(false)
    input.current.blur()
    if (pick) {
      setText('')
      navigate(`/product/${pick.slug}`)
    } else if (text.trim()) navigate(`/shop?q=${encodeURIComponent(text.trim())}`)
  }
  const keys = (e) => {
    if (e.key === 'Escape') return setOpen(false)
    if (!found.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + found.length + 1) % (found.length + 1))
  }

  return (
    <form ref={box} role="search" onSubmit={go} className={`relative ${className}`}>
      <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2" />
      <input
        ref={input} type="search" value={text} placeholder="Search for eggs, lemons, coffee" aria-label="Search the store" autoComplete="off"
        role="combobox" aria-expanded={Boolean(showing)} aria-controls={`${id}-list`} aria-activedescendant={active >= 0 && found[active] ? `${id}-${active}` : undefined}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1) }} onFocus={() => setOpen(true)} onKeyDown={keys}
        className="h-12 w-full rounded-full border-2 border-transparent bg-beet-wash pl-12 pr-5 placeholder:text-beet-soft focus:border-beet focus:bg-white focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {showing && (
        <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-40 overflow-hidden rounded-2xl border-2 border-beet bg-white">
          <ul id={`${id}-list`} role="listbox" aria-label="Products">
            {found.map((p, i) => (
              <li key={p.id} id={`${id}-${i}`} role="option" aria-selected={i === active}>
                <button type="button" tabIndex={-1} onPointerMove={() => setActive(i)} onClick={go} className={`flex w-full items-center gap-3 px-3 py-2 text-left ${i === active ? 'bg-sky' : ''}`}>
                  <img src={p.image} alt="" className="size-11 rounded-md object-contain" style={{ background: p.category?.tint }} />
                  <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                  <span className="nums">{money(p.price)}</span>
                </button>
              </li>
            ))}
          </ul>
          {!found.length && <p className="px-4 py-3">Nothing called “{q}” here. Try a shorter word.</p>}
          {data.total > found.length && <button type="submit" className="w-full border-t-2 border-beet-wash px-4 py-3 text-left font-semibold hover:bg-beet-wash">See all {data.total}</button>}
        </div>
      )}
    </form>
  )
}
