
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',

  plugins: [
    react(),

    VitePWA({
      registerType: 'prompt',
      injectRegister: false,

      manifest: {
        name: 'MySpace',
        short_name: 'MySpace',
        description: 'Your Life. Your Space. Your Progress.',
        theme_color: '#7661d8',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'myspace-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'myspace-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'myspace-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },

      workbox: {
        skipWaiting: false,
        clientsClaim: false,
        navigateFallback: 'index.html',
      },
    }),
  ],
})
