import { useParams, useSearchParams } from 'react-router'
import { useAisles, useTitle } from '../components/Layout.jsx'
import { EmptyShelf, Shelf } from '../components/Shelf.jsx'
import { Button, Icon, LoadError } from '../components/ui.jsx'
import { useProducts } from '../lib/data.js'
import { plural } from '../lib/format.js'

const DIETS = [['vegan', 'Vegan'], ['vegetarian', 'Vegetarian'], ['gluten-free', 'Gluten free'], ['dairy-free', 'Dairy free']]
const SORTS = [['popular', 'Most bought'], ['price-low', 'Cheapest first'], ['price-high', 'Dearest first'], ['name', 'A to Z']]

const Toggle = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-4 font-medium transition-colors ${on ? 'border-beet bg-beet text-white' : 'border-beet-line hover:border-beet'}`}>
    {on && <Icon name="check" className="-ml-1 size-4" />}{children}
  </button>
)

export function Shop() {
  const { aisle: slug } = useParams()
  const [params, setParams] = useSearchParams()
  const aisles = useAisles()
  const aisle = aisles.find((a) => a.slug === slug)
  const q = params.get('q') ?? ''
  const diets = (params.get('diet') ?? '').split(',').filter(Boolean)
  const sort = params.get('sort') ?? 'popular'
  const query = new URLSearchParams(params)
  if (slug) query.set('aisle', slug)
  query.set('limit', '100')
  const { data, isLoading, error, refetch } = useProducts(query.toString())

  const title = q ? `“${q}”` : aisle?.name ?? (params.get('season') ? 'In season' : params.get('offers') ? 'Cheaper this week' : 'Everything')
  useTitle(title)

  const change = (name, value) => setParams((old) => {
    const next = new URLSearchParams(old)
    if (value) next.set(name, value)
    else next.delete(name)
    return next
  }, { replace: true, preventScrollReset: true })
  const flipDiet = (d) => change('diet', (diets.includes(d) ? diets.filter((x) => x !== d) : [...diets, d]).join(','))
  const filtered = diets.length > 0 || params.get('offers') || params.get('season')

  if (error) return <LoadError error={error} retry={refetch} />
  return (
    <>
      <div className="wrap flex flex-wrap items-end justify-between gap-x-10 gap-y-4 pb-7 pt-10">
        <div>
          <h1 className="text-6xl sm:text-8xl">{title}</h1>
          <p className="mt-4 text-lg" aria-live="polite">{aisle && !q ? `${aisle.blurb} ` : ''}{data ? `${plural(data.total, 'thing')} on the shelf.` : ''}</p>
        </div>
        <label className="font-medium">Sort by{' '}
          <span className="relative ml-1 inline-block">
            <select value={sort} onChange={(e) => change('sort', e.target.value === 'popular' ? '' : e.target.value)} className="h-11 appearance-none rounded-full border-2 border-beet-line bg-white pl-4 pr-10 font-medium hover:border-beet">
              {SORTS.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
            <Icon name="down" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2" />
          </span>
        </label>
      </div>
      <div className="wrap no-bar flex gap-2 overflow-x-auto pb-7 pt-1" role="group" aria-label="Filters">
        <Toggle on={params.get('offers') === '1'} onClick={() => change('offers', params.get('offers') ? '' : '1')}>On offer</Toggle>
        <Toggle on={params.get('season') === '1'} onClick={() => change('season', params.get('season') ? '' : '1')}>In season</Toggle>
        {DIETS.map(([v, name]) => <Toggle key={v} on={diets.includes(v)} onClick={() => flipDiet(v)}>{name}</Toggle>)}
      </div>
      {isLoading ? <EmptyShelf /> : data.products.length ? <Shelf products={data.products} animated label={title} /> : (
        <div className="wrap grid justify-items-start gap-5 pb-24 pt-6">
          <h2 className="text-4xl">Nothing on this shelf</h2>
          <p className="max-w-prose text-lg">{q ? `We don’t sell anything called “${q}”. Check the spelling, or try something broader, like “bread”.` : 'No product fits all of those at once. Take one filter off.'}</p>
          {filtered ? <Button onClick={() => setParams(q ? { q } : {}, { replace: true })}>Clear the filters</Button> : <Button to="/shop">See everything</Button>}
        </div>
      )}
    </>
  )
}
