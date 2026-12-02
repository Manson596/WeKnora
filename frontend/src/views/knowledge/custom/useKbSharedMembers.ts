import { listKBShares, listMembers } from '@/api/organization'
import {
  createKbSharedMembersStore,
  type KbSharedMembersDeps,
} from './kbSharedMembersCore'

export type { SharedUserDisplay, KbSharedMembersDeps } from './kbSharedMembersCore'
export {
  createKbSharedMembersStore,
  dedupeSharedUsers,
  formatSharedUserDisplayName,
  getAvatarColor,
  getAvatarInitial,
  sanitizeSharedUserName,
} from './kbSharedMembersCore'

const apiDeps: KbSharedMembersDeps = {
  async fetchOrgMembers(orgId: string) {
    const res = await listMembers(orgId)
    return res.success && res.data?.members ? res.data.members : []
  },
  async fetchKbShareOrgIds(kbId: string) {
    const res = await listKBShares(kbId)
    if (!res.success || !res.data?.shares) return []
    const ids = new Set<string>()
    for (const share of res.data.shares) {
      if (share.organization_id) ids.add(share.organization_id)
    }
    return [...ids]
  },
}

export function useKbSharedMembers(deps: KbSharedMembersDeps = apiDeps) {
  return createKbSharedMembersStore(deps)
}
