<template>
  <div class="kb-list-container">
    <div class="kb-list-content">
      <div class="header" style="--wails-draggable: drag">
        <div class="header-title" style="--wails-draggable: drag">
          <div class="title-row" style="--wails-draggable: drag">
            <h2 style="--wails-draggable: drag">
              <ResourceIcon type="knowledge" :size="24" />
              {{ $t('knowledgeBase.title') }}
            </h2>
            <div class="header-actions" :class="{ 'header-actions-lite': authStore.isLiteMode }" style="--wails-draggable: no-drag">
              <CustomKbToolbar
                v-if="authStore.isLiteMode"
                hide-scopes
                v-model="spaceSelection"
                v-model:query="keyword"
              />
              <ResourceSortControl v-model="selectedResourceSort" />
              <t-tooltip v-if="authStore.hasRole('contributor')" :content="$t('knowledgeList.create')" placement="bottom">
                <t-button
                  variant="text"
                  theme="default"
                  size="small"
                  class="header-action-btn"
                  data-guide="kb-list-create"
                  style="--wails-draggable: no-drag"
                  @click="handleCreateKnowledgeBase"
                >
                  <template #icon><t-icon name="folder-add" size="16px" /></template>
                  {{ $t('knowledgeList.create') }}
                </t-button>
              </t-tooltip>
            </div>
          </div>
          <p class="header-subtitle" style="--wails-draggable: drag">{{ $t('knowledgeList.subtitle') }}</p>
        </div>
      </div>

      <CustomKbToolbar
        v-if="!authStore.isLiteMode"
        v-model="spaceSelection"
        v-model:query="keyword"
        :count-all="allKnowledgeBasesCount"
        :count-mine="myCreatedKbs.length"
        :count-by-org="effectiveSharedCountByOrg"
        :count-favorites="kbFavoritesCount"
        :count-recents="kbRecentsCount"
      />

      <div class="kb-list-main">
        <EmptyState
          v-if="keyword.trim() && !(loading || spaceKbsLoading) && visibleResultCount === 0"
          icon="search"
          :title="$t('common.noResult')"
        >
          <t-button variant="outline" @click="keyword = ''">{{ $t('common.clear') }}</t-button>
        </EmptyState>

        <!-- 未初始化知识库提示 -->
        <div v-if="hasUninitializedKbs" class="warning-banner">
          <t-icon name="info-circle" size="16px" />
          <span>{{ $t('knowledgeList.uninitializedBanner') }}</span>
        </div>

        <!-- 骨架屏占位 -->
        <div v-if="loading && allMergedKbs.length === 0" class="kb-card-wrap">
          <div v-for="n in 6" :key="'skel-' + n" class="kb-card kb-card-skeleton is-skeleton">
            <div class="card-header">
              <t-skeleton animation="gradient" :row-col="[{ width: '60%', height: '20px' }]" />
            </div>
            <div class="card-content">
              <t-skeleton animation="gradient" :row-col="[{ width: '100%', height: '14px' }, { width: '80%', height: '14px' }]" />
            </div>
            <div class="card-bottom">
              <t-skeleton animation="gradient" :row-col="[[{ width: '60px', height: '18px', type: 'rect' }, { width: '72px', height: '18px', type: 'rect' }]]" />
            </div>
            <div class="skeleton-users-row">
              <t-skeleton animation="gradient" :row-col="[[{ width: '22px', height: '22px', type: 'circle' }, { width: '22px', height: '22px', type: 'circle' }, { width: '22px', height: '22px', type: 'circle' }]]" />
            </div>
          </div>
        </div>

        <!-- 全部 / 收藏 / 最近：按 置顶(若有) -> 我创建的 -> 团队共享 分组 -->
        <div
          v-if="(spaceSelection === 'all' || spaceSelection === 'favorites' || spaceSelection === 'recents') && filteredKnowledgeBases.length > 0"
          class="kb-card-wrap"
        >
          <template v-for="(kb, index) in filteredKnowledgeBases" :key="kb.id">
            <!-- 置顶分组标题 -->
            <div
              v-if="index === 0 && kbSectionOf(kb) === 'pinned'"
              class="kb-section-header kb-section-header-pinned"
              role="button"
              tabindex="0"
              :aria-expanded="!isKbSectionCollapsed('pinned')"
              @click="toggleKbSection('pinned')"
              @keydown.enter.prevent="toggleKbSection('pinned')"
              @keydown.space.prevent="toggleKbSection('pinned')"
            >
              <t-icon name="pin-filled" size="14px" />
              <span>{{ $t('knowledgeList.sections.pinned') }}</span>
              <span class="kb-section-count">{{ filteredKbSectionCounts.pinned }}</span>
              <t-icon class="kb-section-toggle" :name="isKbSectionCollapsed('pinned') ? 'chevron-right' : 'chevron-down'" size="14px" />
            </div>

            <!-- 我创建的分组标题 -->
            <div
              v-if="!authStore.isLiteMode && kbSectionOf(kb) === 'mine' && (index === 0 || kbSectionOf(filteredKnowledgeBases[index - 1]) !== 'mine')"
              class="kb-section-header"
              role="button"
              tabindex="0"
              :aria-expanded="!isKbSectionCollapsed('mine')"
              @click="toggleKbSection('mine')"
              @keydown.enter.prevent="toggleKbSection('mine')"
              @keydown.space.prevent="toggleKbSection('mine')"
            >
              <t-icon name="user" size="14px" />
              <span>{{ customLabels.sectionMine }}</span>
              <span class="kb-section-count">{{ filteredKbSectionCounts.mine }}</span>
              <t-icon class="kb-section-toggle" :name="isKbSectionCollapsed('mine') ? 'chevron-right' : 'chevron-down'" size="14px" />
            </div>

            <!-- 团队共享分组标题（不按权限拆组） -->
            <div
              v-if="kbSectionOf(kb) === 'teamShared' && (index === 0 || kbSectionOf(filteredKnowledgeBases[index - 1]) !== 'teamShared')"
              class="kb-section-header"
              role="button"
              tabindex="0"
              :aria-expanded="!isKbSectionCollapsed('teamShared')"
              @click="toggleKbSection('teamShared')"
              @keydown.enter.prevent="toggleKbSection('teamShared')"
              @keydown.space.prevent="toggleKbSection('teamShared')"
            >
              <t-icon name="usergroup" size="14px" />
              <span>{{ customLabels.sectionTeamShared }}</span>
              <span class="kb-section-count">{{ filteredKbSectionCounts.teamShared }}</span>
              <t-icon class="kb-section-toggle" :name="isKbSectionCollapsed('teamShared') ? 'chevron-right' : 'chevron-down'" size="14px" />
            </div>

            <!-- 本空间知识库卡片（含我创建的及同空间他人创建的） -->
            <div
              v-if="kb.isMine"
              v-show="!isKbSectionCollapsed(kbSectionOf(kb))"
              class="kb-card"
              :class="{
                'uninitialized': !isInitialized(kb),
                'kb-type-document': (kb.type || 'document') === 'document',
                'kb-type-faq': kb.type === 'faq',
                'is-shared-editable': !kb.isCreatedByMe && kb.cardPermission === 'editable',
                'is-shared-readonly': !kb.isCreatedByMe && kb.cardPermission === 'readonly',
                'highlight-flash': highlightedKbId !== null && highlightedKbId === kb.id,
              }"
              :ref="el => { if (highlightedKbId !== null && highlightedKbId === kb.id && el) highlightedCardRef = el as HTMLElement }"
              role="link"
              tabindex="0"
              @keydown.enter.self.prevent="handleCardClick(kb)"
              @keydown.space.self.prevent="handleCardClick(kb)"
              @click="handleCardClick(kb)"
            >
              <button
                type="button"
                class="kb-favorite-star"
                :class="{ 'is-favorited': isKbFavorited(kb.id) }"
                :aria-label="$t('listSpaceSidebar.favorites')"
                :aria-pressed="isKbFavorited(kb.id)"
                @click.stop="toggleFavoriteKb(kb.id, $event)"
              >
                <t-icon :name="isKbFavorited(kb.id) ? 'star-filled' : 'star'" size="14px" />
              </button>

              <div class="card-header">
                <KbTypeAvatar :type="kb.type" />
                <span class="card-title" :title="kb.name">
                  <span class="card-title-text">{{ kb.name }}</span>
                </span>
                <t-popup
                  :visible="openKbMenuId === kb.id"
                  @visible-change="(visible: boolean) => setOpenKbMenu(kb.id, visible)"
                  overlayClassName="card-more-popup"
                  trigger="click"
                  destroy-on-close
                  placement="bottom-right"
                >
                  <button
                    type="button"
                    :aria-label="$t('common.expand')"
                    class="more-wrap"
                    @click.stop
                    :class="{ 'active-more': openKbMenuId === kb.id }"
                    :aria-expanded="openKbMenuId === kb.id"
                    aria-haspopup="true"
                  >
                    <t-icon name="ellipsis" size="16px" aria-hidden="true" />
                  </button>
                  <template #content>
                    <div class="popup-menu" @click.stop>
                      <div class="popup-menu-item" @click.stop="handleTogglePinById(kb.id)">
                        <t-icon class="menu-icon" :name="kb.is_pinned ? 'pin-filled' : 'pin'" />
                        <span>{{ kb.is_pinned ? $t('knowledgeList.pin.unpin') : $t('knowledgeList.pin.pin') }}</span>
                      </div>
                      <div v-if="canDuplicateKBCard(kb)" class="popup-menu-item" @click.stop="handleDuplicateById(kb.id)">
                        <t-icon class="menu-icon" name="file-copy" />
                        <span>{{ $t('knowledgeList.menu.duplicate') }}</span>
                      </div>
                      <template v-if="canManageKBCard(kb)">
                        <div class="popup-menu-item" @click.stop="handleSettingsById(kb.id)">
                          <t-icon class="menu-icon" name="setting" />
                          <span>{{ $t('knowledgeBase.settings') }}</span>
                        </div>
                        <div class="popup-menu-item delete" @click.stop="handleDeleteById(kb.id)">
                          <t-icon class="menu-icon" name="delete" />
                          <span>{{ $t('common.delete') }}</span>
                        </div>
                      </template>
                    </div>
                  </template>
                </t-popup>
              </div>

              <div class="card-content">
                <div class="card-description" :class="{ 'is-empty': !kb.description }" :title="kb.description || $t('knowledgeBase.noDescription')">
                  {{ kb.description || $t('knowledgeBase.noDescription') }}
                </div>
              </div>

              <div class="card-bottom">
                <div class="bottom-left">
                  <div class="feature-badges">
                    <t-tooltip
                      :content="kb.type === 'faq' ? $t('knowledgeEditor.basic.typeFAQ') : $t('knowledgeEditor.basic.typeDocument')"
                      placement="top"
                    >
                      <div
                        class="feature-badge is-count"
                        :class="{ 'type-document': (kb.type || 'document') === 'document', 'type-faq': kb.type === 'faq' }"
                      >
                        <t-icon :name="kb.type === 'faq' ? 'chat-bubble-help' : 'file'" size="14px" />
                        <span class="badge-count">{{ kbCountLabel(kb) }}</span>
                        <t-icon v-if="kb.isProcessing" name="loading" size="12px" class="processing-icon" />
                      </div>
                    </t-tooltip>
                    <div v-if="isWikiKb(kb)" class="feature-badge wiki">
                      <KbWikiBadge />
                    </div>
                    <t-tooltip v-if="kb.extract_config?.enabled" :content="$t('knowledgeList.features.knowledgeGraph')" placement="top">
                      <div class="feature-badge kg">
                        <t-icon name="relation" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip
                      v-if="kb.vlm_config?.enabled || (kb.storage_provider_config?.provider && kb.storage_provider_config.provider !== 'local')"
                      :content="$t('knowledgeList.features.multimodal')"
                      placement="top"
                    >
                      <div class="feature-badge multimodal">
                        <t-icon name="image" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip v-if="kb.question_generation_config?.enabled" :content="$t('knowledgeList.features.questionGeneration')" placement="top">
                      <div class="feature-badge question">
                        <t-icon name="help-circle" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip
                      v-if="kb.share_count && kb.share_count > 0"
                      :content="$t('knowledgeList.sharedToOrgs', { count: kb.share_count })"
                      placement="top"
                    >
                      <div class="feature-badge shared">
                        <t-icon name="share" size="14px" />
                      </div>
                    </t-tooltip>
                  </div>
                </div>
                <div v-if="!authStore.isLiteMode && !kb.isCreatedByMe && kb.creator_name" class="bottom-right">
                  <ResourceOriginBadge variant="creator" :creator-name="sanitizeSharedUserName(kb.creator_name)" />
                </div>
              </div>

              <!-- 底部共享用户头像行 -->
              <KbSharedUsersBar
                :users="sharedMembers.getSharedUsersForKb(kb.id, kb.shared_org_ids)"
                :loading="sharedMembers.isKbSharedUsersLoading(kb.id, kb.shared_org_ids)"
              >
                <template v-if="!kb.isCreatedByMe && kb.cardPermission" #extra>
                  <span
                    class="kb-permission-tag"
                    :class="kb.cardPermission === 'editable' ? 'is-editable' : 'is-readonly'"
                  >
                    <t-icon :name="kb.cardPermission === 'editable' ? 'edit-1' : 'browse'" size="12px" />
                    <span>{{ kb.cardPermission === 'editable' ? customLabels.permissionEditable : customLabels.permissionReadonly }}</span>
                  </span>
                </template>
              </KbSharedUsersBar>
            </div>

            <!-- 团队共享知识库卡片 -->
            <div
              v-else
              v-show="!isKbSectionCollapsed(kbSectionOf(kb))"
              class="kb-card shared-kb-card"
              :class="{
                'kb-type-document': (kb.type || 'document') === 'document',
                'kb-type-faq': kb.type === 'faq',
                'is-shared-editable': kb.cardPermission === 'editable',
                'is-shared-readonly': kb.cardPermission === 'readonly',
              }"
              role="link"
              tabindex="0"
              @keydown.enter.self.prevent="handleSharedKbClickFromAll(kb)"
              @keydown.space.self.prevent="handleSharedKbClickFromAll(kb)"
              @click="handleSharedKbClickFromAll(kb)"
            >
              <button
                type="button"
                class="kb-favorite-star"
                :class="{ 'is-favorited': isKbFavorited(kb.id) }"
                :aria-label="$t('listSpaceSidebar.favorites')"
                :aria-pressed="isKbFavorited(kb.id)"
                @click.stop="toggleFavoriteKb(kb.id, $event)"
              >
                <t-icon :name="isKbFavorited(kb.id) ? 'star-filled' : 'star'" size="14px" />
              </button>

              <div class="card-header">
                <KbTypeAvatar :type="kb.type" />
                <span class="card-title" :title="kb.name">
                  <span class="card-title-text">{{ kb.name }}</span>
                </span>
                <t-tooltip :content="$t('knowledgeList.menu.viewDetails')" placement="top">
                  <button
                    type="button"
                    class="shared-detail-trigger"
                    @click.stop="openSharedDetailFromAll(kb)"
                    :aria-label="$t('knowledgeList.menu.viewDetails')"
                  >
                    <t-icon name="info-circle" size="16px" />
                  </button>
                </t-tooltip>
              </div>

              <div class="card-content">
                <div class="card-description" :class="{ 'is-empty': !kb.description }" :title="kb.description || $t('knowledgeBase.noDescription')">
                  {{ kb.description || $t('knowledgeBase.noDescription') }}
                </div>
              </div>

              <div class="card-bottom">
                <div class="bottom-left">
                  <div class="feature-badges">
                    <t-tooltip
                      :content="kb.type === 'faq' ? $t('knowledgeEditor.basic.typeFAQ') : $t('knowledgeEditor.basic.typeDocument')"
                      placement="top"
                    >
                      <div
                        class="feature-badge is-count"
                        :class="{ 'type-document': (kb.type || 'document') === 'document', 'type-faq': kb.type === 'faq' }"
                      >
                        <t-icon :name="kb.type === 'faq' ? 'chat-bubble-help' : 'file'" size="14px" />
                        <span class="badge-count">{{ kbCountLabel(kb) }}</span>
                      </div>
                    </t-tooltip>
                    <div v-if="isWikiKb(kb)" class="feature-badge wiki">
                      <KbWikiBadge />
                    </div>
                    <t-tooltip v-if="kb.extract_config?.enabled" :content="$t('knowledgeList.features.knowledgeGraph')" placement="top">
                      <div class="feature-badge kg">
                        <t-icon name="relation" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip
                      v-if="kb.vlm_config?.enabled || (kb.storage_provider_config?.provider && kb.storage_provider_config.provider !== 'local')"
                      :content="$t('knowledgeList.features.multimodal')"
                      placement="top"
                    >
                      <div class="feature-badge multimodal">
                        <t-icon name="image" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip v-if="kb.question_generation_config?.enabled" :content="$t('knowledgeList.features.questionGeneration')" placement="top">
                      <div class="feature-badge question">
                        <t-icon name="help-circle" size="14px" />
                      </div>
                    </t-tooltip>
                  </div>
                </div>
                <div v-if="kb.org_name" class="bottom-right">
                  <t-tooltip :content="kb.org_names?.length > 1 ? kb.org_names.join(' / ') : kb.org_name" placement="top">
                    <div class="org-source" :class="{ 'is-readonly': kb.cardPermission === 'readonly' }">
                      <t-icon name="usergroup" class="org-source-icon" size="14px" aria-hidden="true" />
                      <span>{{ kb.org_name }}</span>
                    </div>
                  </t-tooltip>
                </div>
              </div>

              <!-- 底部共享用户头像行 + 权限标签 -->
              <KbSharedUsersBar
                :users="sharedMembers.getSharedUsersForKb(kb.id, kb.shared_org_ids)"
                :loading="sharedMembers.isKbSharedUsersLoading(kb.id, kb.shared_org_ids)"
              >
                <template #extra>
                  <span
                    class="kb-permission-tag"
                    :class="kb.cardPermission === 'editable' ? 'is-editable' : 'is-readonly'"
                  >
                    <t-icon :name="kb.cardPermission === 'editable' ? 'edit-1' : 'browse'" size="12px" />
                    <span>{{ kb.cardPermission === 'editable' ? customLabels.permissionEditable : customLabels.permissionReadonly }}</span>
                  </span>
                </template>
              </KbSharedUsersBar>
            </div>
          </template>
        </div>

        <!-- 「我创建的」Tab：仅展示当前用户创建的知识库 -->
        <div v-if="spaceSelection === 'mine' && sortedMineKbs.length > 0" class="kb-card-wrap">
          <template v-for="(kb, index) in sortedMineKbs" :key="kb.id">
            <div
              v-if="index === 0 && kb.is_pinned"
              class="kb-section-header kb-section-header-pinned"
              role="button"
              tabindex="0"
              :aria-expanded="!isKbSectionCollapsed('pinned')"
              @click="toggleKbSection('pinned')"
              @keydown.enter.prevent="toggleKbSection('pinned')"
              @keydown.space.prevent="toggleKbSection('pinned')"
            >
              <t-icon name="pin-filled" size="14px" />
              <span>{{ $t('knowledgeList.sections.pinned') }}</span>
              <span class="kb-section-count">{{ mineKbSectionCounts.pinned }}</span>
              <t-icon class="kb-section-toggle" :name="isKbSectionCollapsed('pinned') ? 'chevron-right' : 'chevron-down'" size="14px" />
            </div>

            <div
              v-if="!authStore.isLiteMode && !kb.is_pinned && (index === 0 || sortedMineKbs[index - 1].is_pinned)"
              class="kb-section-header"
              role="button"
              tabindex="0"
              :aria-expanded="!isKbSectionCollapsed('mine')"
              @click="toggleKbSection('mine')"
              @keydown.enter.prevent="toggleKbSection('mine')"
              @keydown.space.prevent="toggleKbSection('mine')"
            >
              <t-icon name="user" size="14px" />
              <span>{{ customLabels.sectionMine }}</span>
              <span class="kb-section-count">{{ mineKbSectionCounts.mine }}</span>
              <t-icon class="kb-section-toggle" :name="isKbSectionCollapsed('mine') ? 'chevron-right' : 'chevron-down'" size="14px" />
            </div>

            <div
              v-show="!isKbSectionCollapsed(kb.is_pinned ? 'pinned' : 'mine')"
              class="kb-card"
              :class="{
                'uninitialized': !isInitialized(kb),
                'kb-type-document': (kb.type || 'document') === 'document',
                'kb-type-faq': kb.type === 'faq',
                'highlight-flash': highlightedKbId !== null && highlightedKbId === kb.id,
              }"
              :ref="el => { if (highlightedKbId !== null && highlightedKbId === kb.id && el) highlightedCardRef = el as HTMLElement }"
              role="link"
              tabindex="0"
              @keydown.enter.self.prevent="handleCardClick(kb)"
              @keydown.space.self.prevent="handleCardClick(kb)"
              @click="handleCardClick(kb)"
            >
              <button
                type="button"
                class="kb-favorite-star"
                :class="{ 'is-favorited': isKbFavorited(kb.id) }"
                :aria-label="$t('listSpaceSidebar.favorites')"
                :aria-pressed="isKbFavorited(kb.id)"
                @click.stop="toggleFavoriteKb(kb.id, $event)"
              >
                <t-icon :name="isKbFavorited(kb.id) ? 'star-filled' : 'star'" size="14px" />
              </button>

              <div class="card-header">
                <KbTypeAvatar :type="kb.type" />
                <span class="card-title" :title="kb.name">
                  <span class="card-title-text">{{ kb.name }}</span>
                </span>
                <t-popup
                  :visible="openKbMenuId === kb.id"
                  @visible-change="(visible: boolean) => setOpenKbMenu(kb.id, visible)"
                  overlayClassName="card-more-popup"
                  trigger="click"
                  destroy-on-close
                  placement="bottom-right"
                >
                  <button
                    type="button"
                    :aria-label="$t('common.expand')"
                    class="more-wrap"
                    @click.stop
                    :class="{ 'active-more': openKbMenuId === kb.id }"
                    :aria-expanded="openKbMenuId === kb.id"
                    aria-haspopup="true"
                  >
                    <t-icon name="ellipsis" size="16px" aria-hidden="true" />
                  </button>
                  <template #content>
                    <div class="popup-menu" @click.stop>
                      <div class="popup-menu-item" @click.stop="handleTogglePin(kb)">
                        <t-icon class="menu-icon" :name="kb.is_pinned ? 'pin-filled' : 'pin'" />
                        <span>{{ kb.is_pinned ? $t('knowledgeList.pin.unpin') : $t('knowledgeList.pin.pin') }}</span>
                      </div>
                      <div v-if="canDuplicateKBCard(kb)" class="popup-menu-item" @click.stop="handleDuplicate(kb)">
                        <t-icon class="menu-icon" name="file-copy" />
                        <span>{{ $t('knowledgeList.menu.duplicate') }}</span>
                      </div>
                      <template v-if="canManageKBCard(kb)">
                        <div class="popup-menu-item" @click.stop="handleSettings(kb)">
                          <t-icon class="menu-icon" name="setting" />
                          <span>{{ $t('knowledgeBase.settings') }}</span>
                        </div>
                        <div class="popup-menu-item delete" @click.stop="handleDelete(kb)">
                          <t-icon class="menu-icon" name="delete" />
                          <span>{{ $t('common.delete') }}</span>
                        </div>
                      </template>
                    </div>
                  </template>
                </t-popup>
              </div>

              <div class="card-content">
                <div class="card-description" :class="{ 'is-empty': !kb.description }" :title="kb.description || $t('knowledgeBase.noDescription')">
                  {{ kb.description || $t('knowledgeBase.noDescription') }}
                </div>
              </div>

              <div class="card-bottom">
                <div class="bottom-left">
                  <div class="feature-badges">
                    <t-tooltip
                      :content="kb.type === 'faq' ? $t('knowledgeEditor.basic.typeFAQ') : $t('knowledgeEditor.basic.typeDocument')"
                      placement="top"
                    >
                      <div
                        class="feature-badge is-count"
                        :class="{ 'type-document': (kb.type || 'document') === 'document', 'type-faq': kb.type === 'faq' }"
                      >
                        <t-icon :name="kb.type === 'faq' ? 'chat-bubble-help' : 'file'" size="14px" />
                        <span class="badge-count">{{ kbCountLabel(kb) }}</span>
                        <t-icon v-if="kb.isProcessing" name="loading" size="12px" class="processing-icon" />
                      </div>
                    </t-tooltip>
                    <div v-if="isWikiKb(kb)" class="feature-badge wiki">
                      <KbWikiBadge />
                    </div>
                    <t-tooltip v-if="kb.extract_config?.enabled" :content="$t('knowledgeList.features.knowledgeGraph')" placement="top">
                      <div class="feature-badge kg">
                        <t-icon name="relation" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip
                      v-if="kb.vlm_config?.enabled || (kb.storage_provider_config?.provider && kb.storage_provider_config.provider !== 'local')"
                      :content="$t('knowledgeList.features.multimodal')"
                      placement="top"
                    >
                      <div class="feature-badge multimodal">
                        <t-icon name="image" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip v-if="kb.question_generation_config?.enabled" :content="$t('knowledgeList.features.questionGeneration')" placement="top">
                      <div class="feature-badge question">
                        <t-icon name="help-circle" size="14px" />
                      </div>
                    </t-tooltip>
                    <t-tooltip
                      v-if="(kb.share_count ?? 0) > 0"
                      :content="$t('knowledgeList.sharedToOrgs', { count: kb.share_count ?? 0 })"
                      placement="top"
                    >
                      <div class="feature-badge shared">
                        <t-icon name="share" size="14px" />
                      </div>
                    </t-tooltip>
                  </div>
                </div>
              </div>

              <!-- 底部共享用户头像行 -->
              <KbSharedUsersBar
                :users="sharedMembers.getSharedUsersForKb(kb.id, getDirectOrgIdsForOwnedKb(kb.id))"
                :loading="sharedMembers.isKbSharedUsersLoading(kb.id, getDirectOrgIdsForOwnedKb(kb.id))"
              />
            </div>
          </template>
        </div>

        <!-- 按共享团队筛选：不按权限拆组，仅区分 我创建的 / 团队共享 -->
        <div v-if="spaceSelectionOrgId && spaceKbsLoading" class="kb-list-main-loading">
          <t-loading size="medium" text="" />
        </div>
        <div v-else-if="spaceSelectionOrgId && sortedSpaceKbsList.length > 0" class="kb-card-wrap">
          <template
            v-for="(shared, index) in sortedSpaceKbsList"
            :key="'shared-' + (shared.share_id || `agent-${shared.knowledge_base?.id}-${shared.source_from_agent?.agent_id || ''}`)"
          >
            <div
              v-if="shared.is_mine && index === 0"
              class="kb-section-header"
              role="button"
              tabindex="0"
              :aria-expanded="!isKbSectionCollapsed('mine')"
              @click="toggleKbSection('mine')"
              @keydown.enter.prevent="toggleKbSection('mine')"
              @keydown.space.prevent="toggleKbSection('mine')"
            >
              <t-icon name="user" size="14px" />
              <span>{{ customLabels.sectionMine }}</span>
              <span class="kb-section-count">{{ spaceKbSectionCounts.mine }}</span>
              <t-icon class="kb-section-toggle" :name="isKbSectionCollapsed('mine') ? 'chevron-right' : 'chevron-down'" size="14px" />
            </div>

            <div
              v-if="!shared.is_mine && (index === 0 || sortedSpaceKbsList[index - 1].is_mine)"
              class="kb-section-header"
              role="button"
              tabindex="0"
              :aria-expanded="!isKbSectionCollapsed('teamShared')"
              @click="toggleKbSection('teamShared')"
              @keydown.enter.prevent="toggleKbSection('teamShared')"
              @keydown.space.prevent="toggleKbSection('teamShared')"
            >
              <t-icon name="usergroup" size="14px" />
              <span>{{ customLabels.sectionTeamShared }}</span>
              <span class="kb-section-count">{{ spaceKbSectionCounts.teamShared }}</span>
              <t-icon class="kb-section-toggle" :name="isKbSectionCollapsed('teamShared') ? 'chevron-right' : 'chevron-down'" size="14px" />
            </div>

            <div
              v-show="!isKbSectionCollapsed(spaceKbCustomSectionOf(shared))"
              class="kb-card shared-kb-card"
              :class="{
                'kb-type-document': (shared.knowledge_base.type || 'document') === 'document',
                'kb-type-faq': shared.knowledge_base.type === 'faq',
                'is-shared-editable': !shared.is_mine && resolveSharedPermissionKind(shared.permission) === 'editable',
                'is-shared-readonly': !shared.is_mine && resolveSharedPermissionKind(shared.permission) === 'readonly',
              }"
              role="link"
              tabindex="0"
              @keydown.enter.self.prevent="handleSharedKbClick(shared)"
              @keydown.space.self.prevent="handleSharedKbClick(shared)"
              @click="handleSharedKbClick(shared)"
            >
              <button
                type="button"
                class="kb-favorite-star"
                :class="{ 'is-favorited': isKbFavorited(shared.knowledge_base.id) }"
                :aria-label="$t('listSpaceSidebar.favorites')"
                :aria-pressed="isKbFavorited(shared.knowledge_base.id)"
                @click.stop="toggleFavoriteKb(shared.knowledge_base.id, $event)"
              >
                <t-icon :name="isKbFavorited(shared.knowledge_base.id) ? 'star-filled' : 'star'" size="14px" />
              </button>

              <div class="card-header">
                <KbTypeAvatar :type="shared.knowledge_base.type" />
                <span class="card-title" :title="shared.knowledge_base.name">
                  <span class="card-title-text">{{ shared.knowledge_base.name }}</span>
                </span>
                <t-tooltip v-if="!shared.is_mine" :content="$t('knowledgeList.menu.viewDetails')" placement="top">
                  <button
                    type="button"
                    class="shared-detail-trigger"
                    @click.stop="openSharedDetail(shared)"
                    :aria-label="$t('knowledgeList.menu.viewDetails')"
                  >
                    <t-icon name="info-circle" size="16px" />
                  </button>
                </t-tooltip>
              </div>

              <div class="card-content">
                <div
                  class="card-description"
                  :class="{ 'is-empty': !shared.knowledge_base.description }"
                  :title="shared.knowledge_base.description || $t('knowledgeBase.noDescription')"
                >
                  {{ shared.knowledge_base.description || $t('knowledgeBase.noDescription') }}
                </div>
              </div>

              <div class="card-bottom">
                <div class="bottom-left">
                  <div class="feature-badges">
                    <t-tooltip
                      :content="shared.knowledge_base.type === 'faq' ? $t('knowledgeEditor.basic.typeFAQ') : $t('knowledgeEditor.basic.typeDocument')"
                      placement="top"
                    >
                      <div
                        class="feature-badge is-count"
                        :class="{ 'type-document': (shared.knowledge_base.type || 'document') === 'document', 'type-faq': shared.knowledge_base.type === 'faq' }"
                      >
                        <t-icon :name="shared.knowledge_base.type === 'faq' ? 'chat-bubble-help' : 'file'" size="14px" />
                        <span class="badge-count">{{ kbCountLabel(shared.knowledge_base) }}</span>
                      </div>
                    </t-tooltip>
                    <div v-if="isWikiKb(shared.knowledge_base)" class="feature-badge wiki">
                      <KbWikiBadge />
                    </div>
                  </div>
                </div>
                <div v-if="shared.org_name" class="bottom-right">
                  <t-tooltip :content="shared.org_name" placement="top">
                    <div
                      class="org-source"
                      :class="{ 'is-readonly': !shared.is_mine && resolveSharedPermissionKind(shared.permission) === 'readonly' }"
                    >
                      <t-icon name="usergroup" class="org-source-icon" size="14px" aria-hidden="true" />
                      <span>{{ shared.org_name }}</span>
                    </div>
                  </t-tooltip>
                </div>
              </div>

              <!-- 底部共享用户头像行 + 权限标签 -->
              <KbSharedUsersBar
                :users="sharedMembers.getSharedUsersForKb(shared.knowledge_base.id, [shared.organization_id || spaceSelection])"
                :loading="sharedMembers.isKbSharedUsersLoading(shared.knowledge_base.id, [shared.organization_id || spaceSelection])"
              >
                <template v-if="!shared.is_mine" #extra>
                  <span
                    class="kb-permission-tag"
                    :class="resolveSharedPermissionKind(shared.permission) === 'editable' ? 'is-editable' : 'is-readonly'"
                  >
                    <t-icon :name="resolveSharedPermissionKind(shared.permission) === 'editable' ? 'edit-1' : 'browse'" size="12px" />
                    <span>{{ resolveSharedPermissionKind(shared.permission) === 'editable' ? customLabels.permissionEditable : customLabels.permissionReadonly }}</span>
                  </span>
                </template>
              </KbSharedUsersBar>
            </div>
          </template>
        </div>

        <!-- 全部空状态 -->
        <EmptyState
          v-if="!keyword.trim() && spaceSelection === 'all' && filteredKnowledgeBases.length === 0 && !loading"
          :title="$t('knowledgeList.empty.title')"
          :description="$t('knowledgeList.empty.description')"
        >
          <template #icon><ResourceIcon type="knowledge" :size="32" /></template>
          <t-button
            v-if="authStore.hasRole('contributor')"
            theme="primary"
            class="kb-create-btn"
            data-guide="kb-list-create"
            @click="handleCreateKnowledgeBase"
          >
            <template #icon><t-icon name="folder-add" /></template>
            {{ $t('knowledgeList.create') }}
          </t-button>
        </EmptyState>

        <!-- 收藏空状态 -->
        <EmptyState
          v-if="!keyword.trim() && spaceSelection === 'favorites' && filteredKnowledgeBases.length === 0 && !loading"
          icon="star"
          :title="$t('knowledgeList.empty.favoritesTitle')"
          :description="$t('knowledgeList.empty.favoritesDescription')"
        />

        <!-- 最近空状态 -->
        <EmptyState
          v-if="!keyword.trim() && spaceSelection === 'recents' && filteredKnowledgeBases.length === 0 && !loading"
          icon="history"
          :title="$t('knowledgeList.empty.recentsTitle')"
          :description="$t('knowledgeList.empty.recentsDescription')"
        />

        <!-- 我创建的空状态 -->
        <EmptyState
          v-if="!keyword.trim() && spaceSelection === 'mine' && myCreatedKbs.length === 0 && !loading"
          :title="$t('knowledgeList.empty.title')"
          :description="$t('knowledgeList.empty.description')"
        >
          <template #icon><ResourceIcon type="knowledge" :size="32" /></template>
          <t-button
            v-if="authStore.hasRole('contributor')"
            theme="primary"
            class="kb-create-btn"
            data-guide="kb-list-create"
            @click="handleCreateKnowledgeBase"
          >
            <template #icon><t-icon name="folder-add" /></template>
            {{ $t('knowledgeList.create') }}
          </t-button>
        </EmptyState>

        <!-- 共享团队空状态 -->
        <EmptyState
          v-if="!keyword.trim() && spaceSelectionOrgId && !spaceKbsLoading && spaceKbsList.length === 0"
          :title="$t('knowledgeList.empty.sharedTitle')"
          :description="$t('knowledgeList.empty.sharedDescription')"
        >
          <template #icon><ResourceIcon type="knowledge" :size="32" /></template>
        </EmptyState>
      </div>
    </div>

    <!-- 知识库编辑器（创建/编辑统一组件） -->
    <KnowledgeBaseEditorModal
      :visible="uiStore.showKBEditorModal"
      :mode="uiStore.kbEditorMode"
      :kb-id="uiStore.currentKBId || undefined"
      :initial-type="uiStore.kbEditorType"
      @update:visible="(val) => val ? null : uiStore.closeKBEditor()"
      @success="handleKBEditorSuccess"
    />

    <!-- 右侧：共享知识库详情面板 -->
    <Teleport to="body">
      <Transition name="shared-detail-drawer">
        <div
          v-if="sharedDetailPanelVisible && currentSharedKbForDetail"
          class="shared-detail-drawer-overlay"
          @click.self="closeSharedDetailPanel"
        >
          <div class="shared-detail-drawer">
            <div class="shared-detail-drawer-header">
              <h3 class="shared-detail-drawer-title">{{ $t('knowledgeList.detail.title') }}</h3>
              <button
                type="button"
                class="shared-detail-drawer-close"
                @click="closeSharedDetailPanel"
                :aria-label="$t('general.close')"
              >
                <t-icon name="close" size="20px" />
              </button>
            </div>
            <div class="shared-detail-drawer-body">
              <div class="shared-detail-row">
                <span class="shared-detail-label">{{ $t('knowledgeBase.name') }}</span>
                <span class="shared-detail-value">{{ currentSharedKbForDetail.knowledge_base.name }}</span>
              </div>
              <div class="shared-detail-row">
                <span class="shared-detail-label">{{ $t('knowledgeList.detail.sourceType') }}</span>
                <span class="shared-detail-value shared-detail-source-type">
                  {{ currentSharedKbForDetail.source_from_agent ? $t('knowledgeList.detail.sourceTypeAgent') : $t('knowledgeList.detail.sourceTypeKbShare') }}
                </span>
              </div>
              <div class="shared-detail-row">
                <span class="shared-detail-label">
                  {{ currentSharedKbForDetail.source_from_agent ? $t('knowledgeList.detail.sourceFromAgent') : $t('knowledgeList.detail.sourceOrg') }}
                </span>
                <span class="shared-detail-value shared-detail-org">
                  <img src="@/assets/img/organization-green.svg" class="shared-detail-org-icon" alt="" aria-hidden="true" />
                  {{ currentSharedKbForDetail.source_from_agent ? currentSharedKbForDetail.source_from_agent.agent_name : currentSharedKbForDetail.org_name }}
                </span>
              </div>
              <div v-if="currentSharedKbForDetail.source_from_agent" class="shared-detail-row">
                <span class="shared-detail-label">{{ $t('knowledgeList.detail.agentKbStrategy') }}</span>
                <span class="shared-detail-value">
                  {{ agentKbStrategyText(currentSharedKbForDetail.source_from_agent?.kb_selection_mode ?? '') }}
                </span>
              </div>
              <div class="shared-detail-row">
                <span class="shared-detail-label">{{ $t('knowledgeList.detail.sharedAt') }}</span>
                <span class="shared-detail-value">{{ formatStringDate(new Date(currentSharedKbForDetail.shared_at)) }}</span>
              </div>
              <div class="shared-detail-row">
                <span class="shared-detail-label">{{ $t('knowledgeList.detail.myPermission') }}</span>
                <t-tag
                  size="small"
                  :theme="currentSharedKbForDetail.permission === 'admin' ? 'primary' : currentSharedKbForDetail.permission === 'editor' ? 'warning' : 'default'"
                >
                  {{ $t(`organization.role.${currentSharedKbForDetail.permission}`) }}
                </t-tag>
              </div>
            </div>
            <div class="shared-detail-drawer-footer">
              <t-button theme="default" variant="outline" @click="closeSharedDetailPanel">
                {{ $t('common.close') }}
              </t-button>
              <t-button theme="primary" class="go-to-kb-btn" @click="goToSharedKbFromPanel">
                <t-icon name="browse" />
                {{ $t('knowledgeList.detail.goToKb') }}
              </t-button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <ContextualGuide tour="kbList" :when="showKbListContextualGuide" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { MessagePlugin, Icon as TIcon } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import ResourceIcon from '@/components/icons/ResourceIcon.vue'
