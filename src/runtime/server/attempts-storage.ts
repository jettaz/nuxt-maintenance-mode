// Default storage for PIN attempts, mounted as `maintenance-mode` unless the app mounts its own.
// No setup: the platform's own cache where there is one (Cloudflare and Netlify Cache API per data center/region,
// Vercel Runtime Cache per region), memory per process otherwise. Every platform call is best effort and always
// backed by memory: a failing or no-op platform cache must not turn into a 429 for every admin.

type Entry = { value: string, expiresAt: number }
type VercelCache = {
  get: (key: string) => Promise<unknown>
  set: (key: string, value: unknown, options: { ttl: number }) => Promise<void>
  delete?: (key: string) => Promise<void>
}
type WebCache = {
  match: (url: string) => Promise<Response | undefined>
  put: (url: string, response: Response) => Promise<void>
  delete: (url: string) => Promise<boolean>
}

const MAX_MEMORY_ENTRIES = 10_000
const DEFAULT_TTL = 60

// Undocumented, but it is what unstorage's vercel-runtime-cache driver reads first; absent elsewhere.
function vercelCache(): VercelCache | undefined {
  const context = (globalThis as Record<symbol, { get?: () => { cache?: VercelCache } } | undefined>)[Symbol.for('@vercel/request-context')]
  return context?.get?.()?.cache
}

function webCache(): Promise<WebCache | undefined> | undefined {
  return (globalThis as { caches?: { open: (name: string) => Promise<WebCache> } }).caches?.open('maintenance-mode')
}

const url = (key: string) => `https://maintenance-mode.internal/${encodeURIComponent(key)}`

export default function attemptsStorage() {
  const memory = new Map<string, Entry>()

  async function platformGet(key: string): Promise<string | undefined> {
    try {
      const vercel = vercelCache()
      if (vercel) {
        const value = await vercel.get(key)
        return typeof value === 'string' ? value : undefined
      }
      const response = await (await webCache())?.match(url(key))
      return response ? await response.text() : undefined
    } catch {
      return undefined
    }
  }

  async function platformSet(key: string, value: string, ttl: number): Promise<void> {
    try {
      const vercel = vercelCache()
      if (vercel) return await vercel.set(key, value, { ttl })
      await (await webCache())?.put(url(key), new Response(value, { headers: { 'Cache-Control': `max-age=${ttl}` } }))
    } catch {
      // Memory still counts.
    }
  }

  async function platformDelete(key: string): Promise<void> {
    try {
      const vercel = vercelCache()
      if (vercel) return await vercel.delete?.(key)
      await (await webCache())?.delete(url(key))
    } catch {
      // The entry expires on its own.
    }
  }

  function memoryGet(key: string): string | null {
    const entry = memory.get(key)
    return entry && entry.expiresAt > Date.now() ? entry.value : null
  }

  function memorySet(key: string, value: string, ttl: number): void {
    if (memory.size >= MAX_MEMORY_ENTRIES) {
      const now = Date.now()
      for (const [k, entry] of memory) if (entry.expiresAt <= now) memory.delete(k)
      // Still full of live entries: drop the oldest (Map keeps insertion order).
      for (const k of memory.keys()) {
        if (memory.size < MAX_MEMORY_ENTRIES) break
        memory.delete(k)
      }
    }
    memory.set(key, { value, expiresAt: Date.now() + ttl * 1000 })
  }

  async function getItem(key: string): Promise<string | null> {
    return (await platformGet(key)) ?? memoryGet(key)
  }

  return {
    name: 'maintenance-mode-attempts',
    getItem,
    async hasItem(key: string) {
      return (await getItem(key)) !== null
    },
    async setItem(key: string, value: string, options?: { ttl?: number }) {
      const ttl = options?.ttl ?? DEFAULT_TTL
      memorySet(key, value, ttl)
      await platformSet(key, value, ttl)
    },
    async removeItem(key: string) {
      memory.delete(key)
      await platformDelete(key)
    },
    getKeys() {
      return [...memory.keys()]
    },
    clear() {
      memory.clear()
    },
  }
}
