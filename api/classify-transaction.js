const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'

export default async function handler(req, res) {
  const defaultApiKey = (process.env.GEMINI_API_KEY || '').trim()

  if (req.method === 'GET') {
    res.status(200).json({ configured: Boolean(defaultApiKey) })
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  try {
    const rawHeader = req.headers['x-gemini-api-key']
    const headerKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader
    const apiKey = (headerKey || '').trim() || defaultApiKey

    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Set GEMINI_API_KEY in Vercel or Settings.',
      })
      return
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const prompt = typeof body.prompt === 'string' ? body.prompt : ''
    if (!prompt) {
      res.status(400).json({ error: 'Missing prompt' })
      return
    }

    const upstream = await fetch(GEMINI_ENDPOINT, {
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
      res.status(upstream.status).json({
        error: detail.slice(0, 300) || `Gemini returned HTTP ${upstream.status}`,
      })
      return
    }

    const data = await upstream.json()
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
    if (!text) {
      res.status(502).json({ error: 'Empty response from Gemini' })
      return
    }

    res.status(200).json({ text })
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Classification failed',
    })
  }
}
