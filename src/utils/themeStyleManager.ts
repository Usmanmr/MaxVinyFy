import { useLayoutEffect } from 'react';
import { getThemeFontCss } from '../themes/fontFaces';

const THEME_CSS_ATTR = 'data-active-theme-css';
const THEME_FONT_ATTR = 'data-active-theme-font';

let currentActiveThemeId: string | null = null;

function upsertThemeStyleElement(attrName: string, themeId: string, cssText: string) {
  if (typeof document === 'undefined' || !document.head) return;

  // Remove any inactive style tags with this attribute
  const existing = document.head.querySelectorAll<HTMLStyleElement>(`style[${attrName}]`);
  let matchedEl: HTMLStyleElement | null = null;

  existing.forEach((el) => {
    if (!matchedEl && el.getAttribute(attrName) === themeId) {
      matchedEl = el;
    } else {
      el.remove();
    }
  });

  if (!cssText.trim()) {
    if (matchedEl) {
      (matchedEl as HTMLStyleElement).remove();
    }
    return;
  }

  if (matchedEl) {
    if ((matchedEl as HTMLStyleElement).textContent !== cssText) {
      (matchedEl as HTMLStyleElement).textContent = cssText;
    }
    return;
  }

  const styleEl = document.createElement('style');
  styleEl.setAttribute(attrName, themeId);
  styleEl.textContent = cssText;
  document.head.appendChild(styleEl);
}

export function mountActiveThemeAssets(
  themeId: string,
  themeCssText: string,
  fontCssText: string = getThemeFontCss(themeId)
): () => void {
  currentActiveThemeId = themeId;
  upsertThemeStyleElement(THEME_CSS_ATTR, themeId, themeCssText);
  upsertThemeStyleElement(THEME_FONT_ATTR, themeId, fontCssText);

  return () => {
    if (typeof document === 'undefined' || !document.head) return;
    // Only remove if another theme didn't take over under the same ID
    if (currentActiveThemeId === themeId) {
      currentActiveThemeId = null;
    }
    document.head
      .querySelectorAll<HTMLStyleElement>(`style[${THEME_CSS_ATTR}="${themeId}"]`)
      .forEach((el) => el.remove());
    document.head
      .querySelectorAll<HTMLStyleElement>(`style[${THEME_FONT_ATTR}="${themeId}"]`)
      .forEach((el) => el.remove());
  };
}

export function getMountedThemeAssetIds(): {
  cssThemeIds: string[];
  fontThemeIds: string[];
} {
  if (typeof document === 'undefined' || !document.head) {
    return { cssThemeIds: [], fontThemeIds: [] };
  }
  const cssThemeIds = Array.from(
    document.head.querySelectorAll<HTMLStyleElement>(`style[${THEME_CSS_ATTR}]`)
  )
    .map((el) => el.getAttribute(THEME_CSS_ATTR) || '')
    .filter(Boolean);
  const fontThemeIds = Array.from(
    document.head.querySelectorAll<HTMLStyleElement>(`style[${THEME_FONT_ATTR}]`)
  )
    .map((el) => el.getAttribute(THEME_FONT_ATTR) || '')
    .filter(Boolean);
  return { cssThemeIds, fontThemeIds };
}

export function useThemeAssets(themeId: string, themeCssText: string) {
  useLayoutEffect(() => {
    const fontCss = getThemeFontCss(themeId);
    return mountActiveThemeAssets(themeId, themeCssText, fontCss);
  }, [themeId, themeCssText]);
}
