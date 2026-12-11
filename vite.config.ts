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

type FetchFn = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown>; text: () => Promise<string> }>

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'

type NodeHttpReq = {
  method?: string
  headers: Record<string, string | string[] | undefined>
  on: (event: string, cb: (chunk?: unknown) => void) => void
}

function readRequestBody(req: NodeHttpReq): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = []
    req.on('data', (chunk) => {
      chunks.push(typeof chunk === 'string' ? chunk : String(chunk ?? ''))
    })
    req.on('end', () => resolve(chunks.join('')))
    req.on('error', (err) => reject(err))
  })
}

function sendJson(
  res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (body: string) => void },
  status: number,
  body: Record<string, unknown>,
): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

function geminiClassifyProxy(defaultApiKey: string): Plugin {
  return {
    name: 'gemini-classify-proxy',
    configureServer(server) {
      server.middlewares.use('/api/classify-transaction', async (rawReq, res) => {
        const req = rawReq as unknown as NodeHttpReq
        if (req.method === 'GET') {
          sendJson(res, 200, { configured: Boolean(defaultApiKey) })
          return
        }

        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' })
          return
        }

        try {
          const rawHeader = req.headers['x-gemini-api-key']
          const headerKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader
          const apiKey = (headerKey ?? '').trim() || defaultApiKey.trim()

          if (!apiKey) {
            sendJson(res, 400, {
              error: 'Gemini API key is not configured. Add GEMINI_API_KEY in .env.local or Settings.',
            })
            return
          }

          const rawBody = await readRequestBody(req)
          const parsed = JSON.parse(rawBody || '{}') as { prompt?: unknown }
          const prompt = typeof parsed.prompt === 'string' ? parsed.prompt : ''
          if (!prompt) {
            sendJson(res, 400, { error: 'Missing prompt' })
            return
          }

          const fetchFn = (globalThis as { fetch?: FetchFn }).fetch
          if (!fetchFn) {
            sendJson(res, 500, { error: 'Fetch is unavailable in this Node runtime' })
            return
          }

          const upstream = await fetchFn(GEMINI_ENDPOINT, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.1,
                responseMimeType: 'application/json',
              },
            }),
          })

          if (!upstream.ok) {
            const detail = await upstream.text()
            sendJson(res, upstream.status, {
              error: detail.slice(0, 300) || `Gemini returned HTTP ${upstream.status}`,
            })
            return
          }

          const data = (await upstream.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
          }
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
          if (!text) {
            sendJson(res, 502, { error: 'Empty response from Gemini' })
            return
          }

          sendJson(res, 200, { text })
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Classification failed'
          sendJson(res, 500, { error: message })
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  const allEnv = loadEnv(mode, '.', '')
  const nodeEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env
  const supabaseUrl = env.VITE_SUPABASE_URL || nodeEnv?.VITE_SUPABASE_URL
  const geminiApiKey = allEnv.GEMINI_API_KEY || nodeEnv?.GEMINI_API_KEY || ''

  return {
    plugins: [
      react(),
      tailwindcss(),
      supabasePreconnect(supabaseUrl),
      pwaPrecacheManifest(),
      geminiClassifyProxy(geminiApiKey),
    ],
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
