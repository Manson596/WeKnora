import { embeddedOptions } from '../embedded/environment'

export function getApiBaseUrl(): string {
  const embedded = embeddedOptions()
  if (embedded) return (embedded.apiBaseUrl || 'https://knowage.sumfen.com').replace(/\/+$/, '')
  // LocalHub plugin patch (2026-04-29): respect vite's BASE_URL so that
  // axios calls work at `/app/weknora/` (LocalHub reverse proxy). Without
  // this · axios hits `/api/v1/...` at LocalHub root · gets 404 "Cannot
  // POST". Strip trailing slash so axios doesn't produce `/app/weknora//api/v1/...`.
  // See: plugins/weknora/patches/api-base-baseurl.patch
  const base = (import.meta.env?.BASE_URL || '/').replace(/\/+$/, '');
  return base;
}

export function getWebSocketBaseUrl(): string {
  const url = new URL(getApiBaseUrl() || '/', window.location.origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href.replace(/\/+$/, '')
}
