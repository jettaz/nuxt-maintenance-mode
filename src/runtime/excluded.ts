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
  return [...DEFAULT_PUBLIC_EXCLUDED_PREFIXES, ...excludeRoutes].some((r) =>
    path === r || (r !== '/' && path.startsWith(r.endsWith('/') ? r : `${r}/`)))
}