import ResourceOriginBadge from '@/components/ResourceOriginBadge.vue'
import ResourceSortControl from '@/components/ResourceSortControl.vue'
import ContextualGuide from '@/components/ContextualGuide.vue'
import { useConfirmDelete } from '@/components/settings/useConfirmDelete'
import { deleteKnowledgeBase, duplicateKnowledgeBase, togglePinKnowledgeBase } from '@/api/knowledge-base'
import {
  listOrganizationSharedKnowledgeBases,
  type OrganizationSharedKnowledgeBaseItem,
  type SharedKnowledgeBase,
  type SourceFromAgentInfo,
} from '@/api/organization'
import { useChatResourcesStore } from '@/stores/chatResources'
import { useUIStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useOrganizationStore } from '@/stores/organization'
import { formatStringDate } from '@/utils/index'
import { matchesResourceQuery } from '@/utils/resourceListSearch'
import { permissionCanManageKB } from '@/utils/kbPermission'
import { useAssistantDataChange } from '@/utils/assistantDataChange'
import {
  DEFAULT_RESOURCE_SORT,
  sortResourcesWithinGroups,
  type ResourceSortAccessors,
  type ResourceSortValue,
} from '@/utils/resourceSorting'
import { isContextualGuideDone, markContextualGuideDone } from '@/config/contextualGuides'
import { useTenantModelReadiness } from '@/composables/useTenantModelReadiness'
import { useListUrlState } from '@/composables/useListUrlState'
import { useResourcePins } from '@/composables/useResourcePins'
import type { OwnedKnowledgeBase, SharedKnowledgeBaseLike } from '../kbListMerge'
import KnowledgeBaseEditorModal from '../KnowledgeBaseEditorModal.vue'
import KbWikiBadge from '../components/KbWikiBadge.vue'
import KbTypeAvatar from '../components/KbTypeAvatar.vue'
import CustomKbToolbar from './CustomKbToolbar.vue'
import KbSharedUsersBar from './KbSharedUsersBar.vue'
import { getCustomKbLabels } from './customLabels'
import {
  isMyCreatedKb,
  kbCustomSectionOf,
  mergeCustomAllScopeKbs,
  resolveSharedPermissionKind,
  spaceKbCustomSectionOf,
  type CustomKbSectionKey,
} from './kbListGrouping'
import { sanitizeSharedUserName, useKbSharedMembers } from './useKbSharedMembers'

