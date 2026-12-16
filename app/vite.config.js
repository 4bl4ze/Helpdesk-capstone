import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Shared build settings for the whole DeskTrace website.
// The mock API (npm run api) listens on port 3001. Requests to /api are
// forwarded there, so the website and the API look like one site to the
// browser (this matters for the service worker and for phones on Wi-Fi).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // also reachable from a phone on the same Wi-Fi
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
