import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { useTitle } from '../components/Layout.jsx'
import { Ingredients } from '../components/RecipeBuyer.jsx'
import { LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { useRecipes } from '../lib/data.js'
import { money } from '../lib/format.js'

export function Recipes() {
  useTitle('Recipes')
  const { data, error, refetch } = useRecipes()
  if (error) return <LoadError error={error} retry={refetch} />
  return (
    <>
      <div className="wrap pb-10 pt-10"><h1 className="text-6xl sm:text-8xl">What’s for dinner</h1><p className="mt-4 max-w-xl text-lg">Things we actually cook, from things we actually sell. Tick off what you have and we’ll bring the rest.</p></div>
      <ul>
        {data?.recipes.map((r, i) => (
          <li key={r.slug} style={{ background: r.tint }}>
            <Link to={`/recipes/${r.slug}`} className="group wrap grid items-center gap-x-10 py-6 sm:grid-cols-[14rem_1fr_auto]">
              <img src={`/products/${r.picture}.webp`} alt="" loading={i > 2 ? 'lazy' : undefined} className="photo w-44 transition-transform duration-500 ease-[cubic-bezier(0.3,1.3,0.5,1)] group-hover:translate-x-4 group-hover:rotate-12 sm:w-56" />
              <div><h2 className="text-4xl sm:text-6xl">{r.name}</h2><p className="mt-3 text-lg">{r.intro}</p></div>
              <p className="nums mt-3 text-lg font-semibold sm:text-right">{r.minutes} minutes<br />Feeds {r.serves}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Recipe() {
  const { slug } = useParams()
  const { data, error, refetch } = useQuery({ queryKey: ['recipe', slug], queryFn: () => api.get(`/recipes/${slug}`) })
  const recipe = data?.recipe
  useTitle(recipe?.name)
  if (error) return <LoadError error={error} retry={error.status === 404 ? null : refetch} />
  if (!recipe) return <div className="h-[60vh] bg-beet-wash" />
  const each = recipe.items.filter((i) => !i.have).reduce((s, i) => s + i.product.price * i.qty, 0) / recipe.serves
  return (
    <div style={{ background: recipe.tint }}>
      <div className="wrap grid gap-x-16 gap-y-10 pb-20 pt-10 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <h1 className="text-6xl sm:text-8xl">{recipe.name}</h1>
          <p className="mt-5 max-w-lg text-xl">{recipe.intro} {recipe.minutes} minutes, feeds {recipe.serves}, about {money(Math.round(each))} a head.</p>
          <ol className="mt-10 max-w-2xl space-y-6">
            {recipe.steps.map((s, i) => <li key={s} className="grid grid-cols-[3rem_1fr] text-xl leading-relaxed"><span className="display nums text-4xl">{i + 1}</span>{s}</li>)}
          </ol>
        </div>
        <aside><h2 className="mb-3 text-3xl">You’ll need</h2><Ingredients key={recipe.slug} recipe={recipe} /></aside>
      </div>
    </div>
  )
}
