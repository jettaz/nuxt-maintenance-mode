# @jettaz/nuxt-maintenance-mode

[![npm version](https://img.shields.io/npm/v/@jettaz/nuxt-maintenance-mode)](https://www.npmjs.com/package/@jettaz/nuxt-maintenance-mode)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Nuxt module that puts your site in maintenance mode. Visitors see a maintenance page; authorized users bypass it with a PIN code.

## Features

- Redirects all visitors to a maintenance page when enabled
- PIN-based bypass — correct PIN sets a signed cookie, no login needed on next visit
- HMAC-SHA256 signed `httpOnly` bypass cookie (`secure`, `sameSite=lax`)
- Rate limiting: max 5 PIN attempts per minute per IP, stored in Nitro storage (Cloudflare KV, Redis, …)
- IP allowlist — let specific IPs through without a PIN (proxy headers only when you opt in)
- Exclude routes from maintenance mode (e.g. health checks, webhooks)
- Non-page requests (JSON/fetch/assets) get a `503` JSON response instead of an HTML redirect
- Built-in public route exclusions for i18n/image/sitemap/manifest/favicon endpoints
- Works independently of project auth middlewares — no redirect loops after PIN entry
- `useMaintenanceMode()` composable with `verifyPin()` and `unlock()` for your own page
- Typed module options and runtime config
- Customizable text (title, message, button, placeholder, error)
- Auto-detects Tailwind CSS and uses utility classes when available
- All options overridable via environment variables

## Installation

```bash
npm install @jettaz/nuxt-maintenance-mode
```

The module signs cookies with `node:crypto`. On Cloudflare Workers or Pages, enable `compatibility_flags = ["nodejs_compat"]`; without it every PIN check fails with a 500. Edge runtimes without Node APIs (such as `vercel-edge`) are not supported.

Then run the setup wizard. It adds the module to `nuxt.config.ts`, writes a PIN and HMAC secret to `.env` and copies a customizable `app/pages/maintenance.vue`:

```bash
npx maintenance-setup
```

## Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | `boolean` | `true` | Enable maintenance mode |
| `pin` | `string` | `''` | PIN code required to bypass |
| `secret` | `string` | random per build | HMAC secret for cookie signing — set this in your env to keep cookies valid across deploys |
| `route` | `string` | `'/maintenance'` | Path of the maintenance page |
| `title` | `string` | `'Under Maintenance'` | Page heading |
| `message` | `string` | `'Enter the PIN code to gain access.'` | Subheading text |
| `buttonText` | `string` | `'Access'` | Submit button label |
| `errorMessage` | `string` | `'Incorrect PIN code.'` | Error shown on wrong PIN |
| `tooManyAttemptsMessage` | `string` | `'Too many attempts. Try again in a minute.'` | Error shown when rate limited (429) |
| `placeholder` | `string` | `'PIN code'` | Input placeholder |
| `allowedIPs` | `string[]` | `[]` | IPs that always bypass maintenance mode (server-only, never sent to the browser) |
| `excludeRoutes` | `string[]` | `[]` | Routes that are never redirected, including the paths below them (`'/api/health'` also covers `/api/health/db`, not `/api/healthz`; `'/'` is only the homepage) |
| `trustProxy` | `boolean` | `false` | Read the client IP from the rightmost `X-Forwarded-For` entry |
| `ipHeader` | `string` | `''` | Read the client IP from this header, e.g. `'cf-connecting-ip'` (Cloudflare) or `'x-nf-client-connection-ip'` (Netlify) |

### Client IP behind a proxy

The client IP is used for `allowedIPs` and for the PIN rate limit. By default the module only uses the socket address, because any visitor can send an `X-Forwarded-For` header.

Behind a proxy or CDN the socket address is the proxy's, so:

- `allowedIPs` will not match anyone, and
- the rate limit counts all visitors together, so one person sending wrong PINs locks everyone out.

On Cloudflare Workers the module reads `cf-connecting-ip` automatically. Elsewhere, set `ipHeader` to the header your host sets and visitors cannot forge, or `trustProxy: true` when exactly one proxy (nginx, a load balancer) appends the visitor's address to `X-Forwarded-For`; the module then takes the rightmost entry. With more proxies in a chain, use `ipHeader`. Don't enable either without a proxy in front of the app.

### Rate limit

Max 5 wrong PINs per minute per IP. Use a PIN of at least 6 characters; the setup wizard enforces this.

The counters live in the Nitro storage mount `maintenance-mode`. Without a mount that is memory per server instance, so on serverless hosts (Cloudflare Workers, Netlify Functions, Vercel, Lambda) every instance or isolate counts separately and the limit stops little. Mount shared storage with a TTL:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  nitro: {
    storage: {
      // Cloudflare Workers: bind a KV namespace as MAINTENANCE_KV in wrangler.toml
      'maintenance-mode': { driver: 'cloudflare-kv-binding', binding: 'MAINTENANCE_KV' },
      // or Redis: { driver: 'redis', url: process.env.REDIS_URL }
    },
  },
})
```

IPv6 visitors are counted per /64, because one connection gets a whole /64 to rotate through. The limit is best effort with every driver: reading and then writing the counter is not atomic, so parallel requests can slip past it, and Cloudflare KV is also eventually consistent. A long PIN and a rate limiting rule at your proxy are the real brake, e.g. a Cloudflare WAF rule on `POST /api/_maintenance/verify` (works with or without KV).

### Bypass cookie

After a correct PIN, the module sets `maintenance_bypass`: a signed access cookie (`httpOnly`, `secure`, `sameSite=lax`, 7 days). The expiry and the PIN are signed into it, so the server also rejects it after 7 days, and changing the PIN revokes every existing cookie. Only `nuxi dev` sets it without `secure`, so a production build needs HTTPS (browsers also accept `secure` cookies on `http://localhost`).

