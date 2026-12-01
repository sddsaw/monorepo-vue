import { DEFAULT_FONT_SIZE } from './typography'

/** Default theme settings */
export const themeSettings: App.Theme.ThemeSetting = {
  themeScheme: 'dark',
  grayscale: false,
  colourWeakness: false,
  recommendColor: false,
  themeColor: '#007acc',
  themeRadius: 6,
  fontSize: DEFAULT_FONT_SIZE,
  otherColor: {
    info: '#007acc',
    success: '#388a34',
    warning: '#cca700',
    error: '#f14c4c',
  },
  isInfoFollowPrimary: true,
  layout: {
    mode: 'vertical',
    scrollMode: 'content',
  },
  page: {
    animate: true,
    animateMode: 'fade-slide',
  },
  header: {
    height: 56,
    breadcrumb: {
      visible: true,
      showIcon: true,
    },
    multilingual: {
      visible: true,
    },
    globalSearch: {
      visible: true,
    },
  },
  tab: {
    visible: true,
    cache: true,
    height: 44,
    mode: 'chrome',
    closeTabByMiddleClick: false,
  },
  fixedHeaderAndTab: true,
  sider: {
    inverted: false,
    width: 220,
    collapsedWidth: 64,
    mixWidth: 90,
    mixCollapsedWidth: 64,
    mixChildMenuWidth: 200,
    autoSelectFirstMenu: false,
  },
  footer: {
    visible: true,
    fixed: false,
    height: 48,
    right: true,
  },
  watermark: {
    visible: false,
    text: 'VSCode',
    enableUserName: false,
    enableTime: false,
    timeFormat: 'YYYY-MM-DD HH:mm',
  },
  tokens: {
    light: {
      colors: {
        'container': 'rgb(247, 248, 250)',
        'layout': 'rgb(255, 255, 255)',
        'inverted': 'rgb(0, 20, 40)',
        'base-text': 'rgb(31, 31, 31)',
      },
      boxShadow: {
        header: '0 1px 2px rgb(0, 21, 41, 0.08)',
        sider: '2px 0 8px 0 rgb(29, 35, 41, 0.05)',
        tab: '0 1px 2px rgb(0, 21, 41, 0.08)',
      },
    },
    dark: {
      colors: {
        'container': 'rgb(32, 33, 34)',
        'layout': 'rgb(18, 19, 20)',
        'base-text': 'rgb(191, 191, 191)',
      },
      surfaces: {
        panel: '#191a1b',
        toolbar: '#191a1b',
        tabBar: '#191a1b',
        tabActive: '#121314',
        tabHover: '#242526',
        input: '#202122',
        border: '#2a2b2c',
        hover: '#242526',
        muted: '#8c8c8c',
      },
    },
  },
}

/**
 * Override theme settings
 *
 * If publish new version, use `overrideThemeSettings` to override certain theme settings
 */
export const overrideThemeSettings: Partial<App.Theme.ThemeSetting> = {
  themeScheme: 'dark',
  themeColor: '#007acc',
}
