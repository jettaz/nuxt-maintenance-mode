import { describe, it, expect, vi, beforeEach } from 'vitest'

const config: { enabled: unknown, excludeRoutes?: unknown } = { enabled: true }
const payload: { prerenderedAt?: number } = {}
const states = new Map<string, { value: unknown }>()
vi.mock('#imports', () => ({
  defineNuxtRouteMiddleware: (fn: unknown) => fn,
  useRuntimeConfig: () => ({ public: { maintenanceMode: { route: '/maintenance', excludeRoutes: [], ...config } } }),
  useNuxtApp: () => ({ payload }),
  useState: (key: string, init: () => unknown) => {
    if (!states.has(key)) states.set(key, { value: init() })
    return states.get(key)
  },
  abortNavigation: () => false,
  navigateTo: (path: string) => ({ redirectedTo: path }),
}))

const $fetch = vi.fn()
vi.stubGlobal('$fetch', $fetch)

async function run(path: string) {
  vi.resetModules()
  const { default: middleware } = await import('../src/runtime/middleware/maintenance')
  return (middleware as (to: unknown, from: unknown) => Promise<unknown>)({ path }, { path: '/' })
}

describe('maintenance route middleware on the client', () => {
  beforeEach(() => {
    config.enabled = true
    delete config.excludeRoutes
    delete payload.prerenderedAt
    states.clear()
    $fetch.mockReset()
  })

  it('redirects when the server says the visitor has no bypass', async () => {
    $fetch.mockResolvedValue({ enabled: true, bypassed: false })
    expect(await run('/')).toEqual({ redirectedTo: '/maintenance' })
    expect($fetch).toHaveBeenCalledWith('/api/_maintenance/status')
  })

  it('lets the visitor through when the server confirms the signed cookie', async () => {
    $fetch.mockResolvedValue({ enabled: true, bypassed: true })
    expect(await run('/')).toBeUndefined()
    expect(states.get('maintenance-bypassed')?.value).toBe(true)
  })

  it('treats a failed status check as no bypass', async () => {
    $fetch.mockRejectedValue(new Error('offline'))
    expect(await run('/')).toEqual({ redirectedTo: '/maintenance' })
  })

  it('on a prerendered page follows the live enabled flag, not the one from the build', async () => {
    payload.prerenderedAt = Date.now()
    config.enabled = false
    $fetch.mockResolvedValue({ enabled: true, bypassed: false })
    expect(await run('/')).toEqual({ redirectedTo: '/maintenance' })

    config.enabled = true
    states.clear()
    $fetch.mockResolvedValue({ enabled: false, bypassed: false })
    expect(await run('/')).toBeUndefined()
  })

  it('on a server-rendered page with maintenance off asks nothing', async () => {
    config.enabled = false
    expect(await run('/')).toBeUndefined()
    expect($fetch).not.toHaveBeenCalled()
  })

  it('still redirects the homepage when excludeRoutes arrives from env as text', async () => {
    config.excludeRoutes = '/api/health'
    $fetch.mockResolvedValue({ enabled: true, bypassed: false })
    expect(await run('/')).toEqual({ redirectedTo: '/maintenance' })
  })

  it('treats ENABLED=1 from env (the number 1) as on, like the server does', async () => {
    config.enabled = 1
    $fetch.mockResolvedValue({ enabled: true, bypassed: false })
    expect(await run('/')).toEqual({ redirectedTo: '/maintenance' })
  })
})
