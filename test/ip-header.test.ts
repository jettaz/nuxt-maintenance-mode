import { describe, it, expect } from 'vitest'
import { defaultIpHeader } from '../src/ip-header'

describe('defaultIpHeader', () => {
  it('picks the header each host sets itself', () => {
    expect(defaultIpHeader('netlify')).toBe('x-nf-client-connection-ip')
    expect(defaultIpHeader('netlify-edge')).toBe('x-nf-client-connection-ip')
    expect(defaultIpHeader('vercel')).toBe('x-real-ip')
    expect(defaultIpHeader('cloudflare-module')).toBe('cf-connecting-ip')
  })

  it('trusts no header on a plain Node server', () => {
    expect(defaultIpHeader('node-server')).toBe('')
    expect(defaultIpHeader(undefined)).toBe('')
  })
})
