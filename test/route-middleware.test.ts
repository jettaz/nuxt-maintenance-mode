import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = { value: false }
vi.mock('#imports', () => ({
  defineNuxtRouteMiddleware: (fn: unknown) => fn,
  useRuntimeConfig: () => ({ public: { maintenanceMode: { enabled: true, route: '/maintenance', excludeRoutes: [] } } }),
  useState: () => state,
  // A visitor can set any readable cookie; the middleware must not look at it.
  useCookie: () => ({ value: '1' }),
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
    state.value = false
    $fetch.mockReset()
  })

  it('redirects when the server says the visitor has no bypass, whatever cookies the client has', async () => {
    $fetch.mockResolvedValue({ bypassed: false })
    expect(await run('/')).toEqual({ redirectedTo: '/maintenance' })
    expect($fetch).toHaveBeenCalledWith('/api/_maintenance/status')
  })

  it('lets the visitor through when the server confirms the signed cookie', async () => {
    $fetch.mockResolvedValue({ bypassed: true })
    expect(await run('/')).toBeUndefined()
    expect(state.value).toBe(true)
  })

  it('treats a failed status check as no bypass', async () => {
    $fetch.mockRejectedValue(new Error('offline'))
    expect(await run('/')).toEqual({ redirectedTo: '/maintenance' })
  })
})
