import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function supabasePreconnect(supabaseUrl?: string): Plugin {
  return {
    name: 'supabase-preconnect',
    transformIndexHtml() {
      if (!supabaseUrl) return []
      const match = supabaseUrl.trim().match(/^(https?:\/\/[^/?#]+)/i)
      if (!match) return []
      return [
        {
          tag: 'link',
          attrs: { rel: 'preconnect', href: match[1], crossorigin: '' },
          injectTo: 'head',
        },
      ]
    },
  }
}

function pwaPrecacheManifest(): Plugin {
  return {
    name: 'pwa-precache-manifest',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter((fileName) => fileName.startsWith('assets/') && /\.(js|css)$/.test(fileName))
        .sort()
        .map((fileName) => `/${fileName}`)

      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify({ assets }, null, 2),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  const nodeEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env
  const supabaseUrl = env.VITE_SUPABASE_URL || nodeEnv?.VITE_SUPABASE_URL

  return {
    plugins: [react(), tailwindcss(), supabasePreconnect(supabaseUrl), pwaPrecacheManifest()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalized = id.replace(/\\/g, '/')
            if (!normalized.includes('/node_modules/')) return

            if (
              normalized.includes('/node_modules/react/') ||
              normalized.includes('/node_modules/react-dom/') ||
              normalized.includes('/node_modules/scheduler/') ||
              normalized.includes('/node_modules/react-router') ||
              normalized.includes('/node_modules/@remix-run/') ||
              normalized.includes('/node_modules/clsx/')
            ) {
              return 'react'
            }
            if (normalized.includes('/node_modules/@supabase/')) {
              return 'supabase'
            }
            if (normalized.includes('/node_modules/@tanstack/')) {
              return 'query'
            }
            if (
              normalized.includes('/node_modules/recharts/') ||
              normalized.includes('/node_modules/d3-') ||
              normalized.includes('/node_modules/victory-vendor/') ||
              normalized.includes('/node_modules/recharts-scale/') ||
              normalized.includes('/node_modules/@reduxjs/') ||
              normalized.includes('/node_modules/redux/') ||
              normalized.includes('/node_modules/immer/') ||
              normalized.includes('/node_modules/reselect/')
            ) {
              return 'charts'
            }
            if (
              normalized.includes('/node_modules/zod/') ||
              normalized.includes('/node_modules/react-hook-form/') ||
              normalized.includes('/node_modules/@hookform/')
            ) {
              return 'forms'
            }
          },
        },
      },
    },
  }
})
