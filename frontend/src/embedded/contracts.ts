export type HostIdentity = Record<string, string | number | undefined>

export interface EmbeddedOptions {
  assetsBaseUrl: string
  apiBaseUrl?: string
  sumfenLoginBaseUrl?: string
  onNavigate?: (path: string) => void
  onSessionsChanged?: () => void
  onAuthRequired?: () => void
}

export interface SessionSummary {
  id: string
  title: string
  created_at: string
  updated_at?: string
}

export interface EmbeddedClient {
  authenticate(identity: HostIdentity): Promise<void>
  mount(container: HTMLElement, path: string): Promise<void>
  deactivate(container: HTMLElement): void
  listSessions(page: number, signal: AbortSignal, keyword?: string): Promise<{ data: SessionSummary[]; total: number }>
  clear(): Promise<void>
  destroy(): Promise<void>
}

export interface EmbeddedModule {
  createEmbeddedClient(options: EmbeddedOptions): EmbeddedClient
}

export const WEKNORA_PAGE_SIZE = 30

export function getIdentityKey(identity: HostIdentity) {
  return JSON.stringify(['cid', 'token', 'terminal-id', 'entity-id', 'entity-info-id'].map(key => String(identity[key] ?? '')))
}
