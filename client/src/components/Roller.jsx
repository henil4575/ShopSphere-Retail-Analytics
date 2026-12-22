import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * An orange that rolls along a line. `at` runs from 0 to 1. It turns exactly as
 * far as its rim would travel, so it never looks like it is sliding.
 */
export function Roller({ at, size = 34, fruit = 'orange', className = '', children, tone = 'bg-beet' }) {
  const track = useRef(null)
  const [width, setWidth] = useState(0)
  const target = useMotionValue(0)
  const x = useSpring(target, { stiffness: 60, damping: 17, mass: 1.1 })
  const turn = useTransform(x, (v) => (v / (size / 2)) * (180 / Math.PI))
  const filled = useTransform(x, (v) => v + size / 2)

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    watch.observe(track.current)
    return () => watch.disconnect()
  }, [])
  useEffect(() => { target.set(Math.max(0, Math.min(1, at)) * Math.max(0, width - size)) }, [at, width, size, target])

  return (
    <div ref={track} className={`relative ${className}`} style={{ height: size + 6 }}>
      <div className="absolute inset-x-0 bottom-0 h-1.5 rounded-full bg-beet/15" />
      <motion.div className={`absolute bottom-0 left-0 h-1.5 rounded-full ${tone}`} style={{ width: filled }} />
      {children}
      <motion.div className="absolute bottom-1.5 left-0" style={{ x, width: size, height: size }}>
        <motion.img src={`/products/hero/${fruit}.webp`} alt="" className="size-full" style={{ rotate: turn }} />
        <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_32%_26%,rgb(255_255_255/0.6),transparent_34%),radial-gradient(circle_at_60%_88%,rgb(75_15_35/0.34),transparent_58%)]" />
      </motion.div>
    </div>
  )
}
