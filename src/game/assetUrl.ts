/** Keep configured public assets under the active deployment path. */
export function assetUrl(path: string, base: string): string {
  const root = base.endsWith('/') ? base : `${base}/`;
  return `${root}${path.replace(/^\/+/, '')}`;
}
