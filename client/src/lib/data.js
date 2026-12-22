import { useQuery } from '@tanstack/react-query'
import { api } from './api.js'

export const useProducts = (search = '') => useQuery({ queryKey: ['products', search], queryFn: () => api.get(`/products?${search}`), placeholderData: (old) => old })
export const useOptions = (enabled = true) => useQuery({ queryKey: ['options'], queryFn: () => api.get('/checkout/options'), staleTime: 60_000, enabled })
export const useRecipes = () => useQuery({ queryKey: ['recipes'], queryFn: () => api.get('/recipes'), staleTime: 120_000 })

export const nextOpenSlot = (days = []) => {
  for (const day of days) {
    const slot = day.windows.find((w) => w.open)
    if (slot) return { date: day.date, window: slot.window }
  }
}