interface KB {
  id: string
  name: string
  description?: string
  updated_at?: string
  created_at?: string
  pinned_at?: string
  embedding_model_id?: string
  summary_model_id?: string
  type?: 'document' | 'faq'
  vlm_config?: { enabled?: boolean; model_id?: string }
  extract_config?: { enabled?: boolean }
  storage_provider_config?: { provider?: string }
  storage_config?: { provider?: string; bucket_name?: string }
  question_generation_config?: { enabled?: boolean; question_count?: number }
  knowledge_count?: number
  chunk_count?: number
  isProcessing?: boolean
  processing_count?: number
  share_count?: number
  is_pinned?: boolean
  creator_id?: string
  creator_name?: string
}

const router = useRouter()
const route = useRoute()
const uiStore = useUIStore()
const authStore = useAuthStore()
const orgStore = useOrganizationStore()
const chatResources = useChatResourcesStore()
const { loaded: modelsReadyLoaded, isReadyForDocumentKb } = useTenantModelReadiness()
const { t, locale } = useI18n()
const customLabels = computed(() => getCustomKbLabels(locale.value))

const selectedResourceSort = ref<ResourceSortValue>(DEFAULT_RESOURCE_SORT)
const { scope: spaceSelection, creator: creatorFilter, query: keyword } = useListUrlState({
  defaultScope: 'all',
  defaultCreator: 'all',
})
const pins = useResourcePins()
const sharedMembers = useKbSharedMembers()
const confirmDelete = useConfirmDelete()

