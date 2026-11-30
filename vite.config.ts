import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import paquete from './package.json' with { type: 'json' };

// base './' y rutas con hash: la app se puede servir desde cualquier subcarpeta (hosting estático).
export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(paquete.version) },
  plugins: [
    preact(),
    VitePWA({
      // 'prompt': el usuario decide cuándo actualizar. Un service worker viejo fijaría datos de plan desactualizados.
      registerType: 'prompt',
      // Service worker propio (src/sw.ts): la misma precarga y navegación sin conexión que antes, más los avisos opcionales.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Regu',
        short_name: 'Regu',
        description: 'Tu cursada en la UTN FRVM, en un solo lugar. Proyecto independiente, no oficial.',
        lang: 'es-AR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1a1a1a',
        theme_color: '#1a1a1a',
        // Atajo al mantener apretado el ícono (Android). Relativo al manifest: funciona en subcarpetas.
        shortcuts: [{ name: 'Cargar nota', short_name: 'Cargar nota', url: './#/cargar', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] }],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // La navegación sin conexión (index.html salvo /api/) y la limpieza de cachés viejas están en src/sw.ts.
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
      },
    }),
  ],
  build: { target: 'es2022' },
});
