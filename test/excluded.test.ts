import { describe, it, expect } from 'vitest'
import { isExcluded } from '../src/runtime/excluded'

describe('isExcluded', () => {
  it('matches a route and the paths below it', () => {
    expect(isExcluded('/api/health', ['/api/health'])).toBe(true)
    expect(isExcluded('/api/health/db', ['/api/health'])).toBe(true)
    expect(isExcluded('/_i18n/x/nl/messages.json')).toBe(true)
  })

  it('does not match a longer name that only starts the same', () => {
    expect(isExcluded('/api/healthz-admin', ['/api/health'])).toBe(false)
    expect(isExcluded('/__nuxt_island/Comp.json', ['/__nuxt_error'])).toBe(false)
  })

  it("treats '/' as the homepage only", () => {
    expect(isExcluded('/', ['/'])).toBe(true)
    expect(isExcluded('/admin', ['/'])).toBe(false)
  })

  it('ignores routes without a leading slash, such as an empty env value', () => {
    expect(isExcluded('/admin', [''])).toBe(false)
    expect(isExcluded('/', [''])).toBe(false)
  })
})
