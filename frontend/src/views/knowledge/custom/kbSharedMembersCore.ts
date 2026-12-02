import { ref } from 'vue'
import type { OrganizationMember } from '@/api/organization'

export interface SharedUserDisplay {
  key: string
  name: string
  avatar?: string
  initial: string
  color: string
  role?: string
}

const AVATAR_PALETTE = [
  '#2F7CF6',
  '#00A870',
  '#7C5CFF',
  '#E37318',
  '#0891B2',
  '#D9468F',
  '#4F46E5',
  '#0D9488',
]

/**
 * Strip auto-generated workspace suffixes (`'s Workspace` / `的工作空间`) and
 * trailing numeric channel ID suffixes (`_1000_104314`) so tooltips show a clean person name.
 */
export function sanitizeSharedUserName(raw: string): string {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  const withoutWorkspace = trimmed
    .replace(/'s\s+workspace$/i, '')
    .replace(/(?:的工作空间|的空间)$/, '')
    .trim()
  const withoutNumericSuffix = withoutWorkspace.replace(/(?:_\d+)+$/, '').trim()
  return withoutNumericSuffix || withoutWorkspace || trimmed
}

export function formatSharedUserDisplayName(
  member: Pick<OrganizationMember, 'username' | 'tenant_name' | 'email' | 'user_id' | 'tenant_id'>,
): string {
  const username = sanitizeSharedUserName(member.username || '')
  if (username) return username
  const tenantName = sanitizeSharedUserName(member.tenant_name || '')
  if (tenantName) return tenantName
  const email = member.email?.trim()
  if (email) return email
  return member.user_id || (member.tenant_id ? `#${member.tenant_id}` : '?')
}

export function getAvatarInitial(name: string): string {
  const trimmed = (name || '').trim()
  if (!trimmed) return '?'
  return Array.from(trimmed)[0].toUpperCase()
}

export function getAvatarColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length]
}

export function dedupeSharedUsers(memberLists: OrganizationMember[][]): SharedUserDisplay[] {
  const seen = new Set<string>()
  const result: SharedUserDisplay[] = []

  for (const list of memberLists) {
    for (const member of list || []) {
      const key =
        member.user_id ||
        member.representative_user_id ||
        (member.tenant_id ? `tenant:${member.tenant_id}` : member.id)
      if (!key || seen.has(key)) continue
      seen.add(key)

      const name = formatSharedUserDisplayName(member)
      result.push({
        key,
        name,
        avatar: member.avatar?.trim() || undefined,
        initial: getAvatarInitial(name),
        color: getAvatarColor(key || name),
        role: member.role,
      })
    }
  }

  return result
}

export interface KbSharedMembersDeps {
  fetchOrgMembers: (orgId: string) => Promise<OrganizationMember[]>
  fetchKbShareOrgIds: (kbId: string) => Promise<string[]>
}