const flatKnowledgeBaseSortAccessors: ResourceSortAccessors<any> = {
  getName: (item) => item?.name,
  getUpdatedAt: (item) => item?.updated_at ?? item?.shared_at,
  getCreatedAt: (item) => item?.created_at ?? item?.shared_at,
}

const sharedKnowledgeBaseSortAccessors: ResourceSortAccessors<OrganizationSharedKnowledgeBaseItem> = {
  getName: (item) => item.knowledge_base?.name,
  getUpdatedAt: (item) => item.knowledge_base?.updated_at ?? item.shared_at,
  getCreatedAt: (item) => item.knowledge_base?.created_at ?? item.shared_at,
}

const kbs = ref<KB[]>([])
const loading = ref(false)
const openKbMenuId = ref<string | null>(null)
const highlightedKbId = ref<string | null>(null)
const highlightedCardRef = ref<HTMLElement | null>(null)
let uploadRefreshTimer: ReturnType<typeof setTimeout> | null = null

const sharedKbs = computed<SharedKnowledgeBase[]>(() => orgStore.sharedKnowledgeBases || [])

const RESERVED_SCOPES = new Set(['all', 'mine', 'favorites', 'recents'])
const spaceSelectionOrgId = computed(() => {
  const s = spaceSelection.value
  return !!s && !RESERVED_SCOPES.has(s)
})

