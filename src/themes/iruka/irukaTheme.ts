import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

const fontFallbacks = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

/** design.md의 흰색·핑크 팔레트를 Astryx 토큰으로 옮긴 단일 light 테마. */
export const irukaTheme = defineTheme({
  name: 'iruka',
  extends: neutralTheme,
  typography: {
    scale: { base: 16, ratio: 1.2 },
    body: { family: 'Pretendard', fallbacks: fontFallbacks },
    heading: { family: 'Pretendard', fallbacks: fontFallbacks },
  },
  tokens: {
    '--color-background-body': '#FCFAFB',
    '--color-background-surface': '#FFFFFF',
    '--color-background-card': '#FFFFFF',
    '--color-background-popover': '#FFFFFF',
    '--color-background-muted': '#FFF8FB',

    '--color-accent': '#F8C9DA',
    '--color-accent-muted': '#FFF0F5',
    '--color-on-accent': '#18181B',
    '--color-text-accent': '#684652',
    '--color-icon-accent': '#684652',

    '--color-text-primary': '#18181B',
    '--color-text-secondary': '#716A76',
    '--color-text-disabled': '#978D99',
    '--color-icon-primary': '#18181B',
    '--color-icon-secondary': '#716A76',
    '--color-icon-disabled': '#978D99',

    '--color-info': '#684652',
    '--color-on-info': '#FFFFFF',
    '--color-info-muted': '#FFF0F5',
    '--color-on-info-muted': '#684652',
    '--color-text-info': '#684652',
    '--color-icon-info': '#684652',
    '--color-border-info': '#F2B8CE',

    '--color-border': '#EEE7EB',
    '--color-success': '#12B76A',
    '--color-warning': '#F79009',
    '--color-error': '#F04438',
    '--color-shadow': 'rgb(104 70 82 / 6%)',

    '--radius-element': '18px',
    '--radius-container': '22px',
    '--size-element-sm': '36px',
    '--size-element-md': '44px',
    '--size-element-lg': '52px',
    '--shadow-low': '0 4px 16px rgb(104 70 82 / 5%)',
    '--shadow-med': '0 12px 40px rgb(104 70 82 / 6%)',
  },
  components: {
    button: { base: { borderRadius: '9999px' } },
  },
});