export function createKbSharedMembersStore(deps: KbSharedMembersDeps) {
  const membersByOrg = ref<Record<string, OrganizationMember[]>>({})
  const orgIdsByOwnedKb = ref<Record<string, string[]>>({})
  const loadingOrgs = ref<Set<string>>(new Set())
  const loadingKbs = ref<Set<string>>(new Set())

  const inflightOrgs = new Map<string, Promise<void>>()
  const inflightKbs = new Map<string, Promise<string[]>>()

  function ensureOrgMembers(orgId: string, force = false): Promise<void> {
    if (!orgId) return Promise.resolve()
    if (!force && membersByOrg.value[orgId]) return Promise.resolve()
    const existing = inflightOrgs.get(orgId)
    if (existing) return existing

    const nextLoading = new Set(loadingOrgs.value)
    nextLoading.add(orgId)
    loadingOrgs.value = nextLoading

    const promise = deps
      .fetchOrgMembers(orgId)
      .then((members) => {
        membersByOrg.value = { ...membersByOrg.value, [orgId]: members }
      })
      .catch(() => {
        if (!membersByOrg.value[orgId]) {
          membersByOrg.value = { ...membersByOrg.value, [orgId]: [] }
        }
      })
      .finally(() => {
        inflightOrgs.delete(orgId)
        const updated = new Set(loadingOrgs.value)
        updated.delete(orgId)
        loadingOrgs.value = updated
      })

    inflightOrgs.set(orgId, promise)
    return promise
  }

  function ensureOwnedKbShareOrgs(kbId: string, force = false): Promise<string[]> {
    if (!kbId) return Promise.resolve([])
    if (!force && orgIdsByOwnedKb.value[kbId]) {
      return Promise.resolve(orgIdsByOwnedKb.value[kbId])
    }
    const existing = inflightKbs.get(kbId)
    if (existing) return existing

    const nextLoading = new Set(loadingKbs.value)
    nextLoading.add(kbId)
    loadingKbs.value = nextLoading

    const promise = deps
      .fetchKbShareOrgIds(kbId)
      .then((orgIds) => {
        orgIdsByOwnedKb.value = { ...orgIdsByOwnedKb.value, [kbId]: orgIds }
        return orgIds
      })
      .catch(() => {
        if (!orgIdsByOwnedKb.value[kbId]) {
          orgIdsByOwnedKb.value = { ...orgIdsByOwnedKb.value, [kbId]: [] }
        }
        return orgIdsByOwnedKb.value[kbId] ?? []
      })
      .finally(() => {
        inflightKbs.delete(kbId)
        const updated = new Set(loadingKbs.value)
        updated.delete(kbId)
        loadingKbs.value = updated
      })

    inflightKbs.set(kbId, promise)
    return promise
  }

  async function syncForKnowledgeBases(
    ownedKbs: Array<{ id: string; share_count?: number }>,
    directOrgIds: string[],
    options: { force?: boolean } = {},
  ) {
    const force = options.force ?? false
    const orgSet = new Set<string>()
    for (const id of directOrgIds) {
      if (id) orgSet.add(id)
    }

    const ownedWithShares = ownedKbs.filter((kb) => (kb.share_count ?? 0) > 0)
    for (const kb of ownedKbs) {
      if ((kb.share_count ?? 0) <= 0 && orgIdsByOwnedKb.value[kb.id]?.length) {
        orgIdsByOwnedKb.value = { ...orgIdsByOwnedKb.value, [kb.id]: [] }
      }
    }

    const directTasks = [...orgSet].map((orgId) => ensureOrgMembers(orgId, force))
    const ownedOrgTasks = ownedWithShares.map(async (kb) => {
      const targetOrgIds = await ensureOwnedKbShareOrgs(kb.id, force)
      await Promise.all(targetOrgIds.map((orgId) => ensureOrgMembers(orgId, force)))
    })

    await Promise.all([...directTasks, ...ownedOrgTasks])
  }

  function getOrgIdsForKb(kbId: string, directOrgIds: string[] = []): string[] {
    const ids = new Set<string>()
    for (const id of directOrgIds) {
      if (id) ids.add(id)
    }
    for (const id of orgIdsByOwnedKb.value[kbId] ?? []) {
      if (id) ids.add(id)
    }
    return [...ids]
  }

  function getSharedUsersForKb(kbId: string, directOrgIds: string[] = []): SharedUserDisplay[] {
    const orgIds = getOrgIdsForKb(kbId, directOrgIds)
    if (orgIds.length === 0) return []
    return dedupeSharedUsers(orgIds.map((orgId) => membersByOrg.value[orgId] ?? []))
  }

  function isKbSharedUsersLoading(kbId: string, directOrgIds: string[] = []): boolean {
    if (loadingKbs.value.has(kbId)) return true
    const orgIds = getOrgIdsForKb(kbId, directOrgIds)
    return orgIds.some((orgId) => loadingOrgs.value.has(orgId))
  }

  return {
    membersByOrg,
    orgIdsByOwnedKb,
    ensureOrgMembers,
    ensureOwnedKbShareOrgs,
    syncForKnowledgeBases,
    getSharedUsersForKb,
    isKbSharedUsersLoading,
  }
}
