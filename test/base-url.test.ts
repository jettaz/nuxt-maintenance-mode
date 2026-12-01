import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { setup, fetch } from '@nuxt/test-utils/e2e'

describe('app served under app.baseURL', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/base-url', import.meta.url)),
  })

  const navigation = { accept: 'text/html', 'sec-fetch-mode': 'navigate' }

  it('redirects inside the base, shows the page and accepts the PIN', async () => {
    const home = await fetch('/app/', { redirect: 'manual', headers: navigation })
    expect(home.status).toBe(302)
    expect(home.headers.get('location')).toBe('/app/maintenance')

    expect((await fetch('/app/maintenance', { redirect: 'manual', headers: navigation })).status).toBe(200)

    const verify = await fetch('/app/api/_maintenance/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '123456' }),
    })
    expect(verify.status).toBe(200)

    const cookie = verify.headers.get('set-cookie')!.split(';')[0]!
    expect((await fetch('/app/', { redirect: 'manual', headers: { ...navigation, cookie } })).status).toBe(200)
  })
})
