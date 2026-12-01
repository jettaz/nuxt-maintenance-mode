import { describe, it, expect, vi } from 'vitest'
import type { H3Event } from 'h3'
import handler from '../src/runtime/server/api/maintenance/verify.post'

vi.mock('#imports', () => ({
  useRuntimeConfig: () => ({ maintenanceMode: { secret: 's', pin: '123456' }, public: { maintenanceMode: {} } }),
}))
vi.mock('nitropack/runtime', () => ({
  useStorage: () => ({
    getItem: async () => null,
    setItem: async () => { throw new Error('KV PUT failed: 429 Too Many Requests') },
  }),
}))

describe('verify', () => {
  it('answers 429, not 500 or a PIN check, when the attempt cannot be stored', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const event = { context: {}, node: { req: { headers: {}, socket: { remoteAddress: '203.0.113.9' } } } } as unknown as H3Event
    await expect((handler as (e: H3Event) => Promise<unknown>)(event)).rejects.toMatchObject({ statusCode: 429 })
  })
})
