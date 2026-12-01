import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { H3Event } from 'h3'
import { bypassToken, hasValidBypass, BYPASS_MAX_AGE } from '../src/runtime/server/utils/bypass'

const config = { maintenanceMode: { secret: 's3cret', pin: '123456' as string | number }, public: { maintenanceMode: {} } }
vi.mock('#imports', () => ({ useRuntimeConfig: () => config }))

const withCookie = (token: string) =>
  ({ context: {}, node: { req: { headers: { cookie: `maintenance_bypass=${token}` }, socket: {} } } }) as unknown as H3Event

describe('bypass cookie', () => {
  beforeEach(() => {
    config.maintenanceMode = { secret: 's3cret', pin: '123456' }
  })

  it('accepts a fresh token', () => {
    expect(hasValidBypass(withCookie(bypassToken('s3cret', '123456')))).toBe(true)
  })

  it('rejects tokens after the PIN changes', () => {
    const token = bypassToken('s3cret', '123456')
    config.maintenanceMode.pin = '654321'
    expect(hasValidBypass(withCookie(token))).toBe(false)
  })

  it('rejects an expired token, and one whose expiry was edited', () => {
    const expired = bypassToken('s3cret', '123456', Date.now() - (BYPASS_MAX_AGE + 1) * 1000)
    expect(hasValidBypass(withCookie(expired))).toBe(false)
    const [, mac] = expired.split('.')
    expect(hasValidBypass(withCookie(`${Math.floor(Date.now() / 1000) + 3600}.${mac}`))).toBe(false)
  })

  it('rejects garbage', () => {
    expect(hasValidBypass(withCookie('nonsense'))).toBe(false)
    expect(hasValidBypass(withCookie(''))).toBe(false)
  })

  it('accepts PIN 0, which Nuxt reads from env as the number 0', () => {
    config.maintenanceMode.pin = 0
    expect(hasValidBypass(withCookie(bypassToken('s3cret', '0')))).toBe(true)
  })
})
