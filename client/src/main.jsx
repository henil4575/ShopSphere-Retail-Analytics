import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { AuthProvider } from './lib/auth.jsx'
import { CartProvider } from './lib/cart.jsx'
import { ToastProvider } from './lib/toast.jsx'
import { router } from './routes.jsx'
import './styles.css'

const queries = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: (times, err) => times < 2 && !(err.status >= 400 && err.status < 500) },
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <RouterProvider router={router} />
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
)
