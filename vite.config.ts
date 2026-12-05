import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icon.svg'],
    manifest: {
      name: 'OpenLabel Food Scanner',
      short_name: 'OpenLabel',
      description: 'Scan food barcodes, compare nutrition and understand ingredients.',
      theme_color: '#FAFAF8',
      background_color: '#FAFAF8',
      display: 'standalone',
      icons: [
        { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
  test: { include: ['src/**/*.test.{ts,tsx}'], coverage: { include: ['src/lib/**/*.ts'] } },
})
