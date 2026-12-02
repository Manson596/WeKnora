// Pure grouping, deduplication and permission helpers for the custom
// knowledge-base list page.
//
// Section model:
//   - 'pinned'     : pinned KBs (shown at top only when non-empty)
//   - 'mine'       : KBs created by the current user
//   - 'teamShared' : all shared KBs (and any non-self tenant KBs), NOT split
//                    by edit/read permission; permission is rendered on each card.

import type { OwnedKnowledgeBase, SharedKnowledgeBaseLike } from '../kbListMerge'
import { isSharedKbEditable } from '../kbListMerge'

export { isSharedKbEditable }

export type CustomKbSectionKey = 'pinned' | 'mine' | 'teamShared'

export type CustomKbPermissionKind = 'editable' | 'readonly'

export interface CustomMergedOwnedKb extends OwnedKnowledgeBase {
  isMine: true
  isCreatedByMe: boolean
  /** Permission kind when a non-self tenant KB lands in teamShared. */
  cardPermission?: CustomKbPermissionKind
  /** Org IDs discovered from overlapping shared rows (if any). */
  shared_org_ids: string[]
  org_names: string[]
}

export interface CustomMergedSharedKb extends Record<string, unknown> {
  id: string
  name?: string
  description?: string
  type?: 'document' | 'faq'
  isMine: false
  isCreatedByMe: false
  is_pinned?: boolean
  permission: string
  cardPermission: CustomKbPermissionKind
  shared_at: string
  share_id: string
  organization_id?: string
  org_name?: string
  shared_org_ids: string[]
  org_names: string[]
  knowledge_count?: number
  chunk_count?: number
  created_at?: string
  updated_at?: string
}

export type CustomMergedKb = CustomMergedOwnedKb | CustomMergedSharedKb

const PERMISSION_RANK: Record<string, number> = { admin: 3, editor: 2, viewer: 1 }

function permissionRank(perm: string | undefined): number {
  return (perm && PERMISSION_RANK[perm]) || 0
}

export function isMyCreatedKb(
  kb: { creator_id?: string } | null | undefined,
  currentUserId: string | undefined,
): boolean {
  return !!(kb?.creator_id && currentUserId && kb.creator_id === currentUserId)
}

export function resolveSharedPermissionKind(perm: string | undefined): CustomKbPermissionKind {
  return isSharedKbEditable(perm) ? 'editable' : 'readonly'
}

function pinnedTime(kb: { pinned_at?: string }): number {
  return kb.pinned_at ? Date.parse(kb.pinned_at) : 0
}

function collectUniqueStrings(list: Array<string | undefined | null>): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of list) {
    if (!item || seen.has(item)) continue
    seen.add(item)
    result.push(item)
  }
  return result
}

/**
 * Merge owned tenant KBs and cross-tenant shared KBs for the custom list view.
 *
 * - Preserves unique `kb.id` keys (owned wins over shared; highest permission wins among shares).
 * - Collects ALL `organization_id`s and `org_name`s associated with each KB before deduplication
 *   so the shared-users avatar bar can aggregate members across every team the KB belongs to.
 * - Groups strictly into `pinned` -> `mine` -> `teamShared` without splitting shared items by permission.
 */
