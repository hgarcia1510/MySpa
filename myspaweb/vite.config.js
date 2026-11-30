import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      manifest: {
        id: '/',
        name: 'MySPA',
        short_name: 'MySPA',
        description: 'Reserva tu sala y tus tratamientos en MySPA.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#12221e',
        background_color: '#12221e',
        icons: [
          { src: '/iconos/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/iconos/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        // Cualquier ruta del navegador (/empleado/..., /cliente/...) abre la app sin conexión
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Datos de la API (solo GET): primero el servidor; sin conexión, la última copia guardada.
            // /estado y /metricas nunca se guardan (sirven para saber si hay conexión y contar visitas).
            urlPattern: ({ url }) => url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/estado') && !url.pathname.startsWith('/api/metricas'),
            handler: 'NetworkFirst',
            method: 'GET',
            options: {
              cacheName: 'apiMySpa',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
              plugins: [
                {
                  // Sin conexión y sin copia exacta (p. ej. otra búsqueda u otro periodo): usa la misma ruta con
                  // cualquier filtro; si tampoco existe, responde un error claro en lugar de dejar la pantalla cargando.
                  handlerDidError: async ({ request }) => {
                    const cache = await caches.open('apiMySpa');
                    const copia = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
                    return copia ?? new Response(
                      JSON.stringify({ mensaje: 'Sin conexión: esta información todavía no está guardada en el dispositivo' }),
                      { status: 503, headers: { 'Content-Type': 'application/json' } }
                    );
                  },
                },
              ],
            },
          },
          {
            // Fotos subidas (salas, productos, empleados)
            urlPattern: ({ url }) => url.pathname.startsWith('/subidas/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fotosApi',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fuentes', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: /^https:\/\/images\.unsplash\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fotosSpa',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // Permite a Vite leer la carpeta ../compartido
  server: { fs: { allow: ['..'] } },
});
