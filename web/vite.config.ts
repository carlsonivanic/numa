import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import spaRoutes from './spa-routes.json' with { type: 'json' }

const BACKEND = 'http://127.0.0.1:3180'
// Commit day (Jakarta) and commit: the same text as VersionInfoService.getVersion() on the server.
const version = execSync('git log -1 --format="%cd (%h)" --abbrev=7 --date=format-local:%Y.%m.%d', { env: { ...process.env, TZ: 'Asia/Jakarta' } })
  .toString()
  .trim()
const sections = spaRoutes.filter((p) => p !== '/').map((p) => p.slice(1))
const spa = new RegExp(`^/(?:(?:${sections.join('|')})(?:[/?].*)?|\\?.*)?$`)

const isViteAsset = (url: string) => {
  const path = url.split('?')[0]
  return (
    /^\/(@|src\/|node_modules\/|__|index\.html$)/.test(path) ||
    (path !== '/' && existsSync(resolve(import.meta.dirname, 'public', path.slice(1))))
  )
}

// The old server pages for sign-in are replaced by the app. Production Caddy does the same redirect.
const signinRedirect: Plugin = {
  name: 'numa-signin-redirect',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = req.url?.split('?')[0]
      if (req.method === 'GET' && (path === '/login' || path === '/mfa-verify')) {
        res.writeHead(302, { Location: '/signin' }).end()
        return
      }
      next()
    })
  },
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  preview: { port: 3181, strictPort: true, proxy: {} },
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  server: {
    host: '0.0.0.0',
    port: 3181,
    strictPort: true,
    proxy: {
      '/': {
        target: BACKEND,
        bypass: (req) => (spa.test(req.url ?? '/') || isViteAsset(req.url ?? '/') ? req.url : undefined),
      },
    },
  },
  plugins: [
    signinRedirect,
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'Numa',
        short_name: 'Numa',
        description: 'Simple accounting',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#F4F5F4',
        background_color: '#F4F5F4',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
        ],
        shortcuts: [
          { name: 'New invoice', url: '/sales?new=invoice' },
          { name: 'Money out', url: '/money?new=out' },
          { name: 'Owed to you', url: '/sales/owed' },
        ],
      },
      // Shell only: no runtimeCaching, so /api and server pages always go to the network.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}', '**/*latin-wght-normal*.woff2'],
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [spa],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 700 },
})
