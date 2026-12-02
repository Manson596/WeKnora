import { onBeforeUnmount, watch, type Ref } from 'vue'
import {
  listMarketplaceMCP,
  listMarketplaceSkills,
  type MarketplaceMCPItem,
  type MarketplaceSkillItem,
} from './marketplaceApi'

export interface MarketDisplayMeta {
  title: string
  iconDataUrl?: string
}

export function buildSkillDisplayIndex(items: MarketplaceSkillItem[]): Map<string, MarketDisplayMeta> {
  const map = new Map<string, MarketDisplayMeta>()
  for (const item of items) {
    const meta: MarketDisplayMeta = {
      title: item.title || item.skill_name || item.id,
      iconDataUrl: item.icon_data_url,
    }
    for (const key of [item.skill_name, item.id, item.title]) {
      const norm = (key || '').trim().toLowerCase()
      if (norm && !map.has(norm)) map.set(norm, meta)
    }
  }
  return map
}

export function buildMcpDisplayIndex(items: MarketplaceMCPItem[]): Map<string, MarketDisplayMeta> {
  const map = new Map<string, MarketDisplayMeta>()
  for (const item of items) {
    const meta: MarketDisplayMeta = {
      title: item.title || item.name || item.id,
      iconDataUrl: item.icon_data_url,
    }
    for (const key of [item.name, item.title, item.id]) {
      const norm = (key || '').trim().toLowerCase()
      if (norm && !map.has(norm)) map.set(norm, meta)
    }
  }
  return map
}

function applyCardMeta(
  card: Element,
  titleSelector: string,
  badgeSelector: string,
  index: Map<string, MarketDisplayMeta>,
) {
  const titleEl = card.querySelector<HTMLElement>(titleSelector)
  if (!titleEl) return

  // Always read the raw identifier from Vue's untouched textContent (not the mutated title attribute).
  const rawName = (titleEl.textContent || '').trim()
  if (!rawName) return

  const meta = index.get(rawName.toLowerCase())
  const badgeEl = card.querySelector<HTMLElement>(badgeSelector)

  if (!meta) {
    titleEl.classList.remove('has-market-title')
    titleEl.removeAttribute('data-market-title')
    if (badgeEl) {
      badgeEl.classList.remove('has-market-icon')
      badgeEl.style.removeProperty('--market-icon')
    }
    return
  }

  if (meta.title && meta.title !== rawName) {
    titleEl.classList.add('has-market-title')
    titleEl.setAttribute('data-market-title', meta.title)
    const fullTooltip = `${meta.title} (${rawName})`
    if (titleEl.getAttribute('title') !== fullTooltip) {
      titleEl.setAttribute('title', fullTooltip)
    }
  } else {
    titleEl.classList.remove('has-market-title')
    titleEl.removeAttribute('data-market-title')
  }

  if (badgeEl) {
    if (meta.iconDataUrl) {
      const cssUrl = `url("${meta.iconDataUrl}")`
      if (badgeEl.style.getPropertyValue('--market-icon') !== cssUrl) {
        badgeEl.style.setProperty('--market-icon', cssUrl)
      }
      badgeEl.classList.add('has-market-icon')
    } else {
      badgeEl.classList.remove('has-market-icon')
      badgeEl.style.removeProperty('--market-icon')
    }
  }
}

/**
 * Non-invasively enriches official SkillSettings / McpSettings cards in the
 * installed view with marketplace icons and localized Chinese titles using
 * pure CSS attributes/variables (no Vue-managed DOM nodes are altered).
 */
export function useInstalledCardEnricher(
  containerRef: Ref<HTMLElement | null>,
  activeSection: Ref<'skills' | 'mcp' | undefined>,
  isInstalledView: Ref<boolean>,
) {
  let skillIndex = new Map<string, MarketDisplayMeta>()
  let mcpIndex = new Map<string, MarketDisplayMeta>()
  let loadedSkills = false
  let loadedMcp = false
  let observer: MutationObserver | null = null
  let scheduled = false

  function enrichNow() {
    scheduled = false
    const root = containerRef.value
    if (!root || !isInstalledView.value) return

    if (activeSection.value === 'skills' && skillIndex.size > 0) {
      root.querySelectorAll('.skill-card').forEach((card) => {
        applyCardMeta(card, '.skill-card__title', '.skill-card__badge', skillIndex)
      })
    } else if (activeSection.value === 'mcp' && mcpIndex.size > 0) {
      root.querySelectorAll('.service-card').forEach((card) => {
        applyCardMeta(card, '.service-card__title', '.service-card__badge', mcpIndex)
      })
    }
  }

  function scheduleEnrich() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(enrichNow)
  }

  async function ensureIndexLoaded(section: 'skills' | 'mcp' | undefined) {
    if (section === 'skills' && !loadedSkills) {
      loadedSkills = true
      try {
        skillIndex = buildSkillDisplayIndex(await listMarketplaceSkills())
      } catch {
        loadedSkills = false
      }
    } else if (section === 'mcp' && !loadedMcp) {
      loadedMcp = true
      try {
        mcpIndex = buildMcpDisplayIndex(await listMarketplaceMCP())
      } catch {
        loadedMcp = false
      }
    }
    scheduleEnrich()
  }

  function disconnectObserver() {
    if (observer) {
      observer.disconnect()
      observer = null
    }
  }

  function attachObserver() {
    disconnectObserver()
    const root = containerRef.value
    if (!root || !isInstalledView.value) return
    observer = new MutationObserver(() => {
      scheduleEnrich()
    })
    observer.observe(root, { childList: true, subtree: true })
    scheduleEnrich()
  }

  watch(
    [containerRef, activeSection, isInstalledView],
    ([, section, installed]) => {
      if (!installed) {
        disconnectObserver()
        return
      }
      attachObserver()
      void ensureIndexLoaded(section)
    },
    { immediate: true, flush: 'post' },
  )

  onBeforeUnmount(() => {
    disconnectObserver()
  })
}
