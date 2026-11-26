import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Disc3,
  Pointer,
  ChevronDown,
  Trash2,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  formatDuration,
  triggerButtonHaptic,
  resolveActiveArtworkState,
  type TrackItem,
  type PlaylistPack,
  type DominantThemePalette,
} from '../utils/playerLogic';
import {
  THEME_REGISTRY,
  DEFAULT_THEME_ID,
  type ThemeDefinition,
} from '../themes/themeRegistry';
import {
  getCassetteSpineStripeColor,
  splitPlaylistIntoOrganizerColumns,
  splitPlaylistIntoEvenOddColumns,
} from '../utils/cassetteDeckLogic';
import { useCassetteSpinePalette } from '../utils/cassetteSpineColor';
import { useCdSpinePalette } from '../utils/cdSpineColor';
import { formatDesktop98PlaylistEntry } from '../utils/desktop98Logic';
import {
  computeRotatingCdTowerRackState,
  snapCdTowerRotationDeg,
} from '../utils/cdHifiLogic';
import { auroraHexToRgba, AURORA_PALETTE } from '../utils/auroraLogic';
import { retroAudio } from '../utils/retroAudioEngine';
import { BrandHeader } from './BrandHeader';
import { AuroraPlaylistGlobesTank } from './aurora/AuroraPlaylistGlobesTank';

/**
 * Shared Screwed-in Brushed-Metal Label Plate for Playlist Hardware Push-Buttons (Matching Turntable Controls).
 */
const PlaylistHardwareLabelPlate = React.memo<{ label: string }>(({ label }) => (
  <div className="relative min-w-[42px] sm:min-w-[46px] px-2 h-[12px] sm:h-[13px] rounded-[2px] overflow-hidden border border-[#d6c7b2]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_2px_rgba(0,0,0,0.7)] flex items-center justify-center shrink-0">
    <img
      src="/console/metal-plate.webp"
      alt=""
      aria-hidden="true"
      draggable={false}
      className="pointer-events-none absolute inset-0 w-full h-full object-cover"
    />
    <img
      src="/console/screw-head.webp"
      alt=""
      aria-hidden="true"
      draggable={false}
      className="pointer-events-none absolute left-[2px] top-1/2 -translate-y-1/2 w-[3px] h-[3px] z-10"
    />
    <img
      src="/console/screw-head.webp"
      alt=""
      aria-hidden="true"
      draggable={false}
      className="pointer-events-none absolute right-[2px] top-1/2 -translate-y-1/2 w-[3px] h-[3px] z-10"
    />
    <span className="relative z-10 font-mono text-[5.5px] sm:text-[6px] font-extrabold uppercase tracking-tight text-[#16120e] drop-shadow-[0_0.5px_0_rgba(255,255,255,0.65)] leading-none whitespace-nowrap">
      {label}
    </span>
  </div>
));

/**
 * Round Machined Metal Push-Button + Screwed-In Engraved Label Plate for the Playlist Box
 * (Exact same retro hardware theme as the controls on the turntable board).
 */