export function mergeCustomAllScopeKbs(
  owned: OwnedKnowledgeBase[],
  shared: Array<SharedKnowledgeBaseLike & { organization_id?: string }>,
  currentUserId: string | undefined,
  isTenantAdmin: boolean,
): CustomMergedKb[] {
  // Collect all organization IDs and names per KB from the shared feed first.
  const orgIdsByKbId = new Map<string, string[]>()
  const orgNamesByKbId = new Map<string, string[]>()
  for (const entry of shared) {
    const kbId = entry?.knowledge_base?.id
    if (!kbId) continue
    const orgId = typeof entry.organization_id === 'string' ? entry.organization_id : undefined
    const orgName = typeof entry.org_name === 'string' ? entry.org_name : undefined
    if (orgId) {
      const list = orgIdsByKbId.get(kbId) ?? []
      if (!list.includes(orgId)) list.push(orgId)
      orgIdsByKbId.set(kbId, list)
    }
    if (orgName) {
      const list = orgNamesByKbId.get(kbId) ?? []
      if (!list.includes(orgName)) list.push(orgName)
      orgNamesByKbId.set(kbId, list)
    }
  }

  const ownedIds = new Set<string>()
  const pinned: CustomMergedOwnedKb[] = []
  const ownMine: CustomMergedOwnedKb[] = []
  const tenantOthers: CustomMergedOwnedKb[] = []

  for (const kb of owned) {
    ownedIds.add(kb.id)
    const createdByMe = isMyCreatedKb(kb, currentUserId)
    const mergedOwned: CustomMergedOwnedKb = {
      ...kb,
      isMine: true,
      isCreatedByMe: createdByMe,
      cardPermission: createdByMe ? undefined : (isTenantAdmin ? 'editable' : 'readonly'),
      shared_org_ids: orgIdsByKbId.get(kb.id) ?? [],
      org_names: orgNamesByKbId.get(kb.id) ?? [],
    }
    if (kb.is_pinned) pinned.push(mergedOwned)
    else if (createdByMe) ownMine.push(mergedOwned)
    else tenantOthers.push(mergedOwned)
  }

  pinned.sort((a, b) => pinnedTime(b) - pinnedTime(a))

  // Deduplicate cross-tenant shared rows by KB id, keeping highest privilege.
  const dedupedShared = new Map<string, SharedKnowledgeBaseLike & { organization_id?: string }>()
  for (const entry of shared) {
    const kb = entry?.knowledge_base
    if (!kb || ownedIds.has(kb.id)) continue
    const existing = dedupedShared.get(kb.id)
    if (!existing || permissionRank(entry.permission) > permissionRank(existing.permission)) {
      dedupedShared.set(kb.id, entry)
    }
  }

  const sharedRows: CustomMergedSharedKb[] = []
  for (const entry of dedupedShared.values()) {
    const kb = entry.knowledge_base!
    sharedRows.push({
      ...kb,
      id: kb.id,
      isMine: false,
      isCreatedByMe: false,
      permission: entry.permission,
      cardPermission: resolveSharedPermissionKind(entry.permission),
      shared_at: entry.shared_at,
      share_id: entry.share_id,
      organization_id: entry.organization_id,
      org_name: entry.org_name,
      shared_org_ids: collectUniqueStrings([
        entry.organization_id,
        ...(orgIdsByKbId.get(kb.id) ?? []),
      ]),
      org_names: collectUniqueStrings([
        entry.org_name,
        ...(orgNamesByKbId.get(kb.id) ?? []),
      ]),
      knowledge_count: kb.knowledge_count,
      chunk_count: kb.chunk_count,
    })
  }

  return [...pinned, ...ownMine, ...tenantOthers, ...sharedRows]
}

/**
 * Determine which visual section a merged/owned KB belongs to.
 */
export function kbCustomSectionOf(
  kb: { is_pinned?: boolean; isMine?: boolean; isCreatedByMe?: boolean; creator_id?: string; permission?: string },
  currentUserId?: string,
): CustomKbSectionKey {
  if (kb?.is_pinned) return 'pinned'
  if (typeof kb?.isCreatedByMe === 'boolean') {
    return kb.isCreatedByMe ? 'mine' : 'teamShared'
  }
  const isOwnTenant = kb?.isMine === true || (kb?.isMine !== false && kb?.permission == null)
  if (isOwnTenant && isMyCreatedKb(kb, currentUserId)) return 'mine'
  return 'teamShared'
}

/**
 * Determine section for an item inside a specific team filter view (`spaceKbsList`).
 * Shared items are NOT split by editable vs readonly.
 */
export function spaceKbCustomSectionOf(item: { is_mine?: boolean } | null | undefined): 'mine' | 'teamShared' {
  return item?.is_mine ? 'mine' : 'teamShared'
}
