import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  // Rutas relativas: la app funciona en la raíz de un dominio o en una subcarpeta.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    // La vista previa alojada (--mode vista-previa) no admite service workers.
    VitePWA({
      disable: mode === 'vista-previa',
      registerType: 'autoUpdate',
      includeAssets: ['icono.svg'],
      // La Biblia queda en IndexedDB tras la primera carga: no hace falta guardarla dos veces.
      workbox: { globIgnores: ['contenido/**', 'biblia/**'], globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'] },
      manifest: {
        name: 'Biblia Estudio Pro',
        short_name: 'Biblia Pro',
        description: 'Estudio bíblico personal en español, disponible sin conexión.',
        lang: 'es',
        display: 'standalone',
        start_url: './',
        scope: './',
        theme_color: '#1f3a4d',
        background_color: '#f6f7f5',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node', setupFiles: ['fake-indexeddb/auto'] },
}))
