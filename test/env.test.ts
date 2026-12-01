import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { setup, fetch } from '@nuxt/test-utils/e2e'

// Options set the way a host's dashboard sets them: plain env text, not JSON.
describe('options from env', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/disabled', import.meta.url)),
    env: {
      NUXT_PUBLIC_MAINTENANCE_MODE_ENABLED: '1',
      NUXT_PUBLIC_MAINTENANCE_MODE_EXCLUDE_ROUTES: '/api/storage-driver',
      NUXT_MAINTENANCE_MODE_ALLOWED_I_PS: '127.0.0.1,::1',
    },
  })

  it('reads ENABLED=1 as on in the status route', async () => {
    expect((await (await fetch('/api/_maintenance/status')).json()).enabled).toBe(true)
  })

  it('keeps the homepage closed when list options are not JSON arrays', async () => {
    // As text, excludeRoutes was spread into characters (including '/') and allowedIPs matched by substring.
    const response = await fetch('/', { redirect: 'manual', headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } })
    expect(response.status).toBe(302)
  })
})