const spaceKbsList = ref<OrganizationSharedKnowledgeBaseItem[]>([])
const spaceKbsLoading = ref(false)
const spaceCountByOrg = ref<Record<string, number>>({})

const sharedCountByOrg = computed<Record<string, number>>(() => {
  const map: Record<string, number> = {}
  sharedKbs.value.forEach((s) => {
    const id = s.organization_id
    if (!id) return
    map[id] = (map[id] || 0) + 1
  })
  ;(orgStore.organizations || []).forEach((org) => {
    if (map[org.id] === undefined) map[org.id] = 0
  })
  return map
})

const effectiveSharedCountByOrg = computed<Record<string, number>>(() => {
  const merged = { ...sharedCountByOrg.value }
  Object.keys(spaceCountByOrg.value).forEach((orgId) => {
    merged[orgId] = spaceCountByOrg.value[orgId]
  })
  return merged
})

// 合并去重后的全部知识库（保留所有关联团队 ID，用于共享头像聚合）
const allMergedKbs = computed<any[]>(() =>
  mergeCustomAllScopeKbs(
    kbs.value as unknown as OwnedKnowledgeBase[],
    sharedKbs.value as unknown as Array<SharedKnowledgeBaseLike & { organization_id?: string }>,
    authStore.user?.id,
    authStore.hasRole('admin'),
  ),
)

const allKnowledgeBasesCount = computed(() => allMergedKbs.value.length)

// 「我创建的」Tab 仅包含当前用户创建的知识库（Lite 模式回退为全部本空间）
const myCreatedKbs = computed<KB[]>(() => {
  if (authStore.isLiteMode) return kbs.value
  return kbs.value.filter((kb) => isMyCreatedKb(kb, authStore.user?.id))
})

