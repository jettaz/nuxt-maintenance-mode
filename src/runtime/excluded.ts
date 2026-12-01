// Shared by the server and route middleware: if they disagree, visitors end up in redirect loops.
const DEFAULT_PUBLIC_EXCLUDED_PREFIXES = [
  '/_i18n',
  '/_ipx',
  '/__sitemap__',
  '/robots.txt',
  '/manifest.json',
  '/favicon.ico',
]

export function isExcluded(path: string, excludeRoutes: string[] = []): boolean {
  // Match whole path segments: '/api/health' must not open '/api/healthz-admin', and '/' only means the homepage.
  // A route without a leading slash ('' from an empty env value) would become the prefix '/' and open every page.
  return [...DEFAULT_PUBLIC_EXCLUDED_PREFIXES, ...excludeRoutes].some((r) =>
    path === r || (r.startsWith('/') && r !== '/' && path.startsWith(r.endsWith('/') ? r : `${r}/`)))
}
