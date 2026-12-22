import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTitle } from '../components/Layout.jsx'
import { useDebounced } from '../components/SearchBox.jsx'
import { Alert, Button, LoadError } from '../components/ui.jsx'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { money, plural, shortDate } from '../lib/format.js'
import { useToast } from '../lib/toast.jsx'
import { Pager, Search, useAdminList, useFilters } from './bits.jsx'

export function Customers() {
  useTitle('Customers')
  const { user } = useAuth()
  const queries = useQueryClient()
  const toast = useToast()
  const dialog = useRef(null)
  const [person, setPerson] = useState(null)
  const [filters, set, search] = useFilters({ q: '', page: '' })
  const [text, setText] = useState(filters.q)
  const q = useDebounced(text.trim(), 250)
  useEffect(() => { if (q !== filters.q) set({ q }) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps -- only typing should move the filter
  const { data, error, refetch, isPlaceholderData } = useAdminList('customers', search)
  const change = useMutation({
    mutationFn: ({ id, role }) => api.patch(`/admin/customers/${id}/role`, { role: role === 'admin' ? 'customer' : 'admin' }),
    onSuccess: ({ role }) => {
      toast(role === 'admin' ? `${person.name} can run the store now` : `${person.name} is a customer again`)
      queries.invalidateQueries({ queryKey: ['admin', 'customers'] })
      dialog.current.close()
    },
  })
  const ask = (c) => { change.reset(); setPerson(c); dialog.current.showModal() }

  if (error && !data) return <LoadError error={error} retry={refetch} />
  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5"><h1 className="text-6xl sm:text-7xl">Customers</h1><Search label="Name or email" value={text} onChange={setText} /></div>
      {data?.total === 0 && <p className="border-t border-beet-line py-10 text-lg">Nobody matches “{filters.q}”.</p>}
      <table className={`w-full text-left max-md:block ${isPlaceholderData ? 'opacity-60' : ''}`}>
        <thead className="max-md:sr-only"><tr className="[&>th]:pb-3"><th>Name</th><th>Orders</th><th>Spent</th><th>Last order</th><th>Joined</th><th><span className="sr-only">Access</span></th></tr></thead>
        <tbody className="max-md:block">
          {data?.customers.map((c) => (
            <tr key={c.id} className="border-t border-beet-line max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-4 max-md:py-3 md:h-18">
              <td className="min-w-0 pr-4"><b className="block font-semibold">{c.name}{c.role === 'admin' && <span className="ml-2 rounded-full bg-ticket px-2.5 py-0.5 text-sm">Runs the store</span>}</b><span className="block truncate text-sm text-beet-soft">{c.email}</span></td>
              <td className="nums max-md:text-right"><span className="md:hidden">{plural(c.orders, 'order')}</span><span className="max-md:hidden">{c.orders}</span></td>
              <td className="nums font-semibold">{money(c.spent)}</td>
              <td className="nums max-md:hidden">{c.lastOrder ? shortDate(c.lastOrder) : 'None yet'}</td>
              <td className="nums max-md:hidden">{shortDate(c.createdAt)}</td>
              <td className="text-right">{c.id === user.id ? <span className="text-sm text-beet-soft">You</span> : <Button look="quiet" size="sm" onClick={() => ask(c)}>{c.role === 'admin' ? 'Remove store access' : 'Give store access'}</Button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager data={data} noun="person" nouns="people" onPage={(page) => set({ page: String(page) })} />
      <dialog ref={dialog} className="popup w-[min(92vw,28rem)] rounded-3xl bg-white p-7" aria-labelledby="access">
        {person && (
          <>
            <h2 id="access" className="text-4xl">{person.role === 'admin' ? `Remove ${person.name}?` : `Let ${person.name} in?`}</h2>
            <p className="my-4">{person.role === 'admin' ? 'They will no longer see orders, stock or sales. Their own account and orders stay as they are.' : 'They will see every order and customer, change prices and stock, and give refunds.'}</p>
            <Alert>{change.error?.message}</Alert>
            <div className="mt-6 flex flex-wrap gap-3"><Button look={person.role === 'admin' ? 'danger' : 'solid'} busy={change.isPending} onClick={() => change.mutate(person)}>{person.role === 'admin' ? 'Remove access' : 'Give access'}</Button><Button look="outline" onClick={() => dialog.current.close()}>Never mind</Button></div>
          </>
        )}
      </dialog>
    </>
  )
}
