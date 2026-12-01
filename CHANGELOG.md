# Changelog

## 1.4.0 - 2026-12-01

### Breaking

- Existing bypass cookies stop working (new format with signed expiry and PIN); admins enter the PIN once more.
- Without `secret`, cookies are signed with a random secret per build: set `NUXT_MAINTENANCE_MODE_SECRET` to keep them across deploys.
- The bypass cookie is `secure` outside `nuxt dev`, so production needs HTTPS.
- No `postinstall` wizard and no Tailwind variant of the built-in page (see Removed).
- `allowedIPs` moved from the public to the private runtime config, because the public config is sent to every visitor. The env variable is now `NUXT_MAINTENANCE_MODE_ALLOWED_I_PS` (a JSON array) instead of `NUXT_PUBLIC_MAINTENANCE_MODE_ALLOWED_I_PS`.

### Security

- Without `secret`, the cookie key was derived from the PIN in `nuxt.config` at build time. With the PIN only in env that was `''`, so the same bypass cookie worked on every such site. An unset `secret` is now random per build.
- Any visitor could skip maintenance mode by sending an `x-nitro-prerender` header. Only the real prerender build skips it now (`import.meta.prerender`).
- The client trusted the readable `maintenance_bypass_hint` cookie, which anyone can set. The route middleware and built-in pages no longer look at it; only the `maintenance-bypassed` state counts, set by the server after checking the signed cookie. For prerendered or cached HTML the middleware asks the new `GET /api/_maintenance/status` once per page load. The hint cookie is no longer set; leftover ones are ignored.
- `maintenance_bypass` is now `secure` (except in `nuxt dev`). A production build served over plain HTTP on a host other than localhost no longer keeps the bypass.
- PIN attempts were counted in a `Map` per server instance, so on serverless hosts every instance counted separately. Without any setup they are now counted in the platform's own cache: the Cache API on Cloudflare (per data center) and Netlify (per region), the Runtime Cache on Vercel (per region), memory with a TTL on Node. The counters live in the Nitro storage mount `maintenance-mode`; mount Redis or KV there for one global counter. A failing write to your own mount answers `429` (fail closed).

### Fixed

- The built-in maintenance page answered `500` (`useMaintenanceMode is not defined`) when the module was installed from npm: Nuxt does not auto-import inside `node_modules`. The page now imports everything explicitly.
- `allowedIPs` never matched IPv4 visitors on a plain Node server: the dual-stack socket reports them as `::ffff:1.2.3.4`.
- On Cloudflare, Netlify and Vercel without `ipHeader`, all visitors shared one PIN counter, so one person could lock out every admin. The module now picks the host's own client-IP header from the Nitro preset at build time (`cf-connecting-ip`, `x-nf-client-connection-ip`, `x-real-ip`), unless you set `ipHeader` or `trustProxy`.
- `trustProxy` took the leftmost `X-Forwarded-For` address, which the visitor chooses behind nginx or a load balancer that appends to the header. It now takes the rightmost.
- The PIN rate limit counted IPv6 per full address; one connection could rotate through its /64 (or a free /48) for unlimited attempts. It now counts per /48.
- The bypass cookie never expired on the server and survived a PIN change. It now carries a signed expiry (7 days) and is signed with the PIN, so changing the PIN revokes every cookie. Existing cookies are invalid after the upgrade; enter the PIN again.
- `excludeRoutes` matched any path starting with the same characters: `'/'` opened the whole site and `'/api/health'` also `/api/healthz-admin`. Routes now match whole path segments. The built-in `/__nuxt` exclusion is narrowed to `/__nuxt_error`, so `/__nuxt_island` (server components) is no longer open.
- Pages served to a visitor with a bypass had no `Cache-Control`, so a CDN could cache an admin's page and serve it to everyone. They now get `private, no-store`.
- Running `npx maintenance-setup` again ignored the answers but wrote a new PIN and secret, logging every admin out. It now stops when the module is already configured. It also runs with piped input; it only refuses in CI.
- The wizard broke `nuxt.config.ts` on a text ending in `\`, applied `$&` in a PIN as a replacement pattern, and left `.env` values unquoted (a `#` started a comment). Values are now written as JSON strings.
- The setup wizard no longer requires 6 characters: PIN length is your choice. It accepts letters, digits and `! @ # $ % ^ & * ( ) - _ = +`, refuses PINs Nuxt would read differently from `.env` (`1e5` becomes `100000`, `null` becomes empty), and escapes `$` so Nuxt does not expand it.
- The wizard always copied the page to `app/pages/maintenance.vue`. In a project without `app/` that made Nuxt use `app/` as source dir and ignore every root page; with another route the copy was never used. The wizard no longer writes a page: the built-in page is served at your route.
- The wizard stopped after the first question when answers were piped in (`printf ... | npx maintenance-setup`). It now reads piped answers.
- `route: '/'` left the homepage open to everyone. The module now stops the build with an error, and the wizard asks again.
- `excludeRoutes` or `allowedIPs` set via env as plain text instead of a JSON array opened the homepage (the text was split into characters, including `/`) or let addresses through that only contain an allowed IP. Such values are now ignored. An empty entry in `excludeRoutes` (`''`) no longer opens every page.
- Server code read the runtime config once at startup. On Cloudflare, env variables and secrets (PIN, `enabled`) are only available per request, so they could be missed. The config is now read per request.
- Prerendered pages used `enabled` from the build: switching maintenance on via env did not redirect them, switching it off kept redirecting. `GET /api/_maintenance/status` now also returns `enabled`, and prerendered pages follow it.
- With an `app.baseURL` other than `/`, the server middleware compared full paths: the PIN request got a `503` and redirects left the base. Paths are now relative to the base, redirects and `unlock()` stay inside it.
- A `route` without a leading slash (`'onderhoud'`, also from the wizard) was an invalid vue-router path and made every page a 500. The module and the wizard now always add the slash.
- `@nuxt/kit` was only a dev dependency although the module imports it; with Yarn PnP or pnpm without hoisting the module did not load. It is now a dependency.
- PIN `0` was accepted but its cookie always rejected: Nuxt reads it from env as the number `0`.
- `enabled` was read as `=== true` in some places and as truthy in others, so `NUXT_PUBLIC_MAINTENANCE_MODE_ENABLED=1` worked on server-rendered pages only. It is truthy everywhere now, and the built-in page and `useMaintenanceMode().enabled` use the live value on prerendered pages too.
- The wizard refused numeric PINs of 17 or more digits, although Nuxt keeps those as text.
- The built-in page cut the PIN off at 8 characters and showed a numeric keyboard on phones. Any length and characters work now.

