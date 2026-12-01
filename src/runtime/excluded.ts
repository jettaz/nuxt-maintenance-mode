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
  return [...DEFAULT_PUBLIC_EXCLUDED_PREFIXES, ...excludeRoutes].some((r) => path === r || path.startsWith(r))
}