const directOrgIdsByKbId = computed<Map<string, string[]>>(() => {
  const map = new Map<string, string[]>()
  for (const item of allMergedKbs.value) {
    if (Array.isArray(item.shared_org_ids) && item.shared_org_ids.length > 0) {
      map.set(item.id, item.shared_org_ids)
    }
  }
  return map
})

function getDirectOrgIdsForOwnedKb(kbId: string): string[] {
  return directOrgIdsByKbId.value.get(kbId) ?? []
}

const kbResourceIndex = computed(() => {
  const map = new Map<string, any>()
  for (const item of allMergedKbs.value) {
    map.set(item.id, item)
  }
  return map
})

const favoritesList = computed(() =>
  pins.favorites.value
    .filter((e) => e.type === 'kb')
    .map((e) => {
      const entry = kbResourceIndex.value.get(e.id)
      return entry ? { ...entry, _pinTs: e.ts } : null
    })
    .filter((x): x is NonNullable<typeof x> => x !== null),
)

const recentsList = computed(() =>
  pins.recents.value
    .filter((e) => e.type === 'kb')
    .map((e) => {
      const entry = kbResourceIndex.value.get(e.id)
      return entry ? { ...entry, _pinTs: e.ts } : null
    })
    .filter((x): x is NonNullable<typeof x> => x !== null),
)

const kbFavoritesCount = computed(() => favoritesList.value.length)
const kbRecentsCount = computed(() => recentsList.value.length)