### Docs

- README: which options env variables can change (not `route`) and the env name of `allowedIPs`; assets are not answered with `503`; examples use 6-digit PINs.
- Cloudflare needs the `nodejs_compat` flag; without it every PIN check fails with a 500.
- Routes with a `proxy` route rule are not covered by maintenance mode.

### Removed

- The Tailwind variant of the built-in page and its Tailwind detection. The scoped-CSS page works in every project; to style it yourself, put your own page for the route next to your other pages (see README).
- The `postinstall` script. npm 7+ runs it without a terminal, so the wizard never started; with `--foreground-scripts` it could rewrite `package.json` and run a nested `npm install`. Run `npx maintenance-setup` after installing. The wizard no longer installs the package itself.
- The inline redirect script in the HTML (`render:html` plugin). The route middleware redirects on prerendered pages after hydration. Prerendered pages and `public/` were never protected by the server; the README now says so, and that `nuxi generate` is not supported.

### Upgrading

- Custom maintenance pages that read `maintenance_bypass_hint` should use `useMaintenanceMode().bypassed` instead.

## 1.3.0 - 2026-10-21

### Breaking (only if you use `allowedIPs`)

- The client IP no longer comes from `X-Forwarded-For` / `X-Real-IP` by default; those headers can be sent by anyone. Behind a proxy, set `ipHeader` (e.g. `'cf-connecting-ip'`, `'x-nf-client-connection-ip'`) or `trustProxy: true`, otherwise `allowedIPs` will not match.

### Added

- `trustProxy` and `ipHeader` options; one shared IP helper for the middleware and the PIN rate limit.
- `useMaintenanceMode()` now returns `verifyPin(pin)` and `unlock()`. Both built-in pages use them.
- `tooManyAttemptsMessage` option; the built-in pages show it on `429` instead of `errorMessage`.
- Typed module options (`NuxtModule<ModuleOptions>`) and `RuntimeConfig` / `PublicRuntimeConfig` augmentation; `bypassed` is `Ref<boolean>`.
- `npm run typecheck` and a CI workflow (typecheck + tests).

### Changed

- Setup wizard generates a 6-digit PIN and requires at least 6 characters.

### Fixed

- Rate limit could be bypassed by sending a different `X-Forwarded-For` per attempt.
- `allowedIPs` could be bypassed with a forged `X-Forwarded-For`.
- `allowedIPs` only passed the server middleware; the route middleware still redirected page navigations to the maintenance page. Allowed IPs now count as bypassed.
- An app page on the maintenance route (e.g. `app/pages/maintenance.vue`) is no longer registered a second time by the module. App pages outside `<rootDir>/app/pages` are now detected too.

## 1.2.0 - 2026-10-14

### Added

- Default public exclusions that always bypass maintenance redirects:
  - `/_i18n`
  - `/_ipx`
  - `/__sitemap__`
  - `/robots.txt`
  - `/manifest.json`
  - `/favicon.ico`

### Changed

- Bypass cookie `maintenance_bypass` now uses `SameSite=Lax` (was `Strict`) to prevent external-entry redirect loops (for example installed PWAs).
- Unauthorized non-navigation requests now return `503` JSON with `Retry-After: 60` instead of `302` HTML redirects.
- Maintenance pages now force a full reload after successful PIN verification using `window.location.replace('/')`.

### Fixed

- Server/client mismatch handling for stale hint cookies:
  - Server-side route checks no longer trust hint-only state.
  - Stale `maintenance_bypass_hint` cookies are cleared when no valid bypass cookie exists.
  - Prevents redirect loops when hint exists but bypass token is missing/invalid.
- Added regression tests covering cookie attributes, navigation behavior, non-navigation `503` behavior, i18n route handling, and stale-hint behavior.
