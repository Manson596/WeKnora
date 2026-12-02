import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  kbCustomSectionOf,
  mergeCustomAllScopeKbs,
  resolveSharedPermissionKind,
  spaceKbCustomSectionOf,
} from './kbListGrouping'

describe('kbListGrouping', () => {
  it('merges editable and readonly shared KBs into a single teamShared group with cardPermission', () => {
    const merged = mergeCustomAllScopeKbs(
      [
        { id: 'kb-mine-1', creator_id: 'u1', is_pinned: false },
        { id: 'kb-pin-1', creator_id: 'u1', is_pinned: true, pinned_at: '2026-01-02T00:00:00Z' },
      ],
      [
        {
          knowledge_base: { id: 'kb-shared-edit' },
          permission: 'editor',
          shared_at: '2026-01-01T00:00:00Z',
          share_id: 's1',
          organization_id: 'org-a',
          org_name: '番茄团队',
        },
        {
          knowledge_base: { id: 'kb-shared-view' },
          permission: 'viewer',
          shared_at: '2026-01-01T00:00:00Z',
          share_id: 's2',
          organization_id: 'org-b',
          org_name: 'PaaS管理平台',
        },
      ],
      'u1',
      false,
    )

    assert.deepEqual(
      merged.map((item) => ({
        id: item.id,
        section: kbCustomSectionOf(item, 'u1'),
        cardPermission: item.cardPermission,
      })),
      [
        { id: 'kb-pin-1', section: 'pinned', cardPermission: undefined },
        { id: 'kb-mine-1', section: 'mine', cardPermission: undefined },
        { id: 'kb-shared-edit', section: 'teamShared', cardPermission: 'editable' },
        { id: 'kb-shared-view', section: 'teamShared', cardPermission: 'readonly' },
      ],
    )
  })

  it('deduplicates multi-org shares, keeps highest permission, and retains all org IDs for avatars', () => {
    const merged = mergeCustomAllScopeKbs(
      [],
      [
        {
          knowledge_base: { id: 'kb-multi' },
          permission: 'viewer',
          shared_at: '2026-01-01T00:00:00Z',
          share_id: 's-view',
          organization_id: 'org-1',
          org_name: '团队A',
        },
        {
          knowledge_base: { id: 'kb-multi' },
          permission: 'editor',
          shared_at: '2026-01-02T00:00:00Z',
          share_id: 's-edit',
          organization_id: 'org-2',
          org_name: '团队B',
        },
      ],
      'u1',
      false,
    )

    assert.equal(merged.length, 1)
    assert.equal(merged[0].isMine, false)
    assert.equal(merged[0].cardPermission, 'editable')
    assert.deepEqual(merged[0].shared_org_ids, ['org-2', 'org-1'])
    assert.deepEqual(merged[0].org_names, ['团队B', '团队A'])
  })

  it('places non-self tenant KBs into teamShared with admin-based editable/readonly flag', () => {
    const asContributor = mergeCustomAllScopeKbs(
      [{ id: 'kb-colleague', creator_id: 'u2', is_pinned: false }],
      [],
      'u1',
      false,
    )
    assert.equal(kbCustomSectionOf(asContributor[0], 'u1'), 'teamShared')
    assert.equal(asContributor[0].cardPermission, 'readonly')

    const asAdmin = mergeCustomAllScopeKbs(
      [{ id: 'kb-colleague', creator_id: 'u2', is_pinned: false }],
      [],
      'u1',
      true,
    )
    assert.equal(kbCustomSectionOf(asAdmin[0], 'u1'), 'teamShared')
    assert.equal(asAdmin[0].cardPermission, 'editable')
  })

  it('maps team-filtered items only into mine or teamShared without permission splitting', () => {
    assert.equal(spaceKbCustomSectionOf({ is_mine: true }), 'mine')
    assert.equal(spaceKbCustomSectionOf({ is_mine: false }), 'teamShared')
    assert.equal(resolveSharedPermissionKind('admin'), 'editable')
    assert.equal(resolveSharedPermissionKind('editor'), 'editable')
    assert.equal(resolveSharedPermissionKind('viewer'), 'readonly')
  })
})
