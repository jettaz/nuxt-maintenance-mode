import { defineEventHandler, setResponseHeader } from 'h3'
import { hasValidBypass } from '../../utils/bypass'

// Lets the client check the httpOnly bypass cookie when the HTML (prerendered or cached) carries no per-visitor state.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { bypassed: hasValidBypass(event) }
})
