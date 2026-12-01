import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { setup, fetch } from '@nuxt/test-utils/e2e'

describe('maintenance mode switched off', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/disabled', import.meta.url)),
  })

  const navigation = { accept: 'text/html', 'sec-fetch-mode': 'navigate' }

  it('serves the site and sends the maintenance route home', async () => {
    expect((await fetch('/', { redirect: 'manual', headers: navigation })).status).toBe(200)
    const maintenance = await fetch('/maintenance', { redirect: 'manual', headers: navigation })
    expect(maintenance.status).toBe(302)
    expect(maintenance.headers.get('location')).toBe('/')
  })

  it('mounts its own attempts storage when the app mounts none', async () => {
    expect(await (await fetch('/api/storage-driver')).text()).toBe('maintenance-mode-attempts')
  })
})
