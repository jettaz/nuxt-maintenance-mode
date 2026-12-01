import { createHash, createHmac } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { setup, fetch } from '@nuxt/test-utils/e2e'

describe('maintenance mode', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('../playground', import.meta.url)),
  })

  function getSetCookieValues(response: Response): string[] {
    const headersWithGetSetCookie = response.headers as Headers & { getSetCookie?: () => string[] }
    if (typeof headersWithGetSetCookie.getSetCookie === 'function') {
      return headersWithGetSetCookie.getSetCookie()
    }

    const combined = response.headers.get('set-cookie')
    return combined ? combined.split(/,(?=\s*[^;]+=[^;]+)/g).map(v => v.trim()) : []
  }

  function toCookieHeader(setCookies: string[]): string {
    return setCookies
      .map((cookie) => cookie.split(';')[0])
      .filter(Boolean)
      .join('; ')
  }

  async function verifyByPin(): Promise<string[]> {
    const response = await fetch('/api/_maintenance/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ pin: '1234' }),
      redirect: 'manual',
    })
    expect(response.status).toBe(200)
    return getSetCookieValues(response)
  }

  function navigationHeaders(cookie?: string): HeadersInit {
    const headers: HeadersInit = {
      accept: 'text/html',
      'sec-fetch-mode': 'navigate',
    }
    if (cookie) {
      headers.cookie = cookie
    }
    return headers
  }

  it('redirects navigation requests to maintenance route without bypass', async () => {
    const response = await fetch('/', {
      redirect: 'manual',
      headers: navigationHeaders(),
    })
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toContain('/maintenance')
  })

  it('allows navigation to home with valid bypass cookie', async () => {
    const setCookies = await verifyByPin()
    const cookieHeader = toCookieHeader(setCookies)
    const response = await fetch('/', {
      redirect: 'manual',
      headers: navigationHeaders(cookieHeader),
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })

  it('sends a visitor with a bypass from the maintenance page to the homepage', async () => {
    const response = await fetch('/maintenance', {
      redirect: 'manual',
      headers: navigationHeaders(toCookieHeader(await verifyByPin())),
    })
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('/')
  })

  it('sets only a Secure, HttpOnly, SameSite=Lax bypass cookie after a correct PIN', async () => {
    const setCookies = await verifyByPin()
    const bypassCookie = setCookies.find(v => v.startsWith('maintenance_bypass='))

    expect(bypassCookie).toContain('HttpOnly')
    expect(bypassCookie).toContain('Secure')
    expect(bypassCookie).toContain('SameSite=Lax')
    expect(setCookies.some(v => v.startsWith('maintenance_bypass_hint='))).toBe(false)
  })

  it('returns 503 (not 302) for non-navigation JSON requests without bypass', async () => {
    const response = await fetch('/api/example', {
      redirect: 'manual',
      headers: { accept: 'application/json' },
    })

    expect(response.status).toBe(503)
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('retry-after')).toBe('60')
    expect(response.headers.get('content-type')).toContain('application/json')
  })

  it('does not serve server-component islands without bypass', async () => {
    const response = await fetch('/__nuxt_island/Anything.json', { headers: { accept: 'application/json' } })
    expect(response.status).toBe(503)
  })

  it('does not redirect /_i18n requests without bypass', async () => {
    const response = await fetch('/_i18n/x/nl/messages.json', {
      redirect: 'manual',
      headers: { accept: 'application/json' },
    })

    expect(response.status).not.toBe(302)
    expect(response.headers.get('location')).toBeNull()
  })

  it('keeps /maintenance reachable with a self-set hint cookie', async () => {
    const response = await fetch('/maintenance', {
      redirect: 'manual',
      headers: navigationHeaders('maintenance_bypass_hint=1'),
    })
    expect(response.status).toBe(200)
  })

  it('does not let a self-set hint cookie through', async () => {
    const response = await fetch('/', {
      redirect: 'manual',
      headers: navigationHeaders('maintenance_bypass_hint=1'),
    })
    expect(response.status).toBe(302)
  })

  it('status endpoint only reports bypassed for the signed cookie, never cached', async () => {
    const status = async (cookie?: string) => {
      const response = await fetch('/api/_maintenance/status', { headers: cookie ? { cookie } : {} })
      expect(response.headers.get('cache-control')).toContain('no-store')
      const body = await response.json()
      expect(body.enabled).toBe(true)
      return body.bypassed
    }
    expect(await status()).toBe(false)
    expect(await status('maintenance_bypass_hint=1')).toBe(false)
    expect(await status('maintenance_bypass=forged')).toBe(false)
    expect(await status(toCookieHeader(await verifyByPin()))).toBe(true)
  })

  it('rejects the cookie that the old PIN-derived default secret produced', async () => {
    // Before 1.4 the default secret was sha256('maintenance:' + pin), so anyone knowing (or guessing) the PIN could mint it.
    // Signed in today's format, so only the key decides: if the default secret were PIN-derived again, this would pass.
    const oldSecret = createHash('sha256').update('maintenance:1234').digest('hex')
    const expiresAt = Math.floor(Date.now() / 1000) + 3600
    const forged = `${expiresAt}.${createHmac('sha256', oldSecret).update(`maintenance_bypass:${expiresAt}:1234`).digest('hex')}`
    const response = await fetch('/', {
      redirect: 'manual',
      headers: navigationHeaders(`maintenance_bypass=${forged}`),
    })
    expect(response.status).toBe(302)
  })

  it('ignores a client-sent x-nitro-prerender header', async () => {
    const page = await fetch('/', {
      redirect: 'manual',
      headers: { ...navigationHeaders(), 'x-nitro-prerender': '1' },
    })
    expect(page.status).toBe(302)

    const api = await fetch('/api/example', { headers: { accept: 'application/json', 'x-nitro-prerender': '1' } })
    expect(api.status).toBe(503)
  })

  it('does not limit the PIN field to short or numeric PINs', async () => {
    const html = await (await fetch('/maintenance', { headers: navigationHeaders() })).text()
    expect(html).not.toContain('maxlength')
    expect(html).not.toContain('inputmode="numeric"')
  })

  it('does not send allowedIPs to the browser', async () => {
    const html = await (await fetch('/maintenance', { headers: navigationHeaders() })).text()
    expect(html).not.toContain('203.0.113.42')
  })

  it('ignores a spoofed X-Forwarded-For for allowedIPs without trustProxy', async () => {
    const response = await fetch('/', {
      redirect: 'manual',
      headers: { ...navigationHeaders(), 'x-forwarded-for': '203.0.113.42' },
    })
    expect(response.status).toBe(302)
  })

  // Keep last: locks this client out of the verify route for a minute.
  it('rate limits wrong PINs even with a different X-Forwarded-For per attempt', async () => {
    const attempt = (i: number) => fetch('/api/_maintenance/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `198.51.100.${i}` },
      body: JSON.stringify({ pin: '0000' }),
    })
    for (let i = 0; i < 5; i++) {
      expect((await attempt(i)).status).toBe(422)
    }
    expect((await attempt(99)).status).toBe(429)
  })
})
