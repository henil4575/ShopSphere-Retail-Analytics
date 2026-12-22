import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const api = process.env.API_URL ?? 'http://localhost:4000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy: { '/api': api, '/uploads': api } },
  preview: { port: 4173, proxy: { '/api': api, '/uploads': api } },
  build: { chunkSizeWarningLimit: 600 },
  test: { environment: 'jsdom', include: ['src/**/*.test.{js,jsx}'] },
})
