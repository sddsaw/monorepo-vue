/* eslint-disable test/no-import-node-test -- 本应用未安装 Vitest，使用 Node 内置测试运行器。 */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, beforeEach, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

// 使用现有 Vite 的编译依赖，测试真实主题计算与同步，仅替换平台存储/DOM 边界。
const require = createRequire(import.meta.url)
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild')
const { NConfigProvider, NInput, NInputNumber, NSelect, NDatePicker, NTimePicker, NCascader, NTreeSelect, darkTheme, lightTheme } = require('naive-ui')
const { createSSRApp, h } = require('vue')
const { renderToString } = require('vue/server-renderer')

const { setup: setupSsr } = createRequire(require.resolve('naive-ui'))('@css-render/vue3-ssr')

const appRoot = fileURLToPath(new URL('../', import.meta.url))
const temporary = await mkdtemp(path.join(tmpdir(), 'tauri-theme-test-'))
after(() => rm(temporary, { recursive: true, force: true }))
const mocks = {
  '@/utils/storage': `export const localStg = {
    get: key => globalThis.themeTestStorage.get(key) ?? null,
    set: (key, value) => globalThis.themeTestStorage.set(key, JSON.parse(JSON.stringify(value))),
  }`,
  '@/constants/app': `export const DARK_CLASS = 'dark'`,
  '@sa/utils': `export const toggleHtmlClass = () => ({ add() {}, remove() {} })`,
  '../auth': `export const useAuthStore = () => ({ userInfo: { userName: '' } })`,
  '@/services/events': `export const listenAppEvent = async (name, handler) => {
    globalThis.themeTestListeners.set(name, handler);
    return () => globalThis.themeTestListeners.delete(name);
  };
  export const emitAppEvent = async (name, value) => {
    globalThis.themeTestEvents.push({ name, value: structuredClone(value) });
  };`,
}
const result = await build({
  stdin: {
    contents: `export * from './src/store/modules/theme/shared.ts';
      export * from './src/theme/settings.ts';
      export * from './src/theme/typography.ts';
      export * from './src/store/modules/theme/index.ts';
      export { getHex } from '@sa/color';
      export { createPinia } from 'pinia';
      export { nextTick } from 'vue';`,
    resolveDir: appRoot,
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  plugins: [{
    name: 'theme-platform-fixture',
    setup(builder) {
      builder.onResolve({ filter: /^@|^\.\.\/auth$/ }, ({ path: name }) => {
        if (name in mocks)
          return { path: name, namespace: 'theme-fixture' }
        if (name.startsWith('@/'))
          return { path: path.join(appRoot, 'src', `${name.slice(2)}${name === '@/enum' ? '/index' : ''}.ts`) }
      })
      builder.onLoad({ filter: /.*/, namespace: 'theme-fixture' }, ({ path: name }) => ({ contents: mocks[name] }))
    },
  }],
})
const bundle = path.join(temporary, 'theme.mjs')
await writeFile(bundle, result.outputFiles[0].text)
const { getHex, initThemeSettings, getNaiveTheme, getThemeSurfaceColors, createThemeToken, themeSettings, MIN_FONT_SIZE, MAX_FONT_SIZE, normalizeFontSize, getUiFontSize, useThemeStore, createPinia, nextTick } = await import(pathToFileURL(bundle).href)

beforeEach(() => {
  globalThis.themeTestStorage = new Map()
  globalThis.themeTestListeners = new Map()
  globalThis.themeTestEvents = []
  globalThis.localStorage = { getItem: key => globalThis.themeTestStorage.get(`raw:${key}`) ?? null }
})

// 只替换浏览器边界，Store、Vue watch、预设应用和事件接收逻辑均运行真实实现。
function createThemeStoreFixture() {
  const variables = new Map()
  let themeStyle
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  globalThis.document = {
    documentElement: {
      style: {
        setProperty: (key, value) => variables.set(key, value),
        removeProperty: key => variables.delete(key),
      },
      toggleAttribute() {},
    },
    querySelector: () => themeStyle,
    createElement: () => ({}),
    head: { appendChild: style => themeStyle = style },
  }
  return { store: useThemeStore(createPinia()), variables, css: () => themeStyle.textContent }
}

function legacySettings(value) {
  globalThis.themeTestStorage.set('raw:dbx_workbench_settings_v2', JSON.stringify(value))
}

function colors(settings) {
  return { primary: settings.themeColor, ...settings.otherColor, info: settings.isInfoFollowPrimary ? settings.themeColor : settings.otherColor.info }
}

it('仅有旧配置时使用当前默认值', () => {
  legacySettings({ theme: 'cursor', themeMode: 'light', borderRadius: 'large' })
  assert.deepEqual(initThemeSettings(), themeSettings)
})

it('旧缓存中的字体字段被清除，界面统一使用系统字体', () => {
  globalThis.themeTestStorage.set('themeSettings', { interfaceFont: 'noto-serif-sc', fontSize: 15 })
  const { store } = createThemeStoreFixture()
  try {
    assert.equal('interfaceFont' in store, false)
    assert.equal(store.fontSize, 15)
    assert.equal(store.naiveTheme.common.fontFamily, 'system-ui, sans-serif')
    assert.equal('interfaceFont' in globalThis.themeTestStorage.get('themeSettings'), false)
  }
  finally {
    store.$dispose()
  }
})

it('从统一主题配置恢复主色和圆角', () => {
  globalThis.themeTestStorage.set('themeSettings', { ...structuredClone(themeSettings), themeColor: '#a855f7', themeRadius: 0 })
  const settings = initThemeSettings()
  assert.equal(settings.themeColor, '#a855f7')
  assert.equal(settings.themeRadius, 0)
})

it('主色和圆角覆盖预设组件值，不覆盖 Naive UI 原生表面与文字主题', () => {
  const settings = { ...structuredClone(themeSettings), themeColor: '#8b5cf6', themeRadius: 0 }
  const overrides = { common: { primaryColor: '#0000ff' }, Card: { borderRadius: '16px' }, Input: { borderRadius: '10px' } }
  for (const dark of [false, true]) {
    const naive = getNaiveTheme(colors(settings), settings, overrides, dark)
    assert.equal(naive.common.primaryColor, '#8b5cf6')
    assert.equal(naive.common.borderRadius, '0px')
    assert.equal(naive.Card.borderRadius, '0px')
    assert.equal(naive.Input.borderRadius, '0px')
    assert.equal(naive.common.cardColor, undefined)
    assert.equal(naive.common.textColorBase, undefined)
  }
  assert.notEqual(getThemeSurfaceColors(settings, false).container, getThemeSurfaceColors(settings, true).container)
  assert.equal(overrides.Card.borderRadius, '16px')
})

it('主题 CSS 与 Naive UI 使用相同主色，切换明暗不改主色', () => {
  const settings = { ...structuredClone(themeSettings), themeColor: '#ec4899' }
  const { themeTokens, darkThemeTokens } = createThemeToken(colors(settings), settings.tokens)
  assert.equal(themeTokens.colors.primary, '#ec4899')
  assert.equal(darkThemeTokens.colors.primary, '#ec4899')
  assert.equal(getNaiveTheme(colors(settings), settings).common.primaryColor, '#ec4899')
})

it('推荐色预设也保持全局主色、CSS 和 Naive UI 一致', () => {
  const settings = { ...structuredClone(themeSettings), themeColor: '#78a878', recommendColor: true }
  const globalColors = colors(settings)
  const { themeTokens, darkThemeTokens } = createThemeToken(globalColors, settings.tokens, settings.recommendColor)
  for (const dark of [false, true]) {
    const tokens = dark ? darkThemeTokens : themeTokens
    const naive = getNaiveTheme(globalColors, settings, undefined, dark)
    assert.equal(tokens.colors.primary, settings.themeColor)
    assert.equal(naive.common.primaryColor, tokens.colors.primary)
    assert.equal(naive.LoadingBar.colorLoading, tokens.colors.nprogress)
  }
})

it('明暗主题的文本、数字和选择控件保留 Naive UI 原生边框与交互校验状态', async () => {
  const settings = structuredClone(themeSettings)
  for (const dark of [true, false]) {
    const base = dark ? darkTheme : lightTheme
    const overrides = getNaiveTheme(colors(settings), settings, undefined, dark)
    for (const component of [NInput, NInputNumber, NSelect, NDatePicker, NTimePicker, NCascader, NTreeSelect]) {
      const app = createSSRApp({
        render: () => h(NConfigProvider, { theme: base, themeOverrides: overrides }, () => h(component)),
      })
      setupSsr(app)
      const html = await renderToString(app)
      const defaults = base.Input.self({ ...base.common, ...overrides.common })
      for (const [css, token] of [['hover', 'borderHover'], ['focus', 'borderFocus'], ['warning', 'borderWarning'], ['error', 'borderError']]) {
        assert.ok(html.includes(`--n-border-${css}:${defaults[token]};`), `${component.name}: preserve ${css}`)
      }
      if (html.includes('n-input__input'))
        assert.ok(html.includes(`--n-border-disabled:${defaults.borderDisabled};`), `${component.name}: native disabled border`)
    }
  }
})

it('旧缓存和非法字号回退默认值，有效数值取整并遵守当前字号边界', () => {
  assert.equal(initThemeSettings().fontSize, 14)
  for (const invalid of [undefined, null, '', '18', NaN, Infinity, -Infinity, {}, []]) {
    globalThis.themeTestStorage.set('themeSettings', { fontSize: invalid })
    assert.equal(initThemeSettings().fontSize, 14)
  }
  for (const [value, expected] of [[0, MIN_FONT_SIZE], [MIN_FONT_SIZE - 1, MIN_FONT_SIZE], [12, 12], [14.4, 14], [14.6, 15], [MAX_FONT_SIZE + 1, MAX_FONT_SIZE], [999, MAX_FONT_SIZE]]) {
    assert.equal(normalizeFontSize(value), expected)
    globalThis.themeTestStorage.set('themeSettings', { fontSize: value })
    assert.equal(initThemeSettings().fontSize, expected)
  }
})

it('字号边界保留层级且控件高度足够容纳文字，默认值保持原大小', () => {
  for (const fontSize of [MIN_FONT_SIZE, 14, MAX_FONT_SIZE]) {
    const settings = { ...structuredClone(themeSettings), fontSize }
    const naive = getNaiveTheme(colors(settings), settings)
    assert.equal(naive.common.fontSize, `${getUiFontSize(14, fontSize)}px`)
    assert.ok(getUiFontSize(12, fontSize) >= 11)
    assert.ok(getUiFontSize(16, fontSize) > getUiFontSize(13, fontSize))
    for (const size of ['Tiny', 'Small', 'Medium', 'Large']) {
      const text = Number.parseFloat(naive.common[`fontSize${size}`])
      const height = Number.parseFloat(naive.common[`height${size}`])
      assert.ok(height >= text * 1.5 + 4, `${fontSize}px ${size}: text must fit`)
    }
  }
  for (const size of [9, 11, 12, 13, 14, 16, 20])
    assert.equal(getUiFontSize(size, 14), size)
})

it('字号本地修改会广播和缓存，远端旧字体字段被丢弃且不回声，销毁 Store 注销监听', async () => {
  globalThis.themeTestStorage.set('themeSettings', { fontSize: 13, interfaceFont: 'noto-serif-sc' })
  const { store, variables } = createThemeStoreFixture()
  try {
    assert.equal(store.fontSize, 13)
    store.setFontSize(15)
    await nextTick()
    assert.equal(variables.get('--app-font-size'), '15px')
    assert.equal(globalThis.themeTestStorage.get('themeSettings').fontSize, 15)
    const message = globalThis.themeTestEvents.at(-1)
    assert.equal(message.name, 'theme:settings')
    assert.equal(message.value.settings.fontSize, 15)
    assert.equal('interfaceFont' in message.value.settings, false)
    const count = globalThis.themeTestEvents.length
    message.value.settings.fontSize = 14
    message.value.settings.interfaceFont = 'noto-sans-sc'
    globalThis.themeTestListeners.get('theme:settings')(message.value)
    await nextTick()
    assert.equal(store.fontSize, 14)
    assert.equal(variables.get('--app-font-size'), '14px')
    assert.equal('interfaceFont' in store, false)
    assert.equal(globalThis.themeTestEvents.length, count)
    assert.equal(globalThis.themeTestStorage.get('themeSettings').fontSize, 14)
    assert.equal('interfaceFont' in globalThis.themeTestStorage.get('themeSettings'), false)
  }
  finally {
    store.$dispose()
  }
  assert.equal(globalThis.themeTestListeners.size, 0)
})
