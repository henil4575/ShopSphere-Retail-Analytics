import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useAisles, useTitle } from '../components/Layout.jsx'
import { useDebounced } from '../components/SearchBox.jsx'
import { Alert, Button, Field, Icon, LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { MONTHS, money } from '../lib/format.js'
import { useToast } from '../lib/toast.jsx'
import { Choices, Pager, Search, Thumb, useAdminList, useFilters } from './bits.jsx'
import { useRestock } from './Overview.jsx'

const DIETS = ['vegan', 'vegetarian', 'gluten-free', 'dairy-free']
const ALLERGENS = ['wheat', 'milk', 'eggs', 'peanuts', 'tree nuts', 'sesame', 'soy']
const UNITS = ['lb', 'oz', 'fl oz', 'each']
const dollars = (cents) => (cents ? (cents / 100).toFixed(2) : '')
const cents = (text) => Math.round(Number.parseFloat(text) * 100)

/** Counts are changed by how many came in or went out, never overwritten, so a sale in the same second is not lost. */
function StockCell({ product }) {
  const [by, setBy] = useState('')
  const restock = useRestock()
  const change = Number.parseInt(by, 10) || 0
  const low = product.stock <= product.reorderAt
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (change) restock.mutate({ id: product._id, name: product.name, change }, { onSuccess: () => setBy('') }) }}>
      <span className={`nums w-12 text-xl font-bold ${low ? 'text-tomato' : ''}`} title={low ? `Reorder at ${product.reorderAt}` : undefined}>{product.stock}</span>
      <input aria-label={`Add or take away ${product.name}`} placeholder="+/−" value={by} onChange={(e) => setBy(e.target.value.replace(/[^\d+-]/g, '').slice(0, 6))} className="nums h-10 w-18 rounded-full border-2 border-beet-line text-center placeholder:text-beet-soft" />
      <Button type="submit" size="sm" className={change ? '' : 'invisible'} busy={restock.isPending}>{change < 0 ? 'Take' : 'Add'}</Button>
    </form>
  )
}

const BLANK = {
  name: '', category: '', price: '', wasPrice: '', size: '', value: '', unit: 'oz', stock: '', reorderAt: '10', image: '', description: '', origin: '', storage: '', ingredients: '', diets: [], allergens: [], season: [], active: true,
}
const toDraft = (p) => ({
  ...BLANK, ...p, category: p.category._id, price: dollars(p.price), wasPrice: dollars(p.wasPrice), value: String(p.measure.value), unit: p.measure.unit, stock: String(p.stock), reorderAt: String(p.reorderAt),
})

const Ticks = ({ legend, options, value, onChange }) => (
  <fieldset>
    <legend className="mb-1.5 font-semibold">{legend}</legend>
    <div className="flex flex-wrap gap-1.5">
      {options.map(([key, text]) => (
        <label key={key} className="cursor-pointer">
          <input type="checkbox" className="peer sr-only" checked={value.includes(key)} onChange={() => onChange(value.includes(key) ? value.filter((v) => v !== key) : [...value, key])} />
          <span className="inline-block rounded-full border-2 border-beet-line px-3 py-1.5 text-sm font-medium peer-checked:border-beet peer-checked:bg-beet peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink-blue">{text}</span>
        </label>
      ))}
    </div>
  </fieldset>
)