const PlaylistHardwarePushButton = React.memo<{
  id?: string;
  label: string;
  ariaLabel: string;
  title: string;
  disabled?: boolean;
  isPressed?: boolean;
  isBlinking?: boolean;
  highlightEmerald?: boolean;
  isReelTheme?: boolean;
  isCassetteTheme?: boolean;
  isCdHifiTheme?: boolean;
  isClickWheelTheme?: boolean;
  isSquircleTheme?: boolean;
  isDesktop98Theme?: boolean;
  isStreamlineTheme?: boolean;
  isAuroraTheme?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}>(
  ({
    id,
    label,
    ariaLabel,
    title,
    disabled = false,
    isPressed = false,
    isBlinking = false,
    highlightEmerald = false,
    isReelTheme = false,
    isCassetteTheme = false,
    isCdHifiTheme = false,
    isClickWheelTheme = false,
    isSquircleTheme = false,
    isDesktop98Theme = false,
    isStreamlineTheme = false,
    isAuroraTheme = false,
    onClick,
    children,
  }) => {
    const [momentaryDown, setMomentaryDown] = useState(false);
    const depressed = isPressed || momentaryDown;

    if (
      isAuroraTheme ||
      isStreamlineTheme ||
      isCdHifiTheme ||
      isClickWheelTheme ||
      isSquircleTheme ||
      isDesktop98Theme ||
      isCassetteTheme
    ) {
      return (
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-pressed={isPressed}
          title={title}
          data-pressed={depressed ? 'true' : 'false'}
          data-blinking={isBlinking ? 'true' : 'false'}
          onPointerDown={() => {
            if (!disabled) setMomentaryDown(true);
          }}
          onPointerUp={() => setMomentaryDown(false)}
          onPointerLeave={() => {
            if (momentaryDown) setMomentaryDown(false);
          }}
          onClick={onClick}
          style={{
            transform: depressed && !disabled ? 'translateY(1px)' : 'translateY(0px)',
            transition: 'transform 80ms linear, background-color 120ms linear',
          }}
          className={`${
            isDesktop98Theme
              ? 'h-[26px] sm:h-[28px] px-2.5 rounded-[3px] text-[10px]'
              : isCassetteTheme
                ? 'h-[36px] sm:h-[38px] px-2.5 rounded-[5px] text-[11px]'
                : isAuroraTheme || isStreamlineTheme
                  ? 'h-[40px] px-3 rounded-[10px] text-[11px]'
                  : 'h-[40px] sm:h-[44px] px-3 rounded-[8px] text-[11px]'
          } ${
            isAuroraTheme
              ? 'border border-[#00E5FF]/55 bg-[#00E5FF]/14 hover:bg-[#00E5FF]/24 text-[#EAF2FF] shadow-[0_0_16px_rgba(0,229,255,0.28),inset_0_1px_0_rgba(255,255,255,0.28)]'
              : 'border border-[#199e48] bg-[#1DB954] hover:bg-[#1ed760] text-white shadow-[0_2px_6px_rgba(29,185,84,0.32)]'
          } font-sans font-bold tracking-tight flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
            isBlinking
              ? isAuroraTheme
                ? 'spotify-connect-blink ring-2 ring-[#00E5FF]'
                : 'spotify-connect-blink ring-2 ring-[#1ed760]'
              : ''
          }`}
        >
          <span className="flex items-center justify-center shrink-0">{children}</span>
          <span className="leading-none whitespace-nowrap">
            {spotifyConnectedLabel(label)}
          </span>
        </button>
      );
    }

    if (isReelTheme) {
      return (
        <div className="flex flex-col items-center justify-end gap-0.5 shrink-0">
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            aria-pressed={isPressed}
            title={title}
            data-pressed={depressed ? 'true' : 'false'}
            data-blinking={isBlinking ? 'true' : 'false'}
            onPointerDown={() => {
              if (!disabled) setMomentaryDown(true);
            }}
            onPointerUp={() => setMomentaryDown(false)}
            onPointerLeave={() => {
              if (momentaryDown) setMomentaryDown(false);
            }}
            onClick={onClick}
            style={{
              transform: depressed && !disabled ? 'translateY(1.5px)' : 'translateY(0px)',
              transition: 'transform 80ms linear, background-color 120ms linear',
            }}
            className={`relative w-[30px] h-[30px] rounded-full border border-[#6E7276] flex items-center justify-center cursor-pointer disabled:opacity-40 focus:outline-none ${
              isBlinking ? 'spotify-connect-blink ring-2 ring-[#1ed760]' : ''
            } ${
              highlightEmerald
                ? 'bg-[#1DB954] text-white shadow-[0_2px_6px_rgba(29,185,84,0.38)]'
                : 'r2r-aluminum-fascia text-[#2b1a0e] shadow-[0_2px_5px_rgba(0,0,0,0.4)]'
            }`}
          >
            {children}
          </button>
          <span className="px-1.5 py-[1px] rounded-[2px] border border-[#8c7e6a] bg-[#EFE9DC] font-mono text-[6px] font-bold uppercase tracking-tight text-[#2b1a0e] leading-none whitespace-nowrap">
            {label}
          </span>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-end gap-0.5 shrink-0">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-pressed={isPressed}
          title={title}
          data-pressed={depressed ? 'true' : 'false'}
          data-blinking={isBlinking ? 'true' : 'false'}
          onPointerDown={() => {
            if (!disabled) setMomentaryDown(true);
          }}
          onPointerUp={() => setMomentaryDown(false)}
          onPointerLeave={() => {
            if (momentaryDown) setMomentaryDown(false);
          }}
          onClick={onClick}
          style={{
            transform: depressed && !disabled ? 'translateY(1.5px)' : 'translateY(0px)',
            transition: 'transform 80ms linear, opacity 120ms linear',
          }}
          className={`relative w-[28px] h-[28px] sm:w-[32px] sm:h-[32px] rounded-full flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none ${
            isBlinking ? 'spotify-connect-blink ring-2 ring-[#1ed760]' : ''
          } ${
            highlightEmerald
              ? 'ring-1 ring-emerald-400/70 shadow-[0_2px_6px_rgba(0,0,0,0.75)]'
              : 'shadow-[0_2px_6px_rgba(0,0,0,0.75)]'
          }`}
        >
          <img
            src={depressed ? '/console/pushbutton-down.webp' : '/console/pushbutton-up.webp'}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none w-[26px] h-[26px] sm:w-[30px] sm:h-[30px] object-contain"
          />
          <span
            className={`pointer-events-none absolute inset-0 flex items-center justify-center ${
              highlightEmerald
                ? 'text-emerald-950'
                : depressed
                ? 'text-amber-300'
                : 'text-[#18130e]'
            }`}
          >
            {children}
          </span>
        </button>
        <PlaylistHardwareLabelPlate label={label} />
      </div>
    );
  }
);

function spotifyConnectedLabel(rawLabel: string): string {
  return rawLabel === 'SPOTIFY' ? 'Spotify' : rawLabel;
}

interface PlaylistQueueBoxProps {
  playlists: PlaylistPack[];
  activePlaylist: PlaylistPack;
  activeTrackId: string;
  isPlaying?: boolean;
  lowPowerMode?: boolean;
  isLoadingPlaylist?: boolean;
  spotifyConnected?: boolean;
  spotifyUserLabel?: string;
  needsInitialSpotifyConnect?: boolean;
  guidanceActive?: boolean;
  isDocumentHidden?: boolean;
  prefersReducedMotion: boolean;
  showCompactBrandHeader?: boolean;
  themePalette: DominantThemePalette;
  activeThemeId?: string;
  viewportLayout?: 'desktop' | 'mobile-landscape' | 'mobile-portrait';
  auroraAccents?: { primaryHex: string; secondaryHex: string };
  availableThemes?: readonly ThemeDefinition[];
  onSelectTheme?: (themeId: string) => void;
  parentPlaylistCoverUrl?: string;
  onSelectPlaylist: (playlistId: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onSelectTrack: (trackId: string) => void;
  onOpenSpotifyModal?: () => void;
  onResolvedPerTrackArtwork?: (trackId: string, artworkUrl: string) => void;
}

/**
 * Requirement 9: Individual Playlist Track Row with Song-Specific Artwork, Retry/Fallback & Loading Skeleton
 */
const PlaylistTrackRow = React.memo<{
  item: TrackItem;
  trackIndex: number;
  isCurrent: boolean;
  lowPowerMode: boolean;
  activeThemeId?: string;
  auroraAccentHex?: string;
  parentPlaylistCoverUrl?: string;
  activeRowRef: React.MutableRefObject<HTMLButtonElement | null>;
  onSelectTrack: (trackId: string) => void;
  onResolvedPerTrackArtwork?: (trackId: string, artworkUrl: string) => void;
}>(
  ({
    item,
    trackIndex,
    isCurrent,
    lowPowerMode,
    activeThemeId = DEFAULT_THEME_ID,
    auroraAccentHex = AURORA_PALETTE.cyan,
    parentPlaylistCoverUrl,
    activeRowRef,
    onSelectTrack,
    onResolvedPerTrackArtwork,
  }) => {
    const isReelTheme = activeThemeId === 'reel-to-reel';
    const isCassetteTheme = activeThemeId === 'cassette-deck';
    const isCdHifiTheme = activeThemeId === 'cd-hifi';
    const isClickWheelTheme = activeThemeId === 'click-wheel';
    const isSquircleTheme = activeThemeId === 'squircle-pmp';
    const isDesktop98Theme = activeThemeId === 'desktop-98';
    const isStreamlineTheme = activeThemeId === 'streamline';
    const isAuroraTheme = activeThemeId === 'aurora-deck';
    const spineColor = getCassetteSpineStripeColor(trackIndex);
    const [failedCount, setFailedCount] = useState<number>(0);
    const [imgLoaded, setImgLoaded] = useState<boolean>(false);
    const [fetchedSongArt, setFetchedSongArt] = useState<string | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);

    useEffect(() => {
      setFailedCount(0);
      setImgLoaded(false);
    }, [item.id, item.artworkUrl]);

    const effectiveTrackForArt = useMemo<TrackItem>(
      () =>
        fetchedSongArt
          ? {
              ...item,
              artworkUrl: fetchedSongArt,
              images: [{ url: fetchedSongArt, width: 640, height: 640 }, ...(item.images || [])],
            }
          : item,
      [item, fetchedSongArt]
    );

    const artState = useMemo(
      () => resolveActiveArtworkState(effectiveTrackForArt, failedCount, parentPlaylistCoverUrl),
      [effectiveTrackForArt, failedCount, parentPlaylistCoverUrl]
    );

    useEffect(() => {
      const el = imgRef.current;
      if (el && el.complete && el.naturalWidth > 0) {
        setImgLoaded(true);
      }
    }, [artState.activeUrl, item.id]);

    // If song-specific artwork is missing or all initial candidates failed, fetch individual song artwork with retry
    useEffect(() => {
      if (!artState.isPlaceholder || !item.id || !item.title || item.id === 'standby-empty') return;

      let cancelled = false;
      let retryTimerId: number | null = null;
      const fetchWithRetry = async (attempt: number) => {
        try {
          const params = new URLSearchParams({
            trackId: item.id,
            title: item.title,
            artist: item.artist || '',
          });
          const res = await fetch(`/api/spotify/track-artwork?${params.toString()}`);
          if (res.ok) {
            const data = (await res.json()) as { artworkUrl?: string | null };
            if (!cancelled && data?.artworkUrl) {
              setFetchedSongArt(data.artworkUrl);
              setFailedCount(0);
              onResolvedPerTrackArtwork?.(item.id, data.artworkUrl);
              return;
            }
          }
        } catch {
          // retry if possible
        }
        if (!cancelled && attempt < 1) {
          retryTimerId = window.setTimeout(() => {
            retryTimerId = null;
            if (!cancelled) fetchWithRetry(attempt + 1);
          }, 350);
        }
      };

      fetchWithRetry(0);
      return () => {
        cancelled = true;
        if (retryTimerId !== null) {
          window.clearTimeout(retryTimerId);
        }
      };
    }, [artState.isPlaceholder, item.id, item.title, item.artist, onResolvedPerTrackArtwork]);

    const spinePalette = useCassetteSpinePalette(
      isCassetteTheme && !artState.isPlaceholder ? artState.activeUrl : '',
      isCassetteTheme,
      item.id || item.title
    );
    const cdSpinePalette = useCdSpinePalette(
      isCdHifiTheme && !artState.isPlaceholder ? artState.activeUrl : '',
      item.id || item.title,
      isCdHifiTheme
    );

    if (isCdHifiTheme) {
      return (
        <div
          data-cd-jewel-slot={trackIndex + 1}
          style={{ perspective: '900px' }}
          className="relative rounded-[3px] bg-[#090C12]/95 border border-[#2E3748] p-[1.5px] shadow-[inset_0_1px_4px_rgba(0,0,0,0.9)] overflow-visible"
        >
          <button
            ref={isCurrent ? activeRowRef : null}
            type="button"
            data-track-id={item.id}
            data-cd-jewel-case="true"
            data-cd-loaded={isCurrent ? 'true' : 'false'}
            data-cd-spine-bg={cdSpinePalette.bgHex}
            onClick={() => {
              triggerButtonHaptic(lowPowerMode);
              if (!lowPowerMode) {
                retroAudio.triggerCdTrackChangeCue();
              }
              onSelectTrack(item.id);
            }}
            aria-current={isCurrent ? 'true' : undefined}
            aria-label={`Load Compact Disc ${item.title}`}
            className={`cd-jewel-case-slot group/jewel relative w-full h-[26px] min-h-[24px] rounded-[2.5px] flex items-stretch overflow-hidden text-left transition-all duration-200 cursor-pointer ${
              isCurrent
                ? 'cd-jewel-case-slot--active translate-x-[10px] z-20'
                : 'translate-x-0 hover:[transform:perspective(900px)_translateZ(20px)_translateX(12px)] hover:shadow-[0_10px_20px_rgba(0,0,0,0.85),0_0_10px_rgba(0,240,255,0.28)] hover:z-30'
            }`}
          >
            {/* Left Hinged Ribbed Clear Polystyrene Endcap (width: 12px) */}
            <div
              aria-hidden="true"
              data-jewel-spine-width="12"
              className="cd-jewel-ridged-spine w-[12px] shrink-0 flex flex-col items-center justify-center border-r border-white/35 bg-[#111722]"
            >
              <span
                className={`w-[3px] h-[14px] rounded-full ${
                  isCurrent
                    ? 'bg-[#00F0FF] shadow-[0_0_6px_#00F0FF]'
                    : 'bg-white/35'
                }`}
              />
            </div>

            {/* Color-Matched Vibrant CD Jewel Case Spine Face: Zero <img>, Bold Song Title ONLY */}
            <div
              style={{
                background: `linear-gradient(90deg, ${cdSpinePalette.bgHex} 0%, ${cdSpinePalette.borderHex} 100%)`,
                color: cdSpinePalette.inkHex,
              }}
              className="relative flex-1 min-w-0 flex items-center px-2.5 overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="cd-jewel-acrylic-glare pointer-events-none absolute inset-0 z-10"
              />
              <p
                style={{ color: cdSpinePalette.inkHex }}
                className="relative z-20 font-sans text-[11px] font-extrabold tracking-tight truncate leading-none"
              >
                {item.title}
              </p>
            </div>
          </button>
        </div>
      );
    }

    if (isCassetteTheme) {
      return (
        <div
          data-cas-track-slot="matte-charcoal"
          className="relative shrink-0 h-[46px] min-h-[46px] max-h-[46px] rounded-[2.5px] bg-[#18191B] p-[2px] border border-[#3A3E42] shadow-[inset_0_2px_4px_rgba(0,0,0,0.92),0_1px_0_rgba(255,255,255,0.25)] overflow-hidden box-border"
        >
          {/* Hidden/Preload image to drive real artwork resolution & failure retries cleanly */}
          {!artState.isPlaceholder && artState.activeUrl && (
            <img
              ref={imgRef}
              src={artState.activeUrl}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setImgLoaded(true)}
              onError={() => {
                setImgLoaded(false);
                setFailedCount((prev) => prev + 1);
              }}
              className="sr-only"
            />
          )}

          <button
            ref={isCurrent ? activeRowRef : null}
            type="button"
            data-track-id={item.id}
            data-spine-color={spinePalette.baseHex}
            data-cas-pulled-out={isCurrent ? 'true' : 'false'}
            onClick={() => {
              triggerButtonHaptic(lowPowerMode);
              onSelectTrack(item.id);
            }}
            aria-current={isCurrent ? 'true' : undefined}
            aria-label={`Play ${item.title}`}
            style={{
              borderColor: isCurrent ? '#E61919' : '#686C70',
              boxShadow: isCurrent
                ? '0 4px 10px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.9)'
                : '0 1.5px 3px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.78)',
            }}
            className={`group/cas relative w-full h-full min-h-0 rounded-[2px] border px-1.5 py-0.5 flex items-center justify-between gap-1.5 text-left transition-transform duration-150 cursor-pointer bg-gradient-to-b from-[#E6E8EA] via-[#D0D3D6] to-[#AEB2B8] text-[#141516] ${
              isCurrent
                ? 'translate-x-[5px] z-10'
                : 'translate-x-0 hover:translate-x-[3px]'
            }`}
          >
            {/* Recessed Mechanical Active-Track Latch & Dominant Album-Art Color Spine Indicator */}
            <div
              data-cas-mechanical-indicator={isCurrent ? 'active' : 'idle'}
              className="relative z-10 w-[11px] h-[28px] rounded-[1.5px] bg-[#18191B] border border-[#565A62] shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.92)] flex flex-col items-center justify-between py-1 shrink-0"
            >
              <span
                aria-hidden="true"
                style={{
                  backgroundColor: isCurrent ? '#E61919' : '#3A1212',
                  boxShadow: isCurrent ? '0 0 5px rgba(230, 25, 25, 0.95)' : 'none',
                }}
                className="w-[4.5px] h-[4.5px] rounded-full border border-black/80"
              />
              <span
                aria-hidden="true"
                style={{ backgroundColor: spinePalette.baseHex }}
                className="w-[6px] h-[11px] rounded-[0.5px] border border-white/40 transition-colors duration-300"
              />
            </div>

            {/* Physical Cassette Spine Single-Line Paper Label Plate — Song Title ONLY */}
            <div className="relative z-10 min-w-0 flex-1 h-[30px] flex items-center rounded-[1.5px] border border-[#8C9094] bg-gradient-to-b from-[#F4F6F8] via-[#E6E8EA] to-[#CFD3D6] px-2 shadow-inner overflow-hidden">
              <span
                aria-hidden="true"
                style={{ backgroundColor: spinePalette.baseHex }}
                className="w-[3px] h-[18px] rounded-[1px] mr-1.5 shrink-0 transition-colors duration-300"
              />
              <p
                data-cas-handwritten="true"
                className="cas-condensed-label font-extrabold text-[11px] sm:text-[11.5px] text-[#141516] leading-none truncate tracking-tight w-full"
              >
                {item.title}
              </p>
            </div>
          </button>
        </div>
      );
    }

    // '98 Desktop Player classic green-on-black numbered row ("1. Artist - Title    3:11") in VT323 pixel font
    if (isDesktop98Theme) {
      const formattedEntry = formatDesktop98PlaylistEntry(
        trackIndex,
        item.artist,
        item.title,
        item.durationSec
      );
      return (
        <button
          ref={isCurrent ? activeRowRef : null}
          type="button"
          data-track-id={item.id}
          onClick={() => {
            triggerButtonHaptic(lowPowerMode);
            onSelectTrack(item.id);
          }}
          aria-current={isCurrent ? 'true' : undefined}
          aria-label={`Play ${item.title} by ${item.artist}`}
          className={`w-full px-1.5 py-0.5 flex items-center justify-between gap-2 text-left font-['VT323',monospace] text-[15px] leading-tight cursor-pointer transition-opacity ${
            isCurrent
              ? 'bg-[#1F3B2A] text-[#FFFFFF]'
              : 'bg-[#000D06] hover:bg-[#1F3B2A]/55 text-[#00C853]'
          }`}
        >
          <span className="truncate">{formattedEntry.numberedTitle}</span>
          <span
            className={`tabular-nums shrink-0 ${
              isCurrent ? 'text-[#FFFFFF]' : 'text-[#00C853]'
            }`}
          >
            {formattedEntry.durationText}
          </span>
        </button>
      );
    }

    return (
      <button
        ref={isCurrent ? activeRowRef : null}
        type="button"
        data-track-id={item.id}
        data-spine-color={isCassetteTheme ? spineColor : undefined}
        onClick={() => {
          triggerButtonHaptic(lowPowerMode);
          onSelectTrack(item.id);
        }}
        aria-current={isCurrent ? 'true' : undefined}
        aria-label={`Play ${item.title} by ${item.artist}`}
        style={
          isAuroraTheme
            ? {
                borderColor: isCurrent ? auroraHexToRgba(auroraAccentHex, 0.52) : 'rgba(255,255,255,0.10)',
                backgroundColor: isCurrent ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.04)',
                boxShadow: isCurrent
                  ? `0 10px 26px rgba(0, 0, 0, 0.55), 0 0 18px ${auroraHexToRgba(auroraAccentHex, 0.22)}`
                  : '0 4px 12px rgba(0, 0, 0, 0.28)',
              }
            : isStreamlineTheme
            ? undefined
            : isSquircleTheme
              ? {
                  borderColor: isCurrent ? '#E6007E' : '#55503C',
                }
              : isClickWheelTheme
                ? {
                    borderColor: isCurrent ? '#2B5FD9' : '#E2E4E8',
                  }
                : isCassetteTheme
                  ? {
                      borderColor: isCurrent ? '#E03E2D' : '#5e626a',
                      boxShadow: isCurrent
                        ? '0 4px 12px rgba(0, 0, 0, 0.75), 0 0 8px rgba(255, 59, 48, 0.25)'
                        : 'inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 1px 3px rgba(0, 0, 0, 0.5)',
                      transform: isCurrent ? 'translateX(8px)' : 'translateX(0px)',
                    }
                  : isReelTheme
                    ? {
                        borderColor: isCurrent ? '#E8590C' : '#b7a88e',
                        boxShadow: isCurrent
                          ? '0 0 12px rgba(255, 159, 67, 0.55), 0 4px 10px rgba(0, 0, 0, 0.4)'
                          : '0 1px 2px rgba(0, 0, 0, 0.25)',
                        transform: isCurrent ? 'translateX(5px)' : 'translateX(0px)',
                      }
                    : isCurrent
                      ? {
                          borderColor: '#d97706',
                        }
                      : undefined
        }
        className={`relative w-full overflow-hidden flex items-center justify-between gap-2 text-left transition-[transform,opacity] active:translate-y-[1px] cursor-pointer ${
          isAuroraTheme
            ? 'aurora-depth-row border rounded-[12px] min-h-[46px] px-2.5 py-1.5 backdrop-blur-md'
            : isStreamlineTheme
            ? `border-0 rounded-[10px] min-h-[48px] px-2.5 py-1.5 ${
                isCurrent
                  ? 'bg-[#1D232B] shadow-[inset_3px_0_0_#19C6A3]'
                  : 'bg-transparent hover:bg-[#1D232B]'
              }`
            : isSquircleTheme
              ? `border sq-pressable rounded-[6px] min-h-[42px] px-2.5 py-1.5 ${
                  isCurrent
                    ? 'bg-[#E6007E]/18 text-[#FFFFFF] shadow-[inset_3px_0_0_#E6007E]'
                    : 'bg-[#0B0A0A] hover:bg-[#55503C]/35 text-[#FFFFFF]'
                }`
              : isClickWheelTheme
                ? `border rounded-[6px] min-h-[42px] px-2.5 py-1.5 ${
                    isCurrent
                      ? 'cw-active-row-gradient shadow-[0_2px_6px_rgba(43,95,217,0.3)]'
                      : 'bg-[#FAFAFA] hover:bg-[#ECEEF2] text-[#1D1D1F]'
                  }`
                : isCassetteTheme
                  ? `border rounded-[3px] min-h-[38px] px-2 pt-[6px] pb-1 ${
                      isCurrent
                        ? 'bg-[#f4efe3] text-[#16171a]'
                        : 'bg-[#E6DFCE] hover:bg-[#f2ecde] text-[#1C1D20]'
                    }`
                  : `border rounded-[3px] min-h-[42px] px-2.5 py-1.5 ${
                      isReelTheme
                        ? isCurrent
                          ? 'bg-[#fff7e8] text-[#1f1309] border-l-4 border-t-2'
                          : 'bg-[#EFE9DC] hover:bg-[#f7f1e3] text-[#2b1a0e] border-t-2 border-t-[#c97e38]/45'
                        : isCurrent
                          ? 'bg-gradient-to-r from-[#422612] via-[#331c0d] to-[#261409] text-[#fff3e0] shadow-[inset_0_1px_0_rgba(255,220,170,0.3)]'
                          : 'bg-[#1a0f08]/75 hover:bg-[#2a180d]/90 text-[#edd8be] border-[#5c391e]/55'
                    }`
        }`}
      >
        {/* Edge-On Colored Cassette Spine Top Stripe Band */}
        {isCassetteTheme && (
          <span
            aria-hidden="true"
            style={{ backgroundColor: spineColor }}
            className="pointer-events-none absolute top-0 inset-x-0 h-[3px]"
          />
        )}

        <div className="flex items-center gap-2.5 min-w-0">
          {isCassetteTheme && (
            <span
              data-testid={isCurrent ? 'cas-spine-active-led' : undefined}
              aria-hidden="true"
              style={{
                backgroundColor: isCurrent ? '#FF3B30' : '#4a4d54',
                boxShadow: isCurrent ? '0 0 6px rgba(255, 59, 48, 0.95)' : 'none',
              }}
              className="w-[6px] h-[6px] rounded-full border border-black/60 shrink-0"
            />
          )}
          <div
            style={
              isAuroraTheme && isCurrent
                ? {
                    borderColor: auroraAccentHex,
                    boxShadow: `0 0 14px ${auroraHexToRgba(auroraAccentHex, 0.72)}`,
                  }
                : undefined
            }
            className={`relative w-8 h-8 overflow-hidden shrink-0 border flex items-center justify-center ${
              isAuroraTheme
                ? 'rounded-[8px] border-white/[0.16] bg-[#06070C]/80'
                : isStreamlineTheme
                ? 'rounded-[6px] border-white/[0.08] bg-[#0F1115]'
                : isSquircleTheme
                  ? `rounded-[14px] bg-[#181410] ${
                      isCurrent ? 'border-[#E6007E]' : 'border-[#857F74]/55'
                    }`
                  : isClickWheelTheme
                    ? 'rounded-[4px] border-[#D8DADE] bg-[#F4F5F7]'
                    : isCassetteTheme
                      ? 'rounded-[2px] border-[#7c7668] bg-[#d8d0bc]'
                      : isReelTheme
                        ? 'rounded-[2px] border-[#8f7c60] bg-[#dfd4be]'
                        : 'rounded-[2px] border-amber-200/25 bg-[#120b06]'
            }`}
          >
            {!imgLoaded && !artState.isPlaceholder && (
              <div
                data-row-art-skeleton="true"
                className={`absolute inset-0 flex items-center justify-center z-10 ${
                  isAuroraTheme
                    ? 'bg-white/[0.08]'
                    : isStreamlineTheme
                    ? 'bg-[#1D232B]'
                    : isSquircleTheme
                      ? 'bg-[#1f1914]'
                      : isClickWheelTheme
                        ? 'bg-[#ECEEF2]'
                        : 'bg-gradient-to-br from-[#2d1b0e] via-[#3f2614] to-[#160d07]'
                }`}
              >
                <Disc3
                  strokeWidth={1.75}
                  className={`w-3.5 h-3.5 ${
                    isAuroraTheme
                      ? 'text-[#4DE1FF]/70'
                      : isStreamlineTheme
                      ? 'text-[#5E6673]'
                      : isSquircleTheme
                        ? 'text-[#9B938B]'
                        : isClickWheelTheme
                          ? 'text-[#8A8F98]'
                          : 'text-amber-200/45'
                  }`}
                />
              </div>
            )}

            {!artState.isPlaceholder && artState.activeUrl ? (
              <img
                ref={imgRef}
                src={artState.activeUrl}
                alt={`${item.title} artwork`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setImgLoaded(true)}
                onError={() => {
                  setImgLoaded(false);
                  setFailedCount((prev) => prev + 1);
                }}
                className={`w-full h-full object-cover transition-opacity duration-150 ${
                  imgLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            ) : (
              <Disc3
                strokeWidth={1.75}
                className={`w-4 h-4 ${
                  isAuroraTheme
                    ? 'text-[#4DE1FF]/75'
                    : isStreamlineTheme
                    ? 'text-[#5E6673]'
                    : isSquircleTheme
                      ? 'text-[#9B938B]'
                      : isClickWheelTheme
                        ? 'text-[#8A8F98]'
                        : isCassetteTheme
                          ? 'text-[#1B3B8B]'
                          : isReelTheme
                            ? 'text-[#6B4A2F]'
                            : 'text-amber-200/65'
                }`}
              />
            )}
          </div>
          <div className="min-w-0">
            <p
              style={
                isAuroraTheme && isCurrent
                  ? { textShadow: `0 0 12px ${auroraHexToRgba(auroraAccentHex, 0.35)}` }
                  : undefined
              }
              className={`truncate ${
                isAuroraTheme
                  ? `font-display text-[13px] tracking-[0.04em] leading-tight ${
                      isCurrent ? 'font-normal text-[#EAF2FF]' : 'font-light text-[#EAF2FF]/90'
                    }`
                  : isStreamlineTheme
                  ? `font-sans text-[13px] font-semibold leading-tight ${
                      isCurrent ? 'text-[#19C6A3]' : 'text-[#FFFFFF]'
                    }`
                  : isSquircleTheme
                    ? `font-sans text-[13px] font-bold lowercase leading-tight ${
                        isCurrent ? 'text-[#FFFFFF]' : 'text-[#FFFFFF]/90'
                      }`
                    : isClickWheelTheme
                      ? `font-sans font-semibold text-[13px] leading-tight ${
                          isCurrent ? 'text-white' : 'text-[#1D1D1F]'
                        }`
                      : isCassetteTheme
                        ? 'text-xs font-bold cas-condensed-label tracking-normal text-[#16171a]'
                        : isReelTheme
                          ? 'text-xs font-bold font-mono text-[#1f1309]'
                          : 'text-xs font-bold engraved-wood-text'
              }`}
            >
              {item.title}
            </p>
            <p
              className={`truncate ${
                isAuroraTheme
                  ? 'font-sans text-[11px] font-light text-[#8E9AB8] leading-tight mt-0.5'
                  : isStreamlineTheme
                  ? 'font-sans text-[11.5px] text-[#A7AFBC] leading-tight mt-0.5'
                  : isSquircleTheme
                    ? 'font-sans text-[9.5px] uppercase tracking-[0.08em] text-[#9B938B] leading-tight'
                    : isClickWheelTheme
                      ? `font-sans text-[11px] leading-tight ${
                          isCurrent ? 'text-white/85' : 'text-[#6E6E73]'
                        }`
                      : isCassetteTheme
                        ? 'text-[10.5px] font-mono text-[#484b52]'
                        : isReelTheme
                          ? 'text-[10.5px] font-mono text-[#5e4228]'
                          : 'text-[10.5px] text-amber-200/70'
              }`}
            >
              {item.artist}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            style={
              isAuroraTheme && isCurrent ? { color: auroraAccentHex } : undefined
            }
            className={`tabular-nums shrink-0 ${
              isAuroraTheme
                ? `font-mono font-extralight text-[11.5px] ${isCurrent ? '' : 'text-[#8E9AB8]'}`
                : isStreamlineTheme
                ? `font-sans text-[12px] font-medium ${
                    isCurrent ? 'text-[#19C6A3]' : 'text-[#A7AFBC]'
                  }`
                : isSquircleTheme
                  ? `text-[11px] font-sans font-bold ${isCurrent ? 'text-[#E6007E]' : 'text-[#F26A1B]'}`
                  : isClickWheelTheme
                    ? `text-[11px] font-sans font-medium ${isCurrent ? 'text-white' : 'text-[#6E6E73]'}`
                    : isCassetteTheme
                      ? isCurrent
                        ? 'text-[11px] font-mono text-[#E03E2D] font-bold'
                        : 'text-[11px] font-mono text-[#3a3d45]'
                      : isReelTheme
                        ? isCurrent
                          ? 'text-[11px] font-mono text-[#E8590C] font-bold'
                          : 'text-[11px] font-mono text-[#5b4128]'
                        : 'text-[11px] font-mono text-amber-200/75'
            }`}
          >
            {formatDuration(item.durationSec)}
          </span>
          {isClickWheelTheme && (
            <span
              aria-hidden="true"
              className={`text-xs font-semibold leading-none ${
                isCurrent ? 'text-white/90' : 'text-[#B0B4BC]'
              }`}
            >
              &rsaquo;
            </span>
          )}
        </div>
      </button>
    );
  }
);

export const PlaylistQueueBox = React.memo<PlaylistQueueBoxProps>(
  ({
    playlists,
    activePlaylist,
    activeTrackId,
    isPlaying = false,
    lowPowerMode = false,
    isLoadingPlaylist = false,
    spotifyConnected = false,
    spotifyUserLabel = 'Connect Spotify Account',
    needsInitialSpotifyConnect = false,
    guidanceActive = false,
    isDocumentHidden = false,
    prefersReducedMotion,
    showCompactBrandHeader = false,
    themePalette,
    activeThemeId = DEFAULT_THEME_ID,
    viewportLayout = 'desktop',
    auroraAccents,
    availableThemes = THEME_REGISTRY,
    onSelectTheme,
    parentPlaylistCoverUrl,
    onSelectPlaylist,
    onDeletePlaylist,
    onSelectTrack,
    onOpenSpotifyModal,
    onResolvedPerTrackArtwork,
  }) => {
    const activeRowRef = useRef<HTMLButtonElement | null>(null);
    const tracksScrollRef = useRef<HTMLDivElement | null>(null);
    const dropdownRef = useRef<HTMLDivElement | null>(null);

    const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
    const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
    const [dockedArtFailedCount, setDockedArtFailedCount] = useState<number>(0);

    const hasTracks = activePlaylist.tracks.length > 0;
    const activeTrackItem = useMemo(
      () =>
        activePlaylist.tracks.find((t) => t.id === activeTrackId) ||
        activePlaylist.tracks[0] ||
        null,
      [activePlaylist.tracks, activeTrackId]
    );

    useEffect(() => {
      setDockedArtFailedCount(0);
    }, [activeTrackItem?.id, activeTrackItem?.artworkUrl]);

    const dockedArtState = useMemo(
      () =>
        activeTrackItem
          ? resolveActiveArtworkState(activeTrackItem, dockedArtFailedCount, parentPlaylistCoverUrl)
          : { activeUrl: '', isPlaceholder: true },
      [activeTrackItem, dockedArtFailedCount, parentPlaylistCoverUrl]
    );

    const shouldAnimateGuidance =
      needsInitialSpotifyConnect && guidanceActive && !isDocumentHidden && !prefersReducedMotion;

    // Close playlist dropdown on outside click
    useEffect(() => {
      if (!isDropdownOpen) return;
      const handlePointerDown = (e: PointerEvent) => {
        if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
          setIsDropdownOpen(false);
          setPendingDeleteId(null);
        }
      };
      document.addEventListener('pointerdown', handlePointerDown);
      return () => document.removeEventListener('pointerdown', handlePointerDown);
    }, [isDropdownOpen]);

    // Auto-scroll highlighted active track inside its own scroll container ONLY (never scroll window/document)
    useEffect(() => {
      const row = activeRowRef.current;
      if (!hasTracks || !row) return;
      const colParent = row.closest('[data-cas-scroll-col="true"]') as HTMLDivElement | null;
      const container = colParent || tracksScrollRef.current;
      if (!container) return;
      const rowTop = row.offsetTop;
      const rowBottom = rowTop + row.offsetHeight;
      const viewTop = container.scrollTop;
      const viewBottom = viewTop + container.clientHeight;
      if (rowTop < viewTop) {
        container.scrollTop = rowTop;
      } else if (rowBottom > viewBottom) {
        container.scrollTop = rowBottom - container.clientHeight;
      }
    }, [activeTrackId, activePlaylist.id, hasTracks]);

    const isReelTheme = activeThemeId === 'reel-to-reel';
    const isCassetteTheme = activeThemeId === 'cassette-deck';
    const isCdHifiTheme = activeThemeId === 'cd-hifi';
    const isClickWheelTheme = activeThemeId === 'click-wheel';
    const isSquircleTheme = activeThemeId === 'squircle-pmp';
    const isDesktop98Theme = activeThemeId === 'desktop-98';
    const isStreamlineTheme = activeThemeId === 'streamline';
    const isAuroraTheme = activeThemeId === 'aurora-deck';
    const auroraAccentHex = auroraAccents?.primaryHex || AURORA_PALETTE.cyan;

    const cassetteOrganizerColumns = useMemo(
      () => (isCassetteTheme ? splitPlaylistIntoOrganizerColumns(activePlaylist.tracks) : null),
      [isCassetteTheme, activePlaylist.tracks]
    );

    const cassetteMobileEvenOddColumns = useMemo(
      () => (isCassetteTheme ? splitPlaylistIntoEvenOddColumns(activePlaylist.tracks) : null),
      [isCassetteTheme, activePlaylist.tracks]
    );

    // 2.2 Interactive 3D Rotating Vertical CD Tower Rack State (360° Y-Axis Rotation + Magnetic Slot Snapping)
    const [cdTowerRotationDeg, setCdTowerRotationDeg] = useState<number>(0);
    const [cdTowerHoveredSlot, setCdTowerHoveredSlot] = useState<number | null>(null);
    const cdTowerDragRef = useRef<{ active: boolean; startX: number; startDeg: number }>({
      active: false,
      startX: 0,
      startDeg: 0,
    });

    const activeTrackSlotIndex = useMemo(
      () => activePlaylist.tracks.findIndex((t) => t.id === activeTrackId),
      [activePlaylist.tracks, activeTrackId]
    );

    const cdTowerState = useMemo(
      () =>
        computeRotatingCdTowerRackState(
          cdTowerRotationDeg,
          Math.max(4, activePlaylist.tracks.length),
          activeTrackSlotIndex >= 0 ? activeTrackSlotIndex : 0,
          cdTowerHoveredSlot
        ),
      [cdTowerRotationDeg, activePlaylist.tracks.length, activeTrackSlotIndex, cdTowerHoveredSlot]
    );

    return (
      <div
        className={
          isCassetteTheme
            ? 'w-full h-full flex flex-col justify-between min-h-0'
            : 'w-full h-full flex flex-col min-h-0'
        }
      >
        <section
          id="playlist-panel"
          aria-label={isCdHifiTheme ? '3D Rotating Vertical CD Jewel Case Tower Rack' : 'Spotify Playlist Queue'}
          className={`${
            isAuroraTheme
              ? 'aurora-playlist-panel-shell rounded-[18px] p-3 sm:p-3.5 text-[#EAF2FF]'
              : isStreamlineTheme
              ? 'sl-card walnut-furniture-cabinet p-3 sm:p-3.5'
              : isCdHifiTheme
                ? 'cd-jewel-tower-rack rounded-[8px] p-2.5 sm:p-3 text-[#F1F5F9]'
                : isDesktop98Theme
                  ? 'd98-window walnut-furniture-cabinet rounded-[2px] p-1 sm:p-1.5'
                  : isSquircleTheme
                    ? 'walnut-furniture-cabinet rounded-[14px] p-2.5 sm:p-3'
                    : isClickWheelTheme
                      ? 'walnut-furniture-cabinet rounded-[14px] p-2.5 sm:p-3'
                      : isCassetteTheme
                        ? 'cas-organizer-rack p-2 sm:p-2.5 text-[#141516]'
                        : isReelTheme
                          ? 'r2r-walnut-cabinet walnut-furniture-cabinet p-2.5 sm:p-3'
                          : 'walnut-furniture-cabinet p-2.5 sm:p-3'
          } panel-contain relative flex flex-col justify-start select-none w-full flex-1 min-h-0 overflow-hidden z-10`}
        >
        {/* 2.2 Brushed Aluminum & Smoked Acrylic 3D Rotating Vertical CD Tower Header Strip */}
        {isCdHifiTheme && (
          <div
            id="cd-jewel-rack-header"
            className="mb-1.5 px-2 py-1 rounded-[4px] border border-white/15 bg-gradient-to-r from-[#1E2430] via-[#2B3344] to-[#1E2430] flex items-center justify-between gap-1.5 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#00F0FF] shadow-[0_0_6px_#00F0FF] shrink-0" />
              <span className="font-mono text-[8px] font-bold tracking-[0.12em] text-[#E2E8F0] uppercase truncate">
                3D ROTATING CD TOWER · {Math.round(cdTowerState.normalizedRotationDeg)}°
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                id="cd-rack-spin-left-btn"
                type="button"
                onClick={() => {
                  triggerButtonHaptic(lowPowerMode);
                  setCdTowerRotationDeg((prev) => snapCdTowerRotationDeg(prev - 45, 45));
                }}
                aria-label="Spin CD Tower Left 45 Degrees"
                title="Spin CD Tower Left (Drag Horizontally to Spin 360°)"
                className="px-1.5 py-0.5 rounded-[2px] bg-[#0F172A] border border-[#38BDF8]/60 font-mono text-[7px] font-bold text-[#00F0FF] cursor-pointer active:translate-y-[1px]"
              >
                ◀ SPIN
              </button>
              <button
                id="cd-rack-spin-right-btn"
                type="button"
                onClick={() => {
                  triggerButtonHaptic(lowPowerMode);
                  setCdTowerRotationDeg((prev) => snapCdTowerRotationDeg(prev + 45, 45));
                }}
                aria-label="Spin CD Tower Right 45 Degrees"
                title="Spin CD Tower Right (Drag Horizontally to Spin 360°)"
                className="px-1.5 py-0.5 rounded-[2px] bg-[#0F172A] border border-[#38BDF8]/60 font-mono text-[7px] font-bold text-[#00F0FF] cursor-pointer active:translate-y-[1px]"
              >
                SPIN ▶
              </button>
              <span className="font-mono text-[7.5px] font-semibold text-[#38BDF8] tabular-nums ml-0.5">
                {activePlaylist.tracks.length} DISCS
              </span>
            </div>
          </div>
        )}

        {/* Window 3 Title Bar for '98 Desktop Player */}
        {isDesktop98Theme && (
          <div id="d98-playlist-titlebar" className="d98-titlebar mb-1 shrink-0">
            <span className="font-['Silkscreen',monospace] text-[8.5px] font-bold tracking-wider text-[#FFFFFF] uppercase leading-none shrink-0">
              PLAYLIST EDITOR
            </span>
            <div aria-hidden="true" className="d98-grip-lines flex-1" />
            <div aria-hidden="true" className="flex items-center gap-1 shrink-0">
              <span className="d98-win-dot" />
              <span className="d98-win-dot" />
              <span className="d98-win-dot d98-win-dot--close" />
            </div>
          </div>
        )}

        {/* Four Corner Phillips Screw Fasteners on Brushed Satin Silver Aluminum Cassette Playlist Rack (Section 2.6) */}
        {isCassetteTheme && (
          <>
            {[
              { pos: 'tl', cls: 'top-1 left-1', rot: 'rotate-[25deg]' },
              { pos: 'tr', cls: 'top-1 right-1', rot: 'rotate-[115deg]' },
              { pos: 'bl', cls: 'bottom-1 left-1', rot: 'rotate-[205deg]' },
              { pos: 'br', cls: 'bottom-1 right-1', rot: 'rotate-[295deg]' },
            ].map((sc) => (
              <span
                key={sc.pos}
                data-cas-rack-screw={sc.pos}
                aria-hidden="true"
                className={`pointer-events-none absolute ${sc.cls} w-[10px] h-[10px] rounded-full bg-[#24272C] border border-[#565A62] shadow-[inset_0_1px_2px_rgba(0,0,0,0.88),0_1px_0_rgba(255,255,255,0.75)] flex items-center justify-center z-30`}
              >
                <span
                  className={`w-[7px] h-[7px] rounded-full bg-[radial-gradient(circle_at_30%_28%,#FFFFFF_0%,#C8CCD2_50%,#686C70_100%)] flex items-center justify-center ${sc.rot}`}
                >
                  <span className="w-[5px] h-[1px] bg-[#18191B]" />
                </span>
              </span>
            ))}
          </>
        )}

        {/* Four Corner Slot-Head Screws (Retro Turntable theme only — cleaned off all other themes) */}
        {!isAuroraTheme && !isStreamlineTheme && !isCdHifiTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && !isCassetteTheme && !isReelTheme && (
          <>
            <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute top-1 left-1 w-2 h-2 z-30 opacity-85" />
            <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute top-1 right-1 w-2 h-2 z-30 opacity-85" />
            <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute bottom-1 left-1 w-2 h-2 z-30 opacity-85" />
            <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 z-30 opacity-85" />
          </>
        )}

        {showCompactBrandHeader && (
          <div className="pb-1.5 mb-1.5 border-b border-amber-200/15 shrink-0">
            <BrandHeader
              themePalette={themePalette}
              activeThemeId={activeThemeId}
              availableThemes={availableThemes}
              onSelectTheme={onSelectTheme}
              isPlaying={isPlaying}
              isStandby={!hasTracks}
              isDocumentHidden={isDocumentHidden}
              prefersReducedMotion={prefersReducedMotion}
              compact
            />
          </div>
        )}

        {/* Top Bar: Playlist Selector Plate + Spotify Action Button */}
        <div
          className={`relative z-30 flex items-center justify-between gap-1.5 ${
            isDesktop98Theme ? 'pb-1 mb-1 border-b border-[#10161F]' : 'pb-1.5 mb-1.5 border-b'
          } ${
            isDesktop98Theme
              ? ''
              : isAuroraTheme
                ? 'border-white/[0.12]'
                : isStreamlineTheme
                ? 'border-white/[0.06]'
                : isCdHifiTheme
                  ? 'border-[#2E384B]'
                  : isSquircleTheme
                    ? 'border-[#857F74]/45'
                    : isClickWheelTheme
                      ? 'border-[#D8DADE]'
                      : isCassetteTheme
                        ? 'border-[#C6C3B8]'
                        : isReelTheme
                          ? 'border-[#5a3b22]'
                          : 'border-amber-200/20'
          } shrink-0`}
        >
          <div
            id="playlist-selector-dropdown"
            ref={dropdownRef}
            className="relative flex-1 min-w-0 flex items-center gap-1"
          >
            <button
              id="playlist-selector-trigger"
              type="button"
              onClick={() => {
                triggerButtonHaptic(lowPowerMode);
                setIsDropdownOpen((prev) => !prev);
                setPendingDeleteId(null);
              }}
              aria-haspopup="listbox"
              aria-expanded={isDropdownOpen}
              aria-label="Select or Manage Loaded Playlists"
              className={`relative w-full ${
                isDesktop98Theme
                  ? 'h-[26px] sm:h-[28px] px-2 d98-bevel-btn'
                  : isCassetteTheme || isCdHifiTheme
                    ? 'h-[36px] sm:h-[38px] px-2.5'
                    : 'h-[40px] sm:h-[44px] px-2.5 sm:px-3.5'
              } overflow-hidden flex items-center justify-between gap-1.5 cursor-pointer text-left active:translate-y-[1px] ${
                isDesktop98Theme
                  ? ''
                  : isAuroraTheme
                    ? 'aurora-playlist-header-glass rounded-[12px] bg-[#0B0E1D]/72 hover:bg-[#10162C]/85 border border-[#00E5FF]/32 transition-colors'
                    : isStreamlineTheme
                    ? 'rounded-[12px] bg-[#1D232B]/75 hover:bg-[#1D232B] border border-white/[0.08] transition-colors'
                    : isCdHifiTheme
                      ? 'rounded-[4px] bg-[#121824] hover:bg-[#182132] border border-[#38455E] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : isSquircleTheme
                        ? 'sq-pressable rounded-[8px] bg-[#55503C] border border-[#857F74] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : isClickWheelTheme
                          ? 'rounded-[8px] bg-[#FAFAFA] border border-[#C3C7CC] shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)]'
                          : isCassetteTheme
                            ? 'rounded-[2px] bg-gradient-to-b from-[#F4F6F8] via-[#D0D3D6] to-[#B8BCC0] hover:from-[#FFFFFF] hover:to-[#C8CCD0] border border-[#686C70] shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_1px_2px_rgba(0,0,0,0.35)]'
                            : isReelTheme
                              ? 'rounded-[3px] r2r-aluminum-fascia border border-[#72767a]'
                              : 'rounded-[3px] border border-[#d6c7b2]/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_3px_7px_rgba(0,0,0,0.75)]'
              }`}
            >
              {!isAuroraTheme && !isStreamlineTheme && !isCdHifiTheme && !isReelTheme && !isCassetteTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && (
                <img
                  src="/console/metal-plate.webp"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                />
              )}
              {!isAuroraTheme && !isStreamlineTheme && !isCdHifiTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && !isCassetteTheme && !isReelTheme && (
                <>
                  <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute top-1 left-1 w-1.5 h-1.5 z-20" />
                  <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 z-20" />
                  <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute bottom-1 left-1 w-1.5 h-1.5 z-20" />
                  <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute bottom-1 right-1 w-1.5 h-1.5 z-20" />
                </>
              )}

              <div
                className={`relative z-10 min-w-0 flex-1 leading-tight ${
                  isAuroraTheme || isStreamlineTheme || isCdHifiTheme || isClickWheelTheme || isSquircleTheme || isDesktop98Theme || isCassetteTheme
                    ? ''
                    : isReelTheme
                      ? 'bg-[#EFE9DC] border border-[#8c7e6a] rounded-[2px] px-2 py-0.5 shadow-inner'
                      : ''
                }`}
              >
                <p
                  className={`font-display ${
                    isDesktop98Theme
                      ? "font-['Silkscreen',monospace] text-[8.5px] text-[#00E36D]"
                      : 'text-[11px] sm:text-xs font-bold'
                  } truncate ${
                    isDesktop98Theme
                      ? ''
                      : isAuroraTheme
                        ? 'font-display font-light text-[13px] tracking-[0.04em] text-[#EAF2FF]'
                        : isStreamlineTheme
                        ? 'font-sans text-[13px] font-semibold text-[#FFFFFF]'
                        : isCdHifiTheme
                          ? 'font-mono text-[11px] font-bold tracking-wider uppercase text-[#00F0FF]'
                          : isSquircleTheme
                            ? 'font-sans lowercase text-[#FFFFFF]'
                            : isClickWheelTheme
                              ? 'font-sans text-[#1D1D1F]'
                              : isCassetteTheme
                                ? 'uppercase tracking-wide cas-condensed-label font-extrabold text-[#141516]'
                                : isReelTheme
                                  ? 'uppercase tracking-wide text-[#1e140c]'
                                  : 'uppercase tracking-wide text-[#17130f] drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]'
                  }`}
                >
                  {hasTracks
                    ? activePlaylist.name
                    : isSquircleTheme
                      ? 'select playlist'
                      : 'Select Playlist'}
                </p>
                {!isDesktop98Theme && (
                  <p
                    className={`text-[9.5px] font-medium truncate tabular-nums ${
                      isAuroraTheme
                        ? 'font-mono font-extralight text-[10.5px] text-[#8E9AB8]'
                        : isStreamlineTheme
                        ? 'font-sans text-[11px] text-[#A7AFBC]'
                        : isCdHifiTheme
                          ? 'font-mono text-[9.5px] text-[#94A3B8]'
                          : isSquircleTheme
                            ? 'font-sans uppercase tracking-[0.08em] text-[#FFFFFF]/80'
                            : isClickWheelTheme
                              ? 'font-sans text-[#6E6E73]'
                              : isCassetteTheme
                                ? 'cas-technical-num font-semibold text-[#4E5158]'
                                : isReelTheme
                                  ? 'font-mono font-bold text-[#5b3f25]'
                                  : 'font-mono font-bold text-[#2b241d]/90 drop-shadow-[0_1px_0_rgba(255,255,255,0.5)]'
                    }`}
                  >
                    {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'} ·{' '}
                    {activePlaylist.tracks.length} tracks
                  </p>
                )}
              </div>

              {/* Hardware/Label Dropdown Chevron */}
              <span
                className={`relative z-10 ${
                  isDesktop98Theme ? 'w-4 h-4' : 'w-6 h-6'
                } rounded-full flex items-center justify-center shrink-0`}
              >
                {isDesktop98Theme ? (
                  <ChevronDown
                    strokeWidth={2.5}
                    className={`w-3 h-3 text-[#00E36D] transition-transform duration-150 ${
                      isDropdownOpen ? 'rotate-180 text-[#D8A01D]' : ''
                    }`}
                  />
                ) : isCdHifiTheme ? (
                  <span className="w-6 h-6 rounded-[3px] bg-[#0B0F17] border border-[#38455E] flex items-center justify-center">
                    <ChevronDown
                      strokeWidth={2.3}
                      className={`w-3.5 h-3.5 text-[#00F0FF] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#FFB020]' : ''
                      }`}
                    />
                  </span>
                ) : isAuroraTheme ? (
                  <span className="w-6 h-6 rounded-full bg-white/[0.06] border border-white/[0.16] flex items-center justify-center">
                    <ChevronDown
                      strokeWidth={2}
                      className={`w-3.5 h-3.5 text-[#8E9AB8] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#4DE1FF]' : ''
                      }`}
                    />
                  </span>
                ) : isStreamlineTheme ? (
                  <span className="w-6 h-6 rounded-full bg-[#0F1115] border border-white/10 flex items-center justify-center">
                    <ChevronDown
                      strokeWidth={2.2}
                      className={`w-3.5 h-3.5 text-[#A7AFBC] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#19C6A3]' : ''
                      }`}
                    />
                  </span>
                ) : isSquircleTheme ? (
                  <span className="w-6 h-6 rounded-full bg-[#0B0A0A] border border-[#857F74] flex items-center justify-center">
                    <ChevronDown
                      strokeWidth={2.5}
                      className={`w-3.5 h-3.5 text-[#FFFFFF] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#E6007E]' : ''
                      }`}
                    />
                  </span>
                ) : isClickWheelTheme ? (
                  <span className="w-6 h-6 rounded-full bg-gradient-to-b from-[#FFFFFF] to-[#E2E4E8] border border-[#C3C7CC] flex items-center justify-center shadow-sm">
                    <ChevronDown
                      strokeWidth={2.5}
                      className={`w-3.5 h-3.5 text-[#1D1D1F] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#3478F6]' : ''
                      }`}
                    />
                  </span>
                ) : isCassetteTheme ? (
                  <span className="w-6 h-6 rounded-[2px] bg-[#DFDBD0] border border-[#B8B3A4] flex items-center justify-center">
                    <ChevronDown
                      strokeWidth={2.5}
                      className={`w-3.5 h-3.5 text-[#141516] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#D64541]' : ''
                      }`}
                    />
                  </span>
                ) : isReelTheme ? (
                  <span className="w-6 h-6 rounded-full r2r-aluminum-fascia border border-[#72767a] flex items-center justify-center">
                    <ChevronDown
                      strokeWidth={2.5}
                      className={`w-3.5 h-3.5 text-[#2b1a0e] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#E8590C]' : ''
                      }`}
                    />
                  </span>
                ) : (
                  <>
                    <img
                      src={isDropdownOpen ? '/console/pushbutton-down.webp' : '/console/pushbutton-up.webp'}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    />
                    <ChevronDown
                      strokeWidth={2.5}
                      className={`relative z-10 w-3.5 h-3.5 text-[#17130f] transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-amber-300' : ''
                      }`}
                    />
                  </>
                )}
              </span>
            </button>

            {/* Tiny Beveled Delete Button Integrated Directly in '98 Playlist Header */}
            {isDesktop98Theme && (
              <button
                id="d98-header-delete-playlist-btn"
                type="button"
                disabled={playlists.length === 0}
                aria-label="Delete Active Playlist"
                title="Delete Active Playlist"
                onClick={() => {
                  triggerButtonHaptic(lowPowerMode);
                  if (activePlaylist.id && playlists.length > 0) {
                    onDeletePlaylist(activePlaylist.id);
                  }
                }}
                className="d98-bevel-btn h-[26px] sm:h-[28px] px-1.5 font-['Silkscreen',monospace] text-[8px] font-bold text-[#FFFFFF] hover:text-[#D8A01D] flex items-center justify-center gap-0.5 cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Trash2 strokeWidth={2.2} className="w-2.5 h-2.5" />
                <span>DEL</span>
              </button>
            )}

            {/* Dropdown Menu Listing All Loaded/Saved Playlists with Delete Buttons */}
            {isDropdownOpen && (
              <div
                id="playlist-selector-menu"
                role="listbox"
                aria-label="Saved Playlists"
                className={`absolute left-0 right-0 top-full mt-1 z-50 max-h-56 overflow-y-auto p-1.5 space-y-1 ${
                  isAuroraTheme
                    ? 'aurora-dropdown-sheet aurora-glass-panel rounded-[14px] bg-[#090B14]/92'
                    : isStreamlineTheme
                    ? 'rounded-[14px] border border-white/10 bg-[#161A20] shadow-[0_12px_32px_rgba(0,0,0,0.65)]'
                    : isCdHifiTheme
                      ? 'rounded-[6px] border border-[#38455E] bg-[#0D131F] shadow-[0_14px_30px_rgba(0,0,0,0.92)]'
                      : isDesktop98Theme
                        ? 'rounded-[2px] border-2 border-[#6E8298] bg-[#000D06] shadow-[0_14px_30px_rgba(0,0,0,0.92)]'
                        : isSquircleTheme
                          ? 'rounded-[8px] border border-[#857F74] bg-[#0B0A0A] shadow-[0_14px_30px_rgba(0,0,0,0.88)]'
                          : isClickWheelTheme
                            ? 'rounded-[8px] border border-[#C3C7CC] bg-[#FAFAFA] shadow-[0_14px_30px_rgba(15,23,42,0.2)]'
                            : isCassetteTheme
                              ? 'rounded-[4px] border-2 border-[#C6C3B8] bg-[#F2F1EC] shadow-[0_12px_26px_rgba(0,0,0,0.28)]'
                              : isReelTheme
                                ? 'rounded-[3px] border-2 border-[#8c7e6a] bg-[#EFE9DC] shadow-[0_14px_30px_rgba(0,0,0,0.45)]'
                                : 'rounded-[3px] border-2 border-[#a87c4f] bg-[#1a0f08] shadow-[0_14px_30px_rgba(0,0,0,0.92)]'
                }`}
              >
                {playlists.length === 0 ? (
                  <div
                    className={`px-2.5 py-3 text-center text-[11px] ${
                      isAuroraTheme
                        ? 'font-display font-light text-[#8E9AB8]'
                        : isStreamlineTheme
                        ? 'font-sans text-[#A7AFBC]'
                        : isDesktop98Theme
                          ? "font-['VT323',monospace] text-[14px] text-[#00C853]"
                          : isSquircleTheme
                            ? 'font-sans text-[#9B938B]'
                            : isClickWheelTheme
                              ? 'font-sans text-[#6E6E73]'
                              : isCassetteTheme
                                ? 'cas-condensed-label font-semibold text-[#4E5158]'
                                : isReelTheme
                                  ? 'font-mono text-[#5b3f25]'
                                  : 'font-mono text-amber-100/60'
                    }`}
                  >
                    No saved playlists. Click Spotify to load one.
                  </div>
                ) : (
                  playlists.map((pl) => {
                    const isSelected = pl.id === activePlaylist.id;
                    const isConfirmingDelete = pendingDeleteId === pl.id;
                    return (
                      <div
                        key={pl.id}
                        data-playlist-row-id={pl.id}
                        className={`group/plrow flex items-center justify-between gap-1.5 px-2 py-1.5 border ${
                          isAuroraTheme
                            ? isSelected
                              ? 'rounded-[10px] bg-white/[0.10] border-[#4DE1FF]/70 text-[#EAF2FF]'
                              : 'rounded-[10px] bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-[#EAF2FF]'
                            : isStreamlineTheme
                            ? isSelected
                              ? 'rounded-[10px] bg-[#1D232B] border-[#19C6A3] text-[#19C6A3]'
                              : 'rounded-[10px] bg-[#0F1115]/60 hover:bg-[#1D232B] border-white/[0.06] text-[#FFFFFF]'
                            : isDesktop98Theme
                              ? isSelected
                                ? 'rounded-[2px] bg-[#1F3B2A] border-[#00E36D] text-[#FFFFFF]'
                                : 'rounded-[2px] bg-[#000D06] hover:bg-[#1F3B2A]/60 border-[#27313E] text-[#00C853]'
                              : isSquircleTheme
                                ? isSelected
                                  ? 'rounded-[6px] bg-[#E6007E]/20 border-[#E6007E] text-[#FFFFFF]'
                                  : 'rounded-[6px] bg-[#4A3A2E]/60 hover:bg-[#55503C] border-[#55503C] text-[#FFFFFF]/90'
                                : isClickWheelTheme
                                  ? isSelected
                                    ? 'rounded-[6px] cw-active-row-gradient border-[#2B5FD9] text-white'
                                    : 'rounded-[6px] bg-white hover:bg-[#ECEEF2] border-[#E2E4E8] text-[#1D1D1F]'
                                  : isCassetteTheme
                                    ? isSelected
                                      ? 'rounded-[3px] bg-[#E9E6DA] border-[#D64541] text-[#141516]'
                                      : 'rounded-[3px] bg-white/80 hover:bg-[#E9E6DA] border-[#C6C3B8] text-[#141516]'
                                    : isReelTheme
                                      ? isSelected
                                        ? 'rounded-[3px] bg-[#fff7e8] border-[#E8590C] text-[#1f1309]'
                                        : 'rounded-[3px] bg-[#e5dcc9] hover:bg-[#f7f1e3] border-[#a89982] text-[#2b1a0e]'
                                      : isSelected
                                        ? 'rounded-[3px] bg-[#382111] border-amber-400/65 text-amber-100'
                                        : 'rounded-[3px] bg-[#24150b]/85 hover:bg-[#2f1b0e] border-[#7a4f2a]/45 text-amber-100/85'
                        }`}
                      >
                        {isConfirmingDelete ? (
                          <div className="w-full flex items-center justify-between gap-1.5 py-0.5">
                            <span
                              className={`text-[10px] font-bold truncate ${
                                isAuroraTheme
                                  ? 'font-display font-light text-[#EAF2FF]'
                                  : isStreamlineTheme
                                  ? 'font-sans text-[#FFFFFF]'
                                  : isDesktop98Theme
                                    ? "font-['Silkscreen',monospace] text-[8.5px] text-[#FFFFFF]"
                                    : isSquircleTheme
                                      ? 'font-sans text-[#FFFFFF]'
                                      : isClickWheelTheme
                                        ? isSelected
                                          ? 'font-sans text-white'
                                          : 'font-sans text-[#1D1D1F]'
                                        : isCassetteTheme
                                          ? 'cas-condensed-label font-extrabold text-[#141516]'
                                          : isReelTheme
                                            ? 'font-mono text-[#2b1a0e]'
                                            : 'font-mono text-amber-200'
                              }`}
                            >
                              Delete &ldquo;{pl.name}&rdquo;?
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                data-confirm-delete-playlist={pl.id}
                                aria-label={`Confirm Delete ${pl.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerButtonHaptic(lowPowerMode);
                                  onDeletePlaylist(pl.id);
                                  setPendingDeleteId(null);
                                }}
                                className="px-2 py-0.5 rounded-[4px] border border-red-300/60 bg-gradient-to-b from-red-500 to-red-700 text-white font-mono text-[9.5px] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] flex items-center gap-0.5 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                              <button
                                type="button"
                                data-cancel-delete-playlist={pl.id}
                                aria-label="Cancel Delete Playlist"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPendingDeleteId(null);
                                }}
                                className={`relative px-2 py-0.5 rounded-[4px] overflow-hidden font-mono text-[9.5px] font-extrabold cursor-pointer ${
                                  isAuroraTheme
                                    ? 'bg-white/[0.08] border border-white/[0.16] text-[#EAF2FF]'
                                    : isStreamlineTheme
                                    ? 'bg-[#1D232B] border border-white/10 text-[#FFFFFF]'
                                    : isDesktop98Theme
                                      ? 'd98-bevel-btn text-[#FFFFFF]'
                                      : isSquircleTheme
                                        ? 'bg-[#55503C] border border-[#857F74] text-[#FFFFFF]'
                                        : isClickWheelTheme
                                          ? 'bg-[#E2E4E8] border border-[#C3C7CC] text-[#1D1D1F]'
                                          : isCassetteTheme
                                            ? 'bg-[#DFDBD0] border border-[#B8B3A4] text-[#141516]'
                                            : isReelTheme
                                              ? 'r2r-aluminum-fascia border border-[#72767a] text-[#2b1a0e]'
                                              : 'border border-[#d6c7b2]/50 text-[#17130f]'
                                }`}
                              >
                                {!isAuroraTheme && !isStreamlineTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && !isCassetteTheme && !isReelTheme && (
                                  <img
                                    src="/console/metal-plate.webp"
                                    alt=""
                                    aria-hidden="true"
                                    draggable={false}
                                    className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                                  />
                                )}
                                <span className="relative z-10">Cancel</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              data-playlist-option-id={pl.id}
                              onClick={() => {
                                triggerButtonHaptic(lowPowerMode);
                                onSelectPlaylist(pl.id);
                                setIsDropdownOpen(false);
                                setPendingDeleteId(null);
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <p
                                className={`text-xs truncate ${
                                  isAuroraTheme
                                    ? 'font-display font-light text-[#EAF2FF]'
                                    : isStreamlineTheme
                                    ? 'font-sans font-bold'
                                    : isDesktop98Theme
                                      ? "font-['VT323',monospace] text-[15px] font-bold"
                                      : isCassetteTheme
                                        ? 'cas-condensed-label font-extrabold text-[#141516]'
                                        : 'font-display font-bold'
                                }`}
                              >
                                {pl.name}
                              </p>
                              <p
                                className={`text-[9.5px] truncate ${
                                  isAuroraTheme
                                    ? 'font-mono font-extralight text-[#8E9AB8]'
                                    : isStreamlineTheme
                                    ? 'font-sans text-[#A7AFBC]'
                                    : isDesktop98Theme
                                      ? "font-['VT323',monospace] text-[12px] text-[#00C853]"
                                      : isSquircleTheme
                                        ? 'font-sans text-[#9B938B]'
                                        : isClickWheelTheme
                                          ? isSelected
                                            ? 'font-sans text-white/85'
                                            : 'font-sans text-[#6E6E73]'
                                          : isCassetteTheme
                                            ? 'cas-technical-num text-[#4E5158]'
                                            : isReelTheme
                                              ? 'font-mono text-[#5b3f25]'
                                              : 'font-mono text-amber-200/60'
                                }`}
                              >
                                {pl.tracks.length} tracks
                              </p>
                            </button>
                            {/* Delete Control (Peel-off sticker on hover for Cassette Organizer, themed button elsewhere) */}
                            {isCassetteTheme ? (
                              <button
                                type="button"
                                data-delete-playlist-id={pl.id}
                                aria-label={`Delete playlist ${pl.name}`}
                                title={`Peel off / Delete ${pl.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerButtonHaptic(lowPowerMode);
                                  setPendingDeleteId(pl.id);
                                }}
                                className="cas-peel-sticker relative px-1.5 py-0.5 rounded-[2px] flex items-center gap-0.5 text-[8px] cas-condensed-label font-extrabold text-[#D64541] cursor-pointer shrink-0 opacity-85 sm:opacity-0 sm:group-hover/plrow:opacity-100 sm:group-focus-within/plrow:opacity-100 focus-visible:opacity-100 transition-opacity"
                              >
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 border-r border-t border-[#B8A35C] bg-[#FDF8E4] rotate-45 -ml-0.5"
                                />
                                <Trash2 strokeWidth={2.2} className="w-2.5 h-2.5" />
                                <span>DEL</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-delete-playlist-id={pl.id}
                                aria-label={`Delete playlist ${pl.name}`}
                                title={`Delete ${pl.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerButtonHaptic(lowPowerMode);
                                  setPendingDeleteId(pl.id);
                                }}
                                className={`relative w-6 h-6 rounded-full flex items-center justify-center hover:text-red-500 cursor-pointer shrink-0 active:translate-y-[1px] ${
                                  isAuroraTheme
                                    ? 'bg-white/[0.08] border border-white/[0.16] text-[#8E9AB8] hover:text-[#FFB24D]'
                                    : isStreamlineTheme
                                    ? 'bg-[#1D232B] border border-white/10 text-[#A7AFBC] hover:text-red-400'
                                    : isDesktop98Theme
                                      ? 'd98-bevel-btn !rounded-[2px]'
                                      : isSquircleTheme
                                        ? 'bg-[#0B0A0A] border border-[#857F74] text-[#FFFFFF]'
                                        : isClickWheelTheme
                                          ? 'bg-[#E2E4E8] border border-[#C3C7CC] text-[#1D1D1F]'
                                          : isReelTheme
                                            ? 'r2r-aluminum-fascia border border-[#72767a] text-[#2b1a0e]'
                                            : 'text-[#18130e]'
                                }`}
                              >
                                {!isAuroraTheme && !isStreamlineTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && !isReelTheme && (
                                  <img
                                    src="/console/pushbutton-up.webp"
                                    alt=""
                                    aria-hidden="true"
                                    draggable={false}
                                    className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                                  />
                                )}
                                <Trash2 strokeWidth={2.2} className="relative z-10 w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Action Push-Button Immediately to the Right of the Playlist Dropdown */}
          <div className="flex items-end gap-1.5 shrink-0">
            {needsInitialSpotifyConnect && shouldAnimateGuidance && onOpenSpotifyModal && (
              <button
                id="spotify-hand-pointer"
                type="button"
                aria-label="Click Connect Spotify"
                onClick={() => {
                  triggerButtonHaptic(lowPowerMode);
                  onOpenSpotifyModal();
                }}
                className={`hand-pointer-nudge relative ${
                  isDesktop98Theme ? 'h-[26px] px-1.5 rounded-[2px]' : 'h-[32px] px-2 rounded-[6px]'
                } overflow-hidden border border-[#1ed760] font-bold text-xs flex items-center justify-center shadow-md cursor-pointer ${
                  isAuroraTheme
                    ? 'bg-white/[0.08] text-[#4DE1FF]'
                    : isStreamlineTheme
                    ? 'bg-[#161A20] text-[#19C6A3]'
                    : isDesktop98Theme
                      ? 'bg-[#0A0F0A] text-[#00E36D]'
                      : isSquircleTheme
                        ? 'bg-[#0B0A0A] text-[#FFFFFF]'
                        : isClickWheelTheme
                          ? 'bg-[#FFFFFF] text-[#1D1D1F]'
                          : isCassetteTheme
                            ? 'bg-[#E9E6DA] text-[#141516]'
                            : isReelTheme
                              ? 'r2r-aluminum-fascia text-[#2b1a0e]'
                              : 'text-[#17130f]'
                }`}
              >
                {!isAuroraTheme && !isStreamlineTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && !isCassetteTheme && !isReelTheme && (
                  <img
                    src="/console/metal-plate.webp"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <Pointer strokeWidth={2.2} className="relative z-10 w-4 h-4 rotate-90" />
              </button>
            )}

            {onOpenSpotifyModal && (
              <PlaylistHardwarePushButton
                id="spotify-connect-btn"
                label="SPOTIFY"
                ariaLabel="Connect Spotify Account and Select Playlist"
                title={
                  spotifyConnected
                    ? `Spotify Connected (${spotifyUserLabel})`
                    : 'Connect Spotify'
                }
                isPressed={spotifyConnected}
                isBlinking={shouldAnimateGuidance}
                highlightEmerald={spotifyConnected || needsInitialSpotifyConnect}
                isReelTheme={isReelTheme}
                isCassetteTheme={isCassetteTheme}
                isCdHifiTheme={isCdHifiTheme}
                isClickWheelTheme={isClickWheelTheme}
                isSquircleTheme={isSquircleTheme}
                isDesktop98Theme={isDesktop98Theme}
                isStreamlineTheme={isStreamlineTheme}
                isAuroraTheme={isAuroraTheme}
                onClick={() => {
                  triggerButtonHaptic(lowPowerMode);
                  onOpenSpotifyModal();
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current"
                  aria-hidden="true"
                >
                  <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424c-.18.295-.563.387-.857.207-2.35-1.434-5.305-1.76-8.786-.963-.335.077-.67-.133-.746-.469-.077-.334.132-.67.469-.745 3.809-.87 7.076-.496 9.713 1.115.293.18.386.563.207.855zm1.224-2.722c-.226.367-.706.482-1.072.257-2.687-1.652-6.785-2.131-9.965-1.166-.413.127-.848-.106-.973-.517-.125-.413.108-.848.52-.973 3.632-1.102 8.147-.568 11.234 1.328.366.226.48.707.256 1.071zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71c-.493.15-1.016-.129-1.166-.623-.148-.495.13-1.015.625-1.166 3.532-1.073 9.404-.866 13.115 1.337.445.264.59.838.327 1.282-.264.443-.838.59-1.283.327z" />
                </svg>
              </PlaylistHardwarePushButton>
            )}
          </div>
        </div>

        {/* Loading Skeletons for Playlist While Fetching */}
        {isLoadingPlaylist ? (
          <div
            id="playlist-loading-skeleton"
            aria-label="Loading Playlist Tracks"
            className="flex-1 space-y-1.5 overflow-hidden pr-1 min-h-0"
          >
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className={`w-full min-h-[42px] px-2.5 py-1.5 rounded-[4px] flex items-center justify-between gap-2.5 border ${
                  isAuroraTheme
                    ? 'bg-white/[0.04] border-white/[0.1] rounded-[12px]'
                    : isStreamlineTheme
                    ? 'bg-[#1D232B]/55 border-white/[0.06] rounded-[10px]'
                    : isDesktop98Theme
                      ? 'bg-[#000D06] border-[#1F3B2A]'
                      : isSquircleTheme
                        ? 'bg-[#0B0A0A] border-[#55503C]'
                        : isClickWheelTheme
                          ? 'bg-[#FAFAFA] border-[#E2E4E8]'
                          : isCassetteTheme
                            ? 'bg-[#E9E6DA] border-[#C6C3B8]'
                            : isReelTheme
                              ? 'bg-[#EFE9DC]/75 border-[#b7a88e]'
                              : 'bg-black/35 border-amber-200/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-8 h-8 rounded-[3px] shrink-0 ${
                      isAuroraTheme
                        ? 'bg-white/[0.08] rounded-[8px]'
                        : isStreamlineTheme
                        ? 'bg-[#1D232B] rounded-[6px]'
                        : isDesktop98Theme
                          ? 'bg-[#1F3B2A]'
                          : isSquircleTheme
                            ? 'bg-[#55503C]/50'
                            : isClickWheelTheme
                              ? 'bg-[#E2E4E8]'
                              : isCassetteTheme
                                ? 'bg-[#D6D2C4]'
                                : isReelTheme
                                  ? 'bg-[#dcd3bf]'
                                  : 'bg-amber-100/10'
                    }`}
                  />
                  <div className="flex flex-col gap-1.5 flex-1">
                    <div
                      className={`h-3 w-3/5 rounded ${
                        isAuroraTheme
                          ? 'bg-white/[0.1]'
                          : isStreamlineTheme
                          ? 'bg-[#1D232B]'
                          : isDesktop98Theme
                            ? 'bg-[#00C853]/30'
                            : isSquircleTheme
                              ? 'bg-[#55503C]/65'
                              : isClickWheelTheme
                                ? 'bg-[#E2E4E8]'
                                : isCassetteTheme
                                  ? 'bg-[#C6C3B8]'
                                  : isReelTheme
                                    ? 'bg-[#c9bfa9]'
                                    : 'bg-amber-100/15'
                      }`}
                    />
                    <div
                      className={`h-2.5 w-2/5 rounded ${
                        isAuroraTheme
                          ? 'bg-white/[0.06]'
                          : isStreamlineTheme
                          ? 'bg-[#1D232B]/70'
                          : isDesktop98Theme
                            ? 'bg-[#00C853]/20'
                            : isSquircleTheme
                              ? 'bg-[#55503C]/40'
                              : isClickWheelTheme
                                ? 'bg-[#F0F1F4]'
                                : isCassetteTheme
                                  ? 'bg-[#D6D2C4]'
                                  : isReelTheme
                                    ? 'bg-[#dcd3bf]'
                                    : 'bg-amber-100/10'
                      }`}
                    />
                  </div>
                </div>
                <div
                  className={`h-3 w-8 rounded shrink-0 ${
                    isAuroraTheme
                      ? 'bg-white/[0.08]'
                      : isStreamlineTheme
                      ? 'bg-[#1D232B]'
                      : isDesktop98Theme
                        ? 'bg-[#00C853]/25'
                        : isSquircleTheme
                          ? 'bg-[#55503C]/50'
                          : isClickWheelTheme
                            ? 'bg-[#E2E4E8]'
                            : isCassetteTheme
                              ? 'bg-[#C6C3B8]'
                              : isReelTheme
                                ? 'bg-[#c9bfa9]'
                                : 'bg-amber-100/10'
                  }`}
                />
              </div>
            ))}
          </div>
        ) : isDesktop98Theme ? (
          /* Window 3 Body: Left Green-on-Black Numbered Track List + Right Docked Square Album-Art Preview Pane */
          <div className="flex-1 flex items-stretch gap-1.5 min-h-0 overflow-hidden">
            {hasTracks ? (
              <div
                id="playlist-tracks-scroll"
                ref={tracksScrollRef}
                className="d98-lcd-well d98-chunky-scroll relative flex-1 space-y-0.5 overflow-y-auto min-h-0 !bg-[#000D06] p-1"
              >
                {activePlaylist.tracks.map((item, idx) => (
                  <PlaylistTrackRow
                    key={`${item.id}-${idx}`}
                    item={item}
                    trackIndex={idx}
                    isCurrent={item.id === activeTrackId}
                    lowPowerMode={lowPowerMode}
                    activeThemeId={activeThemeId}
                    auroraAccentHex={auroraAccentHex}
                    parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                    activeRowRef={activeRowRef}
                    onSelectTrack={onSelectTrack}
                    onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
                  />
                ))}
              </div>
            ) : (
              <div className="d98-lcd-well flex-1 flex flex-col items-center justify-center text-center px-3 py-4 !bg-[#000D06] text-[#00C853]">
                <Disc3 strokeWidth={1.75} className="w-5 h-5 mb-1.5 text-[#00E36D]" />
                <p className="font-['Silkscreen',monospace] text-[9px] font-bold uppercase text-[#FFFFFF]">
                  NO PLAYLIST LOADED
                </p>
                <p className="font-['VT323',monospace] text-[14px] mt-0.5 text-[#00C853]">
                  Click <strong className="text-[#00E36D]">Spotify</strong> to load your playlists.
                </p>
              </div>
            )}

            {/* Right-Docked Square Album-Art Preview Pane Inside Playlist Window */}
            <div
              id="d98-playlist-art-dock"
              aria-label="Playlist Docked Album Art Preview"
              className="w-[66px] sm:w-[76px] shrink-0 flex flex-col items-center justify-between p-1 bg-[#1E2733] border border-[#10161F]"
            >
              <div className="d98-lcd-well w-full aspect-square overflow-hidden flex items-center justify-center relative">
                {!dockedArtState.isPlaceholder && dockedArtState.activeUrl ? (
                  <img
                    src={dockedArtState.activeUrl}
                    alt={activeTrackItem ? `${activeTrackItem.title} preview` : 'Album Art Preview'}
                    referrerPolicy="no-referrer"
                    onError={() => setDockedArtFailedCount((c) => c + 1)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Disc3 strokeWidth={1.75} className="w-5 h-5 text-[#00E36D]/65" />
                )}
              </div>
              <div className="w-full text-center mt-1">
                <span className="block font-['Silkscreen',monospace] text-[7px] uppercase tracking-wider text-[#D8A01D] leading-none truncate">
                  ART PREVIEW
                </span>
                <span className="block font-['VT323',monospace] text-[12px] text-[#00E36D] leading-tight tabular-nums truncate">
                  {activePlaylist.tracks.length} TRK
                </span>
              </div>
            </div>
          </div>
        ) : isCassetteTheme && hasTracks && cassetteOrganizerColumns ? (
          /* Section 2.6: Unified WTB-732 Brushed Satin Silver Aluminum & Matte-Charcoal (#18191B) Cassette Organizer Rack */
          <div
            className={`relative flex-1 flex flex-col gap-1 min-h-0 ${
              viewportLayout === 'mobile-portrait' ? 'overflow-visible' : 'overflow-hidden'
            }`}
          >
            {/* Rack Micro-Details Bar: Brushed Satin Silver Aluminum Trim, Stamped Ventilation Slots & Dual L/R Indicator Meters */}
            {viewportLayout !== 'mobile-landscape' && (
              <div
                id="cas-rack-micro-details"
                aria-label="Cassette Rack Ventilation and Indicator Strip"
                className="shrink-0 h-[22px] rounded-[2px] border border-[#686C70] bg-gradient-to-b from-[#E6E8EA] via-[#D0D3D6] to-[#AEB2B8] px-2 flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(0,0,0,0.35)]"
              >
                {/* Left Ventilation Louver Slots */}
                <div id="cas-rack-vent-slots" className="flex items-center gap-[3px] shrink-0" aria-hidden="true">
                  {Array.from({ length: 8 }).map((_, vIdx) => (
                    <span
                      key={vIdx}
                      className="w-[3px] h-[11px] rounded-[0.5px] bg-[#18191B] border-r border-white/55 shadow-inner"
                    />
                  ))}
                </div>

                <span className="cas-condensed-label text-[7.5px] font-extrabold tracking-[0.14em] text-[#141516] truncate">
                  WTB-732 TAPE RACK
                </span>

                {/* Right Dual L/R Rack Peak Indicator Meters */}
                <div id="cas-rack-indicator-meters" className="flex items-center gap-1.5 shrink-0">
                  <div className="flex items-center gap-[2px]" title="Left Channel Rack Meter">
                    <span className="cas-condensed-label text-[6.5px] font-extrabold text-[#141516]">L</span>
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#18191B]" />
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#18191B]" />
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#E61919] shadow-[0_0_3px_rgba(230,25,25,0.8)]" />
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#E61919]" />
                  </div>
                  <div className="flex items-center gap-[2px]" title="Right Channel Rack Meter">
                    <span className="cas-condensed-label text-[6.5px] font-extrabold text-[#141516]">R</span>
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#18191B]" />
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#18191B]" />
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#E61919] shadow-[0_0_3px_rgba(230,25,25,0.8)]" />
                    <span className="w-[5px] h-[7px] rounded-[0.5px] bg-[#565A62]" />
                  </div>
                </div>
              </div>
            )}

            {viewportLayout === 'mobile-portrait' && cassetteMobileEvenOddColumns ? (
              <div
                id="playlist-tracks-scroll"
                ref={tracksScrollRef}
                data-cas-rack-layout="mobile-portrait-2col"
                className="cassette-mobile-rack cas-rack-slats relative w-full rounded-[3px]"
              >
                <div
                  id="cas-mobile-rack-col-left"
                  data-cas-scroll-col="true"
                  className="cassette-rack-column"
                >
                  {cassetteMobileEvenOddColumns.leftColumn.map(({ item, trackIndex }) => (
                    <PlaylistTrackRow
                      key={`${item.id}-${trackIndex}`}
                      item={item}
                      trackIndex={trackIndex}
                      isCurrent={item.id === activeTrackId}
                      lowPowerMode={lowPowerMode}
                      activeThemeId={activeThemeId}
                      auroraAccentHex={auroraAccentHex}
                      parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                      activeRowRef={activeRowRef}
                      onSelectTrack={onSelectTrack}
                      onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
                    />
                  ))}
                  <div
                    aria-hidden="true"
                    data-cas-column-scroll-runway="true"
                    className="shrink-0 h-[156px] pointer-events-none"
                  />
                </div>

                <div
                  id="cas-mobile-rack-col-right"
                  data-cas-scroll-col="true"
                  className="cassette-rack-column"
                >
                  {cassetteMobileEvenOddColumns.rightColumn.map(({ item, trackIndex }) => (
                    <PlaylistTrackRow
                      key={`${item.id}-${trackIndex}`}
                      item={item}
                      trackIndex={trackIndex}
                      isCurrent={item.id === activeTrackId}
                      lowPowerMode={lowPowerMode}
                      activeThemeId={activeThemeId}
                      auroraAccentHex={auroraAccentHex}
                      parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                      activeRowRef={activeRowRef}
                      onSelectTrack={onSelectTrack}
                      onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
                    />
                  ))}
                  <div
                    aria-hidden="true"
                    data-cas-column-scroll-runway="true"
                    className="shrink-0 h-[156px] pointer-events-none"
                  />
                </div>
              </div>
            ) : viewportLayout === 'mobile-landscape' ? (
              <div
                id="playlist-tracks-scroll"
                ref={tracksScrollRef}
                data-cas-rack-layout="mobile-landscape-1col"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  WebkitOverflowScrolling: 'touch',
                }}
                className="cas-rack-slats relative flex-1 overflow-y-auto overflow-x-hidden min-h-0 p-1.5 rounded-[3px] border border-[#45484E]"
              >
                {activePlaylist.tracks.map((item, idx) => (
                  <PlaylistTrackRow
                    key={`${item.id}-${idx}`}
                    item={item}
                    trackIndex={idx}
                    isCurrent={item.id === activeTrackId}
                    lowPowerMode={lowPowerMode}
                    activeThemeId={activeThemeId}
                    auroraAccentHex={auroraAccentHex}
                    parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                    activeRowRef={activeRowRef}
                    onSelectTrack={onSelectTrack}
                    onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
                  />
                ))}
              </div>
            ) : (
              <div
                id="playlist-tracks-scroll"
                ref={tracksScrollRef}
                data-cas-rack-layout="desktop-2col"
                className="relative flex-1 grid grid-cols-2 gap-1.5 min-h-0 overflow-hidden p-1 rounded-[3px] bg-gradient-to-b from-[#B8BCC0] via-[#9EA3A8] to-[#8C9094] border border-[#5A5E62] shadow-[inset_0_2px_4px_rgba(0,0,0,0.45)]"
              >
                <div
                  id="cas-organizer-col-left"
                  data-cas-scroll-col="true"
                  className="cas-rack-slats h-full overflow-y-auto overflow-x-hidden rounded-[2px] border border-[#45484E] p-1 pr-2.5 space-y-1 min-h-0"
                >
                  {cassetteOrganizerColumns.leftColumn.map(({ item, trackIndex }) => (
                    <PlaylistTrackRow
                      key={`${item.id}-${trackIndex}`}
                      item={item}
                      trackIndex={trackIndex}
                      isCurrent={item.id === activeTrackId}
                      lowPowerMode={lowPowerMode}
                      activeThemeId={activeThemeId}
                      auroraAccentHex={auroraAccentHex}
                      parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                      activeRowRef={activeRowRef}
                      onSelectTrack={onSelectTrack}
                      onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
                    />
                  ))}
                </div>

                <div
                  id="cas-organizer-col-right"
                  data-cas-scroll-col="true"
                  className="cas-rack-slats h-full overflow-y-auto overflow-x-hidden rounded-[2px] border border-[#45484E] p-1 pr-2.5 space-y-1 min-h-0"
                >
                  {cassetteOrganizerColumns.rightColumn.map(({ item, trackIndex }) => (
                    <PlaylistTrackRow
                      key={`${item.id}-${trackIndex}`}
                      item={item}
                      trackIndex={trackIndex}
                      isCurrent={item.id === activeTrackId}
                      lowPowerMode={lowPowerMode}
                      activeThemeId={activeThemeId}
                      auroraAccentHex={auroraAccentHex}
                      parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                      activeRowRef={activeRowRef}
                      onSelectTrack={onSelectTrack}
                      onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : isCdHifiTheme ? (
          /* 2.2 Interactive 3D Rotating Vertical CD Holder Rack (Cylindrical Spindle + Slotted Jewel Cases) */
          <div
            id="cd-rotating-vertical-rack"
            data-tower-rotation-deg={cdTowerState.normalizedRotationDeg}
            data-tower-snapped-deg={cdTowerState.snappedRotationDeg}
            onPointerDown={(e) => {
              cdTowerDragRef.current = {
                active: true,
                startX: e.clientX,
                startDeg: cdTowerRotationDeg,
              };
            }}
            onPointerMove={(e) => {
              if (!cdTowerDragRef.current.active) return;
              const dx = e.clientX - cdTowerDragRef.current.startX;
              if (Math.abs(dx) > 4) {
                setCdTowerRotationDeg(cdTowerDragRef.current.startDeg + dx * 0.85);
              }
            }}
            onPointerUp={() => {
              if (cdTowerDragRef.current.active) {
                cdTowerDragRef.current.active = false;
                setCdTowerRotationDeg((prev) => snapCdTowerRotationDeg(prev, 45));
              }
            }}
            onWheel={(e) => {
              if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
                e.preventDefault();
                const delta = (e.deltaX || e.deltaY) > 0 ? 45 : -45;
                setCdTowerRotationDeg((prev) => snapCdTowerRotationDeg(prev + delta, 45));
              }
            }}
            className="cd-rotating-tower-scene relative flex-1 flex flex-col justify-between min-h-0 overflow-hidden rounded-[6px] border border-[#334155] bg-gradient-to-b from-[#0A0E15] via-[#111724] to-[#080B10] px-2 py-1.5 shadow-[inset_0_4px_16px_rgba(0,0,0,0.92)] cursor-grab active:cursor-grabbing"
          >
            {/* Central Brushed-Aluminum Vertical Spindle Column Running Behind Slotted Shelves */}
            <div
              aria-hidden="true"
              style={{
                backgroundPositionX: `${cdTowerState.normalizedRotationDeg}%`,
              }}
              className="cd-rotating-tower-spindle pointer-events-none absolute inset-y-2 left-1/2 -translate-x-1/2 w-[26px] rounded-full opacity-55 z-0"
            />

            {/* Top Smoked-Acrylic Carousel Crown Ring */}
            <div
              aria-hidden="true"
              className="relative z-10 w-[92%] h-[6px] mx-auto mb-1 rounded-full bg-gradient-to-r from-[#334155] via-[#CBD5E1] to-[#334155] border border-white/30 shadow-md shrink-0"
            />

            {hasTracks ? (
              <div
                id="playlist-tracks-scroll"
                ref={tracksScrollRef}
                style={{
                  transform: prefersReducedMotion
                    ? 'none'
                    : `perspective(1100px) rotateY(${
                        Math.sin((cdTowerRotationDeg * Math.PI) / 180) * 14
                      }deg)`,
                  transition: cdTowerDragRef.current.active
                    ? 'none'
                    : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="relative z-10 flex-1 overflow-y-auto overflow-x-visible min-h-0 space-y-1.5 pr-1 py-0.5"
              >
                {activePlaylist.tracks.map((item, idx) => {
                  const slotPose = cdTowerState.slots[idx];
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      onMouseEnter={() => setCdTowerHoveredSlot(idx)}
                      onMouseLeave={() => setCdTowerHoveredSlot(null)}
                      style={{
                        transform:
                          slotPose && !prefersReducedMotion
                            ? `perspective(900px) rotateY(${slotPose.shelfRotateYDeg}deg) translateZ(${slotPose.pullOutTranslateZPx}px) translateX(${slotPose.pullOutTranslateXPx}px)`
                            : undefined,
                        transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    >
                      <PlaylistTrackRow
                        item={item}
                        trackIndex={idx}
                        isCurrent={item.id === activeTrackId}
                        lowPowerMode={lowPowerMode}
                        activeThemeId={activeThemeId}
                        auroraAccentHex={auroraAccentHex}
                        parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                        activeRowRef={activeRowRef}
                        onSelectTrack={onSelectTrack}
                        onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Standby Slotted CD Jewel Cases + Connect Prompt Inside Rotating Tower */
              <div className="relative z-10 flex-1 flex flex-col justify-between min-h-0 py-1">
                <div
                  style={{
                    transform: prefersReducedMotion
                      ? 'none'
                      : `perspective(1100px) rotateY(${
                          Math.sin((cdTowerRotationDeg * Math.PI) / 180) * 16
                        }deg)`,
                    transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className="space-y-1.5 px-1"
                >
                  {[0, 1, 2].map((slotIdx) => (
                    <div
                      key={slotIdx}
                      onMouseEnter={() => setCdTowerHoveredSlot(slotIdx)}
                      onMouseLeave={() => setCdTowerHoveredSlot(null)}
                      style={{
                        transform:
                          cdTowerHoveredSlot === slotIdx && !prefersReducedMotion
                            ? 'perspective(900px) translateZ(28px) translateX(16px)'
                            : undefined,
                        transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                      className="cd-jewel-case-slot relative w-full h-[26px] rounded-[2.5px] flex items-stretch overflow-hidden"
                    >
                      <div
                        data-jewel-spine-width="12"
                        className="cd-jewel-ridged-spine w-[12px] shrink-0 flex flex-col items-center justify-center border-r border-white/30 bg-[#111722]"
                      >
                        <span className="w-[3px] h-[12px] rounded-full bg-white/35" />
                      </div>
                      <div className="relative flex-1 flex items-center px-2.5 bg-[#141C2B]/95">
                        <div className="cd-jewel-acrylic-glare pointer-events-none absolute inset-0" />
                        <span className="relative z-20 font-sans text-[10.5px] font-bold text-[#CBD5E1] truncate">
                          Empty Jewel Slot 0{slotIdx + 1}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="text-center px-3 py-2 rounded-[6px] bg-[#0B0F17]/90 border border-[#334155]">
                  <p className="font-mono text-[10px] font-bold text-[#00F0FF] uppercase tracking-wider">
                    No Discs Loaded in Tower Rack
                  </p>
                  <p className="font-sans text-[10.5px] text-[#94A3B8] mt-0.5">
                    Click <strong className="text-[#1ed760]">Spotify</strong> above to populate the 3D rotating CD rack.
                  </p>
                </div>
              </div>
            )}

            {/* Bottom Weighted Brushed-Aluminum 360° Turntable Base */}
            <div
              aria-hidden="true"
              className="relative z-10 w-[96%] h-[8px] mx-auto mt-1 rounded-full bg-gradient-to-r from-[#1E293B] via-[#94A3B8] to-[#1E293B] border border-white/30 shadow-[0_4px_10px_rgba(0,0,0,0.9)] flex items-center justify-center shrink-0"
            >
              <span className="font-mono text-[5.5px] font-bold tracking-[0.2em] text-[#0F172A] uppercase">
                360° ROTATING CAROUSEL BASE · DRAG HORIZONTALLY
              </span>
            </div>
          </div>
        ) : isAuroraTheme && hasTracks ? (
          <AuroraPlaylistGlobesTank
            playlistId={activePlaylist.id}
            tracks={activePlaylist.tracks}
            activeTrackId={activeTrackId}
            isPlaying={isPlaying}
            lowPowerMode={lowPowerMode}
            prefersReducedMotion={prefersReducedMotion}
            parentPlaylistCoverUrl={parentPlaylistCoverUrl}
            scrollContainerRef={tracksScrollRef}
            onSelectTrack={onSelectTrack}
            onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
          />
        ) : hasTracks ? (
          <div
            id="playlist-tracks-scroll"
            ref={tracksScrollRef}
            className={`relative flex-1 overflow-y-auto min-h-0 ${
              isAuroraTheme
                ? 'space-y-1.5 pr-1 py-0.5'
                : isStreamlineTheme
                ? 'space-y-1 pr-1'
                : isSquircleTheme
                  ? 'space-y-1.5 rounded-[8px] bg-[#0B0A0A]/85 p-1.5 border border-[#55503C]/70'
                  : 'space-y-1.5 pr-1'
            }`}
          >
            {activePlaylist.tracks.map((item, idx) => (
              <PlaylistTrackRow
                key={`${item.id}-${idx}`}
                item={item}
                trackIndex={idx}
                isCurrent={item.id === activeTrackId}
                lowPowerMode={lowPowerMode}
                activeThemeId={activeThemeId}
                auroraAccentHex={auroraAccentHex}
                parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                activeRowRef={activeRowRef}
                onSelectTrack={onSelectTrack}
                onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
              />
            ))}
          </div>
        ) : (
          <div
            className={`flex-1 flex flex-col items-center justify-center text-center px-4 py-6 rounded-[12px] ${
              isAuroraTheme
                ? 'bg-white/[0.04] border border-white/[0.12] text-[#EAF2FF]'
                : isStreamlineTheme
                ? 'bg-[#0F1115]/55 border border-white/[0.06] text-[#FFFFFF]'
                : isSquircleTheme
                  ? 'bg-[#0B0A0A] border border-[#55503C] text-[#FFFFFF]'
                  : isClickWheelTheme
                    ? 'bg-[#FAFAFA] border border-[#E2E4E8] text-[#1D1D1F]'
                    : isCassetteTheme
                      ? 'cas-rack-slats border border-[#5A5E62] text-[#F4F6F8]'
                      : isReelTheme
                        ? 'bg-[#EFE9DC]/95 border border-[#8e7a5d] text-[#2b1a0e] shadow-inner'
                        : 'text-amber-100/70'
            }`}
          >
            <Disc3
              strokeWidth={1.75}
              className={`hifi-icon mb-2 ${
                isAuroraTheme
                  ? 'text-[#4DE1FF]'
                  : isStreamlineTheme
                    ? 'text-[#19C6A3]'
                    : 'text-[#1ed760]'
              }`}
            />
            <p
              className={`text-xs font-bold ${
                isAuroraTheme
                  ? 'font-display font-light text-[13px] tracking-[0.04em] text-[#EAF2FF]'
                  : isStreamlineTheme
                  ? 'font-sans text-[13px] font-semibold text-[#FFFFFF]'
                  : isSquircleTheme
                    ? 'font-sans lowercase text-[#FFFFFF]'
                    : isClickWheelTheme
                      ? 'font-sans text-[#1D1D1F]'
                      : isCassetteTheme
                        ? 'cas-condensed-label font-extrabold text-[#F4F6F8] tracking-wider'
                        : isReelTheme
                          ? 'font-mono text-[#1f1309]'
                          : 'engraved-wood-text'
              }`}
            >
              {isSquircleTheme ? 'no spotify playlist loaded' : 'No Playlist Loaded'}
            </p>
            <p
              className={`text-[11px] mt-1 max-w-[230px] ${
                isAuroraTheme
                  ? 'font-sans font-light text-[#8E9AB8]'
                  : isStreamlineTheme
                  ? 'font-sans text-[#A7AFBC]'
                  : isSquircleTheme
                    ? 'font-sans text-[#9B938B]'
                    : isClickWheelTheme
                      ? 'font-sans text-[#6E6E73]'
                      : isCassetteTheme
                        ? 'cas-condensed-label font-semibold text-[#CFD3D6]'
                        : isReelTheme
                          ? 'font-mono text-[#5e4228]'
                          : 'text-amber-200/60'
              }`}
            >
              Click{' '}
              <strong
                className={
                  isAuroraTheme
                    ? 'text-[#4DE1FF]'
                    : isStreamlineTheme
                    ? 'text-[#19C6A3]'
                    : isClickWheelTheme || isReelTheme
                      ? 'text-[#15803d]'
                      : 'text-[#1ed760]'
                }
              >
                Spotify
              </strong>{' '}
              to sign in and load your playlists.
            </p>
          </div>
        )}
      </section>

      {/* PART 4.5: Playlist Box Bottom Isolation Feet & Level Zero-Scroll Floor Alignment (Cassette Mode) */}
      {isCassetteTheme && viewportLayout !== 'mobile-landscape' && (
        <div
          id="cas-playlist-isolation-feet"
          data-testid="cas-playlist-isolation-feet"
          aria-hidden="true"
          className="relative w-full h-[10px] shrink-0 pointer-events-none"
        >
          <div
            id="cas-playlist-foot-left"
            style={{
              left: '6%',
              width: '12%',
              height: '100%',
              borderRadius: '0 0 4px 4px',
            }}
            className="cas-rubber-foot absolute top-0"
          />
          <div
            id="cas-playlist-foot-right"
            style={{
              right: '6%',
              width: '12%',
              height: '100%',
              borderRadius: '0 0 4px 4px',
            }}
            className="cas-rubber-foot absolute top-0"
          />
        </div>
      )}
    </div>
  );
  }
);

