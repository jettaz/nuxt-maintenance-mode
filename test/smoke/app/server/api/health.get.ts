// Echoes the client-IP headers, so check.mjs can show which one a host sets.
const IP_HEADERS = ['x-real-ip', 'x-nf-client-connection-ip', 'cf-connecting-ip', 'x-forwarded-for']

export default defineEventHandler(event => ({
  ok: true,
  headers: Object.fromEntries(IP_HEADERS.map(name => [name, getRequestHeader(event, name) ?? null])),
}))
