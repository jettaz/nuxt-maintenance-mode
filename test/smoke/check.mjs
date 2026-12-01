#!/usr/bin/env node
// Checks a deployed site from the outside, the way visitors and admins reach it.
// Usage: node test/smoke/check.mjs <url> <pin>
// The site must run test/smoke/app (allowedIPs 203.0.113.42, excludeRoutes /api/health).

const [base, pin] = process.argv.slice(2)
if (!base || !pin) {
  console.error('Usage: node test/smoke/check.mjs <url> <pin>')
  process.exit(2)
}

const FORGED_IP = '203.0.113.42'
const navigation = { accept: 'text/html', 'sec-fetch-mode': 'navigate' }
let failed = 0

function check(ok, label, detail = '') {
  console.log(`${ok ? '✓' : '✗'} ${label}${ok || !detail ? '' : `\n    ${detail}`}`)
  if (!ok) failed++
}

const get = (path, headers = {}) => fetch(new URL(path, base), { redirect: 'manual', headers })
const verify = body => fetch(new URL('/api/_maintenance/verify', base), {
  method: 'POST',
  headers: { 'content-type': 'application/json', accept: 'application/json' },
  body: JSON.stringify(body),
})
const describe = res => `got ${res.status}, location ${res.headers.get('location')}, cache-control ${res.headers.get('cache-control')}`

const statusRes = await get('/api/_maintenance/status')
if (statusRes.status === 401 || statusRes.status === 403) {
  console.log(`✗ got ${statusRes.status}: the host's deployment protection is on. Use the public production URL (on Vercel the short *.vercel.app alias).`)
  process.exit(1)
}
const status = await statusRes.json().catch(() => null)
check(statusRes.status === 200 && status !== null, 'status route answers JSON', `got ${statusRes.status}`)
if (!status) process.exit(1)
check(statusRes.headers.get('cache-control')?.includes('no-store'), 'status route is not cached', describe(statusRes))

if (!status.enabled) {
  console.log('\nMaintenance is off (NUXT_PUBLIC_MAINTENANCE_MODE_ENABLED). Checking that the site is open:')
  const home = await get('/', navigation)
  check(home.status === 200, 'homepage is open', describe(home))
  const page = await get('/maintenance', navigation)
  check(page.status === 302, 'maintenance page sends visitors home', describe(page))
  process.exit(failed ? 1 : 0)
}

if (status.bypassed) {
  console.log('\nThis machine gets in without a cookie: its IP is in allowedIPs, so the host\'s client-IP header is read correctly.')
  console.log('Remove NUXT_MAINTENANCE_MODE_ALLOWED_I_PS (and redeploy where needed) to run the other checks.')
  process.exit(0)
}

const home = await get('/', navigation)
const route = home.headers.get('location') ? new URL(home.headers.get('location'), base).pathname : ''
check(home.status === 302 && !!route, 'homepage redirects to the maintenance page', describe(home))

const page = await get(route || '/maintenance', navigation)
check(page.status === 200 && (page.headers.get('content-type') ?? '').includes('text/html'), 'maintenance page is served', describe(page))

const data = await get('/api/data', { accept: 'application/json' })
check(data.status === 503 && data.headers.get('retry-after') === '60', 'API answers 503 with Retry-After', describe(data))

const health = await get('/api/health', { accept: 'application/json' })
check(health.status === 200, 'excluded route /api/health stays open', describe(health))
// Which client-IP headers this host sets: compare with your own address when round B (allowedIPs) fails.
if (health.status === 200) console.log(`    headers the host sent: ${JSON.stringify((await health.json()).headers)}`)

// Every header a visitor could send to pose as an allowed IP. The host must overwrite or ignore all of them.
const forged = await get('/', {
  ...navigation,
  'x-forwarded-for': FORGED_IP,
  'x-real-ip': FORGED_IP,
  'cf-connecting-ip': FORGED_IP,
  'x-nf-client-connection-ip': FORGED_IP,
  'true-client-ip': FORGED_IP,
  'x-client-ip': FORGED_IP,
})
check(forged.status === 302, 'forged client-IP headers do not match allowedIPs', describe(forged))

const wrong = await verify({ pin: `wrong-${Date.now()}` })
if (wrong.status === 429) {
  console.log('✗ PIN form is locked for this IP, usually by a previous run. Wait a minute and run again.')
  process.exit(1)
}
check(wrong.status === 422, 'wrong PIN is refused (422)',
  wrong.status === 500 ? 'got 500: on Cloudflare this usually means nodejs_compat is missing' : `got ${wrong.status}`)

const right = await verify({ pin })
const cookie = right.headers.getSetCookie().find(c => c.startsWith('maintenance_bypass='))
check(right.status === 200 && !!cookie, 'correct PIN sets the bypass cookie',
  right.status === 422 ? 'got 422: the PIN on the host differs, or NUXT_MAINTENANCE_MODE_PIN is not read at runtime' : `got ${right.status}`)
check(!!cookie && /;\s*secure/i.test(cookie) && /;\s*httponly/i.test(cookie), 'cookie is Secure and HttpOnly', cookie)

if (cookie) {
  const header = { cookie: cookie.split(';')[0] }
  const admin = await get('/', { ...navigation, ...header })
  check(admin.status === 200 && admin.headers.get('cache-control') === 'private, no-store', 'with the cookie the site opens, marked private', describe(admin))

  // Right after the admin's request: a CDN that cached it would now serve the real page to the public.
  const after = await get('/', navigation)
  check(after.status === 302, 'without the cookie the homepage still redirects (no CDN leak)', describe(after))

  const bypassed = await (await get('/api/_maintenance/status', header)).json()
  check(bypassed.bypassed === true, 'status route confirms the bypass')
}

// Last: locks this machine out of the PIN form for a minute.
const codes = []
for (let i = 0; i < 6; i++) codes.push((await verify({ pin: `wrong-${i}-${Date.now()}` })).status)
check(codes.at(-1) === 429, 'sixth wrong PIN in a minute is rate limited (429)',
  `got ${codes.join(', ')}. On *.workers.dev and without a platform cache each instance counts separately; try again on a custom domain.`)

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.')
process.exit(failed ? 1 : 0)
