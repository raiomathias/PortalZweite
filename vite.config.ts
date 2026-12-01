import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import pkg from './package.json' with { type: 'json' };

const require = createRequire(import.meta.url);

/** Backend simulado (docs/ui-mock) servido por Vite en modo `mock`: nunca toca el Supabase real. */
function mockBackend(): Plugin {
  const handler = (req: any, res: any, next: () => void) => {
    const url: string = req.url || '';
    const m = url.match(/\/__mock\/rest\/v1\/rpc\/([a-z_0-9]+)/);
    const json = (code: number, body: unknown) => {
      res.statusCode = code;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(body === undefined ? null : body));
    };
    if (url.includes('/__mock/apps-script')) {
      return json(200, { ok: true, pdfUrl: 'https://drive.google.com/file/d/mock-nuevo/view', slidesUrl: 'https://docs.google.com/presentation/d/mock-nuevo/edit' });
    }
    if (!m) return url.includes('/__mock/') ? json(200, {}) : next();
    let raw = '';
    req.on('data', (c: Buffer) => (raw += c));
    req.on('end', () => {
      let args = {};
      try { args = JSON.parse(raw || '{}'); } catch { /* sin cuerpo */ }
      const RPC = require('./docs/ui-mock/rpc.js');
      const data = RPC.handle(m[1], args);
      if (data && data.__error) return json(400, data.__error);
      json(200, data);
    });
  };
  return {
    name: 'pz-mock-backend',
    configureServer(s) { s.middlewares.use(handler); },
    configurePreviewServer(s) { s.middlewares.use(handler); },
  };
}

export default defineConfig(({ mode }) => ({
  base: '/PortalZweite/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'mock' ? [mockBackend()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      // Solo instalable: sin caché de datos ni modo sin conexión.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,webp,svg}'], navigateFallback: null, runtimeCaching: [] },
      manifest: {
        name: 'Portal Zweite',
        short_name: 'Portal Zweite',
        description: '2ª Compañía de Bomberos «Germania» · Puerto Montt',
        lang: 'es-CL',
        theme_color: '#0B2A52',
        background_color: '#0B2A52',
        display: 'standalone',
        start_url: '/PortalZweite/',
        scope: '/PortalZweite/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
