import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useCart } from '../lib/cart.jsx'
import { money, plural } from '../lib/format.js'
import { useToast } from '../lib/toast.jsx'
import { Button, Icon } from './ui.jsx'

/** Tick what you need, leave what is already in the kitchen, put the rest in the basket. */
export function Ingredients({ recipe }) {
  const { addMany, setOpen } = useCart()
  const toast = useToast()
  const [ticked, setTicked] = useState(() => new Set(recipe.items.filter((i) => !i.have && i.product.available).map((i) => i.slug)))
  const chosen = recipe.items.filter((i) => ticked.has(i.slug))
  const cost = chosen.reduce((sum, i) => sum + i.product.price * i.qty, 0)
  const flip = (slug) => setTicked((old) => {
    const next = new Set(old)
    if (!next.delete(slug)) next.add(slug)
    return next
  })

  return (
    <div>
      <ul className="divide-y-2 divide-beet/10">
        {recipe.items.map((i, n) => (
          <motion.li key={i.slug} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * n, type: 'spring', stiffness: 400, damping: 32 }}>
            <label className={`flex items-center gap-3 py-2.5 ${i.product.available ? 'cursor-pointer' : 'opacity-70'}`}>
              <input type="checkbox" className="peer sr-only" checked={ticked.has(i.slug)} disabled={!i.product.available} onChange={() => flip(i.slug)} />
              <span className={`grid size-7 shrink-0 place-items-center rounded-full border-2 border-beet peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink-blue ${ticked.has(i.slug) ? 'bg-beet text-white' : 'bg-white/50'}`}>
                {ticked.has(i.slug) && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Icon name="check" className="size-4" /></motion.span>}
              </span>
              <img src={i.product.image} alt="" className="size-12 object-contain" />
              <span className="min-w-0 flex-1 leading-tight"><span className="font-semibold">{i.product.name}{i.qty > 1 && <span className="nums"> × {i.qty}</span>}</span><span className="block text-sm">{i.product.available ? i.use : 'Sold out today'}</span></span>
              <span className="nums text-sm font-medium">{money(i.product.price * i.qty)}</span>
            </label>
          </motion.li>
        ))}
      </ul>
      <Button
        size="lg" className="mt-5 w-full" disabled={!chosen.length}
        onClick={() => {
          addMany(chosen.map(({ product, qty }) => ({ product, qty })))
          toast(`${plural(chosen.length, 'thing')} added for ${recipe.name.toLowerCase()}.`)
          setOpen(true)
        }}
      >{chosen.length ? <span className="nums">Add {plural(chosen.length, 'thing')} for {money(cost)}</span> : 'Tick what you need'}</Button>
    </div>
  )
}

export function RecipeBuyer({ recipes }) {
  const [at, setAt] = useState(0)
  const recipe = recipes[at]
  return (
    <motion.section aria-labelledby="dinner" className="mt-20" initial={false} animate={{ backgroundColor: recipe.tint }} transition={{ duration: 0.45 }}>
      <div className="wrap grid gap-x-16 gap-y-10 py-16 lg:grid-cols-[1.25fr_1fr]">
        <div className="flex flex-col">
          <h2 id="dinner" className="font-sans text-lg font-semibold tracking-normal">What are you making?</h2>
          <div role="tablist" aria-label="Recipes" className="mt-4 grid justify-items-start gap-1">
            {recipes.map((r, i) => (
              <button
                key={r.slug} type="button" role="tab" id={`tab-${r.slug}`} aria-selected={i === at} aria-controls="recipe-panel" onClick={() => setAt(i)}
                className={`display text-left text-[clamp(1.9rem,3.9vw,3.3rem)] transition-opacity ${i === at ? '' : 'opacity-60 hover:opacity-85'}`}
              >{r.name}</button>
            ))}
          </div>
          <div className="mt-auto flex items-end justify-between gap-6 pt-8">
            <div>
              <p className="max-w-sm text-lg">{recipe.intro} {recipe.minutes} minutes, feeds {recipe.serves}.</p>
              <Button look="quiet" to={`/recipes/${recipe.slug}`}>Read the recipe</Button>
            </div>
            <span className="relative hidden h-44 w-52 shrink-0 sm:block">
              <AnimatePresence initial={false}>
                <motion.img key={recipe.slug} src={`/products/${recipe.picture}.webp`} alt="" className="photo absolute bottom-0 right-0 w-52" initial={{ x: 220, rotate: 60, opacity: 0 }} animate={{ x: 0, rotate: 0, opacity: 1 }} exit={{ x: -160, rotate: -60, opacity: 0 }} transition={{ type: 'spring', stiffness: 170, damping: 22 }} />
              </AnimatePresence>
            </span>
          </div>
        </div>
        <div id="recipe-panel" role="tabpanel" aria-labelledby={`tab-${recipe.slug}`} className="min-h-[34rem]"><Ingredients key={recipe.slug} recipe={recipe} /></div>
      </div>
    </motion.section>
  )
}

export const RecipeLink = ({ recipe }) => (
  <Link to={`/recipes/${recipe.slug}`} className="group flex items-baseline justify-between gap-4 border-t-2 border-beet-wash py-3">
    <span className="font-semibold decoration-2 underline-offset-4 group-hover:underline">{recipe.name}</span>
    <span className="nums whitespace-nowrap text-sm text-beet-soft">{recipe.minutes} min</span>
  </Link>
)
