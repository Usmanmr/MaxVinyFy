import { useState, useEffect } from 'react';
import {
  extractCassetteSpinePaletteFromPixels,
  getCuratedCassetteShellFallbackPalette,
  type CassetteSpinePalette,
} from './cassetteDeckLogic';

const spinePaletteCache = new Map<string, CassetteSpinePalette>();
const inflightExtractions = new Map<string, Promise<CassetteSpinePalette>>();

/**
 * Samples album artwork onto a small offscreen canvas using CORS anonymous loading and extracts
 * a dominant album-art color palette (--cassette-shell-rgb / --cassette-shell-hex),
 * falling back to a curated track-specific molded cassette palette if CORS blocks pixel reads.
 */
export function resolveCassetteSpinePaletteForUrl(
  artworkUrl?: string | null,
  fallbackSeed?: string | null
): Promise<CassetteSpinePalette> {
  const trimmed = typeof artworkUrl === 'string' ? artworkUrl.trim() : '';
  const seedKey = (typeof fallbackSeed === 'string' && fallbackSeed.trim()) || trimmed || 'default-shell';
  const fallbackPalette = getCuratedCassetteShellFallbackPalette(seedKey);

  if (!trimmed || typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(fallbackPalette);
  }

  const cacheKey = `${trimmed}::${seedKey}`;
  const cached = spinePaletteCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const pending = inflightExtractions.get(cacheKey);
  if (pending) return pending;

  const task = new Promise<CassetteSpinePalette>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    let settled = false;
    const finish = (palette: CassetteSpinePalette) => {
      if (settled) return;
      settled = true;
      spinePaletteCache.set(cacheKey, palette);
      inflightExtractions.delete(cacheKey);
      resolve(palette);
    };

    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(fallbackPalette);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        const extracted = extractCassetteSpinePaletteFromPixels(data);
        finish(extracted.isFallbackCream ? fallbackPalette : extracted);
      } catch {
        // SecurityError on CORS-restricted remote cover -> curated dominant fallback palette
        finish(fallbackPalette);
      }
    };

    img.onerror = () => {
      finish(fallbackPalette);
    };

    img.src = trimmed;
  });

  inflightExtractions.set(cacheKey, task);
  return task;
}

export function useCassetteSpinePalette(
  artworkUrl?: string | null,
  enabled = true,
  fallbackSeed?: string | null
): CassetteSpinePalette {
  const cleanUrl = enabled && typeof artworkUrl === 'string' ? artworkUrl.trim() : '';
  const seedKey = (typeof fallbackSeed === 'string' && fallbackSeed.trim()) || cleanUrl || 'default-shell';
  const cacheKey = `${cleanUrl}::${seedKey}`;
  const [palette, setPalette] = useState<CassetteSpinePalette>(() =>
    cleanUrl
      ? spinePaletteCache.get(cacheKey) || getCuratedCassetteShellFallbackPalette(seedKey)
      : getCuratedCassetteShellFallbackPalette(seedKey)
  );

  useEffect(() => {
    const fallback = getCuratedCassetteShellFallbackPalette(seedKey);
    if (!cleanUrl) {
      setPalette(fallback);
      return;
    }

    const immediate = spinePaletteCache.get(cacheKey);
    if (immediate) {
      setPalette(immediate);
      return;
    }

    // Immediate deterministic fallback until async pixel sample completes
    setPalette(fallback);

    let cancelled = false;
    resolveCassetteSpinePaletteForUrl(cleanUrl, seedKey).then((resolved) => {
      if (!cancelled) setPalette(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [cleanUrl, seedKey, cacheKey]);

  return palette;
}

