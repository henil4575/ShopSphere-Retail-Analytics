import { AnimatePresence, motion } from 'motion/react'
import { createContext, use, useCallback, useState } from 'react'

const ToastContext = createContext(() => {})
export const useToast = () => use(ToastContext)

let next = 0
export function ToastProvider({ children }) {
  const [list, setList] = useState([])
  const show = useCallback((text, tone = 'good') => {
    const id = next++
    setList((l) => [...l.slice(-2), { id, text, tone }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), tone === 'bad' ? 6000 : 3200)
  }, [])

  return (
    <ToastContext value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 grid justify-items-center gap-2 px-4" role="status" aria-live="polite">
        <AnimatePresence>
          {list.map((t) => (
            <motion.p
              key={t.id} layout initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 500, damping: 34 }}
              className={`max-w-md rounded-full px-5 py-3 font-medium ${t.tone === 'bad' ? 'bg-tomato text-white' : 'bg-beet text-white'}`}
            >{t.text}</motion.p>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  )
}
