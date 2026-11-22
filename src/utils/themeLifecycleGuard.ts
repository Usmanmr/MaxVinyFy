import { useEffect } from 'react';
import { getMountedThemeAssetIds } from './themeStyleManager';

export interface ThemeLeakReport {
  unmountedThemeId: string;
  leakedStyles: string[];
  leakedCanvases: number;
  leakedRootNodes: number;
}

/**
 * Dev-only lifecycle leak guard executed after a theme unmounts.
 * Verifies inactive theme styles, non-zero canvases, and detached/stray theme roots are cleaned up.
 * Zero-cost in production builds.
 */
export function inspectUnmountedThemeCleanup(
  unmountedThemeId: string,
  containerSelector?: string
): ThemeLeakReport | null {
  if (!import.meta.env.DEV || typeof document === 'undefined') {
    return null;
  }

  const mounted = getMountedThemeAssetIds();
  const leakedStyles = mounted.cssThemeIds.filter((id) => id === unmountedThemeId);

  let leakedCanvases = 0;
  let leakedRootNodes = 0;
  if (containerSelector) {
    const nodes = document.querySelectorAll(containerSelector);
    leakedRootNodes = nodes.length;
    nodes.forEach((node) => {
      node.querySelectorAll('canvas').forEach((canvas) => {
        if (canvas.width > 0 || canvas.height > 0) {
          leakedCanvases += 1;
        }
      });
    });
  }

  const report: ThemeLeakReport = {
    unmountedThemeId,
    leakedStyles,
    leakedCanvases,
    leakedRootNodes,
  };

  if (leakedStyles.length > 0 || leakedCanvases > 0 || leakedRootNodes > 0) {
    console.warn(
      `[themeLifecycleGuard] Potential resource leak detected after unmounting "${unmountedThemeId}":`,
      report
    );
  }

  return report;
}

export function useThemeLifecycleGuard(themeId: string, containerSelector?: string) {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return () => {
      // Allow React unmount + sibling mount to settle
      window.setTimeout(() => {
        inspectUnmountedThemeCleanup(themeId, containerSelector);
      }, 120);
    };
  }, [themeId, containerSelector]);
}
