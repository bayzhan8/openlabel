import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  build: {
    rollupOptions: {
      output: {
        assetFileNames: asset => asset.names.includes('eng.traineddata.gz')
          ? 'assets/ocr-[hash]/eng.traineddata.gz' : 'assets/[name]-[hash][extname]',
        chunkFileNames: chunk => chunk.moduleIds.some(id => id.includes('/node_modules/tesseract.js/'))
          ? 'assets/tesseract-[hash].js' : 'assets/[name]-[hash].js',
      },
    },
  },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    injectRegister: false,
    includeAssets: ['icon.svg', 'apple-touch-icon.png'],
    workbox: { skipWaiting: true, clientsClaim: true, globIgnores: ['**/recognizeLabel-*.js', '**/tesseract*.js', '**/worker.min-*.js'] },
    manifest: {
      name: 'OpenLabel Food Scanner',
      short_name: 'OpenLabel',
      description: 'Scan food barcodes, compare nutrition and understand ingredients.',
      theme_color: '#FAFAF8',
      background_color: '#FAFAF8',
      display: 'standalone',
      start_url: './',
      scope: './',
      icons: [
        { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: { include: ['src/lib/**/*.ts'], thresholds: { statements: 85, lines: 85 } },
  },
})
