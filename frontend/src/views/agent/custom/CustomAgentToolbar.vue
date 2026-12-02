<template>
  <div class="resource-toolbar" :class="{ 'resource-toolbar-compact': hideScopes }">
    <div v-if="!hideScopes" class="scope-filters">
      <div class="category-tabs" role="group" :aria-label="$t('listSpaceSidebar.all')">
        <button
          v-for="item in scopes"
          :key="item.value"
          type="button"
          :aria-pressed="modelValue === item.value"
          @click="$emit('update:modelValue', item.value)"
        >
          {{ item.label }}
          <span v-if="item.count !== undefined" class="scope-count">{{ item.count }}</span>
        </button>
      </div>
      <t-select
        v-if="spaceOptions.length"
        class="space-filter"
        :value="selectedSpace"
        :options="spaceOptions"
        :placeholder="$t('listSpaceSidebar.spaces')"
        :aria-label="$t('listSpaceSidebar.spaces')"
        filterable
        clearable
        @change="(value: unknown) => $emit('update:modelValue', String(value || 'all'))"
      >
        <template #prefixIcon>
          <ResourceIcon type="organization" :size="16" :class="{ 'space-filter-icon-active': !!selectedSpace }" />
        </template>
      </t-select>
    </div>
    <t-input
      :model-value="query"
      class="search-input"
      :placeholder="$t('menu.search')"
      :aria-label="$t('menu.search')"
      clearable
      @update:model-value="(value: unknown) => $emit('update:query', String(value ?? ''))"
    >
      <template #prefix-icon><t-icon name="search" size="16px" /></template>
    </t-input>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useOrganizationStore } from '@/stores/organization'
import ResourceIcon from '@/components/icons/ResourceIcon.vue'

const props = withDefaults(defineProps<{
  modelValue: string
  query: string
  hideScopes?: boolean
  countAll?: number
  countMine?: number
  countFavorites?: number
  countRecents?: number
  countByOrg?: Record<string, number>
}>(), {
  hideScopes: false,
  countByOrg: () => ({}),
})

defineEmits<{
  'update:modelValue': [value: string]
  'update:query': [value: string]
}>()

const { t, locale } = useI18n()
const orgStore = useOrganizationStore()

const mineLabel = computed(() => {
  const isZh = !locale.value || locale.value.toLowerCase().startsWith('zh')
  return isZh ? '我的' : 'Mine'
})

const scopes = computed(() => [
  { value: 'all', label: t('listSpaceSidebar.all'), count: props.countAll },
  { value: 'favorites', label: t('listSpaceSidebar.favorites'), count: props.countFavorites },
  { value: 'recents', label: t('listSpaceSidebar.recents'), count: props.countRecents },
  { value: 'mine', label: mineLabel.value, count: props.countMine },
])

const selectedSpace = computed(() =>
  scopes.value.some((s) => s.value === props.modelValue) ? '' : props.modelValue,
)

const spaceOptions = computed(() =>
  (orgStore.organizations || [])
    .filter((org) => (props.countByOrg[org.id] ?? 0) > 0 || org.id === selectedSpace.value)
    .map((org) => ({ label: org.name, value: org.id })),
)

onMounted(() => {
  if (!props.hideScopes) orgStore.fetchOrganizations()
})
</script>

<style scoped lang="less">
@import (reference) '@/components/css/artifact-filter-tabs.less';

.resource-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);
  border-bottom: 1px solid var(--td-component-stroke);
}

.scope-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  min-width: 0;
}

.category-tabs {
  .artifact-filter-tabs();
  button {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 12px;
  }
}

.scope-count {
  margin-left: 5px;
  font-size: var(--app-text-xs);
  font-variant-numeric: tabular-nums;
}

.space-filter,
.search-input {
  :deep(.t-input) {
    border-radius: var(--app-radius-sm);
  }
}

.space-filter {
  width: 180px;
}

.space-filter-icon-active {
  color: var(--td-brand-color);
}

.search-input {
  width: 260px;
  max-width: 100%;
  margin-left: auto;
}

.resource-toolbar-compact {
  max-width: 100%;
  padding-bottom: 0;
  border-bottom: 0;
}

@media (max-width: 720px) {
  .search-input {
    width: 100%;
  }
  .space-filter {
    max-width: 100%;
  }
}
</style>
