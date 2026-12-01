import { createHmac, timingSafeEqual } from 'node:crypto'
import { getCookie, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'
import { isAllowedIP } from './client-ip'

export const BYPASS_MAX_AGE = 60 * 60 * 24 * 7

// The PIN is signed in, so changing it revokes every cookie; the expiry is signed in, so a copied cookie stops working.
function sign(secret: string, pin: string, expiresAt: string): string {
  return createHmac('sha256', secret).update(`maintenance_bypass:${expiresAt}:${pin}`).digest('hex')
}

export function bypassToken(secret: string, pin: string, now = Date.now()): string {
  const expiresAt = String(Math.floor(now / 1000) + BYPASS_MAX_AGE)
  return `${expiresAt}.${sign(secret, pin, expiresAt)}`
}

/** A valid, unexpired signed `maintenance_bypass` cookie, or an allowed IP. */
export function hasValidBypass(event: H3Event): boolean {
  if (isAllowedIP(event)) return true
  const { secret, pin: rawPin } = useRuntimeConfig(event).maintenanceMode as { secret?: string, pin?: string | number }
  // Nuxt reads PIN=0 from env as the number 0: stringify before checking for an empty PIN.
  const pin = String(rawPin ?? '')
  const [expiresAt = '', mac = ''] = getCookie(event, 'maintenance_bypass')?.split('.') ?? []
  if (!secret || !pin || !(Number(expiresAt) > Date.now() / 1000)) return false
  const encoder = new TextEncoder()
  const macBytes = encoder.encode(mac)
  const expectedBytes = encoder.encode(sign(secret, pin, expiresAt))
  return macBytes.length === expectedBytes.length && timingSafeEqual(macBytes, expectedBytes)
}