// 分组折叠状态：仅 置顶 / 我创建的 / 团队共享 三类
const collapsedKbSections = ref<Set<CustomKbSectionKey>>(new Set())
const isKbSectionCollapsed = (key: CustomKbSectionKey) => {
  if (authStore.isLiteMode && key === 'mine') return false
  return collapsedKbSections.value.has(key)
}
const toggleKbSection = (key: CustomKbSectionKey) => {
  const next = new Set(collapsedKbSections.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  collapsedKbSections.value = next
}

const kbSectionOf = (kb: any): CustomKbSectionKey => kbCustomSectionOf(kb, authStore.user?.id)

const unsearchedSortedMineKbs = computed<KB[]>(() =>
  sortResourcesWithinGroups(
    myCreatedKbs.value,
    selectedResourceSort.value,
    (kb) => (kb.is_pinned ? 'pinned' : 'mine'),
    ['pinned', 'mine'],
    flatKnowledgeBaseSortAccessors,
  ),
)
const sortedMineKbs = computed(() =>
  unsearchedSortedMineKbs.value.filter((item) => matchesResourceQuery(item, keyword.value)),
)

// 团队筛选视角：不再按权限拆组，仅按 我创建的 -> 团队共享 排序
const unsearchedSortedSpaceKbsList = computed(() =>
  sortResourcesWithinGroups(
    spaceKbsList.value,
    selectedResourceSort.value,
    (item) => spaceKbCustomSectionOf(item),
    ['mine', 'teamShared'],
    sharedKnowledgeBaseSortAccessors,
  ),
)
const sortedSpaceKbsList = computed(() =>
  unsearchedSortedSpaceKbsList.value.filter((item) => matchesResourceQuery(item.knowledge_base, keyword.value)),
)

const unsearchedFilteredKnowledgeBases = computed(() => {
  if (spaceSelection.value === 'favorites') {
    return sortResourcesWithinGroups(
      favoritesList.value,
      selectedResourceSort.value,
      kbSectionOf,
      ['pinned', 'mine', 'teamShared'],
      flatKnowledgeBaseSortAccessors,
    )
  }
  if (spaceSelection.value === 'recents') {
    return sortResourcesWithinGroups(
      recentsList.value,
      selectedResourceSort.value,
      kbSectionOf,
      ['pinned', 'mine', 'teamShared'],
      flatKnowledgeBaseSortAccessors,
    )
  }
  if (spaceSelection.value !== 'all') {
    return []
  }
  return sortResourcesWithinGroups(
    allMergedKbs.value,
    selectedResourceSort.value,
    kbSectionOf,
    ['pinned', 'mine', 'teamShared'],
    flatKnowledgeBaseSortAccessors,
  )
})

const filteredKnowledgeBases = computed(() =>
  unsearchedFilteredKnowledgeBases.value.filter((item) => matchesResourceQuery(item, keyword.value)),
)

const emptyKbCounts = (): Record<CustomKbSectionKey, number> => ({
  pinned: 0,
  mine: 0,
  teamShared: 0,
})

const filteredKbSectionCounts = computed<Record<CustomKbSectionKey, number>>(() => {
  const c = emptyKbCounts()
  filteredKnowledgeBases.value.forEach((kb) => { c[kbSectionOf(kb)]++ })
  return c
})

const mineKbSectionCounts = computed<Record<CustomKbSectionKey, number>>(() => {
  const c = emptyKbCounts()
  sortedMineKbs.value.forEach((kb) => { c[kb.is_pinned ? 'pinned' : 'mine']++ })
  return c
})

const spaceKbSectionCounts = computed<Record<CustomKbSectionKey, number>>(() => {
  const c = emptyKbCounts()
  sortedSpaceKbsList.value.forEach((shared) => { c[spaceKbCustomSectionOf(shared)]++ })
  return c
})

const showKbListEmpty = computed(() => {
  if (loading.value || keyword.value.trim()) return false
  if (!authStore.hasRole('contributor')) return false
  if (spaceSelection.value === 'all' && filteredKnowledgeBases.value.length === 0) return true
  if (spaceSelection.value === 'mine' && myCreatedKbs.value.length === 0) return true
  return false
})

const showKbListContextualGuide = computed(
  () => showKbListEmpty.value && !uiStore.showKBEditorModal,
)

const applyKbListData = (data: any[]) => {
  kbs.value = data.map((kb: any) => ({
    ...kb,
    updated_at: kb.updated_at ? formatStringDate(new Date(kb.updated_at)) : '',
    isProcessing: kb.is_processing || false,
    processing_count: kb.processing_count || 0,
  }))
}

const syncSharedMembersForVisibleList = (force = false) => {
  const orgIds: string[] = []
  sharedKbs.value.forEach((s) => {
    if (s.organization_id) orgIds.push(s.organization_id)
  })
  if (spaceSelectionOrgId.value) {
    orgIds.push(spaceSelection.value)
  }
  void sharedMembers.syncForKnowledgeBases(kbs.value, orgIds, { force })
}

const fetchList = (force = false) => {
  loading.value = true
  return Promise.all([
    chatResources.fetchKnowledgeBasesForList({ creator: creatorFilter.value }, force).then(applyKbListData),
    orgStore.fetchSharedKnowledgeBases({ force }),
    orgStore.fetchOrganizations({ force }),
  ])
    .finally(() => {
      loading.value = false
    })
    .then(() => {
      const counts = orgStore.resourceCounts?.knowledge_bases?.by_organization
      if (counts) spaceCountByOrg.value = { ...counts }
      syncSharedMembersForVisibleList(force)
    })
}

watch(
  spaceSelection,
  (val) => {
    if (val === 'shared') {
      spaceSelection.value = 'all'
      return
    }
    if (val === 'all' || val === 'mine' || val === 'favorites' || val === 'recents' || !val) {
      spaceKbsList.value = []
      return
    }
    spaceKbsLoading.value = true
    void sharedMembers.ensureOrgMembers(val)
    listOrganizationSharedKnowledgeBases(val)
      .then((res) => {
        if (res.success && res.data) {
          spaceKbsList.value = res.data
          spaceCountByOrg.value = { ...spaceCountByOrg.value, [val]: res.data.length }
          const extraOrgIds = res.data
            .map((item) => item.organization_id)
            .filter((id): id is string => !!id)
          extraOrgIds.forEach((id) => { void sharedMembers.ensureOrgMembers(id) })
        } else {
          spaceKbsList.value = []
        }
      })
      .finally(() => {
        spaceKbsLoading.value = false
      })
  },
  { immediate: true },
)

watch(creatorFilter, () => {
  fetchList(true)
})

let settleTimer: ReturnType<typeof setTimeout> | undefined
useAssistantDataChange(
  (changes) => {
    void fetchList(true)
    if (changes.some((change) => ['knowledge.delete', 'knowledge.batch_delete', 'knowledge.move'].includes(change.operation))) {
      clearTimeout(settleTimer)
      settleTimer = setTimeout(() => {
        void fetchList(true)
      }, 5000)
    }
  },
  { areas: ['knowledge_base', 'knowledge', 'faq'] },
)
onUnmounted(() => clearTimeout(settleTimer))

onMounted(() => {
  fetchList().then(() => {
    const highlightKbId = route.query.highlightKbId as string
    if (highlightKbId) {
      triggerHighlightFlash(highlightKbId)
      const { highlightKbId: _drop, ...rest } = route.query
      router.replace({ query: rest })
    }
  })

  window.addEventListener('knowledgeFileUploaded', handleUploadFinishedEvent as EventListener)
})

onUnmounted(() => {
  window.removeEventListener('knowledgeFileUploaded', handleUploadFinishedEvent as EventListener)
  if (uploadRefreshTimer) {
    clearTimeout(uploadRefreshTimer)
    uploadRefreshTimer = null
  }
})

watch(
  () => route.query.highlightKbId,
  (newKbId) => {
    if (newKbId && typeof newKbId === 'string' && kbs.value.length > 0) {
      triggerHighlightFlash(newKbId)
      const { highlightKbId: _drop, ...rest } = route.query
      router.replace({ query: rest })
    }
  },
)

function setOpenKbMenu(id: string, visible: boolean) {
  if (visible) openKbMenuId.value = id
  else if (openKbMenuId.value === id) openKbMenuId.value = null
}

function kbCountLabel(kb: { type?: string; chunk_count?: number; knowledge_count?: number }): string {
  const isFaq = kb.type === 'faq'
  const count = (isFaq ? kb.chunk_count : kb.knowledge_count) ?? '—'
  return t(isFaq ? 'mentionDetail.faqCount' : 'knowledgeBase.documentCount', { count })
}

function canManageKBCard(kb: KB): boolean {
  const sharePermission = (kb as any).permission as string | undefined
  if (sharePermission) return permissionCanManageKB(sharePermission)
  if ((kb as any).isMine === false) return false
  const userId = authStore.user?.id || ''
  if (kb.creator_id && userId && kb.creator_id === userId && authStore.hasRole('contributor')) return true
  return authStore.hasRole('admin')
}

function canDuplicateKBCard(kb: any): boolean {
  return authStore.hasRole('contributor') && kb.isMine !== false
}

const handleSettings = (kb: KB) => {
  openKbMenuId.value = null
  goSettings(kb.id)
}

const handleSettingsById = (id: string) => {
  openKbMenuId.value = null
  goSettings(id)
}

const handleDelete = (kb: KB) => {
  openKbMenuId.value = null
  requestDelete(kb)
}

const handleDeleteById = (id: string) => {
  openKbMenuId.value = null
  const kb = kbs.value.find((k) => k.id === id)
  if (kb) requestDelete(kb)
}

const handleTogglePin = async (kb: KB) => {
  openKbMenuId.value = null
  await togglePinById(kb.id)
}

const handleTogglePinById = async (id: string) => {
  openKbMenuId.value = null
  await togglePinById(id)
}

const togglePinById = async (id: string) => {
  try {
    const res: any = await togglePinKnowledgeBase(id)
    if (res.success) {
      MessagePlugin.success(
        res.data.is_pinned ? t('knowledgeList.pin.pinSuccess') : t('knowledgeList.pin.unpinSuccess'),
      )
      fetchList(true)
    }
  } catch {
    MessagePlugin.error(t('knowledgeList.pin.failed'))
  }
}

const handleDuplicate = async (kb: KB) => {
  openKbMenuId.value = null
  await duplicateKB(kb.id)
}

const handleDuplicateById = async (id: string) => {
  openKbMenuId.value = null
  await duplicateKB(id)
}

const duplicateKB = async (id: string) => {
  try {
    const res: any = await duplicateKnowledgeBase(id)
    if (res?.success) {
      const newKbId = res.data?.target_id || res.data?.knowledge_base?.id
      MessagePlugin.success(t('knowledgeList.messages.duplicateSuccess'))
      await fetchList(true)
      if (newKbId) {
        triggerHighlightFlash(newKbId)
      }
    } else {
      MessagePlugin.error(res?.message || t('knowledgeList.messages.duplicateFailed'))
    }
  } catch (e: any) {
    MessagePlugin.error(e?.message || t('knowledgeList.messages.duplicateFailed'))
  }
}

const handleSharedKbClick = (sharedKb: SharedKnowledgeBase) => {
  pins.touchRecent('kb', sharedKb.knowledge_base.id)
  router.push(`/platform/knowledge-bases/${sharedKb.knowledge_base.id}`)
}

const handleSharedKbClickFromAll = (kb: any) => {
  pins.touchRecent('kb', kb.id)
  router.push(`/platform/knowledge-bases/${kb.id}`)
}

type SharedKbDetailItem = SharedKnowledgeBase & { is_mine?: boolean; source_from_agent?: SourceFromAgentInfo }
const sharedDetailPanelVisible = ref(false)
const currentSharedKbForDetail = ref<SharedKbDetailItem | null>(null)

const closeSharedDetailPanel = () => {
  sharedDetailPanelVisible.value = false
  currentSharedKbForDetail.value = null
}

const openSharedDetailFromAll = (kb: any) => {
  const sharedKb = sharedKbs.value.find((s) => s.knowledge_base.id === kb.id)
  if (sharedKb) {
    currentSharedKbForDetail.value = sharedKb
    sharedDetailPanelVisible.value = true
  }
}

const openSharedDetail = (sharedKb: SharedKbDetailItem) => {
  currentSharedKbForDetail.value = sharedKb
  sharedDetailPanelVisible.value = true
}

const agentKbStrategyText = (mode: string) => {
  if (mode === 'all') return t('knowledgeList.detail.agentKbStrategyAll')
  if (mode === 'selected') return t('knowledgeList.detail.agentKbStrategySelected')
  return t('knowledgeList.detail.agentKbStrategyNone')
}

const goToSharedKbFromPanel = () => {
  if (currentSharedKbForDetail.value) {
    router.push(`/platform/knowledge-bases/${currentSharedKbForDetail.value.knowledge_base.id}`)
    closeSharedDetailPanel()
  }
}

const requestDelete = (kb: KB) => {
  confirmDelete({
    title: t('knowledgeList.delete.confirmTitle'),
    body: t('knowledgeList.delete.confirmMessage', { name: kb.name }),
    onConfirm: async () => {
      try {
        const res: any = await deleteKnowledgeBase(kb.id)
        if (res.success) {
          MessagePlugin.success(t('knowledgeList.messages.deleted'))
          fetchList(true)
        } else {
          MessagePlugin.error(res.message || t('knowledgeList.messages.deleteFailed'))
        }
      } catch (e: any) {
        MessagePlugin.error(e?.message || t('knowledgeList.messages.deleteFailed'))
      }
    },
  })
}

const isInitialized = (kb: KB) => {
  if (!kb.summary_model_id || kb.summary_model_id === '') return false
  const strategy = (kb as any).indexing_strategy
  const needsEmbedding = !strategy || strategy.vector_enabled || strategy.keyword_enabled
  if (needsEmbedding && (!kb.embedding_model_id || kb.embedding_model_id === '')) return false
  return true
}

const isWikiKb = (kb: unknown) =>
  !!(kb as { indexing_strategy?: { wiki_enabled?: boolean } } | null | undefined)?.indexing_strategy?.wiki_enabled

const hasUninitializedKbs = computed(() => kbs.value.some((kb) => !isInitialized(kb)))

const handleCardClick = (kb: KB) => {
  pins.touchRecent('kb', kb.id)
  if (isInitialized(kb)) {
    goDetail(kb.id)
  } else {
    goSettings(kb.id)
  }
}

const toggleFavoriteKb = (kbId: string, evt?: Event) => {
  evt?.stopPropagation()
  pins.toggleFavorite('kb', kbId)
}
const isKbFavorited = (kbId: string) => pins.isFavorite('kb', kbId)

const goDetail = (id: string) => {
  router.push(`/platform/knowledge-bases/${id}`)
}

const goSettings = (id: string) => {
  uiStore.openKBSettings(id)
}

const handleCreateKnowledgeBase = () => {
  markContextualGuideDone('kbList')
  const initialSection =
    modelsReadyLoaded.value && !isReadyForDocumentKb.value ? 'models' : undefined
  uiStore.openCreateKB('document', initialSection)
}

const handleKBEditorSuccess = (kbId: string) => {
  const shouldOpenDetailForUploadGuide = !isContextualGuideDone('kbDetail')
  chatResources.invalidateKnowledgeBaseDetail(kbId)
  fetchList(true).then(() => {
    if (shouldOpenDetailForUploadGuide && kbId && !uiStore.showKBEditorModal) {
      goDetail(kbId)
    }
    if (route.query.highlightKbId === kbId) {
      triggerHighlightFlash(kbId)
      const { highlightKbId: _drop, ...rest } = route.query
      router.replace({ query: rest })
    }
  })
}

const triggerHighlightFlash = (kbId: string) => {
  highlightedKbId.value = kbId
  nextTick(() => {
    if (highlightedCardRef.value) {
      highlightedCardRef.value.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      })
    }
    setTimeout(() => {
      highlightedKbId.value = null
    }, 3000)
  })
}

const handleUploadFinishedEvent = (event: Event) => {
  const detail = (event as CustomEvent<{ kbId?: string | number; settled?: boolean }>).detail
  if (!detail?.kbId || detail.settled === false) return
  if (uploadRefreshTimer) clearTimeout(uploadRefreshTimer)
  uploadRefreshTimer = setTimeout(() => {
    fetchList(true)
    uploadRefreshTimer = null
  }, 800)
}

const visibleResultCount = computed(() =>
  spaceSelection.value === 'mine'
    ? sortedMineKbs.value.length
    : spaceSelectionOrgId.value
      ? sortedSpaceKbsList.value.length
      : filteredKnowledgeBases.value.length,
)

watch(keyword, () => {
  collapsedKbSections.value = new Set()
})
</script>

<style scoped lang="less">
@import (reference) '@/components/css/resource-card.less';

.kb-list-container {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
}

.kb-list-content {
  .resource-list-content();
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding-right: 28px;

  .header-title {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: var(--td-text-color-primary);
    font-family: var(--app-font-family);
    font-size: var(--app-text-4xl);
    font-weight: 600;
    line-height: 32px;
  }
}

