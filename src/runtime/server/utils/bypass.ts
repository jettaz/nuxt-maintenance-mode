import { createHmac, timingSafeEqual } from 'node:crypto'
import { getCookie, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'
import { isAllowedIP } from './client-ip'

export function bypassToken(secret: string): string {
  return createHmac('sha256', secret).update('maintenance_bypass').digest('hex')
}

/** A valid signed `maintenance_bypass` cookie, or an allowed IP. */
export function hasValidBypass(event: H3Event): boolean {
  if (isAllowedIP(event)) return true
  const { secret } = useRuntimeConfig().maintenanceMode as { secret?: string }
  const token = getCookie(event, 'maintenance_bypass')
  if (!token || !secret) return false
  const encoder = new TextEncoder()
  const tokenBytes = encoder.encode(token)
  const expectedBytes = encoder.encode(bypassToken(secret))
  return tokenBytes.length === expectedBytes.length && timingSafeEqual(tokenBytes, expectedBytes)
}
