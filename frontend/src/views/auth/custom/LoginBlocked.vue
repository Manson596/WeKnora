<template>
  <div class="login-blocked-page">
    <div class="bg-grid" aria-hidden="true" />
    <div class="bg-glow bg-glow-primary" aria-hidden="true" />
    <div class="bg-glow bg-glow-secondary" aria-hidden="true" />

    <main class="login-blocked-card" role="alert" aria-live="polite">
      <div class="brand-header">
        <img src="@/assets/img/weknora.png" alt="SONO" class="brand-logo" />
      </div>

      <div class="card-divider" aria-hidden="true" />

      <div class="status-body">
        <div class="blocked-emblem" aria-hidden="true">
          <span class="emblem-ring" />
          <span class="emblem-core">
            <t-icon name="lock-on" size="22px" />
          </span>
        </div>

        <h1 class="blocked-title">{{ copy.title }}</h1>
        <p class="blocked-desc">{{ copy.description }}</p>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { locale } = useI18n()

const copy = computed(() => {
  const isZh = !locale.value || locale.value.toLowerCase().startsWith('zh')
  if (isZh) {
    return {
      title: '非法入口',
      description: '请通过官方授权平台登录访问',
    }
  }
  return {
    title: 'Unauthorized Entry',
    description: 'Please sign in through the officially authorized platform',
  }
})
</script>

<style scoped lang="less">
.login-blocked-page {
  position: relative;
  min-height: 100vh;
  width: 100%;
  box-sizing: border-box;
  padding: 32px 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--td-bg-color-page);
  font-family: var(--app-font-family);
}

.bg-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(
    color-mix(in srgb, var(--td-text-color-primary) 9%, transparent) 1px,
    transparent 1px
  );
  background-size: 24px 24px;
  mask-image: radial-gradient(ellipse 68% 60% at 50% 48%, #000 35%, transparent 100%);
  -webkit-mask-image: radial-gradient(ellipse 68% 60% at 50% 48%, #000 35%, transparent 100%);
}

.bg-glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(72px);
}

.bg-glow-primary {
  width: 520px;
  height: 520px;
  top: -180px;
  left: 50%;
  transform: translateX(-62%);
  background: color-mix(in srgb, var(--td-brand-color) 14%, transparent);
}

.bg-glow-secondary {
  width: 440px;
  height: 440px;
  bottom: -180px;
  left: 50%;
  transform: translateX(-18%);
  background: color-mix(in srgb, var(--td-brand-color) 8%, transparent);
}

.login-blocked-card {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 432px;
  padding: 44px 40px 46px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  background: color-mix(in srgb, var(--td-bg-color-container) 92%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid color-mix(in srgb, var(--td-component-stroke) 85%, transparent);
  border-radius: 18px;
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--td-bg-color-container) 90%, transparent),
    0 2px 6px color-mix(in srgb, var(--td-text-color-primary) 4%, transparent),
    0 18px 42px -12px color-mix(in srgb, var(--td-text-color-primary) 10%, transparent);
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--td-brand-color) 35%, transparent) 0%,
      var(--td-brand-color) 50%,
      color-mix(in srgb, var(--td-brand-color) 35%, transparent) 100%
    );
  }
}

.brand-header {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 0 24px;
}

.brand-logo {
  height: 38px;
  max-width: 210px;
  width: auto;
  object-fit: contain;
  display: block;
  user-select: none;
}

.card-divider {
  width: 100%;
  height: 1px;
  margin-bottom: 30px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--td-component-stroke) 20%,
    var(--td-component-stroke) 80%,
    transparent 100%
  );
}

.status-body {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.blocked-emblem {
  position: relative;
  width: 64px;
  height: 64px;
  margin-bottom: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.emblem-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--td-brand-color) 7%, transparent);
  border: 1px solid color-mix(in srgb, var(--td-brand-color) 16%, transparent);
}

.emblem-core {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--td-brand-color);
  background: var(--td-bg-color-container);
  border: 1px solid color-mix(in srgb, var(--td-brand-color) 24%, transparent);
  box-shadow: 0 4px 12px color-mix(in srgb, var(--td-brand-color) 12%, transparent);
}

.blocked-title {
  margin: 0 0 10px;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.35;
  color: var(--td-text-color-primary);
}

.blocked-desc {
  margin: 0;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.6;
  color: var(--td-text-color-secondary);
}

@media (max-width: 480px) {
  .login-blocked-card {
    padding: 36px 24px 38px;
    border-radius: 14px;
  }

  .brand-logo {
    height: 32px;
  }

  .card-divider {
    margin-bottom: 24px;
  }

  .blocked-title {
    font-size: 20px;
  }
}
</style>