Responses for a visitor with a bypass get `Cache-Control: private, no-store`, so a CDN does not hand an admin's page to the public. Routes with ISR or `swr` route rules on hosts that cache them at the edge regardless (Vercel, Netlify) can still serve stale public copies; turn those off during maintenance.

Pages and middleware only trust the `maintenance-bypassed` state, which the server sets after checking this cookie. Prerendered or cached HTML has no per-visitor state; the route middleware then asks `GET /api/_maintenance/status` once per page load. Before 1.3.1 the module also set a readable `maintenance_bypass_hint` cookie; it is now ignored and cleared. In your own page, use `useMaintenanceMode().bypassed`, not a cookie.

### What maintenance mode does not hide

The server middleware never sees files that are served as static assets: prerendered routes and everything in `public/`. Nitro serves them before any middleware, and hosts like Cloudflare, Netlify and Vercel serve them from the CDN without calling the server. During maintenance:

- prerendered pages stay readable with curl, crawlers and browsers without JavaScript; only the route middleware in the browser redirects after hydration;
- files in `public/` stay downloadable.

Don't rely on maintenance mode to hide prerendered content. `nuxi generate` (a fully static site) is not supported: there is no server to check the PIN.

### Built-in public exclusions

These routes are always excluded from maintenance redirects before your custom `excludeRoutes`:

- `/_i18n`
- `/_ipx`
- `/__sitemap__`
- `/robots.txt`
- `/manifest.json`
- `/favicon.ico`

## Environment variables

Recommended for production — keeps sensitive values out of your config file:

```bash
NUXT_PUBLIC_MAINTENANCE_MODE_ENABLED=true
NUXT_MAINTENANCE_MODE_PIN=your-pin
NUXT_MAINTENANCE_MODE_SECRET=your-hmac-secret
```

Set a persistent `NUXT_MAINTENANCE_MODE_SECRET` so bypass cookies remain valid after a new build. If you omit it, every build gets a new random secret and existing cookies are invalidated.

