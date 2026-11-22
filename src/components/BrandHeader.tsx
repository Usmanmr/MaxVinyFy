import React from 'react';
import type { DominantThemePalette } from '../utils/playerLogic';
import { DEFAULT_THEME_ID, type ThemeDefinition } from '../themes/themeRegistry';

export const BrandHeader = React.memo<{
  themePalette: DominantThemePalette;
  activeThemeId?: string;
  availableThemes?: readonly ThemeDefinition[];
  onSelectTheme?: (themeId: string) => void;
  isPlaying?: boolean;
  isStandby?: boolean;
  isDocumentHidden?: boolean;
  prefersReducedMotion?: boolean;
  compact?: boolean;
  className?: string;
}>(({
  themePalette,
  activeThemeId = DEFAULT_THEME_ID,
  compact = false,
  className = '',
}) => {
  return (
    <div
      id="app-brand-header"
      className={`relative z-30 flex items-center gap-2 min-w-0 shrink pl-1 ${className}`}
    >
      <div className="flex flex-col justify-center leading-none min-w-0">
        <p
          id="app-brand-subtitle"
          style={{
            color:
              activeThemeId === 'cd-hifi'
                ? '#00F0FF'
                : activeThemeId === 'aurora-deck'
                  ? '#4DE1FF'
                  : activeThemeId === 'streamline'
                    ? '#19C6A3'
                    : activeThemeId === 'desktop-98'
                      ? '#00E36D'
                      : activeThemeId === 'squircle-pmp'
                        ? '#E6007E'
                        : activeThemeId === 'click-wheel'
                          ? '#2B5FD9'
                          : activeThemeId === 'cassette-deck'
                            ? '#ff736a'
                            : activeThemeId === 'reel-to-reel'
                              ? '#FF9F43'
                              : themePalette.lightHex,
          }}
          className={`hidden xl:block ${
            compact ? 'text-[9.5px]' : 'text-[10.5px]'
          } font-medium tracking-wider opacity-95 leading-none truncate`}
        >
          {activeThemeId === 'cd-hifi'
            ? 'Sony Hi-Fi 3-Disc · Bravia TV'
            : activeThemeId === 'aurora-deck'
              ? 'Aurora Deck · Holo Field'
              : activeThemeId === 'streamline'
                ? 'Streamline'
                : activeThemeId === 'desktop-98'
                  ? "'98 Desktop Player & CRT Monitor"
                  : activeThemeId === 'squircle-pmp'
                    ? 'squircle pmp & oled monitor'
                    : activeThemeId === 'click-wheel'
                      ? 'Click Wheel & LCD Display'
                      : activeThemeId === 'cassette-deck'
                        ? 'Cassette Deck & Portable TV'
                        : activeThemeId === 'reel-to-reel'
                          ? 'Reel-to-Reel & Console TV'
                          : 'Retro Turntable & TV'}
        </p>
      </div>
    </div>
  );
});
