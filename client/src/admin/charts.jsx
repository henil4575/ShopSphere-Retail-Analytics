import { motion } from 'motion/react'
import { useId, useLayoutEffect, useRef, useState } from 'react'

const INK = '#8c2347'
const GRID = '#e6d9dd'

/** Clean steps for the axis: 0, 200, 400… */
export function niceTicks(max, about = 4) {
  if (max <= 0) return [0, 1]
  const rough = max / about
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough))
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    setWidth(ref.current.clientWidth)
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [])
  return [ref, width]
}

const Tip = ({ x, width, y = 0, value, children }) => (
  <div role="status" className="pointer-events-none absolute z-10 w-max rounded-lg bg-beet px-3 py-2 text-sm text-white" style={{ left: x, top: y, translate: `${x < 80 ? '-20%' : x > width - 80 ? '-80%' : '-50%'} calc(-100% - 10px)` }}>
    <b className="nums block text-base">{value}</b>{children}
  </div>
)

/** One measure over time. Move across it, or focus it and use the arrow keys. */
export function Trend({ points, format, axis, name, label, height = 280 }) {
  const [box, width] = useWidth()
  const [at, setAt] = useState(null)
  const wash = useId()
  const pad = { top: 34, right: 14, bottom: 30, left: 58 }
  const ticks = niceTicks(Math.max(...points.map((p) => p.value)))
  const top = ticks.at(-1)
  const x = (i) => pad.left + (i / (points.length - 1)) * (width - pad.left - pad.right)
  const y = (v) => height - pad.bottom - (v / top) * (height - pad.top - pad.bottom)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('')
  const floor = `L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`
  const last = points.length - 1
  const every = Math.ceil(points.length / Math.max(2, Math.floor(width / 110)))
  const seen = at === null ? null : Math.min(at, last)

  const move = (e) => {
    const { left } = box.current.getBoundingClientRect()
    setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - left - pad.left) / (width - pad.left - pad.right)) * last))))
  }
  const keys = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    setAt((old) => Math.max(0, Math.min(last, (old ?? last + (step < 0 ? 1 : 0)) + step)))
  }

  return (
    <div ref={box} className="relative touch-pan-y" style={{ height }} tabIndex={0} role="group" aria-label={name} onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={keys}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" className="nums block overflow-visible text-sm">
          <defs><linearGradient id={wash} x1="0" y1="0" x2="0" y2="1"><stop stopColor={INK} stopOpacity=".16" /><stop offset="1" stopColor={INK} stopOpacity=".04" /></linearGradient></defs>
          {ticks.map((t) => (
            <g key={t}><line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={GRID} /><text x={pad.left - 10} y={y(t) + 5} textAnchor="end" className="fill-beet-soft">{axis(t)}</text></g>
          ))}
          {points.map((p, i) => (last - i) % every === 0 && <text key={p.key} x={x(i)} y={height - 6} textAnchor={i === last ? 'end' : i === 0 ? 'start' : 'middle'} className="fill-beet-soft">{label(p.key)}</text>)}
          <g key={`${points.length}-${width}`}>
            <motion.path initial={{ opacity: 0, d: line + floor }} animate={{ opacity: 1, d: line + floor }} transition={{ opacity: { duration: 0.5, delay: 0.4 }, d: { type: 'spring', stiffness: 160, damping: 26 } }} fill={`url(#${wash})`} />
            <motion.path initial={{ pathLength: 0, d: line }} animate={{ pathLength: 1, d: line }} transition={{ pathLength: { duration: 0.9, ease: [0.4, 0, 0.2, 1] }, d: { type: 'spring', stiffness: 160, damping: 26 } }} fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          {seen !== null && <line x1={x(seen)} x2={x(seen)} y1={pad.top - 10} y2={y(0)} stroke="#4b0f23" />}
          <circle cx={x(seen ?? last)} cy={y(points[seen ?? last].value)} r="5.5" fill={INK} stroke="#fff" strokeWidth="2" />
        </svg>
      )}
      {seen !== null && <Tip x={x(seen)} width={width} y={y(points[seen].value)} value={format(points[seen].value)}>{label(points[seen].key)}{seen === last && ', so far'}</Tip>}
    </div>
  )
}

/** Ranked bars with the value at the tip. */
export function Bars({ rows, format, detail }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.name} tabIndex={0} className="group relative grid grid-cols-[8.5rem_1fr] items-center gap-3 rounded">
          <span>{r.name}</span>
          <span className="flex items-center gap-2.5">
            <motion.span initial={{ width: 0 }} animate={{ width: `${(r.value / max) * 76}%` }} transition={{ type: 'spring', stiffness: 120, damping: 22 }} className="h-5 min-w-0.5 rounded-r group-hover:brightness-125 group-focus:brightness-125" style={{ background: INK }} />
            <span className="nums font-semibold">{format(r.value)}</span>
          </span>
          <span className="pointer-events-none absolute bottom-full left-[9.25rem] z-10 mb-1 hidden rounded-lg bg-beet px-3 py-1.5 text-sm text-white group-hover:block group-focus:block">{detail(r)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Seven columns, one a day. Only the busiest is labelled; the rest answer to a pointer or the Tab key. */
export function Week({ days, noun }) {
  const max = Math.max(1, ...days.map((d) => d.value))
  const busiest = days.findIndex((d) => d.value === max)
  return (
    <ul className="grid h-52 grid-cols-7 gap-2 border-b border-beet-line">
      {days.map((d, i) => (
        <li key={d.name} tabIndex={0} className="group relative flex flex-col items-center justify-end" aria-label={`${d.name}: ${noun(d.value)}`}>
          <span className={`nums mb-1.5 whitespace-nowrap font-semibold ${i === busiest ? '' : 'opacity-0 group-hover:opacity-100 group-focus:opacity-100'}`}>{d.value}</span>
          <motion.span initial={{ height: 0 }} animate={{ height: `${(d.value / max) * 78}%` }} transition={{ type: 'spring', stiffness: 130, damping: 20, delay: i * 0.03 }} className="w-6 rounded-t group-hover:brightness-125 group-focus:brightness-125" style={{ background: INK }} />
          <span className="absolute top-full pt-2 text-sm text-beet-soft">{d.name.slice(0, 3)}</span>
        </li>
      ))}
    </ul>
  )
}
