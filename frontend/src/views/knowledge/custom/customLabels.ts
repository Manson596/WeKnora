// Localized labels specific to the custom knowledge-base list view.
// Kept self-contained under views/knowledge/custom/ so upstream i18n locale
// files remain untouched and merge cleanly with WeKnora upstream.

export interface CustomKbLabels {
  tabMine: string
  spacePlaceholder: string
  sectionMine: string
  sectionTeamShared: string
  permissionEditable: string
  permissionReadonly: string
  sharedUsersEmpty: string
  sharedUsersLoading: string
  sharedUsersMoreTooltipTitle: string
  sharedUsersAriaLabel: string
}

const ZH_LABELS: CustomKbLabels = {
  tabMine: '我创建的',
  spacePlaceholder: '共享团队',
  sectionMine: '我创建的',
  sectionTeamShared: '团队共享',
  permissionEditable: '可编辑',
  permissionReadonly: '只读',
  sharedUsersEmpty: '暂未共享',
  sharedUsersLoading: '加载共享成员...',
  sharedUsersMoreTooltipTitle: '其他共享成员',
  sharedUsersAriaLabel: '共享成员',
}

const EN_LABELS: CustomKbLabels = {
  tabMine: 'Created by Me',
  spacePlaceholder: 'Shared Teams',
  sectionMine: 'Created by Me',
  sectionTeamShared: 'Team Shared',
  permissionEditable: 'Editable',
  permissionReadonly: 'Read-only',
  sharedUsersEmpty: 'Not shared',
  sharedUsersLoading: 'Loading shared members...',
  sharedUsersMoreTooltipTitle: 'More shared members',
  sharedUsersAriaLabel: 'Shared members',
}

export function getCustomKbLabels(locale: string | undefined): CustomKbLabels {
  if (!locale || locale.toLowerCase().startsWith('zh')) {
    return ZH_LABELS
  }
  return EN_LABELS
}
