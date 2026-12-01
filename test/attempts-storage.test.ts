import { describe, it, expect, afterEach, vi } from 'vitest'
import attemptsStorage from '../src/runtime/server/attempts-storage'

const vercelSymbol = Symbol.for('@vercel/request-context')
const globals = globalThis as Record<string | symbol, unknown>

// Stands in for the Cache API of Cloudflare and Netlify: one cache shared by every isolate in a data center.
function fakeWebCaches() {
  const store = new Map<string, Response>()
  globals.caches = {
    open: async () => ({
      match: async (url: string) => store.get(url)?.clone(),
      put: async (url: string, response: Response) => { store.set(url, response) },
      delete: async (url: string) => store.delete(url),
    }),
  }
  return store
}

afterEach(() => {
  delete globals.caches
  delete globals[vercelSymbol]
  vi.useRealTimers()
})

describe('attempts storage', () => {
  it('shares counters between isolates through the Cache API', async () => {
    const store = fakeWebCaches()
    await attemptsStorage().setItem('attempts:1.2.3.4', '{"count":3}', { ttl: 60 })
    expect(await attemptsStorage().getItem('attempts:1.2.3.4')).toBe('{"count":3}')
    expect(store.values().next().value?.headers.get('cache-control')).toBe('max-age=60')
  })

  it('uses the Vercel Runtime Cache from the request context', async () => {
    const values = new Map<string, unknown>()
    globals[vercelSymbol] = { get: () => ({ cache: {
      get: async (k: string) => values.get(k),
      set: async (k: string, v: unknown) => { values.set(k, v) },
      delete: async (k: string) => { values.delete(k) },
    } }) }
    await attemptsStorage().setItem('attempts:1.2.3.4', '{"count":2}', { ttl: 60 })
    expect(await attemptsStorage().getItem('attempts:1.2.3.4')).toBe('{"count":2}')
  })

  it('keeps counting in memory when the platform cache throws', async () => {
    globals.caches = { open: async () => { throw new Error('not here') } }
    const storage = attemptsStorage()
    await expect(storage.setItem('attempts:1.2.3.4', '{"count":1}', { ttl: 60 })).resolves.toBeUndefined()
    expect(await storage.getItem('attempts:1.2.3.4')).toBe('{"count":1}')
  })

  it('without a platform, forgets entries after their TTL', async () => {
    vi.useFakeTimers()
    const storage = attemptsStorage()
    await storage.setItem('attempts:1.2.3.4', '{"count":1}', { ttl: 60 })
    expect(await storage.getItem('attempts:1.2.3.4')).toBe('{"count":1}')
    vi.advanceTimersByTime(61_000)
    expect(await storage.getItem('attempts:1.2.3.4')).toBeNull()
  })
})
