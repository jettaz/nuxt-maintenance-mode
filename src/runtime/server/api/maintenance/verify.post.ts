import { createHmac, timingSafeEqual } from 'node:crypto'
import { defineEventHandler, readBody, createError, setCookie } from 'h3'
import { useStorage } from 'nitropack/runtime'
import { useRuntimeConfig } from '#imports'
import { getClientIP, rateLimitSubject } from '../../utils/client-ip'
import { BYPASS_MAX_AGE, bypassToken } from '../../utils/bypass'

const MAX_ATTEMPTS = 5
const WINDOW_MS = 60_000

type Attempts = { count: number, resetAt: number }

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  // The module mounts `attempts-storage` here unless the app mounts its own (KV, Redis).
  const storage = useStorage<Attempts>('maintenance-mode')
  const key = `attempts:${encodeURIComponent(rateLimitSubject(getClientIP(event)))}`
  const now = Date.now()

  const entry = await storage.getItem(key)
  const current = entry && now < entry.resetAt ? entry : { count: 0, resetAt: now + WINDOW_MS }
  if (current.count >= MAX_ATTEMPTS) {
    throw createError({ statusCode: 429, message: 'Too many attempts. Try again later.' })
  }
  try {
    // 60 s is also the minimum TTL Cloudflare KV accepts.
    await storage.setItem(key, { count: current.count + 1, resetAt: current.resetAt }, { ttl: 60 })
  } catch (error) {
    // Fail closed: KV rejects more than one write per key per second.
    console.error('[maintenance-mode] could not store PIN attempt', error)
    throw createError({ statusCode: 429, message: 'Too many attempts. Try again later.' })
  }

  const body = await readBody(event)
  const pin = body?.pin as string | undefined

  const mm = config.maintenanceMode as Record<string, unknown>
  const secret = mm.secret as string

  const submittedHash = createHmac('sha256', secret).update(String(pin ?? '')).digest()
  const expectedHash = createHmac('sha256', secret).update(String(mm.pin ?? '')).digest()
  const pinValid = !!pin && timingSafeEqual(submittedHash, expectedHash)

  if (!pinValid) {
    throw createError({ statusCode: 422, message: 'Invalid PIN' })
  }

  setCookie(event, 'maintenance_bypass', bypassToken(secret, String(mm.pin)), {
    httpOnly: true,
    // Plain HTTP only in `nuxi dev`, so local development keeps working.
    secure: !import.meta.dev,
    sameSite: 'lax',
    path: '/',
    maxAge: BYPASS_MAX_AGE,
  })

  // A failed reset only leaves the counter to expire; the PIN was correct.
  await storage.removeItem(key).catch(() => {})

  return { ok: true }
})
