import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { H3Event } from 'h3'
import { getClientIP, isAllowedIP, rateLimitSubject } from '../src/runtime/server/utils/client-ip'

const config = { maintenanceMode: {} as Record<string, unknown>, public: { maintenanceMode: {} as Record<string, unknown> } }
vi.mock('#imports', () => ({ useRuntimeConfig: () => config }))

function event(remoteAddress: string, headers: Record<string, string> = {}, context: Record<string, unknown> = {}): H3Event {
  return { context, node: { req: { headers, socket: { remoteAddress } } } } as unknown as H3Event
}

describe('getClientIP', () => {
  beforeEach(() => {
    config.maintenanceMode = {}
    config.public.maintenanceMode = {}
  })

  it('matches allowedIPs for an IPv4 visitor on a dual-stack socket', () => {
    config.public.maintenanceMode = { allowedIPs: ['203.0.113.42'] }
    expect(getClientIP(event('::ffff:203.0.113.42'))).toBe('203.0.113.42')
    expect(isAllowedIP(event('::ffff:203.0.113.42'))).toBe(true)
  })

  it('reads cf-connecting-ip on Cloudflare Workers without ipHeader, so visitors do not share one counter', () => {
    expect(getClientIP(event('', { 'cf-connecting-ip': '198.51.100.7' }, { cloudflare: {} }))).toBe('198.51.100.7')
    expect(getClientIP(event('', { 'cf-connecting-ip': '198.51.100.7' }))).toBe('unknown')
  })

  it('with trustProxy takes the address the proxy appended, not the one the visitor sent', () => {
    config.maintenanceMode = { trustProxy: true }
    expect(getClientIP(event('10.0.0.1', { 'x-forwarded-for': '203.0.113.42, 198.51.100.1' }))).toBe('198.51.100.1')
  })
})

describe('rateLimitSubject', () => {
  it('counts IPv6 per /64 and IPv4 per address', () => {
    expect(rateLimitSubject('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64')
    expect(rateLimitSubject('2001:db8:1:2:bbbb:cccc:dddd:eeee')).toBe('2001:db8:1:2::/64')
    expect(rateLimitSubject('2001:db8::1')).toBe('2001:db8:0:0::/64')
    expect(rateLimitSubject('::1')).toBe('0:0:0:0::/64')
    expect(rateLimitSubject('203.0.113.42')).toBe('203.0.113.42')
  })
})
