import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import * as vue from 'vue'
import * as vueRouter from 'vue-router'
import ts from 'typescript'

const compiled = ts.transpileModule(
  readFileSync(new URL('./index.ts', import.meta.url), 'utf8').replaceAll('import.meta.env', '__env'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText

function fixture(options: { loggedIn?: boolean; rejectLogin?: boolean } = {}) {
  const requests: Record<string, string>[] = []
  const auth: any = vue.reactive({
    user: options.loggedIn ? { id: 'existing-user' } : null,
    token: options.loggedIn ? 'existing-token' : '', tenant: options.loggedIn ? { id: '1' } : null,
    refreshToken: '', isLiteMode: false, isSumfenLogin: false, logoutCount: 0,
    get isLoggedIn() { return !!this.user && !!this.token },
    get hasValidTenant() { return !!this.tenant },
    setUser(value: { id: string } | null) { this.user = value }, setToken(value: string) { this.token = value },
    setTenant(value: { id: string } | null) { this.tenant = value }, setRefreshToken(value: string) { this.refreshToken = value },
    setSumfenLogin(value: boolean) { this.isSumfenLogin = value }, setSelectedTenant() {}, setMemberships() {},
    setLiteMode(value: boolean) { this.isLiteMode = value }, refreshFromAuthMe: async () => false,
    logout() { this.logoutCount++; this.user = null; this.token = ''; this.tenant = null },
  })
  const ui = { hideChatMode: false, hideNavMode: false,
    setHideChatMode(value: boolean) { this.hideChatMode = value },
    setHideNavMode(value: boolean) { this.hideNavMode = value } }
  const storage = { getItem: () => null, setItem() {}, removeItem() {} }
  const withoutViews = (routes: any[]): any[] => routes.map(route => ({
    ...route, component: {}, children: route.children ? withoutViews(route.children) : undefined,
  }))
  const dependencies: Record<string, unknown> = {
    vue,
    'vue-router': { ...vueRouter, createWebHistory: vueRouter.createMemoryHistory,
      createRouter: (config: any) => vueRouter.createRouter({ ...config, routes: withoutViews(config.routes) }) },
    '@/stores/auth': { useAuthStore: () => auth }, '@/stores/ui': { useUIStore: () => ui },
    '@/stores/deploymentCapabilities': { useDeploymentCapabilitiesStore: () => ({ ensureLoaded: async () => {}, isSupported: () => true }) },
    '@/stores/settings': { useSettingsStore: () => ({ consumeNewChatReferences: () => null, clearChatReferences() {} }) },
    '@/api/auth': {
      userInfoFromApi: (user: unknown) => user, autoSetup: async () => ({ success: false }),
      sumfenAutoLogin: async (headers: Record<string, string>) => {
        requests.push({ ...headers })
        return options.rejectLogin ? { success: false } : { success: true, loginData: {
          token: 'session-token', user: { id: headers.token || 'user', tenant_id: 1 }, active_tenant: { id: 1 },
        } }
      },
    },
    'tdesign-vue-next': { MessagePlugin: { warning() {} } },
    '@/i18n': { default: { global: { t: (key: string) => key } } },
    '@/config/settingsRoute': { normalizeSettingsSection: (section: string) => section },
    '@/config/toolbox': { isToolboxSection: () => false, toolboxLocation: () => ({}) },
  }
  const exports: { default?: vueRouter.Router } = {}
  runInNewContext(compiled, { exports, console, __env: { BASE_URL: '/', DEV: false }, localStorage: storage, sessionStorage: storage,
    window: { location: { hash: '' } },
    require(name: string) {
      if (name in dependencies) return dependencies[name]
      throw new Error(`Unexpected dependency: ${name}`)
    } })
  return { router: exports.default!, auth, ui, requests }
}

test('login consumes both parameter spellings before tab/filter navigation', async () => {
  const { router, auth, ui, requests } = fixture()
  await router.push('/platform/knowledge-bases?cid=demo&token=host&terminal-id=terminal&entity_id=entity&entity-info-id=info&hide_chat=1&hide_nav=1&scope=favorites&tag=a&tag=b#section')
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0], { cid: 'demo', token: 'host', 'terminal-id': 'terminal', 'entity-id': 'entity', 'entity-info-id': 'info' })
  assert.equal(auth.isSumfenLogin, true)
  assert.equal(ui.hideNavMode, true)
  assert.equal(ui.hideChatMode, true)
  assert.deepEqual({ ...router.currentRoute.value.query }, { scope: 'favorites', tag: ['a', 'b'] })
  assert.equal(router.currentRoute.value.hash, '#section')
  for (const scope of ['all', 'recents', 'mine', 'favorites']) {
    await router.replace({ path: router.currentRoute.value.path, query: { ...router.currentRoute.value.query, scope, q: 'search' } })
  }
  assert.equal(requests.length, 1)
  assert.equal(auth.logoutCount, 0)
  await router.push('/platform/knowledge-bases?cid=demo&token=new-host&terminal_id=other')
  assert.equal(requests.length, 2, 'a fresh host link must still switch the logged-in account')
  assert.equal(auth.user.id, 'new-host')
  assert.deepEqual({ ...router.currentRoute.value.query }, {})
})

test('a failed channel login is consumed instead of retried on every tab', async () => {
  const { router, auth, requests } = fixture({ loggedIn: true, rejectLogin: true })
  await router.push('/platform/knowledge-bases?cid=demo&token=failed&scope=favorites')
  assert.deepEqual({ ...router.currentRoute.value.query }, { scope: 'favorites' })
  await router.replace({ query: { ...router.currentRoute.value.query, scope: 'all' } })
  assert.equal(requests.length, 1)
  assert.equal(auth.user.id, 'existing-user')
})

test('display flags are consumed without triggering channel login', async () => {
  const { router, ui, requests } = fixture({ loggedIn: true })
  await router.push('/platform/knowledge-bases?hide_nav=1&hide_chat=1&scope=all')
  assert.equal(ui.hideNavMode, true)
  assert.equal(ui.hideChatMode, true)
  assert.deepEqual({ ...router.currentRoute.value.query }, { scope: 'all' })
  await router.push('/platform/knowledge-bases?hide_nav=0')
  assert.equal(ui.hideNavMode, false)
  assert.deepEqual({ ...router.currentRoute.value.query }, {})
  assert.equal(requests.length, 0)
})

test('public login invitation tokens are not consumed as channel credentials', async () => {
  const { router, requests } = fixture()
  await router.push('/login?token=invitation')
  assert.deepEqual({ ...router.currentRoute.value.query }, { token: 'invitation' })
  assert.equal(requests.length, 0)
})
