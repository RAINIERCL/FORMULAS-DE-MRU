import fs from 'node:fs/promises';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const GSTATIC_MODELS_BASE = 'https://www.gstatic.com/aistudio/starter-apps/desk-racer/models';
const GLB_FILES = [
  'desk_props.glb',
  'kart_1to87.glb',
  'room_environment.glb',
];

function fetchGstaticModelsOnBuild(): Plugin {
  let outDir = 'dist';
  return {
    name: 'fetch-gstatic-models-on-build',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    async closeBundle() {
      // Write a single copy into dist/assets/models (halves static output size;
      // client loads /assets/models first and caches via Service Worker).
      const assetsModelsDir = path.resolve(outDir, 'assets/models');
      await fs.mkdir(assetsModelsDir, { recursive: true });

      await Promise.all(
        GLB_FILES.map(async (file) => {
          const url = `${GSTATIC_MODELS_BASE}/${file}`;
          const res = await fetch(url);
          if (!res.ok) {
            throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
          }
          const buffer = Buffer.from(await res.arrayBuffer());
          await fs.writeFile(path.join(assetsModelsDir, file), buffer);
        })
      );
    },
  };
}

const GSTATIC_MODELS_PATH = '/aistudio/starter-apps/desk-racer/models';

// Only proxy the known GLB files. Rejects path traversal ('..', encoded
// '%2e%2e' / '%2f', backslashes) and drops query strings by construction.
function safeModelsRewrite(prefix: RegExp) {
  return (reqPath: string) => {
    const rest = reqPath.replace(prefix, '').split('?')[0].split('#')[0];
    let file = '';
    try {
      file = decodeURIComponent(rest).replace(/^\/+/, '');
    } catch {
      file = '';
    }
    if (!GLB_FILES.includes(file)) {
      return `${GSTATIC_MODELS_PATH}/__not_found__.glb`;
    }
    return `${GSTATIC_MODELS_PATH}/${file}`;
  };
}

const gstaticModelsProxy = {
  '/api/gstatic-models': {
    target: 'https://www.gstatic.com',
    changeOrigin: true,
    rewrite: safeModelsRewrite(/^\/api\/gstatic-models/),
  },
  '/assets/models': {
    target: 'https://www.gstatic.com',
    changeOrigin: true,
    rewrite: safeModelsRewrite(/^\/assets\/models/),
  },
};

export default defineConfig({
  plugins: [
    fetchGstaticModelsOnBuild(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'manual.html', 'Manual_Desk_Racer_MRU.pdf'],
      manifest: {
        id: '/',
        name: 'Desk Racer · Cinemática',
        short_name: 'Desk Racer',
        description: 'Juego 3D de carreras sobre escritorio con gráfica en tiempo real de velocidad, distancia y tiempo.',
        theme_color: '#0b0c10',
        background_color: '#0b0c10',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,pdf}'],
        globIgnores: ['**/*.glb'],
        runtimeCaching: [
          {
            urlPattern: /\/(?:assets\/models|api\/gstatic-models)\/.*\.glb$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'desk-racer-3d-models',
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    minify: 'esbuild',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    headers: {
      'Cache-Control': 'no-store',
    },
    proxy: gstaticModelsProxy,
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    proxy: gstaticModelsProxy,
  },
});
