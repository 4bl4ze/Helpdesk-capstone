import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Shared build settings for the whole DeskTrace website.
// The mock API (npm run api) listens on port 3001. Requests to /api are
// forwarded there, so the website and the API look like one site to the
// browser (this matters for the service worker and for phones on Wi-Fi).
const apiProxy = { '/api': 'http://localhost:3001' }

export default defineConfig({
  plugins: [
    react(),
    // Installable, offline website (FR-OFF-01). The service worker keeps a
    // copy of every page file, so the site opens with no connection.
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'DeskTrace',
        short_name: 'DeskTrace',
        description: 'Campus IT helpdesk and asset tracker',
        theme_color: '#0f1e2e',
        background_color: '#f6f8fa',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        navigateFallback: '/index.html', // any page address opens offline
        navigateFallbackDenylist: [/^\/api/], // data goes to IndexedDB instead
      },
    }),
  ],
  server: {
    port: 5173,
    host: true, // also reachable from a phone on the same Wi-Fi
    proxy: apiProxy,
  },
  // `npm run demo` serves the built site here; use it to test offline.
  preview: {
    port: 4173,
    host: true,
    proxy: apiProxy,
  },
})