.kb-list-main {
  .resource-list-main();
}

.kb-list-main-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  padding: 12px;
  background: var(--td-bg-color-container);
}

.header-subtitle {
  margin: 0;
  color: var(--td-text-color-placeholder);
  font-family: var(--app-font-family);
  font-size: var(--app-text-base);
  font-weight: 400;
  line-height: 20px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.header-action-btn {
  padding: 0;
  min-width: 28px;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--td-bg-color-secondarycontainer);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  color: var(--td-text-color-secondary);
  cursor: pointer;
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--td-bg-color-container) 72%, transparent);
  transition: background var(--app-motion-base), border-color var(--app-motion-base), color var(--app-motion-base);

  &:hover {
    background: var(--td-bg-color-secondarycontainer);
    border-color: var(--td-component-stroke);
    color: var(--td-text-color-primary);
  }

  :deep(.t-icon),
  :deep(.btn-icon-wrapper) {
    color: var(--td-brand-color);
  }
}

.org-source {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  background: color-mix(in srgb, var(--td-brand-color) 6%, transparent);
  border-radius: var(--app-radius-sm);
  font-size: var(--app-text-sm);
  line-height: 1.4;
  color: var(--td-text-color-secondary);
  max-width: 140px;
  transition: background-color var(--app-motion-fast) ease;

  &.is-readonly {
    background: color-mix(in srgb, var(--td-text-color-primary) 5%, transparent);
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;
  }

  .org-source-icon {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    vertical-align: middle;
  }

  .t-icon {
    color: inherit;
    flex-shrink: 0;
  }
}

.warning-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  margin-bottom: 20px;
  background: var(--td-warning-color-light);
  border: 1px solid var(--td-warning-color-focus);
  border-radius: var(--app-radius-sm);
  color: var(--td-warning-color);
  font-family: var(--app-font-family);
  font-size: var(--app-text-base);

  .t-icon {
    color: var(--td-warning-color);
    flex-shrink: 0;
  }
}

.kb-card-wrap {
  .resource-card-grid();
}

.kb-section-header {
  .resource-section-header();
}

.kb-card {
  --kb-card-surface: var(--td-bg-color-container);
  .resource-card();
  .resource-card-footer();
  background: var(--kb-card-surface);

  // 可编辑共享卡片：清晰白底 + 实线边框，hover 轻品牌色边框反馈
  &.is-shared-editable {
    --kb-card-surface: var(--td-bg-color-container);
    border-style: solid;

    @media (hover: hover) and (pointer: fine) {
      &:hover {
        border-color: color-mix(in srgb, var(--td-brand-color) 42%, var(--td-component-stroke));
      }
    }
  }

  // 只读共享卡片：柔和浅灰底 + 弱化虚线边框，hover 保持清晰可读
  &.is-shared-readonly {
    --kb-card-surface: color-mix(in srgb, var(--td-bg-color-secondarycontainer) 78%, var(--td-bg-color-container));
    border-style: dashed;
    border-color: var(--td-component-border);

    .card-title {
      color: var(--td-text-color-secondary);
    }

    @media (hover: hover) and (pointer: fine) {
      &:hover {
        border-color: var(--td-text-color-placeholder);
        .card-title {
          color: var(--td-text-color-primary);
        }
      }
    }
  }

  :deep(.kb-type-avatar) {
    width: 16px;
    height: 16px;
    background: transparent;
    color: var(--td-text-color-secondary);
    transition: color var(--app-motion-fast);
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover :deep(.kb-type-avatar) {
      --kb-icon-transform: translateY(-1px) scale(1.12);
    }
    &:hover :deep(.kb-type-avatar.is-document) {
      --kb-folder-open-angle: -65deg;
      --kb-folder-paper-offset: -4px;
      --kb-folder-paper-opacity: 1;
    }
    &:hover :deep(.kb-type-avatar.is-faq) {
      --kb-faq-question-transform: translateY(-1px) rotate(10deg) scale(1.12);
    }
  }

  &:hover,
  &:focus-visible,
  &:has(:focus-visible) {
    :deep(.kb-type-avatar) {
      color: var(--td-text-color-primary);
    }
  }

  .card-description {
    font-size: var(--app-text-md);
    line-height: 20px;

    &.is-empty {
      font-size: var(--app-text-sm);
    }
  }

  .card-bottom {
    border-top: 0;
    padding-top: 4px;
  }

  :deep(.resource-origin-badge) {
    background: transparent;
    color: var(--td-text-color-secondary);
    font-weight: 400;
  }

  &.uninitialized {
    opacity: 0.9;
  }

  .kb-favorite-star {
    .resource-favorite-button();
    right: 8px;
  }

  &:has(.kb-favorite-star) {
    .more-wrap,
    .shared-detail-trigger {
      right: 38px;
    }
  }

  .kb-favorite-star:not(.is-favorited),
  .more-wrap,
  .shared-detail-trigger {
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--app-motion-fast), background var(--app-motion-fast);
  }

  &:hover,
  &:focus-visible,
  &:has(:focus-visible) {
    .kb-favorite-star,
    .more-wrap,
    .shared-detail-trigger {
      opacity: 1;
      pointer-events: auto;
    }
  }

  .more-wrap.active-more {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: none) {
    .kb-favorite-star,
    .more-wrap,
    .shared-detail-trigger {
      opacity: 1;
      pointer-events: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :deep(.kb-type-avatar) {
      transition: none;
    }
    .kb-favorite-star,
    .more-wrap,
    .shared-detail-trigger {
      transition: none;
    }
  }
}

.kb-permission-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--app-radius-xs, 4px);
  font-size: var(--app-text-xs);
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  user-select: none;

  &.is-editable {
    color: var(--td-brand-color);
    background: color-mix(in srgb, var(--td-brand-color) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--td-brand-color) 24%, transparent);
  }

  &.is-readonly {
    color: var(--td-text-color-secondary);
    background: color-mix(in srgb, var(--td-text-color-primary) 6%, transparent);
    border: 1px solid color-mix(in srgb, var(--td-component-border) 80%, transparent);
  }
}

.skeleton-users-row {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid color-mix(in srgb, var(--td-component-stroke) 65%, transparent);
}

.bottom-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.bottom-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.feature-badge {
  .resource-feature-badge();

  .processing-icon {
    animation: wk-spin 1s linear infinite;
  }
}

@keyframes highlightFlash {
  0% {
    border-color: var(--td-brand-color);
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--td-brand-color) 40%, transparent);
    transform: scale(1);
  }
  50% {
    border-color: var(--td-brand-color);
    box-shadow: 0 0 0 8px color-mix(in srgb, var(--td-brand-color) 0%, transparent);
    transform: scale(1.02);
  }
  100% {
    border-color: var(--td-brand-color);
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--td-brand-color) 0%, transparent);
    transform: scale(1);
  }
}

.kb-card.highlight-flash {
  animation: highlightFlash 0.6s ease-in-out 3;
  border-color: var(--td-brand-color) !important;
  box-shadow: 0 0 12px color-mix(in srgb, var(--td-brand-color) 30%, transparent) !important;
}

.shared-detail-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: none;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-brand-color);
  font-size: var(--app-text-md);
  font-family: var(--app-font-family);
  cursor: pointer;
  transition: background var(--app-motion-base) ease, color var(--app-motion-base) ease;

  .t-icon {
    flex-shrink: 0;
  }

  &:hover {
    background: color-mix(in srgb, var(--td-brand-color) 8%, transparent);
    color: var(--td-brand-color);
  }
}

.resource-list-header();
</style>

<style lang="less">
.shared-detail-drawer-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.4);
  z-index: 1000;
  display: flex;
  justify-content: flex-end;
}

.shared-detail-drawer {
  width: 360px;
  max-width: 90vw;
  height: 100%;
  background: var(--td-bg-color-container);
  box-shadow: -4px 0 24px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
  font-family: var(--app-font-family);
}

.shared-detail-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid var(--td-component-stroke);
  flex-shrink: 0;
}

.shared-detail-drawer-title {
  margin: 0;
  font-size: var(--app-text-2xl);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.shared-detail-drawer-close {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background var(--app-motion-base) ease, color var(--app-motion-base) ease;

  &:hover {
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-primary);
  }
}

.shared-detail-drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;

  .shared-detail-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .shared-detail-label {
    font-size: var(--app-text-sm);
    color: var(--td-text-color-secondary);
    line-height: 1.4;
  }

  .shared-detail-value {
    font-size: var(--app-text-base);
    color: var(--td-text-color-primary);
    line-height: 1.5;
    word-break: break-word;

    &.shared-detail-source-type {
      font-weight: 500;
      color: var(--td-text-color-primary);
    }

    &.shared-detail-org {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
  }

  .shared-detail-org-icon {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }
}

.shared-detail-drawer-footer {
  padding: 16px 24px;
  border-top: 1px solid var(--td-component-stroke);
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  flex-shrink: 0;
  background: var(--td-bg-color-container);

  .go-to-kb-btn .t-button__text {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
}

.shared-detail-drawer-enter-active,
.shared-detail-drawer-leave-active {
  transition: opacity 0.25s ease;

  .shared-detail-drawer {
    transition: transform 0.25s ease;
  }
}

.shared-detail-drawer-enter-from,
.shared-detail-drawer-leave-to {
  opacity: 0;

  .shared-detail-drawer {
    transform: translateX(100%);
  }
}
</style>