## Custom maintenance page

Create `app/pages/maintenance.vue` (or the file matching your `route`) and it replaces the built-in page. Use `verifyPin()` and `unlock()` so you don't need to know the API route:

```vue
<script setup lang="ts">
definePageMeta({ layout: false })

const { verifyPin, unlock } = useMaintenanceMode()
const { title, errorMessage, tooManyAttemptsMessage } = useRuntimeConfig().public.maintenanceMode
const pin = ref('')
const error = ref('')

async function submit() {
  error.value = ''
  try {
    if (await verifyPin(pin.value)) return unlock()
    error.value = errorMessage
  } catch (e) {
    error.value = (e as { statusCode?: number }).statusCode === 429 ? tooManyAttemptsMessage : errorMessage
  }
}
</script>

<template>
  <form @submit.prevent="submit">
    <h1>{{ title }}</h1>
    <input v-model="pin" type="password" autocomplete="off">
    <p v-if="error">{{ error }}</p>
    <button>Access</button>
  </form>
</template>
```

`unlock()` forces a full reload instead of client-side navigation, so translations, payloads, auth/session fetches and other startup requests are retried with the new bypass cookie.

## Examples

**Allow office IP, exclude health check:**

```ts
maintenanceMode: {
  enabled: true,
  pin: '9999',
  allowedIPs: ['203.0.113.42'],
  excludeRoutes: ['/api/health'],
},
```

**Custom text:**

```ts
maintenanceMode: {
  enabled: true,
  pin: '0000',
  title: 'We\'ll be right back',
  message: 'Scheduled maintenance in progress.',
  buttonText: 'Staff access',
  placeholder: 'Enter PIN',
  errorMessage: 'That PIN is incorrect.',
},
```

## Tailwind CSS

The module auto-detects Tailwind CSS. No configuration needed.

- **Tailwind v4** (`@tailwindcss/nuxt`): detected automatically, classes are scanned by Tailwind's file scanner
- **Tailwind v3** (`@nuxtjs/tailwindcss`): detected automatically, the maintenance page is added to Tailwind's content paths

When Tailwind is present the maintenance page uses utility classes (stone palette). When it's not, a self-contained scoped CSS version is used — no external dependencies either way.

## `useMaintenanceMode()`

Auto-imported composable for use in your own middlewares or components:

```ts
const { enabled, bypassed, verifyPin, unlock } = useMaintenanceMode()
```

| Property | Type | Description |
|----------|------|-------------|
| `enabled` | `boolean` | Whether maintenance mode is active |
| `bypassed` | `Ref<boolean>` | Whether the current user has bypassed maintenance (valid cookie or allowed IP) |
| `verifyPin` | `(pin: string) => Promise<boolean>` | `true` for a correct PIN, `false` for a wrong one; throws on `429` and other errors |
| `unlock` | `() => void` | Marks the session as bypassed and reloads to `/` |

Example — skip your auth middleware for bypassed users:

```ts
export default defineNuxtRouteMiddleware(() => {
  const { bypassed } = useMaintenanceMode()
  if (bypassed.value) return
  // ... rest of auth logic
})
```

## How it works

```
Visitor → Server middleware → valid bypass cookie?
                                      │
                   ┌──────────────────┴──────────────────┐
                   │ yes                                  │ no
                   ▼                                      ▼
           Access to site                     Redirect → /maintenance
                                                         │
                                              User enters PIN
                                                         │
                                     POST /api/_maintenance/verify
                                                         │
                                    ┌────────────────────┴──────────────────┐
                                    │ correct                               │ wrong
                                    ▼                                       ▼
                        Set httpOnly cookie (7 days)              Show error (max 5 tries/min)
                        bypassed state hydrated via SSR
                        (prerendered/cached HTML: GET /api/_maintenance/status)
                        Route middleware blocks redirect loops
                        Access to site
```

## License

[MIT](LICENSE)
