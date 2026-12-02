import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { OrganizationMember } from '@/api/organization'
import {
  createKbSharedMembersStore,
  dedupeSharedUsers,
  getAvatarInitial,
  sanitizeSharedUserName,
} from './kbSharedMembersCore'

function makeMember(partial: Partial<OrganizationMember> & { id: string; user_id: string }): OrganizationMember {
  return {
    username: '',
    email: '',
    role: 'viewer',
    tenant_id: 1,
    joined_at: '2026-01-01T00:00:00Z',
    ...partial,
  }
}

describe('useKbSharedMembers', () => {
  it('deduplicates users across multiple organizations and falls back cleanly for names/initials', () => {
    const users = dedupeSharedUsers([
      [
        makeMember({ id: 'm1', user_id: 'u1', username: '张三', avatar: 'https://img/a.png' }),
        makeMember({ id: 'm2', user_id: 'u2', username: '', tenant_name: '番茄空间' }),
      ],
      [
        makeMember({ id: 'm3', user_id: 'u1', username: '张三' }),
        makeMember({ id: 'm4', user_id: 'u3', username: 'alice' }),
      ],
    ])

    assert.equal(users.length, 3)
    assert.deepEqual(
      users.map((u) => ({ key: u.key, name: u.name, initial: u.initial, avatar: u.avatar })),
      [
        { key: 'u1', name: '张三', initial: '张', avatar: 'https://img/a.png' },
        { key: 'u2', name: '番茄空间', initial: '番', avatar: undefined },
        { key: 'u3', name: 'alice', initial: 'A', avatar: undefined },
      ],
    )
    assert.equal(getAvatarInitial(''), '?')
  })

  it('strips numeric ID and workspace suffixes from displayed user names', () => {
    assert.equal(sanitizeSharedUserName("王佩_1000_104314's Workspace"), '王佩')
    assert.equal(sanitizeSharedUserName('王佩_1000_104314'), '王佩')
    assert.equal(sanitizeSharedUserName("alice's Workspace"), 'alice')
    assert.equal(sanitizeSharedUserName('张三的工作空间'), '张三')
    assert.equal(sanitizeSharedUserName('john_doe'), 'john_doe')
    assert.equal(sanitizeSharedUserName('_1000_104314'), '_1000_104314')
  })

  it('caches org member fetches and aggregates shares for both owned and shared KBs', async () => {
    const orgCalls: string[] = []
    const shareCalls: string[] = []

    const store = createKbSharedMembersStore({
      async fetchOrgMembers(orgId) {
        orgCalls.push(orgId)
        if (orgId === 'org-1') {
          return [makeMember({ id: 'm1', user_id: 'u1', username: '王五' })]
        }
        return [makeMember({ id: 'm2', user_id: 'u2', username: '李四' })]
      },
      async fetchKbShareOrgIds(kbId) {
        shareCalls.push(kbId)
        return kbId === 'kb-owned-shared' ? ['org-1', 'org-2'] : []
      },
    })

    await store.syncForKnowledgeBases(
      [
        { id: 'kb-owned-private', share_count: 0 },
        { id: 'kb-owned-shared', share_count: 2 },
      ],
      ['org-1', 'org-1'],
    )

    assert.deepEqual(shareCalls, ['kb-owned-shared'])
    assert.deepEqual(orgCalls.sort(), ['org-1', 'org-2'])
    assert.equal(store.getSharedUsersForKb('kb-owned-private').length, 0)
    assert.deepEqual(
      store.getSharedUsersForKb('kb-owned-shared').map((u) => u.name),
      ['王五', '李四'],
    )
    assert.deepEqual(
      store.getSharedUsersForKb('kb-shared-1', ['org-1']).map((u) => u.name),
      ['王五'],
    )

    // Subsequent sync without force reuses caches.
    await store.syncForKnowledgeBases(
      [{ id: 'kb-owned-shared', share_count: 2 }],
      ['org-1'],
    )
    assert.equal(orgCalls.length, 2)
    assert.equal(shareCalls.length, 1)
  })
})
