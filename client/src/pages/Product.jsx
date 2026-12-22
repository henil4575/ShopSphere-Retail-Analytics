import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useTitle } from '../components/Layout.jsx'
import { RecipeLink } from '../components/RecipeBuyer.jsx'
import { Callout, Shelf, Stepper, Ticket } from '../components/Shelf.jsx'
import { Icon, LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useToast } from '../lib/toast.jsx'

const DIET_NAMES = { vegan: 'Vegan', vegetarian: 'Vegetarian', 'gluten-free': 'Gluten free', 'dairy-free': 'Dairy free' }

function SaveButton({ product }) {
  const { user, setUser } = useAuth()
  const queries = useQueryClient()
  const toast = useToast()
  const saved = user?.saved.includes(product.id)
  const flip = async () => {
    if (!user) return toast('Sign in and we’ll remember it for you.')
    try {
      const data = await api.put(`/account/saved/${product.id}`, { saved: !saved })
      setUser({ ...user, saved: data.saved })
      queries.invalidateQueries({ queryKey: ['saved'] })
    } catch (err) {
      toast(err.message, 'bad')
    }
  }
  return (
    <button type="button" onClick={flip} aria-pressed={Boolean(saved)} className="flex h-14 items-center gap-2 rounded-full border-2 border-beet-line px-5 font-semibold hover:border-beet">
      <motion.span key={String(saved)} initial={{ scale: saved ? 0.4 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }} className={saved ? '[&_path]:fill-tomato text-tomato' : ''}><Icon name="heart" /></motion.span>
      {saved ? 'Saved' : 'Save'}
    </button>
  )
}

/** Any list the shopper came from already holds the name, price and photo, so show those at once. */
function useProduct(slug) {
  const queries = useQueryClient()
  return useQuery({
    queryKey: ['product', slug],
    queryFn: () => api.get(`/products/${slug}`),
    placeholderData: () => {
      for (const [, data] of queries.getQueriesData({ queryKey: ['products'] })) {
        const product = data?.products?.find((p) => p.slug === slug)
        if (product) return { product: { ...product, allergens: [] }, nearby: [], recipes: [] }
      }
    },
  })
}

export function Product() {
  const { slug } = useParams()
  return <ProductPage key={slug} slug={slug} />
}

function ProductPage({ slug }) {
  const { data, error, refetch } = useProduct(slug)
  const photo = useRef(null)
  const [above, setAbove] = useState(false)
  const product = data?.product
  useTitle(product?.name)

  if (error) return <LoadError error={error} retry={error.status === 404 ? null : refetch} />
  if (!product) return <div className="aspect-square max-h-[70vh] w-full bg-beet-wash lg:w-1/2" />

  const facts = [['From', product.origin], ['Keeping it', product.storage], ['What’s in it', product.ingredients], ['Contains', product.allergens.join(', ')]].filter(([, v]) => v)
  const views = [[false, product.image, 'From the front'], [true, product.imageAbove, 'From above']].filter(([, src]) => src)

  return (
    <>
      <div className="grid lg:grid-cols-2">
        <div className="relative lg:sticky lg:top-[7.2rem] lg:h-[calc(100svh-7.2rem)] lg:max-h-[54rem] lg:[container-type:size]" style={{ background: product.category?.tint }}>
          <div className="relative aspect-square lg:absolute lg:inset-0 lg:m-auto lg:w-[min(100cqw,100cqh)]">
            <img ref={photo} src={product.image} alt={product.name} width="800" height="800" style={{ viewTransitionName: 'product-photo' }} className={`photo absolute inset-0 size-full transition-opacity ${above ? 'opacity-0' : ''}`} />
            <AnimatePresence>
              {above && <motion.img key="above" src={product.imageAbove} alt={`${product.name} from above`} className="photo absolute inset-0 size-full" initial={{ opacity: 0, rotateX: -35, y: 30 }} animate={{ opacity: 1, rotateX: 0, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 240, damping: 26 }} style={{ transformPerspective: 900 }} />}
            </AnimatePresence>
          </div>
          <span className="absolute left-6 top-7 origin-top-left scale-150"><Callout product={product} /></span>
          {views.length > 1 && (
            <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-white/75 p-1 backdrop-blur-sm" role="group" aria-label="Photos">
              {views.map(([value, , name]) => (
                <button key={name} type="button" aria-pressed={above === value} onClick={() => setAbove(value)} className={`relative h-10 rounded-full px-4 text-sm font-semibold ${above === value ? 'text-white' : ''}`}>
                  {above === value && <motion.span layoutId="view" className="absolute inset-0 rounded-full bg-beet" />}
                  <span className="relative whitespace-nowrap">{name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 pb-16 pt-8 sm:px-10 lg:px-16 lg:pt-14">
          {product.category && <Link to={`/shop/${product.category.slug}`} className="font-medium underline decoration-2 underline-offset-4">{product.category.name}</Link>}
          <h1 className="mt-3 text-6xl sm:text-7xl xl:text-8xl">{product.name}</h1>
          <p className="mt-3 text-lg">{product.size}</p>
          <div className="mt-7 w-fit -rotate-1 bg-beet/10 p-0.5"><Ticket product={product} big /></div>
          <div className="mt-8 flex flex-wrap items-center gap-3"><Stepper product={product} imageRef={photo} size="lg" /><SaveButton product={product} /></div>
          {!product.available && <p className="mt-4 max-w-md">Sold out for now. Save it and it’ll be easy to find when it’s back.</p>}
          <p className="mt-9 max-w-xl text-xl leading-relaxed">{product.description}</p>
          {product.diets?.length > 0 && <p className="mt-5 flex flex-wrap gap-2">{product.diets.map((d) => <Link key={d} to={`/shop?diet=${d}`} className="rounded-full bg-leaf-wash px-3.5 py-1 text-sm font-semibold text-leaf hover:bg-leaf hover:text-white">{DIET_NAMES[d]}</Link>)}</p>}
          <dl className="mt-9 max-w-xl">
            {facts.map(([name, value]) => (
              <div key={name} className="grid grid-cols-[7.5rem_1fr] gap-4 border-t-2 border-beet-wash py-3"><dt className="font-semibold">{name}</dt><dd className={name === 'Contains' ? 'font-semibold first-letter:uppercase' : ''}>{value}</dd></div>
            ))}
          </dl>
          {data.recipes.length > 0 && <div className="mt-10 max-w-xl"><h2 className="mb-4 text-3xl">Make something with it</h2>{data.recipes.map((r) => <RecipeLink key={r.slug} recipe={r} />)}</div>}
        </div>
      </div>
      {data.nearby.length > 0 && <section className="pt-16"><h2 className="wrap mb-7 text-5xl">On the same shelf</h2><Shelf products={data.nearby} /></section>}
    </>
  )
}