function Photo({ value, onChange }) {
  const [over, setOver] = useState(false)
  const upload = useMutation({
    mutationFn: (file) => { const form = new FormData(); form.append('image', file); return api.post('/admin/uploads', form) },
    onSuccess: ({ url }) => onChange(url),
  })
  const take = (files) => files?.[0] && upload.mutate(files[0])
  return (
    <div>
      <label
        className={`grid h-44 cursor-pointer place-items-center rounded-2xl border-2 border-dashed focus-within:outline-3 focus-within:outline-ink-blue ${over ? 'border-beet bg-sky' : 'border-beet/40 bg-beet-wash hover:border-beet'}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}
      >
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => take(e.target.files)} />
        <span className="flex items-center gap-5 px-4">
          {value && <img src={value} alt="The photo now" className="size-36 object-contain mix-blend-multiply" />}
          <span className="font-medium underline decoration-2 underline-offset-4">{upload.isPending ? 'Uploading' : value ? 'Change the photo' : 'Choose a photo, or drop one here'}</span>
        </span>
      </label>
      {upload.error && <p role="alert" className="mt-1.5 text-sm text-tomato">{upload.error.message}</p>}
    </div>
  )
}

function Editor({ product, onDone }) {
  const aisles = useAisles()
  const queries = useQueryClient()
  const toast = useToast()
  const [draft, setDraft] = useState(() => (product ? toDraft(product) : BLANK))
  const put = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }))
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: draft.name, category: draft.category || aisles[0]?.id, price: cents(draft.price), wasPrice: draft.wasPrice ? cents(draft.wasPrice) : null, size: draft.size,
        measure: { value: Number.parseFloat(draft.value), unit: draft.unit }, reorderAt: Number(draft.reorderAt) || 0, image: draft.image, description: draft.description, origin: draft.origin,
        storage: draft.storage, ingredients: draft.ingredients, diets: draft.diets, allergens: draft.allergens, season: draft.season, active: draft.active,
      }
      return product ? api.patch(`/admin/products/${product._id}`, body) : api.post('/admin/products', { ...body, stock: Number(draft.stock) || 0 })
    },
    onSuccess: ({ product: saved }) => {
      toast(product ? `${saved.name} saved` : `${saved.name} is on the shelf`)
      for (const key of ['admin', 'products', 'product']) queries.invalidateQueries({ queryKey: [key] })
      onDone()
    },
  })
  const wrong = save.error?.details ?? {}
  const field = (key, extra) => ({ value: draft[key], onChange: (e) => put(key)(e.target.value), error: wrong[key], ...extra })
  const number = (key, extra) => field(key, { inputMode: 'decimal', onChange: (e) => put(key)(e.target.value.replace(/[^\d.]/g, '')), ...extra })

  return (
    <form className="flex h-full flex-col" noValidate onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <div className="flex items-center justify-between gap-4 px-6 pb-3 pt-6"><h2 id="editor" className="text-4xl">{product ? product.name : 'New product'}</h2><button type="button" onClick={onDone} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-beet-wash"><Icon name="close" /></button></div>
      <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-8 pt-2">
        <Photo value={draft.image} onChange={put('image')} />
        <Field label="Name" {...field('name', { maxLength: 80 })} />
        <Field label="Aisle" as="select" {...field('category')}>{aisles.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Field>
        <div className="grid grid-cols-2 gap-4"><Field label="Price, in dollars" {...number('price')} /><Field label="Usual price" hint="Fill this in to run an offer" {...number('wasPrice')} /></div>
        <Field label="Pack, as shoppers see it" hint="For example: 1 dozen, 24 oz loaf" {...field('size', { maxLength: 40 })} />
        <div className="grid grid-cols-2 gap-4"><Field label="Pack size" hint="Works out the unit price" {...number('value')} error={wrong['measure.value']} /><Field label="Unit" as="select" {...field('unit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</Field></div>
        <div className="grid grid-cols-2 gap-4">{!product && <Field label="In stock" {...number('stock')} />}<Field label="Reorder at" {...number('reorderAt')} /></div>
        <Field label="Description" as="textarea" rows={3} {...field('description', { maxLength: 800 })} />
        <Field label="Where it comes from" {...field('origin', { maxLength: 120 })} />
        <Field label="How to keep it" as="textarea" rows={2} {...field('storage', { maxLength: 300 })} />
        <Field label="Ingredients" as="textarea" rows={2} {...field('ingredients', { maxLength: 800 })} />
        <Ticks legend="Contains" options={ALLERGENS.map((a) => [a, a])} value={draft.allergens} onChange={put('allergens')} />
        <Ticks legend="Good for" options={DIETS.map((d) => [d, d])} value={draft.diets} onChange={put('diets')} />
        <Ticks legend="In season" options={MONTHS.map((m, i) => [i + 1, m.slice(0, 3)])} value={draft.season} onChange={put('season')} />
        <label className="flex items-center gap-3 font-medium"><input type="checkbox" className="size-5 accent-beet" checked={draft.active} onChange={(e) => put('active')(e.target.checked)} />Show it in the shop</label>
      </div>
      <div className="border-t-2 border-beet-wash px-6 py-4"><Alert>{save.error?.message}</Alert><Button type="submit" size="lg" className={`w-full ${save.error ? 'mt-3' : ''}`} busy={save.isPending}>{product ? 'Save changes' : 'Put it on the shelf'}</Button></div>
    </form>
  )
}

export function Stock() {
  useTitle('Stock')
  const aisles = useAisles()
  const drawer = useRef(null)
  const [editing, setEditing] = useState(null) // { key, product }
  const [filters, set, search] = useFilters({ q: '', aisle: '', show: 'all', page: '' })
  const [text, setText] = useState(filters.q)
  const q = useDebounced(text.trim(), 250)
  useEffect(() => { if (q !== filters.q) set({ q }) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps -- only typing should move the filter
  const { data, error, refetch, isPlaceholderData } = useAdminList('products', search)
  const open = (product) => { setEditing({ key: Date.now(), product }); drawer.current.showModal() }

  if (error && !data) return <LoadError error={error} retry={refetch} />
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4"><h1 className="text-6xl sm:text-7xl">Stock</h1><Button onClick={() => open(null)}>Add a product</Button></div>
      <div className="mb-6 mt-8 flex flex-wrap items-center gap-4">
        <Choices label="Show" value={filters.show} onChange={(show) => set({ show })} options={[['all', 'Everything'], ['low', 'Running low'], ['hidden', 'Hidden']]} />
        <select aria-label="Aisle" value={filters.aisle} onChange={(e) => set({ aisle: e.target.value })} className="h-11 rounded-full border-2 border-beet-line bg-white px-4 font-medium">
          <option value="">Every aisle</option>{aisles.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <div className="max-sm:w-full sm:ml-auto"><Search label="Find a product" value={text} onChange={setText} /></div>
      </div>
      {data?.total === 0 && <p className="border-t border-beet-line py-10 text-lg">{filters.show === 'low' && !filters.q ? 'Every shelf has enough on it.' : 'Nothing here matches.'}</p>}
      <ul className={isPlaceholderData ? 'opacity-60' : ''}>
        {data?.products.map((p) => (
          <li key={p._id} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-x-4 gap-y-1 border-t border-beet-line py-2.5 md:grid-cols-[3.5rem_1.6fr_1fr_8rem_15rem_auto]">
            <Thumb src={p.image} className={`size-14 ${p.active ? '' : 'opacity-40'}`} />
            <span className="min-w-0 leading-snug"><b className="block font-semibold">{p.name}</b><span className="text-sm text-beet-soft">{p.size}{!p.active && ', hidden from the shop'}</span></span>
            <span className="max-md:hidden">{p.category?.name}</span>
            <span className="nums font-semibold max-md:text-right">{money(p.price)}{p.wasPrice > p.price && <s className="ml-2 font-normal text-beet-soft">{money(p.wasPrice)}</s>}</span>
            <span className="max-md:col-span-2 max-md:col-start-1 max-md:row-start-2"><StockCell product={p} /></span>
            <Button look="quiet" size="sm" className="max-md:row-start-2 max-md:justify-self-end" onClick={() => open(p)} aria-label={`Edit ${p.name}`}>Edit</Button>
          </li>
        ))}
      </ul>
      <Pager data={data} noun="product" onPage={(page) => set({ page: String(page) })} />
      <dialog ref={drawer} className="drawer bg-white" aria-labelledby="editor">
        {editing && <Editor key={editing.key} product={editing.product} onDone={() => drawer.current.close()} />}
      </dialog>
    </>
  )
}
