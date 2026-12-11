/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

export default defineConfig(({ mode }) => ({
  // GitHub Pages project sites live under /<repo>/, so the base path comes from env.
  base: loadEnv(mode, process.cwd(), '').VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss(), contentSecurityPolicy(), mode === 'rooms' && localGuestRooms()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Tests never talk to a real Supabase project, whatever .env.local says.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  },
}))

/** `npm run dev:rooms`: serves the guest-rooms Edge Function from this dev server, on PGlite. Dev only. */
function localGuestRooms(): Plugin {
  return {
    name: 'local-guest-rooms',
    apply: 'serve',
    async configureServer(server) {
      const { createDevRooms, toNodeMiddleware } = await import('./scripts/guestRoomsDev.ts')
      const { handler } = await createDevRooms()
      server.middlewares.use('/api/guest-rooms', toNodeMiddleware(handler))
      server.config.logger.info('  Friend rooms: local server at /api/guest-rooms (in memory, resets on restart)')
    },
  }
}

/**
 * Production builds get a Content-Security-Policy (GitHub Pages can't send headers, so it's a meta tag): only this
 * site's scripts run, Stockfish's WebAssembly may compile, and network calls go only to this site and Supabase.
 * Dev builds skip it, because Vite's dev server injects inline scripts.
 */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }],
  }
}
