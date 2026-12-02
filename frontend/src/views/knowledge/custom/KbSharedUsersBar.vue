<template>
  <div class="kb-shared-users-bar" :aria-label="labels.sharedUsersAriaLabel">
    <div class="shared-users-left">
      <div v-if="visibleUsers.length > 0" class="shared-avatar-stack">
        <t-tooltip
          v-for="user in visibleUsers"
          :key="user.key"
          :content="user.name"
          placement="top"
        >
          <span
            class="shared-user-avatar"
            :style="showAvatarImg(user) ? undefined : { backgroundColor: user.color }"
          >
            <img
              v-if="showAvatarImg(user)"
              :src="user.avatar"
              :alt="user.name"
              loading="lazy"
              @error="markAvatarFailed(user.key)"
            />
            <span v-else class="shared-user-initial">{{ user.initial }}</span>
          </span>
        </t-tooltip>
        <t-tooltip
          v-if="overflowUsers.length > 0"
          :content="overflowTooltip"
          placement="top"
        >
          <span class="shared-user-avatar is-overflow">
            +{{ overflowUsers.length }}
          </span>
        </t-tooltip>
      </div>
      <div v-else-if="loading" class="shared-avatar-skeleton" :title="labels.sharedUsersLoading">
        <span class="skeleton-dot" />
        <span class="skeleton-dot" />
        <span class="skeleton-dot" />
      </div>
      <span v-else class="shared-users-empty">
        {{ labels.sharedUsersEmpty }}
      </span>
    </div>
    <div v-if="$slots.extra" class="shared-users-extra">
      <slot name="extra" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getCustomKbLabels } from './customLabels'
import type { SharedUserDisplay } from './useKbSharedMembers'

const props = withDefaults(defineProps<{
  users: SharedUserDisplay[]
  loading?: boolean
  maxVisible?: number
}>(), {
  loading: false,
  maxVisible: 6,
})

const { locale } = useI18n()
const labels = computed(() => getCustomKbLabels(locale.value))

const failedKeys = ref<Set<string>>(new Set())

const visibleUsers = computed(() => props.users.slice(0, props.maxVisible))
const overflowUsers = computed(() => props.users.slice(props.maxVisible))

const overflowTooltip = computed(() => {
  const sep = !locale.value || locale.value.toLowerCase().startsWith('zh') ? '、' : ', '
  return overflowUsers.value.map((u) => u.name).join(sep)
})

function showAvatarImg(user: SharedUserDisplay): boolean {
  return !!user.avatar && !failedKeys.value.has(user.key)
}

function markAvatarFailed(key: string) {
  if (failedKeys.value.has(key)) return
  const next = new Set(failedKeys.value)
  next.add(key)
  failedKeys.value = next
}
</script>

<style scoped lang="less">
.kb-shared-users-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 26px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid color-mix(in srgb, var(--td-component-stroke) 65%, transparent);
}

.shared-users-left {
  display: flex;
  align-items: center;
  min-width: 0;
  flex: 1;
}

.shared-users-extra {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.shared-avatar-stack {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  padding-left: 1px;
}

.shared-user-avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid var(--kb-card-surface, var(--td-bg-color-container));
  box-sizing: border-box;
  overflow: hidden;
  flex-shrink: 0;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  user-select: none;
  transition: transform var(--app-motion-fast) ease, z-index 0s;

  & + & {
    margin-left: -6px;
  }

  &:hover {
    z-index: 2;
    transform: translateY(-1px) scale(1.08);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &.is-overflow {
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-secondary);
    font-size: 10px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
}

.shared-user-initial {
  line-height: 1;
}

.shared-avatar-skeleton {
  display: inline-flex;
  align-items: center;
}

.skeleton-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid var(--kb-card-surface, var(--td-bg-color-container));
  background: var(--td-bg-color-secondarycontainer);
  opacity: 0.7;

  & + & {
    margin-left: -5px;
  }
}

.shared-users-empty {
  font-size: var(--app-text-xs);
  color: var(--td-text-color-placeholder);
  line-height: 22px;
  user-select: none;
}

@media (prefers-reduced-motion: reduce) {
  .shared-user-avatar {
    transition: none;
    &:hover {
      transform: none;
    }
  }
}
</style>
