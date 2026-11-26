import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Maximize2,
  Minimize2,
  Disc3,
  Pointer,
  ChevronDown,
  Trash2,
  Check,
  X,
  Tv,
  Play,
  Pause,
  Power,
  Sparkles,
} from 'lucide-react';
import {
  selectActiveTvFrame,
  formatDuration,
  getTvChannelTheme,
  getNextTvChannelIndex,
  getBinaryKnobAngle,
  triggerButtonHaptic,
  CRT_TINT_PRESETS,
  getNextCrtTintIndex,
  getCrtTintKnobAngle,
  resolveActiveArtworkState,
  resolveEffectiveTvPlayState,
  computeFullscreenAudioHandoff,
  TV_CHANNEL_CHANGE_MS,
  TV_CLICK_DEBOUNCE_MS,
  TV_CABINET_SCREEN_APERTURE,
  type TrackItem,
  type YouTubeGrabFrame,
  type TvSongVideoChannel,
  type PlaylistPack,
  type DominantThemePalette,
} from '../utils/playerLogic';
import {
  playbackClockStore,
  usePlaybackSecond,
  usePlaybackTvBucket,
} from '../utils/playbackStore';
import {
  THEME_REGISTRY,
  DEFAULT_THEME_ID,
  type ThemeDefinition,
} from '../themes/themeRegistry';
import {
  getCassetteSpineStripeColor,
  splitPlaylistIntoOrganizerColumns,
} from '../utils/cassetteDeckLogic';
import { useCassetteSpinePalette } from '../utils/cassetteSpineColor';
import { useCdSpinePalette } from '../utils/cdSpineColor';
import { buildYouTubeCandidateQueue } from '../utils/youtubePlayer';
import { formatDesktop98PlaylistEntry } from '../utils/desktop98Logic';
import { hexToRgbaString, STREAMLINE_CHANNEL_COUNT } from '../utils/streamlineLogic';
import { auroraHexToRgba, AURORA_PALETTE } from '../utils/auroraLogic';
import { computeMonitorDockIconScale } from '../utils/clickWheelLogic';
import {
  formatBraviaOsdBanner,
  computeRotatingCdTowerRackState,
  snapCdTowerRotationDeg,
  type BraviaOsdBannerKind,
} from '../utils/cdHifiLogic';
import { SonyBraviaRemote } from './SonyBraviaRemote';
import { BrandHeader } from './BrandHeader';
import { useYouTubeVideoSlot } from './GlobalYouTubePortal';
import { retroAudio } from '../utils/retroAudioEngine';
import { useBatterySaver } from '../utils/batterySaver';



interface RetroTvTableProps {
  track: TrackItem;
  isPlaying: boolean;
  isDocumentHidden?: boolean;
  volume?: number;
  lowPowerMode: boolean;
  prefersReducedMotion: boolean;
  compactLandscape?: boolean;
  hideBrandHeader?: boolean;
  themePalette: DominantThemePalette;
  activeThemeId?: string;
  availableThemes?: readonly ThemeDefinition[];
  onSelectTheme?: (themeId: string) => void;
  seekEvent?: { timeSec: number; nonce: number };
  onSeek?: (targetSec: number) => void;
  onTogglePlay?: () => void;
  onStop?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  playlistTracks?: TrackItem[];
  onSelectTrack?: (trackId: string) => void;
  onChangeVolume?: (nextVolume: number) => void;
  onTvFullscreenChange?: (isFullscreen: boolean) => void;
  onResolvedTrackMetadata?: (
    trackId: string,
    artworkUrl: string,
    videoId: string,
    frames: YouTubeGrabFrame[]
  ) => void;
}

/**
 * Fullscreen-ONLY CRT Overlay Controls (Play/Pause + Seek Timeline + Exit Fullscreen).
 * Isolated with usePlaybackSecond() so normal CRT view never renders overlays or re-renders at 1Hz.
 */
const TvFullscreenOverlayControls = React.memo<{
  trackTitle: string;
  durationSec: number;
  effectiveTvPlaying: boolean;
  lowPowerMode: boolean;
  activeThemeId?: string;
  onToggleFullscreenPlayPause: () => void;
  onSeek: (targetSec: number) => void;
  onExitFullscreen: () => void;
}>(
  ({
    trackTitle,
    durationSec,
    effectiveTvPlaying,
    lowPowerMode,
    activeThemeId = DEFAULT_THEME_ID,
    onToggleFullscreenPlayPause,
    onSeek,
    onExitFullscreen,
  }) => {
  const currentSec = usePlaybackSecond();
  const safeDuration = Math.max(1, durationSec || 1);
  const clampedCurrent = Math.min(safeDuration, Math.max(0, currentSec));
  const isStreamline = activeThemeId === 'streamline';
  const isAurora = activeThemeId === 'aurora-deck';

  return (
    <div
      id="tv-fullscreen-overlay-controls"
      data-testid="tv-fullscreen-overlay-controls"
      style={
        isAurora
          ? {
              background:
                'radial-gradient(circle at center, transparent 48%, rgba(6, 7, 12, 0.72) 100%)',
            }
          : undefined
      }
      className="fixed inset-0 z-[10006] pointer-events-none flex flex-col justify-between p-4 sm:p-6"
    >
      {/* Top Bar: Track Badge & Always-Reachable Exit Fullscreen Button */}
      <div className="w-full flex items-center justify-between gap-3">
        <div
          className={`pointer-events-auto px-3 py-1.5 truncate max-w-[65%] ${
            isAurora
              ? 'aurora-glass-panel rounded-full text-[#EAF2FF] font-display font-light tracking-[0.06em] text-xs'
              : isStreamline
              ? 'rounded-[12px] bg-[#161A20]/90 backdrop-blur-md border border-white/15 text-[#FFFFFF] font-sans text-xs font-medium shadow-[0_8px_24px_rgba(0,0,0,0.5)]'
              : 'rounded-md bg-black/75 border border-amber-300/35 text-amber-100 font-mono text-xs'
          }`}
        >
          {trackTitle}
        </div>
        <button
          id="tv-exit-fullscreen-btn"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExitFullscreen();
          }}
          aria-label="Exit Fullscreen (Esc)"
          title="Exit Fullscreen (Esc)"
          className={`pointer-events-auto px-3.5 py-2 flex items-center gap-2 cursor-pointer ${
            isAurora
              ? 'aurora-glass-panel rounded-full hover:border-[#4DE1FF]/70 text-[#EAF2FF] text-xs font-display font-light tracking-[0.06em]'
              : isStreamline
              ? 'rounded-[12px] bg-[#161A20]/92 hover:bg-[#1D232B] backdrop-blur-md border border-white/20 text-[#FFFFFF] text-xs font-sans font-semibold shadow-[0_8px_24px_rgba(0,0,0,0.65)]'
              : 'rounded-md bg-black/85 hover:bg-black border-2 border-amber-300/75 text-amber-100 text-xs font-mono font-bold uppercase tracking-wider shadow-[0_6px_20px_rgba(0,0,0,0.9)]'
          }`}
        >
          <X
            strokeWidth={2.5}
            className={`w-4 h-4 ${
              isAurora ? 'text-[#4DE1FF]' : isStreamline ? 'text-[#19C6A3]' : 'text-amber-300'
            }`}
          />
          <span>Exit Fullscreen</span>
        </button>
      </div>

      {/* Bottom Transport Bar: Play/Pause Button + Seek Timeline */}
      <div
        id="tv-fullscreen-transport-bar"
        onClick={(e) => e.stopPropagation()}
        className={`pointer-events-auto w-full max-w-3xl mx-auto px-4 py-2.5 flex items-center gap-3 ${
          isAurora
            ? 'aurora-glass-panel rounded-full'
            : isStreamline
            ? 'rounded-[16px] bg-[#161A20]/92 backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.65)]'
            : 'rounded-lg bg-black/85 border border-amber-300/40 shadow-[0_8px_28px_rgba(0,0,0,0.92)]'
        }`}
      >
        <button
          id="tv-fullscreen-play-pause-btn"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerButtonHaptic(lowPowerMode);
            onToggleFullscreenPlayPause();
          }}
          aria-label={effectiveTvPlaying ? 'Pause Video and Track' : 'Play Video and Track'}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer shadow ${
            isAurora
              ? 'bg-white/[0.12] border border-[#4DE1FF]/70 hover:border-[#4DE1FF] text-[#EAF2FF]'
              : isStreamline
              ? 'bg-[#FFFFFF] hover:bg-[#19C6A3] text-[#0F1115]'
              : 'bg-amber-400 hover:bg-amber-300 text-black'
          }`}
        >
          {effectiveTvPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <span
          className={`text-xs tabular-nums w-12 text-right shrink-0 ${
            isAurora
              ? 'font-mono font-extralight text-[#4DE1FF]'
              : isStreamline
              ? 'font-sans font-bold text-[#19C6A3]'
              : 'font-mono font-bold text-amber-300'
          }`}
        >
          {formatDuration(clampedCurrent)}
        </span>

        <input
          id="tv-fullscreen-seek-bar"
          type="range"
          min={0}
          max={safeDuration}
          step={1}
          value={clampedCurrent}
          onChange={(e) => {
            triggerButtonHaptic(lowPowerMode);
            onSeek(Number(e.target.value));
          }}
          aria-label="Fullscreen Video Timeline Seek"
          className={`flex-1 cursor-pointer h-2 ${
            isAurora ? 'accent-[#4DE1FF]' : isStreamline ? 'accent-[#19C6A3]' : 'accent-amber-400'
          }`}
        />

        <span
          className={`text-xs tabular-nums w-12 shrink-0 ${
            isAurora
              ? 'font-mono font-extralight text-[#8E9AB8]'
              : isStreamline
              ? 'font-sans font-bold text-[#A7AFBC]'
              : 'font-mono font-bold text-amber-100/80'
          }`}
        >
          {formatDuration(durationSec)}
        </span>
      </div>
    </div>
  );
}
);

/** Crossfading CRT image stage — updates at most once every 5 seconds with lazy loading & opacity crossfade */
const TvFrameCrossfadeStage = React.memo<{
  effectiveTrack: TrackItem;
  manualFrameIndex: number | null;
  frameOffset: number;
  channelCode: string;
  channelName: string;
  lowPowerMode: boolean;
  prefersReducedMotion: boolean;
  isFullscreen?: boolean;
}>(
  ({
    effectiveTrack,
    manualFrameIndex,
    frameOffset,
    channelCode,
    channelName,
    lowPowerMode,
    prefersReducedMotion,
    isFullscreen = false,
  }) => {
    const tvBucketSec = usePlaybackTvBucket();
    const safeFrames = Array.isArray(effectiveTrack.tvFrames) ? effectiveTrack.tvFrames : [];
    const totalFrames = Math.max(1, safeFrames.length);
    const baseSelection = selectActiveTvFrame(effectiveTrack, tvBucketSec, manualFrameIndex);
    const channelAdjustedIndex = (baseSelection.frameIndex + frameOffset) % totalFrames;
    const activeFrame = safeFrames[channelAdjustedIndex] || baseSelection.frame;

    const fallbackArt = resolveActiveArtworkState(effectiveTrack, 0).activeUrl || effectiveTrack.artworkUrl;
    const [slotImages, setSlotImages] = useState<[string, string]>([
      activeFrame?.imageUrl || fallbackArt,
      '',
    ]);
    const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
      const nextUrl = activeFrame?.imageUrl || fallbackArt;
      if (!nextUrl) return;
      setImgError(false);

      if (lowPowerMode || prefersReducedMotion) {
        setSlotImages([nextUrl, '']);
        setActiveSlot(0);
        return;
      }

      setSlotImages((prev) => {
        if (prev[activeSlot] === nextUrl) return prev;
        const nextSlot: 0 | 1 = activeSlot === 0 ? 1 : 0;
        const updated: [string, string] = [...prev] as [string, string];
        updated[nextSlot] = nextUrl;
        setActiveSlot(nextSlot);
        return updated;
      });
    }, [activeFrame?.imageUrl, fallbackArt, lowPowerMode, prefersReducedMotion]);

    if (imgError || (!slotImages[0] && !slotImages[1])) {
      return (
        <div
          aria-hidden="true"
          style={{
            background: 'radial-gradient(ellipse at 45% 42%, #242d28 0%, #161c19 56%, #0b0e0d 100%)',
          }}
          className="w-full h-full"
        />
      );
    }

    const fadeClass =
      lowPowerMode || prefersReducedMotion ? '' : 'transition-opacity duration-500';

    const getFillScaleClass = (url: string) =>
      isFullscreen ? 'scale-100' : url.includes('ytimg.com') ? 'scale-[1.34]' : 'scale-[1.06]';
    const fitClass = isFullscreen ? 'object-contain' : 'object-cover object-center origin-center';

    return (
      <div
        data-tv-media-fill="true"
        className="relative w-full h-full overflow-hidden bg-[#050706]"
      >
        {slotImages[0] && (
          <img
            src={slotImages[0]}
            alt={`${channelCode} ${channelName} · ${effectiveTrack.title}`}
            data-tv-media-fill="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => {
              if (fallbackArt && slotImages[0] !== fallbackArt) {
                setSlotImages([fallbackArt, '']);
                setActiveSlot(0);
              } else {
                setImgError(true);
              }
            }}
            style={{ opacity: activeSlot === 0 ? 0.98 : 0 }}
            className={`absolute inset-0 w-full h-full ${fitClass} ${getFillScaleClass(
              slotImages[0]
            )} ${fadeClass}`}
          />
        )}
        {slotImages[1] && (
          <img
            src={slotImages[1]}
            alt={`${channelCode} ${channelName} · ${effectiveTrack.title}`}
            data-tv-media-fill="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => {
              if (fallbackArt && slotImages[1] !== fallbackArt) {
                setSlotImages([fallbackArt, '']);
                setActiveSlot(0);
              } else {
                setImgError(true);
              }
            }}
            style={{ opacity: activeSlot === 1 ? 0.98 : 0 }}
            className={`absolute inset-0 w-full h-full ${fitClass} ${getFillScaleClass(
              slotImages[1]
            )} ${fadeClass}`}
          />
        )}
      </div>
    );
  }
);

export const RetroTvTable = React.memo<RetroTvTableProps>(
  ({
    track,
    isPlaying,
    isDocumentHidden = false,
    volume = 0.8,
    lowPowerMode,
    prefersReducedMotion,
    compactLandscape = false,
    hideBrandHeader = false,
    themePalette,
    activeThemeId = DEFAULT_THEME_ID,
    availableThemes = THEME_REGISTRY,
    onSelectTheme,
    seekEvent,
    onSeek,
    onTogglePlay,
    onStop,
    onPrevious,
    onNext,
    playlistTracks = [],
    onSelectTrack,
    onChangeVolume,
    onTvFullscreenChange,
    onResolvedTrackMetadata,
  }) => {
    const batterySaver = useBatterySaver();
    const isStandby = track.id === 'standby-empty' || track.durationSec <= 0;

    // 1. POWER knob state (On by default; when Off, screen goes dark/static)
    const [tvPoweredOn, setTvPoweredOn] = useState<boolean>(true);
    // 2. CHANNEL knob state (CH 1 = official video, CH 2..CH N = up to 8 distinct videos for this song)
    const [channelIndex, setChannelIndex] = useState<number>(0);
    // Multi-channel YouTube video cache per track ID (>= 5 videos per song)
    const [songChannels, setSongChannels] = useState<TvSongVideoChannel[]>([]);
    const [manualFrameIndex, setManualFrameIndex] = useState<number | null>(null);
    const [liveFrames, setLiveFrames] = useState<YouTubeGrabFrame[] | null>(null);
    const [resolvedVideoId, setResolvedVideoId] = useState<string>(track.youtubeVideoId);
    // Independent TV-screen click override (`null` = follow turntable audio isPlaying; boolean = user clicked TV directly)
    const [tvOverridePlaying, setTvOverridePlaying] = useState<boolean | null>(null);

    // 2 Analogue Push-Buttons below the 3 knobs: FULL & SCAN + 3rd Tint knob
    const [isTvFullscreen, setIsTvFullscreen] = useState<boolean>(false);
    const [crtScanlinesOn, setCrtScanlinesOn] = useState<boolean>(true);
    const [tintPresetIndex, setTintPresetIndex] = useState<number>(0);

    const [isChannelChanging, setIsChannelChanging] = useState<boolean>(false);
    const [channelFlashTick, setChannelFlashTick] = useState<number>(0);
    const [iframeUnavailable, setIframeUnavailable] = useState<boolean>(false);
    const [plasmaStillFallback, setPlasmaStillFallback] = useState<boolean>(true);
    const [cwDockVisible, setCwDockVisible] = useState<boolean>(true);
    const [cwHoveredDockIdx, setCwHoveredDockIdx] = useState<number | null>(null);

    // Sony Bravia Plasma/LCD TV & RMT-TX102U Remote State (active when activeThemeId === 'cd-hifi')
    const [braviaPicOff, setBraviaPicOff] = useState<boolean>(false);
    const [braviaMuted, setBraviaMuted] = useState<boolean>(false);
    const [braviaInputIndex, setBraviaInputIndex] = useState<number>(0);
    const [braviaDisplayModeIdx, setBraviaDisplayModeIdx] = useState<number>(0);
    const [braviaRemoteOpenNonce, setBraviaRemoteOpenNonce] = useState<number>(0);
    const [braviaOsd, setBraviaOsd] = useState<{
      badge: string;
      title: string;
      subtitle: string;
    } | null>(null);

    const tvScreenRef = useRef<HTMLDivElement | null>(null);
    const prevTrackIdRef = useRef<string>(track.id);
    const prevFullscreenRef = useRef<boolean>(false);
    const channelFlashTimerRef = useRef<number | null>(null);
    const tvClickTimerRef = useRef<number | null>(null);
    const cwDockIdleTimerRef = useRef<number | null>(null);
    const braviaOsdTimerRef = useRef<number | null>(null);
    const prevBraviaChannelRef = useRef<number>(0);
    const braviaPreMuteVolumeRef = useRef<number>(0.8);
    const channelsCacheByTrackRef = useRef<Map<string, TvSongVideoChannel[]>>(new Map());

    const BRAVIA_INPUT_LABELS = [
      'HDMI 1 · SONY HI-FI',
      'COMPONENT · 3-DISC',
      'DIGITAL TV · ATSC',
      'AV 2 · OPTICAL',
    ] as const;
    const BRAVIA_DISPLAY_MODES = [
      '1080i · 16:9 WIDE',
      'CINEMA · 24P TRUE',
      'VFD SPECTRUM SYNC',
      'OPTICAL PCM · 44.1kHz',
    ] as const;

    const totalTvChannels = Math.max(5, songChannels.length);
    const activeChannelTheme = getTvChannelTheme(channelIndex, totalTvChannels);
    const activeTintPreset = CRT_TINT_PRESETS[tintPresetIndex] || CRT_TINT_PRESETS[0];
    const volumePct = Math.round(
      (Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.8) * 100
    );

    const { effectivePlaying: effectiveTvPlaying, isOverridden: hasTvPlayOverride } =
      resolveEffectiveTvPlayState({
        audioIsPlaying: isPlaying,
        tvOverridePlaying,
        tvPoweredOn,
        isStandby,
      });

    // Fullscreen synchronization + Escape key exit listener
    useEffect(() => {
      const handleFullscreenChange = () => {
        if (!document.fullscreenElement) {
          setIsTvFullscreen(false);
        } else if (tvScreenRef.current && document.fullscreenElement === tvScreenRef.current) {
          setIsTvFullscreen(true);
        }
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsTvFullscreen(false);
          if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
          }
        }
      };

      document.addEventListener('fullscreenchange', handleFullscreenChange);
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('fullscreenchange', handleFullscreenChange);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }, []);

    // Fullscreen Audio Handoff:
    useEffect(() => {
      const wasFullscreen = prevFullscreenRef.current;
      if (wasFullscreen === isTvFullscreen) return;
      prevFullscreenRef.current = isTvFullscreen;

      onTvFullscreenChange?.(isTvFullscreen);
      if (isTvFullscreen) {
        setTvOverridePlaying(true);
      } else {
        setTvOverridePlaying(false);
      }
    }, [isTvFullscreen, onTvFullscreenChange]);

    const triggerOneShotChannelChange = () => {
      if (prefersReducedMotion || lowPowerMode || batterySaver.enabled) return;
      if (channelFlashTimerRef.current !== null) {
        window.clearTimeout(channelFlashTimerRef.current);
      }
      setIsChannelChanging(true);
      setChannelFlashTick((tick) => tick + 1);
      channelFlashTimerRef.current = window.setTimeout(() => {
        setIsChannelChanging(false);
        channelFlashTimerRef.current = null;
      }, TV_CHANNEL_CHANGE_MS);
    };

    useEffect(() => {
      return () => {
        if (channelFlashTimerRef.current !== null) {
          window.clearTimeout(channelFlashTimerRef.current);
        }
        if (tvClickTimerRef.current !== null) {
          window.clearTimeout(tvClickTimerRef.current);
        }
        if (cwDockIdleTimerRef.current !== null) {
          window.clearTimeout(cwDockIdleTimerRef.current);
        }
      };
    }, []);

    // Reset independent TV override, stale channel list, and timeline start offset whenever active track changes
    useEffect(() => {
      if (prevTrackIdRef.current !== track.id) {
        prevTrackIdRef.current = track.id;
        setChannelIndex(0);
        setTvOverridePlaying(null);
        if (!isStandby && tvPoweredOn) {
          triggerOneShotChannelChange();
        } else {
          setIsChannelChanging(false);
        }
      }
    }, [track.id, track.title, isStandby, tvPoweredOn, prefersReducedMotion, lowPowerMode]);

    const trackRef = useRef(track);
    trackRef.current = track;

    // Fetch 5 YouTube video channels (CH 1 official + CH 2-5 top 4 most-viewed alternates) for the current song
    useEffect(() => {
      const currentTrack = trackRef.current;
      setManualFrameIndex(null);
      setSongChannels([]);
      setLiveFrames(null);
      setResolvedVideoId(currentTrack.youtubeVideoId);

      const cached = channelsCacheByTrackRef.current.get(currentTrack.id);
      if (cached && cached.length > 0) {
        setSongChannels(cached);
        setLiveFrames(cached[0].frames);
        setResolvedVideoId(cached[0].videoId);
        return;
      }

      if (isStandby || !currentTrack.title) return;

      let cancelled = false;
      const targetTrackId = currentTrack.id;
      const fetchSongYouTubeGrabs = async () => {
        try {
          const params = new URLSearchParams({
            title: currentTrack.title,
            artist: currentTrack.artist,
            trackId: targetTrackId,
            videoId: currentTrack.youtubeVideoId,
          });
          const res = await fetch(`/api/youtube/search-grabs?${params.toString()}`);
          if (!res.ok || cancelled) return;
          const data = await res.json();
          if (cancelled || trackRef.current.id !== targetTrackId) return;

          if (Array.isArray(data.channels) && data.channels.length > 0) {
            channelsCacheByTrackRef.current.set(targetTrackId, data.channels);
            setSongChannels(data.channels);
          }

          if (Array.isArray(data.frames) && data.frames.length > 0) {
            setLiveFrames(data.frames);
            if (data.videoId) setResolvedVideoId(data.videoId);

            if (onResolvedTrackMetadata) {
              onResolvedTrackMetadata(
                targetTrackId,
                data.artworkUrl || currentTrack.artworkUrl,
                data.videoId || currentTrack.youtubeVideoId,
                data.frames
              );
            }
          }
        } catch {
          // Fallback to pre-populated frames
        }
      };

      fetchSongYouTubeGrabs();
      return () => {
        cancelled = true;
      };
    }, [track.id, isStandby, onResolvedTrackMetadata]);

    // Resolve active channel's videoId and frames from the 5-channel song video list
    const activeSongChannel: TvSongVideoChannel | null =
      songChannels[channelIndex] || songChannels[0] || null;
    const activeChannelVideoId =
      activeSongChannel?.videoId || resolvedVideoId || track.youtubeVideoId;
    const activeChannelFrames =
      activeSongChannel?.frames && activeSongChannel.frames.length > 0
        ? activeSongChannel.frames
        : liveFrames && liveFrames.length > 0
        ? liveFrames
        : Array.isArray(track.tvFrames)
        ? track.tvFrames
        : [];

    const effectiveTrack: TrackItem = useMemo(
      () => ({
        ...track,
        youtubeVideoId: activeChannelVideoId,
        tvFrames: activeChannelFrames,
      }),
      [track, activeChannelVideoId, activeChannelFrames]
    );

    const tvPortalCandidateQueue = useMemo(
      () =>
        buildYouTubeCandidateQueue(
          activeChannelVideoId,
          songChannels.map((c) => c.videoId)
        ),
      [activeChannelVideoId, songChannels]
    );

    // Reset YouTube embed error state whenever track or channel video changes
    useEffect(() => {
      setIframeUnavailable(false);
      setPlasmaStillFallback(false);
    }, [track.id, activeChannelVideoId, channelIndex]);

    const handleTogglePowerKnob = () => {
      triggerButtonHaptic(lowPowerMode);
      setTvPoweredOn((prev) => {
        const next = !prev;
        if (next) {
          triggerOneShotChannelChange();
        }
        return next;
      });
    };

    const handleTurnChannelKnob = () => {
      triggerButtonHaptic(lowPowerMode);
      setChannelIndex((prev) => getNextTvChannelIndex(prev, totalTvChannels));
      if (tvPoweredOn) {
        triggerOneShotChannelChange();
      }
    };

    const handleEnterTvFullscreen = async () => {
      triggerButtonHaptic(lowPowerMode);
      setIsTvFullscreen(true);
      const target = tvScreenRef.current;
      if (target && typeof target.requestFullscreen === 'function' && !document.fullscreenElement) {
        try {
          await target.requestFullscreen();
        } catch {
          // Fallback overlay fullscreen remains active even if browser blocks native requestFullscreen
        }
      }
    };

    const handleExitTvFullscreen = async () => {
      triggerButtonHaptic(lowPowerMode);
      setIsTvFullscreen(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen?.();
        } catch {
          // ignore
        }
      }
    };

    const handleToggleTvFullscreen = () => {
      if (isTvFullscreen) {
        handleExitTvFullscreen();
      } else {
        handleEnterTvFullscreen();
      }
    };

    const clearPendingTvClickTimer = () => {
      if (tvClickTimerRef.current !== null) {
        window.clearTimeout(tvClickTimerRef.current);
        tvClickTimerRef.current = null;
      }
    };

    const toggleIndependentTvVideoPlayback = () => {
      if (isStandby || !tvPoweredOn) return;
      triggerButtonHaptic(lowPowerMode);
      const nextTvPlaying = !effectiveTvPlaying;
      setTvOverridePlaying(nextTvPlaying);
    };

    // Debounced single click toggles TV video playback independently; double-click cancels timer and toggles fullscreen
    const handleTvScreenSingleClick = (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('button') || target.closest('input')) return;
      if (e.detail >= 2) {
        clearPendingTvClickTimer();
        return;
      }
      clearPendingTvClickTimer();
      tvClickTimerRef.current = window.setTimeout(() => {
        tvClickTimerRef.current = null;
        toggleIndependentTvVideoPlayback();
      }, TV_CLICK_DEBOUNCE_MS);
    };

    const handleTvScreenDoubleClick = (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('button') || target.closest('input')) return;
      e.preventDefault();
      e.stopPropagation();
      clearPendingTvClickTimer();
      if (import.meta.env.DEV) {
        console.debug('[MaxYoutify TV] Screen double-click -> toggle fullscreen');
      }
      handleToggleTvFullscreen();
    };

    const handleCycleTintButton = () => {
      triggerButtonHaptic(lowPowerMode);
      setTintPresetIndex((prev) => getNextCrtTintIndex(prev));
      if (tvPoweredOn) {
        triggerOneShotChannelChange();
      }
    };

    const isReelTheme = activeThemeId === 'reel-to-reel';
    const isCassetteTheme = activeThemeId === 'cassette-deck';
    const isCdHifiTheme = activeThemeId === 'cd-hifi';
    const isClickWheelTheme = activeThemeId === 'click-wheel';
    const isSquircleTheme = activeThemeId === 'squircle-pmp';
    const isDesktop98Theme = activeThemeId === 'desktop-98';
    const isStreamlineTheme = activeThemeId === 'streamline';
    const isAuroraTheme = activeThemeId === 'aurora-deck';
    const showCrtEffects =
      !isAuroraTheme && !isStreamlineTheme && !isCdHifiTheme && crtScanlinesOn && !lowPowerMode;
    const powerKnobAngleDeg = getBinaryKnobAngle(tvPoweredOn);
    const tintKnobAngleDeg = getCrtTintKnobAngle(tintPresetIndex);
    const channelNumberLabel = `CH ${channelIndex + 1}`;
    const knobTransition =
      prefersReducedMotion || lowPowerMode ? 'none' : 'transform 160ms linear';

    const tvScreenBorderRadius = isTvFullscreen
      ? '0px'
      : isAuroraTheme || isStreamlineTheme
        ? '16px'
        : isCdHifiTheme
          ? '2px'
          : isDesktop98Theme
            ? '4% / 5%'
            : isClickWheelTheme
              ? '4px'
              : isSquircleTheme
                ? '6px'
                : isReelTheme || isCassetteTheme
                  ? isCassetteTheme
                    ? '7% / 9%'
                    : '6% / 8%'
                  : TV_CABINET_SCREEN_APERTURE.borderRadius;

    const isPortalSlotVisible =
      tvPoweredOn &&
      (isCdHifiTheme || !isStandby) &&
      (isCdHifiTheme || !iframeUnavailable) &&
      !(isCdHifiTheme && braviaPicOff) &&
      (isCdHifiTheme || effectiveTvPlaying) &&
      tvPortalCandidateQueue.length > 0;

    const tvVideoSlotRef = useYouTubeVideoSlot({
      enabled: tvPortalCandidateQueue.length > 0,
      candidateQueue: tvPortalCandidateQueue,
      isVisible: isPortalSlotVisible,
      isPlaying: isCdHifiTheme
        ? tvPoweredOn && !braviaPicOff && (isStandby || effectiveTvPlaying)
        : effectiveTvPlaying && !isStandby,
      muted: !isTvFullscreen,
      volumePct,
      isFullscreen: isTvFullscreen,
      borderRadius: tvScreenBorderRadius,
      zIndex: 12,
      tintOverlayRgba: !lowPowerMode && !isStandby ? activeTintPreset.overlayRgba : undefined,
      scanlinesActive: tvPoweredOn && showCrtEffects && !isStandby,
      seekEvent,
      trackTitle: `${track.title} (${channelNumberLabel})`,
      onAllCandidatesFailed: () => {
        setIframeUnavailable(true);
        setPlasmaStillFallback(true);
      },
      onPlaybackReadyOrPlaying: () => {
        setIframeUnavailable(false);
        setPlasmaStillFallback(false);
      },
    });

    React.useEffect(() => {
      if (!isPortalSlotVisible) return;
      const syncPortal = () => {
        window.dispatchEvent(new Event('yt-portal-sync'));
      };
      syncPortal();
      const rafId = window.requestAnimationFrame(syncPortal);
      const timerId = window.setTimeout(syncPortal, 120);
      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
      };
    }, [isPortalSlotVisible, isCdHifiTheme, activeChannelVideoId, compactLandscape]);

    const triggerBraviaOsd = React.useCallback(
      (title: string, subtitle: string, badge = 'BRAVIA OSD') => {
        if (braviaOsdTimerRef.current !== null) {
          window.clearTimeout(braviaOsdTimerRef.current);
        }
        setBraviaOsd({ badge, title, subtitle });
        braviaOsdTimerRef.current = window.setTimeout(() => {
          setBraviaOsd(null);
          braviaOsdTimerRef.current = null;
        }, 2400);
      },
      []
    );

    useEffect(() => {
      return () => {
        if (braviaOsdTimerRef.current !== null) {
          window.clearTimeout(braviaOsdTimerRef.current);
        }
      };
    }, []);

    const scheduleCwDockHide = React.useCallback(() => {
      if (cwDockIdleTimerRef.current !== null) {
        window.clearTimeout(cwDockIdleTimerRef.current);
      }
      cwDockIdleTimerRef.current = window.setTimeout(() => {
        setCwDockVisible(false);
        cwDockIdleTimerRef.current = null;
      }, 3000);
    }, []);

    const wakeCwMonitorDock = React.useCallback(() => {
      if (!isClickWheelTheme) return;
      setCwDockVisible(true);
      scheduleCwDockHide();
    }, [isClickWheelTheme, scheduleCwDockHide]);

    useEffect(() => {
      if (!isClickWheelTheme) {
        if (cwDockIdleTimerRef.current !== null) {
          window.clearTimeout(cwDockIdleTimerRef.current);
          cwDockIdleTimerRef.current = null;
        }
        return;
      }
      setCwDockVisible(true);
      scheduleCwDockHide();
      return () => {
        if (cwDockIdleTimerRef.current !== null) {
          window.clearTimeout(cwDockIdleTimerRef.current);
          cwDockIdleTimerRef.current = null;
        }
      };
    }, [isClickWheelTheme, scheduleCwDockHide]);

    return (
      <section
        aria-label={
          isAuroraTheme
            ? 'Aurora Deck Bezel-Less Floating Holo-Panel'
            : isStreamlineTheme
            ? 'Streamline Borderless Music Video Card'
            : isCdHifiTheme
              ? 'Sony Bravia Wide-Screen Plasma/LCD Television'
              : isDesktop98Theme
                ? '1998 Beige Desktop CRT Computer Monitor'
                : isSquircleTheme
                  ? '2006-2011 Soft-Touch Brown OLED Monitor Display'
                  : isClickWheelTheme
                    ? '2004-2008 White and Silver Flat-Panel LCD Display'
                    : isCassetteTheme
                      ? 'Mid-1980s Portable Charcoal Plastic CRT Television'
                      : isReelTheme
                        ? '1960s Walnut Console Television'
                        : 'Photorealistic 1970s CRT Television on Vintage Table'
        }
        className="relative flex flex-col justify-between gap-0 select-none w-full h-auto min-h-0 overflow-visible z-30"
      >
        {/* Top Balanced Horizontal Header Composition */}
        {!hideBrandHeader && (
          <div
            id="tv-top-header-bar"
            className={`relative w-full flex items-center justify-between px-1 ${
              compactLandscape ? 'min-h-[26px] pb-0.5' : 'min-h-[28px] md:min-h-[34px] pb-1'
            } shrink-0 z-30`}
          >
            <BrandHeader
              themePalette={themePalette}
              activeThemeId={activeThemeId}
              availableThemes={availableThemes}
              onSelectTheme={onSelectTheme}
              isPlaying={isPlaying}
              isStandby={isStandby}
              isDocumentHidden={isDocumentHidden}
              prefersReducedMotion={prefersReducedMotion}
              compact={compactLandscape}
            />

            {isCdHifiTheme ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  id="bravia-summon-remote-btn"
                  type="button"
                  onClick={() => {
                    triggerButtonHaptic(lowPowerMode);
                    setBraviaRemoteOpenNonce((n) => n + 1);
                  }}
                  aria-label="Show Sony RMT-TX102U Remote Control"
                  title="Show / Summon Sony RMT-TX102U TV Remote"
                  className="px-2 py-0.5 rounded-[4px] border border-[#00F0FF]/55 bg-[#0A0E17] hover:bg-[#111927] text-[#00F0FF] font-mono text-[9.5px] font-bold tracking-wider uppercase shadow-[0_0_8px_rgba(0,240,255,0.2)] flex items-center gap-1 cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] shadow-[0_0_5px_#38BDF8]" />
                  <span>REMOTE</span>
                </button>
                <div
                  id="bravia-tv-header-badge"
                  aria-hidden="true"
                  className="pointer-events-none flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-white/15 bg-[#12151C] shadow-sm text-[9.5px] font-mono font-bold text-[#E2E8F0] shrink-0"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      tvPoweredOn ? 'bg-[#22C55E] shadow-[0_0_6px_#22C55E]' : 'bg-[#EF4444]'
                    }`}
                  />
                  <span className="tabular-nums">BRAVIA · {channelNumberLabel}</span>
                </div>
              </div>
            ) : isAuroraTheme ? (
              <div
                id="aurora-tv-header-badge"
                aria-hidden="true"
                className="pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/[0.14] bg-white/[0.06] backdrop-blur-md text-[10.5px] font-mono font-extralight text-[#EAF2FF] shrink-0"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    tvPoweredOn ? 'bg-[#4DE1FF] shadow-[0_0_8px_#4DE1FF]' : 'bg-[#8E9AB8]/60'
                  }`}
                />
                <span className="tabular-nums">HOLO · {channelNumberLabel}</span>
              </div>
            ) : isStreamlineTheme ? (
              <div
                id="sl-video-header-badge"
                aria-hidden="true"
                className="pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/10 bg-[#161A20] shadow-sm text-[11px] font-medium text-[#A7AFBC] shrink-0"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    tvPoweredOn ? 'bg-[#19C6A3]' : 'bg-[#5E6673]'
                  }`}
                />
                <span className="tabular-nums">{channelNumberLabel}</span>
              </div>
            ) : isDesktop98Theme ? (
              /* 1998 Skinned Steel & LED Monitor Channel Badge */
              <div
                id="d98-crt-header-badge"
                aria-hidden="true"
                className="pointer-events-none flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border border-[#6E8298] bg-[#1E2733] shadow-sm text-[9px] font-['Silkscreen',monospace] text-[#00E36D] shrink-0"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-[1px] ${
                    tvPoweredOn ? 'bg-[#00E36D]' : 'bg-[#6E8298]/50'
                  }`}
                />
                <span className="tabular-nums">CRT-98 · {channelNumberLabel}</span>
              </div>
            ) : isSquircleTheme ? (
              /* Minimal Soft-Touch Brown & Olive OLED Channel Status Pill */
              <div
                id="sq-monitor-header-badge"
                aria-hidden="true"
                className="pointer-events-none flex items-center gap-1.5 px-2 py-0.5 rounded-[8px] border border-[#857F74] bg-[#4A3A2E] shadow-sm text-[10px] font-medium lowercase text-[#FFFFFF] shrink-0"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    tvPoweredOn ? 'bg-[#E6007E]' : 'bg-[#9B938B]'
                  }`}
                />
                <span className="tabular-nums">{channelNumberLabel.toLowerCase()}</span>
              </div>
            ) : isClickWheelTheme ? (
              /* Minimal White/Silver Bezel Channel Status Badge for Flat-Panel LCD */
              <div
                id="cw-lcd-header-badge"
                aria-hidden="true"
                className="pointer-events-none flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-[#C3C7CC] bg-[#FAFAFA] shadow-sm text-[10px] font-medium text-[#6E6E73] shrink-0"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    tvPoweredOn ? 'bg-[#3478F6]' : 'bg-[#8A8F98]'
                  }`}
                />
                <span className="tabular-nums">{channelNumberLabel}</span>
              </div>
            ) : isCassetteTheme ? (
              /* Early-1980s Silver Portable CRT Carry Handle + Telescoping Chrome Antenna */
              <div
                id="tv-rabbit-ear-antennas"
                aria-hidden="true"
                className="pointer-events-none relative flex items-end justify-end gap-1 translate-y-[2px] mr-1.5 sm:mr-2.5 shrink-0 z-20"
              >
                <div
                  id="portable-tv-carry-handle"
                  className="flex items-end"
                >
                  <div className="w-9 lg:w-16 h-[7px] sm:h-[9px] rounded-t-[6px] border-t-[3px] border-x-[3px] border-[#D4D6D9] bg-transparent shadow-[0_-1px_2px_rgba(255,255,255,0.65)] flex items-end justify-between px-1">
                    <span className="w-1.5 h-[3px] bg-[#6E7278]" />
                    <span className="w-1.5 h-[3px] bg-[#6E7278]" />
                  </div>
                </div>

                <svg
                  viewBox="0 0 58 34"
                  className={compactLandscape ? 'w-8 h-4' : 'w-9 lg:w-12 h-5 lg:h-6'}
                >
                  <defs>
                    <linearGradient id="casTelAntennaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#9DA0A4" />
                      <stop offset="50%" stopColor="#F4F5F7" />
                      <stop offset="100%" stopColor="#7C8087" />
                    </linearGradient>
                  </defs>
                  <line x1="12" y1="29" x2="29" y2="17" stroke="#D4D6D9" strokeWidth="3.6" strokeLinecap="round" />
                  <line x1="29" y1="17" x2="49" y2="5" stroke="url(#casTelAntennaGrad)" strokeWidth="2.2" strokeLinecap="round" />
                  <circle cx="49" cy="5" r="3" fill="#D64541" stroke="#141516" strokeWidth="1" />
                  <circle cx="12" cy="29" r="3.5" fill="#D4D6D9" stroke="#141516" strokeWidth="1.2" />
                  <rect x="4" y="29" width="18" height="4.5" rx="1.5" fill="#9DA0A4" stroke="#6E7278" strokeWidth="1" />
                </svg>
              </div>
            ) : (
              /* Right-Positioned Retro Rabbit-Ear Dipole Antenna Assembly */
              <div
                id="tv-rabbit-ear-antennas"
                aria-hidden="true"
                className="pointer-events-none relative flex flex-col items-center justify-end translate-y-[4px] mr-[2%] sm:mr-[4%] shrink-0 z-20"
              >
                <svg
                  viewBox="0 0 220 44"
                  className={
                    compactLandscape
                      ? 'w-16 h-4 overflow-visible'
                      : 'w-28 sm:w-40 h-5 sm:h-7 overflow-visible'
                  }
                >
                  <defs>
                    <linearGradient id="antennaRodGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#71717a" />
                      <stop offset="48%" stopColor="#f4f4f5" />
                      <stop offset="100%" stopColor="#52525b" />
                    </linearGradient>
                    <linearGradient id="antennaBaseGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor={isReelTheme ? '#C9CCCE' : '#5a351d'} />
                      <stop offset="55%" stopColor={isReelTheme ? '#8f9397' : '#2b180c'} />
                      <stop offset="100%" stopColor={isReelTheme ? '#54575b' : '#140b05'} />
                    </linearGradient>
                  </defs>
                  <line x1="96" y1="36" x2="16" y2="3" stroke="url(#antennaRodGrad)" strokeWidth="3.2" strokeLinecap="round" />
                  <line x1="96" y1="36" x2="56" y2="19.5" stroke="#d4d4d8" strokeWidth="4.4" strokeLinecap="round" />
                  <circle cx="16" cy="3" r="4" fill={isReelTheme ? '#E8590C' : '#d97706'} stroke="#27272a" strokeWidth="1.2" />

                  <line x1="124" y1="36" x2="204" y2="3" stroke="url(#antennaRodGrad)" strokeWidth="3.2" strokeLinecap="round" />
                  <line x1="124" y1="36" x2="164" y2="19.5" stroke="#d4d4d8" strokeWidth="4.4" strokeLinecap="round" />
                  <circle cx="204" cy="3" r="4" fill={isReelTheme ? '#E8590C' : '#d97706'} stroke="#27272a" strokeWidth="1.2" />

                  <circle cx="96" cy="35" r="4.5" fill="#e4e4e7" stroke="#18181b" strokeWidth="1.2" />
                  <circle cx="124" cy="35" r="4.5" fill="#e4e4e7" stroke="#18181b" strokeWidth="1.2" />

                  <path
                    d="M 70 43 L 78 31 L 142 31 L 150 43 Z"
                    fill="url(#antennaBaseGrad)"
                    stroke={isReelTheme ? '#6c7074' : '#7c4d2b'}
                    strokeWidth="1.4"
                  />
                  <rect
                    x="64"
                    y="39"
                    width="92"
                    height="5"
                    rx="1.5"
                    fill={isReelTheme ? '#C9CCCE' : '#a16207'}
                    stroke="#29170b"
                    strokeWidth="1.2"
                  />
                </svg>

                <div
                  id="tv-antenna-mount-bracket"
                  className="relative -mt-[3px] w-16 sm:w-20 h-[6px] rounded-[2px] bg-gradient-to-b from-[#d6c7b2] via-[#8c7a65] to-[#3f3429] border border-black/80 shadow-[0_1px_2px_rgba(0,0,0,0.85)] flex items-center justify-between px-1.5"
                >
                  <img src="/console/screw-head.webp" alt="" draggable={false} className="w-1.5 h-1.5 object-contain" />
                  <span className="font-mono text-[4px] font-black tracking-widest text-[#1c150e] uppercase leading-none">
                    VHF/UHF
                  </span>
                  <img src="/console/screw-head.webp" alt="" draggable={false} className="w-1.5 h-1.5 object-contain" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* TV Cabinet Wrapper */}
        <div
          className={`relative w-full flex flex-col items-center justify-center ${
            isAuroraTheme || isStreamlineTheme || isCdHifiTheme || isClickWheelTheme || isSquircleTheme || isDesktop98Theme
              ? 'pb-0'
              : isReelTheme
                ? 'pb-2.5 sm:pb-3'
                : 'pb-0.5'
          }`}
        >
          {/* Ambient Art-Colored Glow Behind Borderless Streamline Video Card */}
          {isStreamlineTheme && !isTvFullscreen && (
            <div
              id="streamline-video-ambient-glow"
              aria-hidden="true"
              style={{
                background: `radial-gradient(ellipse at center, ${hexToRgbaString(
                  themePalette.primaryHex || '#19C6A3',
                  0.42
                )} 0%, transparent 72%)`,
                filter: 'blur(22px)',
              }}
              className="pointer-events-none absolute -inset-2 rounded-[22px] z-0 opacity-80"
            />
          )}

          {/* Faint Chromatic Aberration Edge Field Around Aurora Floating Holo-Panel */}
          {isAuroraTheme && !isTvFullscreen && (
            <div
              id="aurora-tv-chromatic-halo"
              aria-hidden="true"
              style={{
                background:
                  'linear-gradient(125deg, rgba(77,225,255,0.22) 0%, transparent 32%, transparent 68%, rgba(255,77,157,0.2) 100%)',
                filter: 'blur(12px)',
              }}
              className="pointer-events-none absolute -inset-1 rounded-[18px] z-0 opacity-75"
            />
          )}

          {/* Tapered Mid-Century Walnut Console Legs for 1960s Reel-to-Reel TV */}
          {isReelTheme && (
            <div
              id="r2r-console-tv-legs"
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 inset-x-[9%] h-2.5 sm:h-3 flex items-end justify-between z-0"
            >
              <div className="w-3 sm:w-4 h-full bg-gradient-to-b from-[#6B4A2F] to-[#2e1c0e] border border-[#2b1a0d] rounded-b-[2px] shadow-[0_3px_5px_rgba(0,0,0,0.75)] -rotate-[8deg] origin-top" />
              <div className="w-3 sm:w-4 h-full bg-gradient-to-b from-[#6B4A2F] to-[#2e1c0e] border border-[#2b1a0d] rounded-b-[2px] shadow-[0_3px_5px_rgba(0,0,0,0.75)] rotate-[8deg] origin-top" />
            </div>
          )}

          {/* Static Grounding Contact Shadow Under Cabinet */}
          {!isAuroraTheme && !isStreamlineTheme && !isCdHifiTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 inset-x-[6%] h-2.5 rounded-full bg-black/65 z-0"
            />
          )}

          <div
            id="retro-tv-chassis"
            data-tv-powered={tvPoweredOn ? 'true' : 'false'}
            data-tv-channel={channelNumberLabel}
            data-tv-channel-code={activeChannelTheme.code}
            data-tv-channel-video-id={activeChannelVideoId}
            data-tv-tint={activeTintPreset.code}
            data-bravia-pic-off={braviaPicOff ? 'true' : 'false'}
            data-bravia-muted={braviaMuted ? 'true' : 'false'}
            onPointerMove={isClickWheelTheme ? wakeCwMonitorDock : undefined}
            onMouseEnter={isClickWheelTheme ? wakeCwMonitorDock : undefined}
            onFocusCapture={isClickWheelTheme ? wakeCwMonitorDock : undefined}
            style={{
              aspectRatio:
                isAuroraTheme || isStreamlineTheme
                  ? compactLandscape
                    ? '16 / 7.5'
                    : '16 / 9'
                  : isCdHifiTheme
                    ? '16 / 8.78'
                    : isClickWheelTheme
                      ? compactLandscape
                        ? '16 / 8.8'
                        : '16 / 9.4'
                      : '16 / 10',
              containerType: 'inline-size',
            }}
            className={`${
              isAuroraTheme
                ? 'aurora-glass-panel aurora-chromatic-edge rounded-[16px] bg-white/[0.04]'
                : isStreamlineTheme
                ? 'sl-card rounded-[16px] border border-white/[0.08] bg-[#161A20]'
                : isCdHifiTheme
                  ? 'bravia-tv-shell rounded-[4px]'
                  : isDesktop98Theme
                    ? 'd98-beige-crt-shell walnut-furniture-cabinet rounded-[6px]'
                    : isSquircleTheme
                      ? 'walnut-furniture-cabinet rounded-[14px]'
                      : isClickWheelTheme
                        ? 'cw-silver-monitor-shell rounded-[10px]'
                        : isCassetteTheme
                          ? 'cas-body-cabinet walnut-furniture-cabinet'
                          : isReelTheme
                            ? 'r2r-walnut-cabinet walnut-furniture-cabinet'
                            : 'walnut-furniture-cabinet'
            } relative z-10 w-full overflow-visible`}
          >
            {/* 1. Sony Bravia 5-Layer Floating-Glass Architecture: Left & Right Brushed-Silver Vertical Side Speaker Wings + Transparent Floating Glass Frame + Thick Glossy Piano-Black Inner Screen Bezel */}
            {isCdHifiTheme && !isTvFullscreen && (
              <>
                {/* Layer 1A: Left Brushed-Silver Vertical Side Speaker Wing */}
                <div
                  id="bravia-side-wing-left"
                  data-testid="bravia-side-wing-left"
                  aria-hidden="true"
                  className="bravia-silver-side-wing pointer-events-none absolute left-0 inset-y-0 w-[6.5%] rounded-l-[3px] z-[11] flex flex-col items-center justify-between py-[8%]"
                >
                  <span className="w-[38%] h-[78%] rounded-[1px] opacity-45 bg-[radial-gradient(#1f242d_0.75px,transparent_0.75px)] [background-size:2.5px_2.5px]" />
                </div>

                {/* Layer 1B: Right Brushed-Silver Vertical Side Speaker Wing */}
                <div
                  id="bravia-side-wing-right"
                  data-testid="bravia-side-wing-right"
                  aria-hidden="true"
                  className="bravia-silver-side-wing pointer-events-none absolute right-0 inset-y-0 w-[6.5%] rounded-r-[3px] z-[11] flex flex-col items-center justify-between py-[8%]"
                >
                  <span className="w-[38%] h-[78%] rounded-[1px] opacity-45 bg-[radial-gradient(#1f242d_0.75px,transparent_0.75px)] [background-size:2.5px_2.5px]" />
                </div>

                {/* Layer 2: Transparent Floating Glass Outer Frame (Lucite / Acrylic Perimeter Strip) */}
                <div
                  id="bravia-floating-glass-frame"
                  data-testid="bravia-floating-glass-frame"
                  aria-hidden="true"
                  className="bravia-floating-glass-frame pointer-events-none absolute left-[6.5%] right-[6.5%] inset-y-0 z-[11]"
                />

                {/* Layer 3: Thick Glossy Piano-Black Inner Screen Bezel */}
                <div
                  id="bravia-inner-black-bezel"
                  data-testid="bravia-inner-black-bezel"
                  aria-hidden="true"
                  className="bravia-inner-black-bezel pointer-events-none absolute left-[8.0%] right-[8.0%] top-[2.6%] bottom-[2.6%] rounded-[2px] z-[12]"
                />

                {/* Subtle BRAVIA Micro-Mark on Upper-Left Piano-Black Inner Bezel */}
                <div
                  id="bravia-bezel-badge"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[3.4%] left-[10.5%] z-30 flex items-center gap-1.5"
                >
                  <span className="font-sans text-[7px] sm:text-[8px] font-black tracking-[0.26em] text-[#CBD5E1] uppercase leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                    BRAVIA
                  </span>
                </div>
              </>
            )}

            {/* Visible Top Vent Slots Along the Beige Desktop CRT Monitor Shell */}
            {isDesktop98Theme && !isTvFullscreen && (
              <div
                id="d98-crt-vent-slots"
                aria-hidden="true"
                className="pointer-events-none absolute top-[2.0%] inset-x-[12%] h-[2.8%] flex items-center justify-between gap-1 z-20"
              >
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((slotIdx) => (
                  <span
                    key={slotIdx}
                    className="flex-1 h-full rounded-[1px] bg-[#6B6454] border-b border-[#EFE9D8]/80 shadow-inner"
                  />
                ))}
              </div>
            )}

            {/* Four Corner Slot-Head Screws (Turntable & Reel-to-Reel Wood Cabinets only) */}
            {!isAuroraTheme && !isStreamlineTheme && !isCdHifiTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme && !isCassetteTheme && (
              <>
                <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute top-1 left-1 w-2 h-2 z-40 opacity-85" />
                <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute top-1 right-1 w-2 h-2 z-40 opacity-85" />
                <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute bottom-1 left-1 w-2 h-2 z-40 opacity-85" />
                <img src="/console/screw-head.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 z-40 opacity-85" />
              </>
            )}

            {/* Recessed Screen Frame */}
            {(isReelTheme || isCassetteTheme || isCdHifiTheme || isClickWheelTheme || isSquircleTheme || isDesktop98Theme) && !isTvFullscreen && (
              <div
                aria-hidden="true"
                style={
                  isCdHifiTheme
                    ? {
                        left: '10.3%',
                        top: '6.2%',
                        width: '79.4%',
                        height: '81.6%',
                        borderRadius: '2px',
                      }
                    : isDesktop98Theme
                      ? {
                          left: '3.4%',
                          top: '6.2%',
                          width: '93.2%',
                          height: '76.6%',
                          borderRadius: '4.5% / 5.5%',
                        }
                      : isClickWheelTheme
                        ? {
                            left: '2.0%',
                            top: '3.2%',
                            width: '96.0%',
                            height: '93.6%',
                            borderRadius: '5px',
                          }
                        : isSquircleTheme
                        ? {
                            left: '3.2%',
                            top: '4.8%',
                            width: '93.6%',
                            height: '77.8%',
                            borderRadius: '8px',
                          }
                        : {
                            left: '2.5%',
                            top: '5%',
                            width: '73%',
                            height: '90%',
                            borderRadius: isCassetteTheme ? '7% / 9%' : '6% / 8%',
                          }
                }
                className={`pointer-events-none absolute z-[12] ${
                  isCdHifiTheme
                    ? 'border border-[#1E232B] bg-[#04060A] shadow-[inset_0_2px_10px_rgba(0,0,0,0.96),0_1px_0_rgba(255,255,255,0.12)]'
                    : isDesktop98Theme
                      ? 'border-[2px] border-[#8A8372] bg-[#0A0F0A] shadow-[inset_0_3px_10px_rgba(0,0,0,0.92),0_1px_0_rgba(255,255,255,0.65)]'
                      : isSquircleTheme
                        ? 'border-[1.5px] border-[#857F74] bg-[#0B0A0A] shadow-[inset_0_2px_8px_rgba(0,0,0,0.85)]'
                        : isClickWheelTheme
                          ? 'border border-[#8E9399]/80 shadow-[inset_0_1px_4px_rgba(15,23,42,0.45),0_1px_0_rgba(255,255,255,0.75)]'
                          : isCassetteTheme
                            ? 'border-[3px] border-[#9DA0A4] bg-[#141516]/25 shadow-[inset_0_0_14px_rgba(0,0,0,0.75),0_1px_0_rgba(255,255,255,0.75)]'
                            : 'border-[3px] border-[#C9CCCE]/80 shadow-[inset_0_0_12px_rgba(0,0,0,0.88),0_2px_6px_rgba(0,0,0,0.5)]'
                }`}
              />
            )}

            {/* CRT / LCD / OLED / Borderless Streaming Screen Aperture */}
            <div
              id="retro-tv-screen"
              ref={tvScreenRef}
              role="button"
              tabIndex={0}
              aria-label={effectiveTvPlaying ? 'Pause TV Video' : 'Play TV Video'}
              title="Click screen to Play/Pause Video · Double-click for Fullscreen"
              data-tv-channel={channelNumberLabel}
              data-tv-channel-count={totalTvChannels}
              data-tv-channel-label={activeSongChannel?.label || activeChannelTheme.name}
              data-tv-fullscreen={isTvFullscreen ? 'true' : 'false'}
              data-yt-muted={isTvFullscreen ? 'false' : 'true'}
              data-yt-volume={volumePct}
              data-audio-owner={isTvFullscreen ? 'youtube' : 'spotify'}
              data-tv-playing={effectiveTvPlaying ? 'true' : 'false'}
              data-tv-override={hasTvPlayOverride ? 'true' : 'false'}
              data-tv-paused-still={!effectiveTvPlaying && tvPoweredOn && !isStandby ? 'true' : 'false'}
              data-tv-video-id={activeChannelVideoId}
              data-tv-iframe-fallback={iframeUnavailable ? 'true' : 'false'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleIndependentTvVideoPlayback();
                }
              }}
              style={
                isTvFullscreen
                  ? {
                      borderRadius: 0,
                    }
                  : isAuroraTheme || isStreamlineTheme
                    ? {
                        left: 0,
                        top: 0,
                        width: '100%',
                        height: '100%',
                        borderRadius: '16px',
                      }
                    : isCdHifiTheme
                      ? {
                          left: '10.5%',
                          top: '6.5%',
                          width: '79.0%',
                          height: '81.0%',
                          borderRadius: '2px',
                        }
                      : isDesktop98Theme
                        ? {
                            left: '4.0%',
                            top: '7.1%',
                            width: '92.0%',
                            height: '74.8%',
                            borderRadius: '4% / 5%',
                          }
                        : isClickWheelTheme
                          ? {
                              left: '2.3%',
                              top: '3.8%',
                              width: '95.4%',
                              height: '92.4%',
                              borderRadius: '4px',
                            }
                          : isSquircleTheme
                          ? {
                              left: '3.6%',
                              top: '5.5%',
                              width: '92.8%',
                              height: '76.4%',
                              borderRadius: '6px',
                            }
                          : isReelTheme || isCassetteTheme
                            ? {
                                left: '3.2%',
                                top: '6.5%',
                                width: '71.5%',
                                height: '87%',
                                borderRadius: isCassetteTheme ? '7% / 9%' : '6% / 8%',
                              }
                            : {
                                left: TV_CABINET_SCREEN_APERTURE.left,
                                top: TV_CABINET_SCREEN_APERTURE.top,
                                width: TV_CABINET_SCREEN_APERTURE.width,
                                height: TV_CABINET_SCREEN_APERTURE.height,
                                borderRadius: TV_CABINET_SCREEN_APERTURE.borderRadius,
                              }
              }
              className={`panel-contain overflow-hidden bg-[#050706] flex items-center justify-center cursor-pointer ${
                isAuroraTheme || isStreamlineTheme ? 'group/tv' : ''
              } ${
                isTvFullscreen
                  ? 'fixed inset-0 z-[9990] w-screen h-screen bg-black'
                  : 'absolute z-[14]'
              }`}
            >
              {/* CRT Video Container (Poster crossfade behind shared global YouTube portal; NO CSS filter) */}
              <div
                id="retro-tv-video-aspect-box"
                data-tv-media-fill="true"
                className="relative w-full h-full overflow-hidden bg-[#07080A] flex items-center justify-center"
              >
                {/* Empty layout anchor tracked by ResizeObserver inside GlobalYouTubePortal */}
                <div
                  ref={tvVideoSlotRef}
                  id="retro-tv-video-slot"
                  data-tv-media-fill="true"
                  style={
                    isCdHifiTheme && !isTvFullscreen
                      ? {
                          position: 'relative',
                          width: '100%',
                          height: '100%',
                          aspectRatio: '16 / 9',
                          background: '#07080A',
                          overflow: 'hidden',
                          isolation: 'isolate',
                          transform: 'translateZ(0)',
                        }
                      : undefined
                  }
                  className={
                    isTvFullscreen
                      ? 'w-full h-full max-w-full max-h-full aspect-video pointer-events-none'
                      : 'w-full h-full pointer-events-none'
                  }
                />

                {!tvPoweredOn ? (
                  /* TV POWER OFF STATE: Dimming Holographic Field on Aurora, Dark Phosphor Glass on Hardware */
                  <div
                    id="tv-power-off-screen"
                    data-powered="false"
                    data-tv-media-fill="true"
                    style={{
                      background: isAuroraTheme
                        ? 'radial-gradient(circle at 50% 50%, rgba(124, 77, 255, 0.14) 0%, rgba(6, 7, 12, 0.92) 60%, #06070C 100%)'
                        : 'radial-gradient(circle at 50% 50%, #171c19 0%, #0a0d0c 48%, #040505 100%)',
                    }}
                    className="absolute inset-0 z-[4] flex flex-col items-center justify-center"
                  >
                    <div
                      className={`w-16 h-[1.5px] rounded-full ${
                        isAuroraTheme
                          ? 'bg-[#4DE1FF]/35 shadow-[0_0_12px_rgba(77,225,255,0.45)]'
                          : 'bg-amber-100/20 shadow-[0_0_8px_rgba(255,255,255,0.25)]'
                      }`}
                    />
                    <span
                      className={`mt-2 font-mono text-[9px] uppercase tracking-widest ${
                        isAuroraTheme ? 'font-extralight text-[#8E9AB8]/70' : 'text-white/30'
                      }`}
                    >
                      {isAuroraTheme ? 'FIELD DIMMED' : 'POWER OFF'}
                    </span>
                  </div>
                ) : (
                  /* TV POWER ON STATE: Instant Crossfade Poster Stage */
                  <div
                    key={`screen-roll-${channelFlashTick}`}
                    data-tv-media-fill="true"
                    className={`absolute inset-0 z-[2] flex items-center justify-center ${
                      isChannelChanging && !prefersReducedMotion && !lowPowerMode
                        ? 'tv-vertical-roll'
                        : ''
                    }`}
                  >
                    {isStandby && !isCdHifiTheme ? (
                      <div
                        data-tv-media-fill="true"
                        style={{
                          background:
                            'radial-gradient(ellipse at 45% 42%, #242d28 0%, #161c19 56%, #0b0e0d 100%)',
                        }}
                        className="w-full h-full"
                      />
                    ) : (
                      <div
                        id="tv-still-frame-stage"
                        className={`absolute inset-0 ${
                          isCdHifiTheme
                            ? plasmaStillFallback
                              ? 'z-[3]'
                              : 'z-[1]'
                            : !effectiveTvPlaying || iframeUnavailable
                              ? 'z-[3]'
                              : 'z-[1]'
                        }`}
                      >
                        <TvFrameCrossfadeStage
                          effectiveTrack={effectiveTrack}
                          manualFrameIndex={manualFrameIndex}
                          frameOffset={activeChannelTheme.frameOffset}
                          channelCode={channelNumberLabel}
                          channelName={activeSongChannel?.label || activeChannelTheme.name}
                          lowPowerMode={lowPowerMode}
                          prefersReducedMotion={prefersReducedMotion}
                          isFullscreen={isTvFullscreen}
                        />
                      </div>
                    )}

                    {/* Subtle Broadcast Tint Overlay */}
                    {!lowPowerMode && !isStandby && (
                      <div
                        aria-hidden="true"
                        style={{ backgroundColor: activeTintPreset.overlayRgba }}
                        className="pointer-events-none absolute inset-0 z-[5]"
                      />
                    )}
                  </div>
                )}

                {/* One-Shot 300ms Channel Change Static Snow Burst (Never Loops) */}
                {tvPoweredOn && isChannelChanging && !prefersReducedMotion && !lowPowerMode && (
                  <img
                    key={`static-burst-${channelFlashTick}`}
                    src="/tv/tv-static-noise.webp"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="tv-static-flash pointer-events-none absolute inset-0 z-20 w-full h-full object-cover"
                  />
                )}

                {/* Static Tiled CRT Scanline Texture (Toggled by SCAN Push-Button) */}
                {tvPoweredOn && showCrtEffects && !isStandby && (
                  <div
                    id="tv-scanline-overlay"
                    aria-hidden="true"
                    className="crt-scanlines pointer-events-none absolute inset-0 z-30"
                  />
                )}

                {/* Static Inner CRT Edge Vignette */}
                {!isTvFullscreen && !isAuroraTheme && !isStreamlineTheme && !isCdHifiTheme && !isClickWheelTheme && !isSquircleTheme && (
                  <img
                    src="/tv/tv-screen-vignette.png"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 z-40 w-full h-full object-fill"
                  />
                )}

                {/* Subtle Edge Reflection Band on Flat Screen Displays / Chromatic Edge on Aurora Holo-Panel */}
                {!isTvFullscreen && !isStreamlineTheme && (
                  isAuroraTheme ? (
                    <div
                      id="aurora-holo-edge-aberration"
                      aria-hidden="true"
                      style={{
                        boxShadow:
                          'inset 1px 0 0 rgba(77, 225, 255, 0.35), inset -1px 0 0 rgba(255, 77, 157, 0.3), inset 0 1px 0 rgba(234, 242, 255, 0.24)',
                      }}
                      className="pointer-events-none absolute inset-0 z-50 rounded-[16px]"
                    />
                  ) : isCdHifiTheme ? (
                    <div
                      id="bravia-plasma-glass-sheen"
                      aria-hidden="true"
                      style={{
                        background:
                          'linear-gradient(145deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.03) 26%, transparent 50%)',
                      }}
                      className="pointer-events-none absolute inset-0 z-[15]"
                    />
                  ) : isClickWheelTheme ? (
                    <div
                      id="cw-lcd-gloss-band"
                      aria-hidden="true"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 22%, transparent 46%)',
                      }}
                      className="pointer-events-none absolute inset-0 z-50"
                    />
                  ) : isSquircleTheme ? (
                    <div
                      id="sq-oled-edge-sheen"
                      aria-hidden="true"
                      style={{
                        background:
                          'linear-gradient(160deg, rgba(255,255,255,0.08) 0%, transparent 32%)',
                      }}
                      className="pointer-events-none absolute inset-0 z-50"
                    />
                  ) : (
                    <img
                      src="/tv/tv-glass-overlay.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="pointer-events-none absolute inset-0 z-50 w-full h-full object-fill"
                    />
                  )
                )}

                {/* Sony Bravia PIC OFF Audio-Only Screen Dimming Overlay */}
                {isCdHifiTheme && braviaPicOff && tvPoweredOn && (
                  <div
                    id="bravia-pic-off-overlay"
                    data-pic-off="true"
                    className="pointer-events-none absolute inset-0 z-[54] bg-[#04060A]/94 flex flex-col items-center justify-center gap-1"
                  >
                    <span className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#22C55E] uppercase">
                      PICTURE OFF · AUDIO ONLY
                    </span>
                    <span className="font-mono text-[8.5px] text-[#94A3B8]">
                      Press PIC OFF on Sony Remote to restore screen
                    </span>
                  </div>
                )}

                {/* Classic Sony Bravia Translucent Dark-Grey On-Screen Display (OSD) Banner */}
                {isCdHifiTheme && braviaOsd && tvPoweredOn && (
                  <div
                    id="bravia-osd-banner"
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-[58] rounded-[4px] border border-white/25 bg-[#0C1018]/88 backdrop-blur-md px-3 py-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.85)] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-[#00F0FF]/18 border border-[#00F0FF]/60 font-mono text-[8.5px] font-bold tracking-widest text-[#00F0FF] uppercase shrink-0">
                        BRAVIA OSD
                      </span>
                      <span className="font-mono text-[11px] font-bold tracking-wider text-white truncate">
                        {braviaOsd.title}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-[#38BDF8] tabular-nums truncate shrink-0">
                      {braviaOsd.subtitle}
                    </span>
                  </div>
                )}
              </div>

              {/* Unobstructed Top Transparent Hit Layer (z-60) Capturing Single-Click Video Toggle & Double-Click Fullscreen */}
              <div
                id="tv-screen-click-surface"
                data-testid="tv-screen-click-surface"
                aria-hidden="true"
                onClick={handleTvScreenSingleClick}
                onDoubleClick={handleTvScreenDoubleClick}
                className="absolute inset-0 z-[60] pointer-events-auto cursor-pointer"
              />

              {/* Aurora Deck Holographic Glass Hover-OSD (5 Channel Orbs + Filter Chip + Power Dimming) */}
              {isAuroraTheme && !isTvFullscreen && (
                <div
                  id="aurora-tv-hover-osd"
                  role="group"
                  aria-label="Aurora Holo-Panel Controls"
                  className="pointer-events-none absolute inset-0 z-[65] flex flex-col justify-between p-2 opacity-0 group-hover/tv:opacity-100 group-focus-within/tv:opacity-100 transition-opacity duration-200"
                >
                  <div className="pointer-events-none flex items-center justify-between gap-1 bg-gradient-to-b from-[#06070C]/80 via-[#06070C]/35 to-transparent -m-2 p-2 rounded-t-[16px]">
                    <div className="pointer-events-auto flex items-center gap-1">
                      <button
                        id="tv-power-knob"
                        type="button"
                        data-powered={tvPoweredOn ? 'true' : 'false'}
                        data-knob-angle={powerKnobAngleDeg}
                        aria-pressed={tvPoweredOn}
                        aria-label={`Holo Field Power (${tvPoweredOn ? 'On' : 'Dimmed'})`}
                        title={`Holo Field: ${tvPoweredOn ? 'ACTIVE' : 'DIMMED'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePowerKnob();
                        }}
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-mono font-extralight border backdrop-blur-md transition-colors cursor-pointer ${
                          tvPoweredOn
                            ? 'bg-white/[0.1] border-[#4DE1FF]/70 text-[#4DE1FF]'
                            : 'bg-[#06070C]/80 border-white/[0.16] text-[#8E9AB8] hover:text-[#EAF2FF]'
                        }`}
                      >
                        {tvPoweredOn ? 'ON' : 'DIM'}
                      </button>

                      <button
                        id="tv-tint-knob"
                        type="button"
                        data-tint={activeTintPreset.code}
                        data-knob-angle={tintKnobAngleDeg}
                        data-pressed={tintPresetIndex > 0 ? 'true' : 'false'}
                        aria-label={`Holo Filter (${activeTintPreset.label})`}
                        title={`Filter: ${activeTintPreset.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCycleTintButton();
                        }}
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-mono font-extralight border backdrop-blur-md transition-colors cursor-pointer ${
                          tintPresetIndex > 0
                            ? 'bg-[#9D7CFF]/25 border-[#9D7CFF] text-[#EAF2FF]'
                            : 'bg-white/[0.06] border-white/[0.14] text-[#8E9AB8] hover:text-[#EAF2FF]'
                        }`}
                      >
                        {activeTintPreset.code}
                      </button>
                    </div>

                    {/* 5 Glowing Holographic Channel Orbs */}
                    <div className="pointer-events-auto flex items-center gap-1">
                      {Array.from({ length: STREAMLINE_CHANNEL_COUNT }, (_, chipIdx) => {
                        const isActiveChip = channelIndex === chipIdx;
                        return (
                          <button
                            key={chipIdx}
                            type="button"
                            data-tv-channel-chip={chipIdx + 1}
                            aria-pressed={isActiveChip}
                            aria-label={`Channel ${chipIdx + 1}`}
                            title={`Channel ${chipIdx + 1}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerButtonHaptic(lowPowerMode);
                              setChannelIndex(chipIdx);
                              if (tvPoweredOn) {
                                triggerOneShotChannelChange();
                              }
                            }}
                            style={
                              isActiveChip
                                ? {
                                    boxShadow: '0 0 10px rgba(77, 225, 255, 0.7)',
                                  }
                                : undefined
                            }
                            className={`w-5 h-5 rounded-full border text-[9px] font-mono font-extralight tabular-nums flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                              isActiveChip
                                ? 'bg-[#4DE1FF]/25 border-[#4DE1FF] text-[#EAF2FF]'
                                : 'bg-white/[0.06] border-white/[0.16] text-[#8E9AB8] hover:border-[#4DE1FF]/60 hover:text-[#EAF2FF]'
                            }`}
                          >
                            {chipIdx + 1}
                          </button>
                        );
                      })}
                      <button
                        id="tv-channel-knob"
                        type="button"
                        data-channel-index={channelIndex + 1}
                        data-channel-total={totalTvChannels}
                        data-channel-label={channelNumberLabel}
                        data-channel-angle={activeChannelTheme.dialAngleDeg}
                        aria-label={`Next Channel (${channelNumberLabel} of ${totalTvChannels})`}
                        title={`Next Channel (${channelNumberLabel})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTurnChannelKnob();
                        }}
                        className="sr-only"
                      >
                        {channelNumberLabel}
                      </button>
                    </div>
                  </div>

                  {/* Center Frosted Play/Pause Orb */}
                  <div className="pointer-events-none flex items-center justify-center">
                    <button
                      id="aurora-tv-osd-play"
                      type="button"
                      disabled={!tvPoweredOn || isStandby}
                      aria-label={effectiveTvPlaying ? 'Pause Video' : 'Play Video'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleIndependentTvVideoPlayback();
                      }}
                      className="pointer-events-auto w-10 h-10 rounded-full bg-white/[0.1] backdrop-blur-xl border border-white/[0.22] text-[#EAF2FF] hover:border-[#4DE1FF] hover:text-[#4DE1FF] flex items-center justify-center shadow-[0_0_20px_rgba(0,0,0,0.65)] transition-[transform,color,border-color] active:scale-95 cursor-pointer disabled:opacity-40"
                    >
                      {effectiveTvPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                      )}
                    </button>
                  </div>

                  {/* Bottom OSD Row */}
                  <div className="pointer-events-none flex items-center justify-between gap-2 bg-gradient-to-t from-[#06070C]/80 via-[#06070C]/35 to-transparent -m-2 p-2 rounded-b-[16px]">
                    <span className="text-[10px] font-mono font-extralight text-[#8E9AB8] truncate tabular-nums">
                      {activeSongChannel?.label || activeChannelTheme.name}
                    </span>
                    <button
                      id="tv-btn-fullscreen"
                      type="button"
                      data-pressed={isTvFullscreen ? 'true' : 'false'}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleTvFullscreen();
                      }}
                      aria-label={isTvFullscreen ? 'Exit Video Fullscreen' : 'Enter Video Fullscreen'}
                      title="Fullscreen Video"
                      className="pointer-events-auto w-6 h-6 rounded-full bg-white/[0.08] border border-white/[0.16] text-[#EAF2FF] hover:border-[#4DE1FF] hover:text-[#4DE1FF] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <Maximize2 strokeWidth={2} className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Streamline Modern Borderless Video Card Hover-OSD */}
              {isStreamlineTheme && !isTvFullscreen && (
                <div
                  id="streamline-tv-hover-osd"
                  role="group"
                  aria-label="Streamline Video Card Controls"
                  className="pointer-events-none absolute inset-0 z-[65] flex flex-col justify-between p-2 opacity-0 group-hover/tv:opacity-100 group-focus-within/tv:opacity-100 transition-opacity duration-200"
                >
                  {/* Top OSD Row: Power + Filter Left, CH 1-5 + Cycle Knob Right */}
                  <div className="pointer-events-none flex items-center justify-between gap-1 bg-gradient-to-b from-black/65 via-black/30 to-transparent -m-2 p-2 rounded-t-[16px]">
                    <div className="pointer-events-auto flex items-center gap-1">
                      <button
                        id="tv-power-knob"
                        type="button"
                        data-powered={tvPoweredOn ? 'true' : 'false'}
                        data-knob-angle={powerKnobAngleDeg}
                        aria-pressed={tvPoweredOn}
                        aria-label={`Video Power (${tvPoweredOn ? 'On' : 'Off'})`}
                        title={`Video Power: ${tvPoweredOn ? 'ON' : 'OFF'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePowerKnob();
                        }}
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-sans font-semibold border transition-colors cursor-pointer ${
                          tvPoweredOn
                            ? 'bg-[#19C6A3]/20 border-[#19C6A3]/70 text-[#19C6A3]'
                            : 'bg-[#161A20]/85 border-white/15 text-[#A7AFBC] hover:text-white'
                        }`}
                      >
                        {tvPoweredOn ? 'ON' : 'OFF'}
                      </button>

                      <button
                        id="tv-tint-knob"
                        type="button"
                        data-tint={activeTintPreset.code}
                        data-knob-angle={tintKnobAngleDeg}
                        data-pressed={tintPresetIndex > 0 ? 'true' : 'false'}
                        aria-label={`Video Filter (${activeTintPreset.label})`}
                        title={`Filter: ${activeTintPreset.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCycleTintButton();
                        }}
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-sans font-medium border transition-colors cursor-pointer ${
                          tintPresetIndex > 0
                            ? 'bg-[#19C6A3]/20 border-[#19C6A3]/70 text-[#FFFFFF]'
                            : 'bg-[#161A20]/85 border-white/15 text-[#A7AFBC] hover:text-white'
                        }`}
                      >
                        {activeTintPreset.code}
                      </button>
                    </div>

                    <div className="pointer-events-auto flex items-center gap-0.5">
                      {Array.from({ length: STREAMLINE_CHANNEL_COUNT }, (_, chipIdx) => {
                        const isActiveChip = channelIndex === chipIdx;
                        return (
                          <button
                            key={chipIdx}
                            type="button"
                            data-tv-channel-chip={chipIdx + 1}
                            aria-pressed={isActiveChip}
                            aria-label={`Channel ${chipIdx + 1}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerButtonHaptic(lowPowerMode);
                              setChannelIndex(chipIdx);
                              if (tvPoweredOn) {
                                triggerOneShotChannelChange();
                              }
                            }}
                            className={`px-1.5 py-0.5 rounded-[6px] text-[9px] font-sans font-semibold tabular-nums transition-colors cursor-pointer ${
                              isActiveChip
                                ? 'bg-[#19C6A3] text-[#0F1115]'
                                : 'bg-[#161A20]/80 text-[#A7AFBC] hover:bg-[#1D232B] hover:text-white'
                            }`}
                          >
                            CH {chipIdx + 1}
                          </button>
                        );
                      })}
                      <button
                        id="tv-channel-knob"
                        type="button"
                        data-channel-index={channelIndex + 1}
                        data-channel-total={totalTvChannels}
                        data-channel-label={channelNumberLabel}
                        data-channel-angle={activeChannelTheme.dialAngleDeg}
                        aria-label={`Next Channel (${channelNumberLabel} of ${totalTvChannels})`}
                        title={`Next Channel (${channelNumberLabel})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTurnChannelKnob();
                        }}
                        className="sr-only"
                      >
                        {channelNumberLabel}
                      </button>
                    </div>
                  </div>

                  {/* Center Hover Play/Pause Button */}
                  <div className="pointer-events-none flex items-center justify-center">
                    <button
                      id="streamline-tv-osd-play"
                      type="button"
                      disabled={!tvPoweredOn || isStandby}
                      aria-label={effectiveTvPlaying ? 'Pause Video' : 'Play Video'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleIndependentTvVideoPlayback();
                      }}
                      className="pointer-events-auto w-10 h-10 rounded-full bg-[#0F1115]/80 backdrop-blur-md border border-white/20 text-white hover:border-[#19C6A3] hover:text-[#19C6A3] flex items-center justify-center shadow-[0_4px_16px_rgba(0,0,0,0.55)] transition-[transform,color,border-color] active:scale-95 cursor-pointer disabled:opacity-40"
                    >
                      {effectiveTvPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                      )}
                    </button>
                  </div>

                  {/* Bottom OSD Row: Channel Label Left, Fullscreen Button Right */}
                  <div className="pointer-events-none flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 via-black/30 to-transparent -m-2 p-2 rounded-b-[16px]">
                    <span className="text-[10px] font-sans font-medium text-[#A7AFBC] truncate tabular-nums">
                      {activeSongChannel?.label || activeChannelTheme.name}
                    </span>
                    <button
                      id="tv-btn-fullscreen"
                      type="button"
                      data-pressed={isTvFullscreen ? 'true' : 'false'}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleTvFullscreen();
                      }}
                      aria-label={isTvFullscreen ? 'Exit Video Fullscreen' : 'Enter Video Fullscreen'}
                      title="Fullscreen Video"
                      className="pointer-events-auto w-6 h-6 rounded-[8px] bg-[#161A20]/85 border border-white/15 text-white hover:border-[#19C6A3] hover:text-[#19C6A3] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <Maximize2 strokeWidth={2.2} className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Click Wheel Silver Monitor On-Screen Magnifying Dock Bar (Power, 5 Channel Thumbnails, Filter, Fullscreen; Auto-Hides after 3s Idle) */}
              {isClickWheelTheme && !isTvFullscreen && (
                <div
                  id="cw-monitor-dock-bar"
                  role="toolbar"
                  aria-label="Monitor Quick Control Dock"
                  data-dock-visible={cwDockVisible || cwHoveredDockIdx !== null ? 'true' : 'false'}
                  onPointerMove={(e) => {
                    e.stopPropagation();
                    wakeCwMonitorDock();
                  }}
                  onMouseLeave={() => setCwHoveredDockIdx(null)}
                  style={{
                    containerType: 'inline-size',
                    opacity: cwDockVisible || cwHoveredDockIdx !== null ? 1 : 0,
                    transform:
                      cwDockVisible || cwHoveredDockIdx !== null
                        ? 'translate3d(0, 0, 0)'
                        : 'translate3d(0, 6px, 0)',
                    transition:
                      prefersReducedMotion || lowPowerMode
                        ? 'none'
                        : 'opacity 220ms ease, transform 220ms ease',
                  }}
                  className={`absolute inset-x-0 bottom-1.5 z-[65] flex justify-center px-1.5 ${
                    cwDockVisible || cwHoveredDockIdx !== null
                      ? 'pointer-events-auto'
                      : 'pointer-events-none'
                  }`}
                >
                  <div className="max-w-full px-[clamp(4px,2cqw,8px)] py-1 rounded-[10px] bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_6px_18px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.95)] flex items-end gap-[clamp(2.5px,1.4cqw,6px)]">
                    {/* Dock Tile 0: Power */}
                    {(() => {
                      const scale =
                        prefersReducedMotion || lowPowerMode
                          ? 1
                          : computeMonitorDockIconScale(0, cwHoveredDockIdx);
                      const liftY = -Math.max(0, (scale - 1) * 14);
                      return (
                        <button
                          id="tv-power-knob"
                          type="button"
                          data-dock-index={0}
                          data-dock-scale={scale}
                          data-powered={tvPoweredOn ? 'true' : 'false'}
                          data-knob-angle={powerKnobAngleDeg}
                          aria-pressed={tvPoweredOn}
                          aria-label={`Display Power (${tvPoweredOn ? 'On' : 'Off'})`}
                          title={`Power: ${tvPoweredOn ? 'ON' : 'OFF'}`}
                          onMouseEnter={() => {
                            setCwHoveredDockIdx(0);
                            wakeCwMonitorDock();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            wakeCwMonitorDock();
                            handleTogglePowerKnob();
                          }}
                          style={{
                            width: 'clamp(15px, 6.8cqw, 22px)',
                            height: 'clamp(15px, 6.8cqw, 22px)',
                            transform: `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale})`,
                            transformOrigin: 'bottom center',
                            transition:
                              prefersReducedMotion || lowPowerMode
                                ? 'none'
                                : 'transform 140ms cubic-bezier(0.22, 0.61, 0.36, 1)',
                          }}
                          className={`relative shrink-0 rounded-[5px] border shadow-[0_2px_6px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] flex items-center justify-center cursor-pointer ${
                            tvPoweredOn
                              ? 'bg-gradient-to-b from-[#60A5FA] via-[#3478F6] to-[#1D4ED8] border-white/80 text-white'
                              : 'bg-gradient-to-b from-[#9CA3AF] to-[#4B5563] border-white/60 text-white/85'
                          }`}
                        >
                          <Power strokeWidth={2.5} className="w-[58%] h-[58%]" />
                        </button>
                      );
                    })()}

                    <span aria-hidden="true" className="w-[1px] h-3.5 bg-black/15 self-center mx-[1px] shrink-0" />

                    {/* Dock Tiles 1..5: 5 Channel Thumbnail Tiles */}
                    {Array.from({ length: STREAMLINE_CHANNEL_COUNT }, (_, chIdx) => {
                      const tileIdx = chIdx + 1;
                      const isActiveCh = channelIndex === chIdx;
                      const scale =
                        prefersReducedMotion || lowPowerMode
                          ? 1
                          : computeMonitorDockIconScale(tileIdx, cwHoveredDockIdx);
                      const liftY = -Math.max(0, (scale - 1) * 14);
                      const thumbUrl = songChannels[chIdx]?.frames?.[0]?.imageUrl || '';
                      return (
                        <button
                          key={chIdx}
                          type="button"
                          data-cw-dock-channel={tileIdx}
                          data-dock-index={tileIdx}
                          data-dock-scale={scale}
                          aria-pressed={isActiveCh}
                          aria-label={`Channel ${tileIdx}`}
                          title={`Channel ${tileIdx}`}
                          onMouseEnter={() => {
                            setCwHoveredDockIdx(tileIdx);
                            wakeCwMonitorDock();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            wakeCwMonitorDock();
                            triggerButtonHaptic(lowPowerMode);
                            setChannelIndex(chIdx);
                            if (tvPoweredOn) {
                              triggerOneShotChannelChange();
                            }
                          }}
                          style={{
                            width: 'clamp(15px, 6.8cqw, 22px)',
                            height: 'clamp(15px, 6.8cqw, 22px)',
                            transform: `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale})`,
                            transformOrigin: 'bottom center',
                            transition:
                              prefersReducedMotion || lowPowerMode
                                ? 'none'
                                : 'transform 140ms cubic-bezier(0.22, 0.61, 0.36, 1)',
                          }}
                          className={`relative shrink-0 rounded-[5px] overflow-hidden border shadow-[0_2px_6px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.8)] flex items-center justify-center cursor-pointer ${
                            isActiveCh
                              ? 'border-[#3478F6] ring-1 ring-[#3478F6]/70 bg-gradient-to-b from-[#1E293B] to-[#0F172A]'
                              : 'border-white/80 bg-gradient-to-b from-[#374151] to-[#111827]'
                          }`}
                        >
                          {thumbUrl && (
                            <img
                              src={thumbUrl}
                              alt=""
                              draggable={false}
                              className="absolute inset-0 w-full h-full object-cover opacity-70"
                            />
                          )}
                          <span className="relative z-10 font-sans text-[clamp(7.5px,3cqw,9px)] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] tabular-nums">
                            {tileIdx}
                          </span>
                          {isActiveCh && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-[1px] left-1/2 -translate-x-1/2 w-1.5 h-[2px] rounded-full bg-[#60A5FA]"
                            />
                          )}
                        </button>
                      );
                    })}

                    {/* Accessible cycle channel button synced with dock channels */}
                    <button
                      id="tv-channel-knob"
                      type="button"
                      data-channel-index={channelIndex + 1}
                      data-channel-total={totalTvChannels}
                      data-channel-label={channelNumberLabel}
                      data-channel-angle={activeChannelTheme.dialAngleDeg}
                      aria-label={`Next Channel (${channelNumberLabel} of ${totalTvChannels})`}
                      title={`Next Channel (${channelNumberLabel})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        wakeCwMonitorDock();
                        handleTurnChannelKnob();
                      }}
                      className="sr-only pointer-events-auto"
                    >
                      {channelNumberLabel}
                    </button>

                    <span aria-hidden="true" className="w-[1px] h-3.5 bg-black/15 self-center mx-[1px] shrink-0" />

                    {/* Dock Tile 6: Filter / Tint */}
                    {(() => {
                      const scale =
                        prefersReducedMotion || lowPowerMode
                          ? 1
                          : computeMonitorDockIconScale(6, cwHoveredDockIdx);
                      const liftY = -Math.max(0, (scale - 1) * 14);
                      return (
                        <button
                          id="tv-tint-knob"
                          type="button"
                          data-dock-index={6}
                          data-dock-scale={scale}
                          data-tint={activeTintPreset.code}
                          data-knob-angle={tintKnobAngleDeg}
                          data-pressed={tintPresetIndex > 0 ? 'true' : 'false'}
                          aria-label={`Display Color Filter (${activeTintPreset.label})`}
                          title={`Filter: ${activeTintPreset.label}`}
                          onMouseEnter={() => {
                            setCwHoveredDockIdx(6);
                            wakeCwMonitorDock();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            wakeCwMonitorDock();
                            handleCycleTintButton();
                          }}
                          style={{
                            width: 'clamp(15px, 6.8cqw, 22px)',
                            height: 'clamp(15px, 6.8cqw, 22px)',
                            transform: `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale})`,
                            transformOrigin: 'bottom center',
                            transition:
                              prefersReducedMotion || lowPowerMode
                                ? 'none'
                                : 'transform 140ms cubic-bezier(0.22, 0.61, 0.36, 1)',
                          }}
                          className={`relative shrink-0 rounded-[5px] border shadow-[0_2px_6px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] flex items-center justify-center cursor-pointer ${
                            tintPresetIndex > 0
                              ? 'bg-gradient-to-b from-[#A855F7] via-[#7E22CE] to-[#581C87] border-white/85 text-white'
                              : 'bg-gradient-to-b from-[#FFFFFF] via-[#E5E7EB] to-[#9CA3AF] border-white/85 text-[#1D1D1F]'
                          }`}
                        >
                          <Sparkles strokeWidth={2.2} className="w-[58%] h-[58%]" />
                        </button>
                      );
                    })()}

                    {/* Dock Tile 7: Fullscreen */}
                    {(() => {
                      const scale =
                        prefersReducedMotion || lowPowerMode
                          ? 1
                          : computeMonitorDockIconScale(7, cwHoveredDockIdx);
                      const liftY = -Math.max(0, (scale - 1) * 14);
                      return (
                        <button
                          id="tv-btn-fullscreen"
                          type="button"
                          data-dock-index={7}
                          data-dock-scale={scale}
                          data-pressed={isTvFullscreen ? 'true' : 'false'}
                          aria-label={
                            isTvFullscreen ? 'Exit Display Fullscreen' : 'Enter Display Fullscreen'
                          }
                          title="Fullscreen Video"
                          onMouseEnter={() => {
                            setCwHoveredDockIdx(7);
                            wakeCwMonitorDock();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            wakeCwMonitorDock();
                            handleToggleTvFullscreen();
                          }}
                          style={{
                            width: 'clamp(15px, 6.8cqw, 22px)',
                            height: 'clamp(15px, 6.8cqw, 22px)',
                            transform: `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale})`,
                            transformOrigin: 'bottom center',
                            transition:
                              prefersReducedMotion || lowPowerMode
                                ? 'none'
                                : 'transform 140ms cubic-bezier(0.22, 0.61, 0.36, 1)',
                          }}
                          className="relative shrink-0 rounded-[5px] border border-white/85 bg-gradient-to-b from-[#FFFFFF] via-[#E2E8F0] to-[#94A3B8] text-[#1E293B] shadow-[0_2px_6px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] flex items-center justify-center cursor-pointer"
                        >
                          <Maximize2 strokeWidth={2.3} className="w-[58%] h-[58%]" />
                        </button>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* FULLSCREEN-ONLY Overlay Controls (Play/Pause + Seek Bar + Exit) — Portaled above GlobalYouTubePortal */}
              {isTvFullscreen &&
                typeof document !== 'undefined' &&
                createPortal(
                  <TvFullscreenOverlayControls
                    trackTitle={`${track.title} — ${track.artist}`}
                    durationSec={track.durationSec}
                    effectiveTvPlaying={effectiveTvPlaying}
                    lowPowerMode={lowPowerMode}
                    activeThemeId={activeThemeId}
                    onToggleFullscreenPlayPause={() => {
                      setTvOverridePlaying(null);
                      onTogglePlay?.();
                    }}
                    onSeek={(targetSec) => onSeek?.(targetSec)}
                    onExitFullscreen={handleExitTvFullscreen}
                  />,
                  document.body
                )}
            </div>

            {/* Photorealistic 1970s Walnut Cabinet Overlay OR Solid Trim Container */}
            {!isAuroraTheme && !isStreamlineTheme && !isReelTheme && !isCassetteTheme && !isCdHifiTheme && !isClickWheelTheme && !isSquircleTheme && !isDesktop98Theme ? (
              <img
                src="/tv/tv-cabinet.webp"
                alt="1970s Walnut CRT Television Cabinet"
                draggable={false}
                className="pointer-events-none relative z-30 w-full h-full object-fill"
              />
            ) : (
              <div
                aria-hidden="true"
                className="pointer-events-none relative z-30 w-full h-full"
              />
            )}

            {/* =======================================================================
                MONITOR / TV CONTROLS:
                - On Aurora Deck: Bezel-less holo-panel — controls live inside #aurora-tv-hover-osd
                - On Streamline: Borderless card — controls live inside #streamline-tv-hover-osd
                - On CD Hi-Fi System: Full-width brushed dark-titanium speaker bar with pinhole status LEDs, raised chrome SONY emblem, and discrete bezel controls
                - On '98 Desktop Player: Beige Desktop CRT Monitor Bottom Bezel with Green Power LED & OSD Beveled Buttons
                - On Squircle PMP: Soft-Touch Olive-Brown Bezel Strip + Lowercase Magenta-Tinted OSD Controls
                - On Click Wheel: Sleek Bottom Bezel Strip with Small Chrome Dot Buttons
                - On Cassette Deck / Reel-to-Reel / Retro Turntable: Right Side Mount
               ======================================================================= */}
            {!isAuroraTheme && !isStreamlineTheme && (isCdHifiTheme ? (
              <div
                id="bravia-speaker-bar"
                style={{
                  left: '8.4%',
                  bottom: '2.9%',
                  width: '83.2%',
                  height: '9.0%',
                  padding: '0 1.2cqw',
                }}
                className="bravia-titanium-speaker-bar absolute z-40 rounded-[2px] flex items-center justify-between gap-[1.0cqw] overflow-hidden"
              >
                {/* Left Pinhole Status LEDs: POWER (Emerald Green active / Amber standby), TIMER, PIC OFF */}
                <div
                  id="bravia-status-leds"
                  className="flex items-center gap-[0.9cqw] shrink-0 bg-black/55 px-[0.75cqw] py-[0.3cqw] rounded-[2px] border border-white/10"
                >
                  <div className="flex items-center gap-[0.35cqw]" title="Power / Standby Indicator">
                    <span
                      id="tv-standby-led"
                      aria-label={tvPoweredOn ? 'Bravia Power On LED' : 'Bravia Standby LED'}
                      style={{
                        width: '1.05cqw',
                        height: '1.05cqw',
                        backgroundColor: tvPoweredOn ? '#22C55E' : '#F59E0B',
                        boxShadow: tvPoweredOn ? '0 0 6px #22C55E' : '0 0 5px #F59E0B',
                      }}
                      className="rounded-full shrink-0"
                    />
                    <span style={{ fontSize: '1.05cqw' }} className="font-mono font-bold text-[#CBD5E1] uppercase leading-none">
                      I/O
                    </span>
                  </div>
                  <div className="flex items-center gap-[0.35cqw]" title="Timer LED">
                    <span
                      style={{
                        width: '0.9cqw',
                        height: '0.9cqw',
                        backgroundColor: isPlaying ? '#F59E0B' : '#334155',
                        boxShadow: isPlaying ? '0 0 4px #F59E0B' : 'none',
                      }}
                      className="rounded-full shrink-0"
                    />
                    <span style={{ fontSize: '0.95cqw' }} className="font-mono text-[#94A3B8] uppercase leading-none">
                      TMR
                    </span>
                  </div>
                  <div className="flex items-center gap-[0.35cqw]" title="Picture Off Indicator">
                    <span
                      style={{
                        width: '0.9cqw',
                        height: '0.9cqw',
                        backgroundColor: braviaPicOff ? '#22C55E' : '#334155',
                        boxShadow: braviaPicOff ? '0 0 5px #22C55E' : 'none',
                      }}
                      className="rounded-full shrink-0"
                    />
                    <span style={{ fontSize: '0.95cqw' }} className="font-mono text-[#94A3B8] uppercase leading-none">
                      PIC
                    </span>
                  </div>
                </div>

                {/* 4. Bottom-Center Brushed-Silver Nameplate Bar Bearing Metallic SONY Wordmark & Glowing Power LED */}
                <div
                  id="bravia-sony-emblem"
                  data-testid="bravia-sony-emblem"
                  aria-hidden="true"
                  className="bravia-bottom-silver-badge pointer-events-none px-[1.5cqw] py-[0.22cqw] rounded-[2px] flex items-center gap-[0.65cqw] shrink-0"
                >
                  <span
                    style={{ fontSize: '1.65cqw' }}
                    className="font-serif font-black tracking-[0.26em] text-[#0F1319] uppercase leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]"
                  >
                    SONY
                  </span>
                  <span
                    aria-hidden="true"
                    style={{
                      width: '0.85cqw',
                      height: '0.85cqw',
                      backgroundColor: tvPoweredOn ? '#22C55E' : '#F59E0B',
                      boxShadow: tvPoweredOn ? '0 0 6px #22C55E' : '0 0 5px #F59E0B',
                    }}
                    className="rounded-full shrink-0"
                  />
                </div>

                {/* Right Discrete Bravia Bezel Tactile Controls + Remote Summon */}
                <div
                  id="retro-tv-analogue-buttons"
                  role="group"
                  aria-label="Sony Bravia Speaker Bar Controls"
                  className="flex items-center gap-[0.75cqw] shrink-0"
                >
                  <button
                    id="tv-power-knob"
                    type="button"
                    data-powered={tvPoweredOn ? 'true' : 'false'}
                    data-knob-angle={powerKnobAngleDeg}
                    aria-pressed={tvPoweredOn}
                    aria-label={`Bravia Power Button (${tvPoweredOn ? 'On' : 'Off'})`}
                    title={`TV Power: ${tvPoweredOn ? 'ON' : 'STANDBY'}`}
                    onClick={() => {
                      handleTogglePowerKnob();
                      triggerBraviaOsd('POWER', tvPoweredOn ? 'STANDBY' : 'POWER ON');
                    }}
                    style={{ fontSize: '1.25cqw' }}
                    className={`px-[0.9cqw] py-[0.45cqw] rounded-[2px] border font-mono font-bold uppercase leading-none cursor-pointer ${
                      tvPoweredOn
                        ? 'bg-[#0F172A] border-[#22C55E]/70 text-[#4ADE80]'
                        : 'bg-[#1E293B] border-white/20 text-[#94A3B8]'
                    }`}
                  >
                    {tvPoweredOn ? 'PWR' : 'STBY'}
                  </button>

                  <button
                    id="tv-channel-knob"
                    type="button"
                    data-channel-index={channelIndex + 1}
                    data-channel-total={totalTvChannels}
                    data-channel-label={channelNumberLabel}
                    data-channel-angle={activeChannelTheme.dialAngleDeg}
                    onClick={() => {
                      handleTurnChannelKnob();
                      const nextCh = ((channelIndex + 1) % totalTvChannels) + 1;
                      triggerBraviaOsd(
                        `CH ${nextCh}`,
                        activeSongChannel?.label || activeChannelTheme.name
                      );
                    }}
                    aria-label={`Channel Selector Button (${channelNumberLabel} of ${totalTvChannels})`}
                    title={`Channel: ${channelNumberLabel} of ${totalTvChannels}`}
                    style={{ fontSize: '1.25cqw' }}
                    className="px-[0.9cqw] py-[0.45cqw] rounded-[2px] border border-white/25 bg-[#0F172A] text-[#E2E8F0] hover:border-[#00F0FF] font-mono font-bold uppercase tabular-nums leading-none cursor-pointer"
                  >
                    {channelNumberLabel}
                  </button>

                  <button
                    id="tv-tint-knob"
                    type="button"
                    data-tint={activeTintPreset.code}
                    data-knob-angle={tintKnobAngleDeg}
                    onClick={() => {
                      handleCycleTintButton();
                      triggerBraviaOsd('PICTURE MODE', activeTintPreset.label);
                    }}
                    aria-label={`Bravia Picture Preset (${activeTintPreset.label})`}
                    title={`Picture Filter: ${activeTintPreset.label}`}
                    data-pressed={tintPresetIndex > 0 ? 'true' : 'false'}
                    style={{ fontSize: '1.25cqw' }}
                    className="px-[0.9cqw] py-[0.45cqw] rounded-[2px] border border-white/25 bg-[#0F172A] text-[#38BDF8] font-mono font-bold uppercase leading-none cursor-pointer"
                  >
                    {activeTintPreset.code}
                  </button>

                  <button
                    id="tv-btn-fullscreen"
                    type="button"
                    data-pressed={isTvFullscreen ? 'true' : 'false'}
                    onClick={handleToggleTvFullscreen}
                    aria-label={isTvFullscreen ? 'Exit Bravia Fullscreen' : 'Enter Bravia Fullscreen'}
                    title="Fullscreen Video"
                    style={{ fontSize: '1.25cqw' }}
                    className="px-[0.9cqw] py-[0.45cqw] rounded-[2px] border border-white/25 bg-[#0F172A] text-[#E2E8F0] font-mono font-bold uppercase leading-none cursor-pointer"
                  >
                    FULL
                  </button>

                  <button
                    id="tv-btn-scanlines"
                    type="button"
                    data-pressed={crtScanlinesOn ? 'true' : 'false'}
                    aria-pressed={crtScanlinesOn}
                    onClick={() => {
                      triggerButtonHaptic(lowPowerMode);
                      setCrtScanlinesOn((v) => !v);
                    }}
                    aria-label="Toggle Display Scanlines"
                    title={`Scanlines: ${crtScanlinesOn ? 'ON' : 'OFF'}`}
                    style={{ fontSize: '1.25cqw' }}
                    className="px-[0.9cqw] py-[0.45cqw] rounded-[2px] border border-white/25 bg-[#0F172A] text-[#94A3B8] font-mono font-bold uppercase leading-none cursor-pointer"
                  >
                    SCAN
                  </button>
                </div>
              </div>
            ) : isDesktop98Theme ? (
              <div
                id="retro-tv-side-mount"
                style={{
                  left: '3.6%',
                  bottom: '2.4%',
                  width: '92.8%',
                  height: '13.5%',
                  padding: '0 1.2cqw',
                }}
                className="absolute z-40 flex items-center justify-between gap-[1.2cqw] overflow-hidden"
              >
                {/* Left Monitor Model Label & Small Green Power LED */}
                <div className="flex items-center gap-[0.9cqw] shrink-0">
                  <span
                    id="tv-standby-led"
                    aria-label={tvPoweredOn ? 'Monitor Power On LED' : 'Monitor Power Off LED'}
                    style={{
                      width: '1.35cqw',
                      height: '1.35cqw',
                      backgroundColor: tvPoweredOn ? '#00E36D' : '#5e645e',
                      boxShadow: tvPoweredOn ? '0 0 6px rgba(0, 227, 109, 0.9)' : 'none',
                    }}
                    className="rounded-[1px] border border-[#2c332c] shrink-0"
                  />
                  <span
                    style={{ fontSize: '1.45cqw' }}
                    className="font-['Silkscreen',monospace] font-bold uppercase tracking-tight text-[#2b2820] leading-none"
                  >
                    SVGA-98
                  </span>
                </div>

                {/* OSD-Style Beveled Buttons Along the Beige Monitor Bottom Bezel */}
                <div
                  id="retro-tv-analogue-buttons"
                  role="group"
                  aria-label="1998 Beige CRT Monitor OSD Buttons"
                  className="flex items-center gap-[0.95cqw] shrink-0"
                >
                  <button
                    id="tv-power-knob"
                    type="button"
                    data-powered={tvPoweredOn ? 'true' : 'false'}
                    data-knob-angle={powerKnobAngleDeg}
                    aria-pressed={tvPoweredOn}
                    aria-label={`Monitor Power Button (${tvPoweredOn ? 'On' : 'Off'})`}
                    title={`Monitor Power: ${tvPoweredOn ? 'ON' : 'OFF'}`}
                    onClick={handleTogglePowerKnob}
                    className="d98-beige-osd-btn px-[1.1cqw] py-[0.5cqw] font-['Silkscreen',monospace] font-bold uppercase leading-none cursor-pointer"
                    style={{ fontSize: '1.35cqw' }}
                  >
                    {tvPoweredOn ? 'PWR ON' : 'PWR OFF'}
                  </button>

                  <button
                    id="tv-channel-knob"
                    type="button"
                    data-channel-index={channelIndex + 1}
                    data-channel-total={totalTvChannels}
                    data-channel-label={channelNumberLabel}
                    data-channel-angle={activeChannelTheme.dialAngleDeg}
                    onClick={handleTurnChannelKnob}
                    aria-label={`Channel Selector Button (${channelNumberLabel} of ${totalTvChannels})`}
                    title={`Channel: ${channelNumberLabel} of ${totalTvChannels}`}
                    className="d98-beige-osd-btn px-[1.1cqw] py-[0.5cqw] font-['Silkscreen',monospace] font-bold uppercase tabular-nums leading-none cursor-pointer"
                    style={{ fontSize: '1.35cqw' }}
                  >
                    {channelNumberLabel}
                  </button>

                  <button
                    id="tv-tint-knob"
                    type="button"
                    data-tint={activeTintPreset.code}
                    data-knob-angle={tintKnobAngleDeg}
                    onClick={handleCycleTintButton}
                    aria-label={`Monitor Color Preset (${activeTintPreset.label})`}
                    title={`Color Filter: ${activeTintPreset.label}`}
                    data-pressed={tintPresetIndex > 0 ? 'true' : 'false'}
                    className="d98-beige-osd-btn px-[1.1cqw] py-[0.5cqw] font-['Silkscreen',monospace] font-bold uppercase leading-none cursor-pointer"
                    style={{ fontSize: '1.35cqw' }}
                  >
                    {activeTintPreset.code}
                  </button>

                  <button
                    id="tv-btn-fullscreen"
                    type="button"
                    data-pressed={isTvFullscreen ? 'true' : 'false'}
                    onClick={handleToggleTvFullscreen}
                    aria-label={isTvFullscreen ? 'Exit Monitor Fullscreen' : 'Enter Monitor Fullscreen'}
                    title="Fullscreen Video"
                    className="d98-beige-osd-btn px-[1.1cqw] py-[0.5cqw] font-['Silkscreen',monospace] font-bold uppercase leading-none cursor-pointer"
                    style={{ fontSize: '1.35cqw' }}
                  >
                    FULL
                  </button>

                  <button
                    id="tv-btn-scanlines"
                    type="button"
                    data-pressed={crtScanlinesOn ? 'true' : 'false'}
                    aria-pressed={crtScanlinesOn}
                    onClick={() => {
                      triggerButtonHaptic(lowPowerMode);
                      setCrtScanlinesOn((v) => !v);
                    }}
                    aria-label="Toggle CRT Scanlines"
                    title={`Scanlines: ${crtScanlinesOn ? 'ON' : 'OFF'}`}
                    className="d98-beige-osd-btn px-[1.1cqw] py-[0.5cqw] font-['Silkscreen',monospace] font-bold uppercase leading-none cursor-pointer"
                    style={{ fontSize: '1.35cqw' }}
                  >
                    SCAN
                  </button>
                </div>
              </div>
            ) : isSquircleTheme ? (
              <div
                id="retro-tv-side-mount"
                style={{
                  left: '3.6%',
                  bottom: '3.4%',
                  width: '92.8%',
                  height: '13.5%',
                  padding: '0 1.4cqw',
                }}
                className="absolute z-40 flex items-center justify-between gap-[1.4cqw] overflow-hidden"
              >
                {/* Left Lowercase Label & Small Magenta Power LED */}
                <div className="flex items-center gap-[0.9cqw] shrink-0">
                  <span
                    id="tv-standby-led"
                    aria-label={tvPoweredOn ? 'Display Power On LED' : 'Display Power Off LED'}
                    style={{
                      width: '1.25cqw',
                      height: '1.25cqw',
                      backgroundColor: tvPoweredOn ? '#E6007E' : '#9B938B',
                      boxShadow: tvPoweredOn ? '0 0 8px rgba(230, 0, 126, 0.9)' : 'none',
                    }}
                    className="rounded-full shrink-0"
                  />
                  <span
                    style={{ fontSize: '1.65cqw' }}
                    className="font-sans font-bold lowercase tracking-tight text-[#FFFFFF] leading-none"
                  >
                    oled dock
                  </span>
                </div>

                {/* Lowercase Magenta-Tinted OSD Controls */}
                <div
                  id="retro-tv-analogue-buttons"
                  role="group"
                  aria-label="Squircle Monitor OSD Controls"
                  className="flex items-center gap-[1.1cqw] shrink-0"
                >
                  <button
                    id="tv-power-knob"
                    type="button"
                    data-powered={tvPoweredOn ? 'true' : 'false'}
                    data-knob-angle={powerKnobAngleDeg}
                    aria-pressed={tvPoweredOn}
                    aria-label={`Display Power Button (${tvPoweredOn ? 'On' : 'Off'})`}
                    title={`Display Power: ${tvPoweredOn ? 'ON' : 'OFF'}`}
                    onClick={handleTogglePowerKnob}
                    className={`sq-pressable px-[1.2cqw] py-[0.55cqw] rounded-[5px] border font-sans font-bold lowercase leading-none cursor-pointer ${
                      tvPoweredOn
                        ? 'bg-[#0B0A0A] border-[#E6007E] text-[#E6007E]'
                        : 'bg-[#55503C] border-[#857F74] text-[#9B938B]'
                    }`}
                    style={{ fontSize: '1.5cqw' }}
                  >
                    {tvPoweredOn ? 'pwr on' : 'pwr off'}
                  </button>

                  <button
                    id="tv-channel-knob"
                    type="button"
                    data-channel-index={channelIndex + 1}
                    data-channel-total={totalTvChannels}
                    data-channel-label={channelNumberLabel}
                    data-channel-angle={activeChannelTheme.dialAngleDeg}
                    onClick={handleTurnChannelKnob}
                    aria-label={`Channel Selector Button (${channelNumberLabel} of ${totalTvChannels})`}
                    title={`Channel: ${channelNumberLabel} of ${totalTvChannels}`}
                    className="sq-pressable px-[1.2cqw] py-[0.55cqw] rounded-[5px] border border-[#857F74] bg-[#0B0A0A] text-[#FFFFFF] hover:border-[#E6007E] font-sans font-bold lowercase tabular-nums leading-none cursor-pointer"
                    style={{ fontSize: '1.5cqw' }}
                  >
                    {channelNumberLabel.toLowerCase()}
                  </button>

                  <button
                    id="tv-tint-knob"
                    type="button"
                    data-tint={activeTintPreset.code}
                    data-knob-angle={tintKnobAngleDeg}
                    onClick={handleCycleTintButton}
                    aria-label={`Display Color Preset (${activeTintPreset.label})`}
                    title={`Color Filter: ${activeTintPreset.label}`}
                    className={`sq-pressable px-[1.2cqw] py-[0.55cqw] rounded-[5px] border font-sans font-bold lowercase leading-none cursor-pointer ${
                      tintPresetIndex > 0
                        ? 'bg-[#E6007E]/15 border-[#E6007E] text-[#E6007E]'
                        : 'bg-[#0B0A0A] border-[#857F74] text-[#9B938B]'
                    }`}
                    style={{ fontSize: '1.5cqw' }}
                  >
                    {activeTintPreset.code.toLowerCase()}
                  </button>

                  <button
                    id="tv-btn-fullscreen"
                    type="button"
                    data-pressed={isTvFullscreen ? 'true' : 'false'}
                    onClick={handleToggleTvFullscreen}
                    aria-label={isTvFullscreen ? 'Exit Display Fullscreen' : 'Enter Display Fullscreen'}
                    title="Fullscreen Video"
                    className={`sq-pressable px-[1.2cqw] py-[0.55cqw] rounded-[5px] border font-sans font-bold lowercase leading-none cursor-pointer ${
                      isTvFullscreen
                        ? 'bg-[#E6007E] border-[#E6007E] text-[#FFFFFF]'
                        : 'bg-[#0B0A0A] border-[#857F74] text-[#FFFFFF]'
                    }`}
                    style={{ fontSize: '1.5cqw' }}
                  >
                    full
                  </button>

                  <button
                    id="tv-btn-scanlines"
                    type="button"
                    data-pressed={crtScanlinesOn ? 'true' : 'false'}
                    aria-pressed={crtScanlinesOn}
                    onClick={() => {
                      triggerButtonHaptic(lowPowerMode);
                      setCrtScanlinesOn((v) => !v);
                    }}
                    aria-label="Toggle Display Scanlines"
                    title={`Scanlines: ${crtScanlinesOn ? 'ON' : 'OFF'}`}
                    className={`sq-pressable px-[1.2cqw] py-[0.55cqw] rounded-[5px] border font-sans font-bold lowercase leading-none cursor-pointer ${
                      crtScanlinesOn
                        ? 'bg-[#0B0A0A] border-[#F26A1B] text-[#F26A1B]'
                        : 'bg-[#55503C] border-[#857F74] text-[#9B938B]'
                    }`}
                    style={{ fontSize: '1.5cqw' }}
                  >
                    scan
                  </button>
                </div>
              </div>
            ) : isClickWheelTheme ? null : (
            <div
              id="retro-tv-side-mount"
              style={
                isReelTheme || isCassetteTheme
                  ? {
                      left: '76.8%',
                      top: '5%',
                      width: '20.8%',
                      height: '90%',
                      padding: '0.75cqw',
                      borderRadius: isCassetteTheme ? '18% / 9%' : '16% / 8.5%',
                    }
                  : {
                      left: '79.2%',
                      top: '6.8%',
                      width: '16.6%',
                      height: '79.5%',
                      padding: '0.55cqw 0.65cqw',
                      borderRadius: '2px',
                      background: 'transparent',
                      border: 'none',
                      boxShadow: 'none',
                    }
              }
              className={
                isCassetteTheme
                  ? 'cas-brushed-steel absolute z-40 flex flex-col justify-between items-center overflow-hidden'
                  : isReelTheme
                    ? 'r2r-aluminum-fascia absolute z-40 flex flex-col justify-between items-center overflow-hidden'
                    : 'absolute z-40 flex flex-col justify-between items-center overflow-hidden'
              }
            >
              {/* Top Brand & Power LED Strip */}
              <div
                style={{ padding: '0.38cqw 0.45cqw' }}
                className={`w-full flex items-center justify-between gap-[0.3cqw] rounded-[2px] border shrink-0 ${
                  isCassetteTheme
                    ? 'bg-[#E9E6DA] border-[#84888E]'
                    : isReelTheme
                      ? 'bg-[#2a2724] border-[#525558]'
                      : 'bg-[#1b1510] border-black/70'
                }`}
              >
                <span
                  style={{ fontSize: '1.35cqw' }}
                  className={`font-mono font-extrabold tracking-[0.04em] uppercase leading-none whitespace-nowrap ${
                    isCassetteTheme
                      ? 'text-[#141516]'
                      : isReelTheme
                        ? 'text-[#EFE9DC]'
                        : 'text-amber-200/90'
                  }`}
                >
                  MAXYOUTIFY
                </span>
                <span
                  id="tv-standby-led"
                  aria-label={tvPoweredOn ? 'TV Power On LED' : 'TV Power Off LED'}
                  style={{
                    width: '1.3cqw',
                    height: '1.3cqw',
                    backgroundColor: tvPoweredOn
                      ? isCassetteTheme
                        ? '#3E8E5A'
                        : isReelTheme
                          ? '#FF9F43'
                          : '#22c55e'
                      : isCassetteTheme
                        ? '#D64541'
                        : isReelTheme
                          ? '#E8590C'
                          : '#ef4444',
                    boxShadow: tvPoweredOn
                      ? isCassetteTheme
                        ? '0 0 6px rgba(62, 142, 90, 0.9)'
                        : isReelTheme
                          ? '0 0 6px rgba(255, 159, 67, 0.9)'
                          : '0 0 5px rgba(34, 197, 94, 0.9)'
                      : '0 0 4px rgba(214, 69, 65, 0.75)',
                  }}
                  className="rounded-full border border-black/60 shrink-0"
                />
              </div>

              {isCassetteTheme ? (
                <>
                  {/* TWO LARGE KNURLED SILVER ROTARY DIALS (POWER + CHANNEL) */}
                  <div
                    id="retro-tv-large-knobs"
                    className="flex-1 w-full flex flex-col items-center justify-evenly min-h-0 py-[0.3cqw]"
                  >
                    {/* Large Silver Dial 1: POWER (Doubled 2x Tactile Size) */}
                    <div className="w-full flex flex-col items-center justify-center gap-[0.25cqw]">
                      <button
                        id="tv-power-knob"
                        type="button"
                        data-dial-scale="2x"
                        data-powered={tvPoweredOn ? 'true' : 'false'}
                        data-knob-angle={powerKnobAngleDeg}
                        aria-pressed={tvPoweredOn}
                        aria-label={`TV Power Knob (${tvPoweredOn ? 'On' : 'Off'})`}
                        title={`TV Power: ${tvPoweredOn ? 'ON (Click to turn Off)' : 'OFF (Click to turn On)'}`}
                        onClick={handleTogglePowerKnob}
                        style={{ width: '12.4cqw', height: '12.4cqw' }}
                        className="cas-knurled-knob relative rounded-full p-[0.55cqw] cursor-pointer flex items-center justify-center shrink-0 shadow-[0_4px_10px_rgba(0,0,0,0.48),inset_0_1px_1px_rgba(255,255,255,0.9)]"
                      >
                        <div
                          style={{
                            transform: `rotate(${powerKnobAngleDeg}deg)`,
                            transition: knobTransition,
                          }}
                          className="w-[76%] h-[76%] rounded-full border border-[#6F7379] bg-gradient-to-b from-[#F4F5F7] via-[#D4D6D9] to-[#AEB1B6] flex items-start justify-center pointer-events-none shadow-inner"
                        >
                          <span className="mt-[0.45cqw] w-[0.95cqw] h-[2.6cqw] rounded-full bg-[#D64541] shadow-[0_0_4px_rgba(214,69,65,0.65)]" />
                        </div>
                      </button>
                      <div
                        id="tv-power-label-plate"
                        style={{ height: '2.8cqw', padding: '0 0.45cqw' }}
                        className="w-full rounded-[2px] border border-[#84888E] bg-[#E9E6DA] shadow-inner flex items-center justify-center overflow-hidden shrink-0"
                      >
                        <span
                          style={{ fontSize: '1.65cqw' }}
                          className="cas-condensed-label font-extrabold text-[#141516] leading-none whitespace-nowrap"
                        >
                          {tvPoweredOn ? 'PWR ON' : 'PWR OFF'}
                        </span>
                      </div>
                    </div>

                    {/* Large Silver Dial 2: CHANNEL (CH 1..5, Doubled 2x Tactile Size) */}
                    <div className="w-full flex flex-col items-center justify-center gap-[0.25cqw]">
                      <button
                        id="tv-channel-knob"
                        type="button"
                        data-dial-scale="2x"
                        data-channel-index={channelIndex + 1}
                        data-channel-total={totalTvChannels}
                        data-channel-label={channelNumberLabel}
                        data-channel-angle={activeChannelTheme.dialAngleDeg}
                        onClick={handleTurnChannelKnob}
                        aria-label={`TV Channel Selector Knob (${channelNumberLabel} of ${totalTvChannels})`}
                        title={`Channel Selector: ${channelNumberLabel} of ${totalTvChannels}`}
                        style={{ width: '12.4cqw', height: '12.4cqw' }}
                        className="cas-knurled-knob relative rounded-full p-[0.55cqw] cursor-pointer flex items-center justify-center shrink-0 shadow-[0_4px_10px_rgba(0,0,0,0.48),inset_0_1px_1px_rgba(255,255,255,0.9)]"
                      >
                        <div
                          style={{
                            transform: `rotate(${activeChannelTheme.dialAngleDeg}deg)`,
                            transition: knobTransition,
                          }}
                          className="w-[76%] h-[76%] rounded-full border border-[#6F7379] bg-gradient-to-b from-[#F4F5F7] via-[#D4D6D9] to-[#AEB1B6] flex items-start justify-center pointer-events-none shadow-inner"
                        >
                          <span className="mt-[0.45cqw] w-[0.95cqw] h-[2.6cqw] rounded-full bg-[#D64541] shadow-[0_0_4px_rgba(214,69,65,0.65)]" />
                        </div>
                      </button>
                      <div
                        id="tv-channel-label-plate"
                        style={{ height: '2.8cqw', padding: '0 0.45cqw' }}
                        className="w-full rounded-[2px] border border-[#84888E] bg-[#E9E6DA] shadow-inner flex items-center justify-center overflow-hidden shrink-0"
                      >
                        <span
                          style={{ fontSize: '1.65cqw' }}
                          className="cas-condensed-label font-extrabold text-[#D64541] leading-none whitespace-nowrap"
                        >
                          {channelNumberLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ROW OF SMALL SILVER MICRO-BUTTONS: FILTER/TINT + FULL + SCAN */}
                  <div
                    id="retro-tv-analogue-buttons"
                    role="group"
                    aria-label="Portable TV Silver Micro-Buttons"
                    style={{ paddingTop: '0.45cqw', gap: '0.35cqw' }}
                    className="w-full grid grid-cols-3 border-t border-[#84888E] shrink-0"
                  >
                    <button
                      id="tv-tint-knob"
                      type="button"
                      data-tint={activeTintPreset.code}
                      data-knob-angle={tintKnobAngleDeg}
                      onClick={handleCycleTintButton}
                      aria-label={`TV Filter and Tint Button (${activeTintPreset.label})`}
                      title={`Broadcast Filter/Tint: ${activeTintPreset.label} (${activeTintPreset.code})`}
                      style={{ height: '5.2cqw' }}
                      className={`rounded-[2px] border border-[#6E7278] ${
                        tintPresetIndex > 0
                          ? 'bg-gradient-to-b from-[#9DA0A4] to-[#B6B9BD] text-[#3E8E5A] translate-y-[0.5px]'
                          : 'bg-gradient-to-b from-[#F4F5F7] via-[#D4D6D9] to-[#A6AAAF] text-[#141516]'
                      } shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1.5px_3px_rgba(0,0,0,0.3)] flex flex-col items-center justify-center cursor-pointer active:translate-y-[1px]`}
                    >
                      <span style={{ fontSize: '1.25cqw' }} className="cas-condensed-label font-extrabold leading-none">
                        {activeTintPreset.code}
                      </span>
                    </button>

                    <button
                      id="tv-btn-fullscreen"
                      type="button"
                      data-pressed={isTvFullscreen ? 'true' : 'false'}
                      onClick={handleToggleTvFullscreen}
                      aria-label={isTvFullscreen ? 'Exit TV Fullscreen' : 'Enter TV Fullscreen'}
                      title="Fullscreen Video (FULL)"
                      style={{ height: '5.2cqw' }}
                      className={`rounded-[2px] border border-[#6E7278] ${
                        isTvFullscreen
                          ? 'bg-gradient-to-b from-[#9DA0A4] to-[#B6B9BD] text-[#D64541] translate-y-[0.5px]'
                          : 'bg-gradient-to-b from-[#F4F5F7] via-[#D4D6D9] to-[#A6AAAF] text-[#141516]'
                      } shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1.5px_3px_rgba(0,0,0,0.3)] flex flex-col items-center justify-center cursor-pointer active:translate-y-[1px]`}
                    >
                      <span style={{ fontSize: '1.25cqw' }} className="cas-condensed-label font-extrabold leading-none">
                        FULL
                      </span>
                    </button>

                    <button
                      id="tv-btn-scanlines"
                      type="button"
                      data-pressed={crtScanlinesOn ? 'true' : 'false'}
                      aria-pressed={crtScanlinesOn}
                      onClick={() => {
                        triggerButtonHaptic(lowPowerMode);
                        setCrtScanlinesOn((v) => !v);
                      }}
                      aria-label="Toggle CRT Scanlines Overlay"
                      title={`CRT Scanlines: ${crtScanlinesOn ? 'ON' : 'OFF'}`}
                      style={{ height: '5.2cqw' }}
                      className={`rounded-[2px] border border-[#6E7278] ${
                        crtScanlinesOn
                          ? 'bg-gradient-to-b from-[#9DA0A4] to-[#B6B9BD] text-[#3E6FB0] translate-y-[0.5px]'
                          : 'bg-gradient-to-b from-[#F4F5F7] via-[#D4D6D9] to-[#A6AAAF] text-[#141516]'
                      } shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1.5px_3px_rgba(0,0,0,0.3)] flex flex-col items-center justify-center cursor-pointer active:translate-y-[1px]`}
                    >
                      <span style={{ fontSize: '1.25cqw' }} className="cas-condensed-label font-extrabold leading-none">
                        SCAN
                      </span>
                    </button>
                  </div>

                  {/* Molded Speaker Louver Slots */}
                  <div
                    aria-hidden="true"
                    style={{ height: '5.5cqw', marginTop: '0.4cqw' }}
                    className="w-full rounded-[2px] bg-[#141516] border border-[#6E7278] px-[0.4cqw] flex flex-col justify-evenly overflow-hidden shrink-0"
                  >
                    <span className="w-full h-[1.5px] bg-[#D64541]" />
                    <span className="w-full h-[1px] bg-[#3A3C3F]" />
                    <span className="w-full h-[1px] bg-[#3A3C3F]" />
                    <span className="w-full h-[1px] bg-[#3A3C3F]" />
                  </div>
                </>
              ) : (
                <>
                  {/* THREE ROTARY KNOBS: 1) POWER, 2) CHANNEL (CH 1..5), 3) FILTER/TINT */}
                  <div
                    id="retro-tv-large-knobs"
                    className="flex-1 w-full flex flex-col items-center justify-evenly min-h-0 py-[0.2cqw]"
                  >
                    {/* Knob 1: POWER */}
                    <div className="w-full flex flex-col items-center justify-center gap-[0.25cqw]">
                      <button
                        id="tv-power-knob"
                        type="button"
                        data-dial-scale="2x"
                        data-powered={tvPoweredOn ? 'true' : 'false'}
                        data-knob-angle={powerKnobAngleDeg}
                        aria-pressed={tvPoweredOn}
                        aria-label={`TV Power Knob (${tvPoweredOn ? 'On' : 'Off'})`}
                        title={`TV Power: ${tvPoweredOn ? 'ON (Click to turn Off)' : 'OFF (Click to turn On)'}`}
                        onClick={handleTogglePowerKnob}
                        style={{ width: isReelTheme ? '9.4cqw' : '7.8cqw', height: isReelTheme ? '9.4cqw' : '7.8cqw' }}
                        className={`relative rounded-full p-[0.4cqw] cursor-pointer flex items-center justify-center shrink-0 ${
                          isReelTheme
                            ? 'border border-[#5c6064] bg-gradient-to-br from-[#f1f3f5] via-[#C9CCCE] to-[#8a8e92] shadow-[0_2px_5px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.85)] ring-2 ring-[#3c3f42]/50'
                            : 'border border-black/80 bg-[#18130f] shadow-[0_2px_5px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.25)]'
                        }`}
                      >
                        {isReelTheme ? (
                          <div
                            style={{
                              transform: `rotate(${powerKnobAngleDeg}deg)`,
                              transition: knobTransition,
                            }}
                            className="w-[74%] h-[74%] rounded-full border border-[#5e6266] bg-gradient-to-b from-[#e8ecef] to-[#a9adb1] flex items-start justify-center pointer-events-none"
                          >
                            <span className="mt-[0.25cqw] w-[0.55cqw] h-[1.4cqw] rounded-full bg-[#E8590C]" />
                          </div>
                        ) : (
                          <>
                            <img
                              src="/tv/tv-knob.webp"
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              style={{
                                transform: `rotate(${powerKnobAngleDeg}deg)`,
                                transition: knobTransition,
                              }}
                              className="w-full h-full object-contain pointer-events-none"
                            />
                            <span
                              aria-hidden="true"
                              style={{ width: '1.05cqw', height: '1.05cqw', top: '0.3cqw' }}
                              className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full border border-black/70 ${
                                tvPoweredOn ? 'bg-emerald-400' : 'bg-red-500'
                              }`}
                            />
                          </>
                        )}
                      </button>
                      <div
                        id="tv-power-label-plate"
                        style={{ height: isReelTheme ? '3.4cqw' : '3.1cqw', padding: '0 0.4cqw' }}
                        className={`w-full rounded-[3px] border shadow-inner flex items-center justify-center overflow-hidden shrink-0 ${
                          isReelTheme ? 'bg-[#EFE9DC] border-[#786e60]' : 'bg-[#120f0d] border-[#443a33]'
                        }`}
                      >
                        <span
                          style={{ fontSize: isReelTheme ? '1.85cqw' : '1.75cqw' }}
                          className={`font-mono font-black uppercase tracking-normal leading-none whitespace-nowrap ${
                            isReelTheme ? 'text-[#2b1a0e]' : 'text-[#f3e6cf]'
                          }`}
                        >
                          {tvPoweredOn ? 'PWR ON' : 'PWR OFF'}
                        </span>
                      </div>
                    </div>

                    {/* Knob 2: CHANNEL Selector */}
                    <div className="w-full flex flex-col items-center justify-center gap-[0.25cqw]">
                      <button
                        id="tv-channel-knob"
                        type="button"
                        data-dial-scale="2x"
                        data-channel-index={channelIndex + 1}
                        data-channel-total={totalTvChannels}
                        data-channel-label={channelNumberLabel}
                        data-channel-angle={activeChannelTheme.dialAngleDeg}
                        onClick={handleTurnChannelKnob}
                        aria-label={`TV Channel Selector Knob (${channelNumberLabel} of ${totalTvChannels})`}
                        title={`Channel Selector: ${channelNumberLabel} of ${totalTvChannels} (${activeSongChannel?.label || activeChannelTheme.name}) — Click to cycle ${totalTvChannels} YouTube videos`}
                        style={{ width: isReelTheme ? '9.4cqw' : '7.8cqw', height: isReelTheme ? '9.4cqw' : '7.8cqw' }}
                        className={`relative rounded-full p-[0.4cqw] cursor-pointer flex items-center justify-center shrink-0 ${
                          isReelTheme
                            ? 'border border-[#5c6064] bg-gradient-to-br from-[#f1f3f5] via-[#C9CCCE] to-[#8a8e92] shadow-[0_2px_5px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.85)] ring-2 ring-[#3c3f42]/50'
                            : 'border border-black/80 bg-[#18130f] shadow-[0_2px_5px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.25)]'
                        }`}
                      >
                        {isReelTheme ? (
                          <div
                            style={{
                              transform: `rotate(${activeChannelTheme.dialAngleDeg}deg)`,
                              transition: knobTransition,
                            }}
                            className="w-[74%] h-[74%] rounded-full border border-[#5e6266] bg-gradient-to-b from-[#e8ecef] to-[#a9adb1] flex items-start justify-center pointer-events-none"
                          >
                            <span className="mt-[0.25cqw] w-[0.55cqw] h-[1.4cqw] rounded-full bg-[#E8590C]" />
                          </div>
                        ) : (
                          <>
                            <img
                              src="/tv/tv-knob.webp"
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              style={{
                                transform: `rotate(${activeChannelTheme.dialAngleDeg}deg)`,
                                transition: knobTransition,
                              }}
                              className="w-full h-full object-contain pointer-events-none"
                            />
                            <span
                              aria-hidden="true"
                              style={{ width: '1.05cqw', height: '1.05cqw', top: '0.3cqw' }}
                              className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-amber-400 border border-black/70"
                            />
                          </>
                        )}
                      </button>
                      <div
                        id="tv-channel-label-plate"
                        style={{ height: isReelTheme ? '3.4cqw' : '3.1cqw', padding: '0 0.4cqw' }}
                        className={`w-full rounded-[3px] border shadow-inner flex items-center justify-center overflow-hidden shrink-0 ${
                          isReelTheme ? 'bg-[#EFE9DC] border-[#786e60]' : 'bg-[#120f0d] border-[#443a33]'
                        }`}
                      >
                        <span
                          style={{ fontSize: isReelTheme ? '1.85cqw' : '1.75cqw' }}
                          className={`font-mono font-black uppercase tracking-normal leading-none whitespace-nowrap ${
                            isReelTheme ? 'text-[#2b1a0e]' : 'text-amber-300'
                          }`}
                        >
                          {channelNumberLabel}
                        </span>
                      </div>
                    </div>

                    {/* Knob 3: FILTER / TINT */}
                    <div className="w-full flex flex-col items-center justify-center gap-[0.25cqw]">
                      <button
                        id="tv-tint-knob"
                        type="button"
                        data-dial-scale="2x"
                        data-tint={activeTintPreset.code}
                        data-knob-angle={tintKnobAngleDeg}
                        onClick={handleCycleTintButton}
                        aria-label={`TV Filter and Tint Knob (${activeTintPreset.label})`}
                        title={`Broadcast Filter/Tint Knob: ${activeTintPreset.label} (${activeTintPreset.code})`}
                        style={{ width: isReelTheme ? '9.4cqw' : '7.8cqw', height: isReelTheme ? '9.4cqw' : '7.8cqw' }}
                        className={`relative rounded-full p-[0.4cqw] cursor-pointer flex items-center justify-center shrink-0 ${
                          isReelTheme
                            ? 'border border-[#5c6064] bg-gradient-to-br from-[#f1f3f5] via-[#C9CCCE] to-[#8a8e92] shadow-[0_2px_5px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.85)] ring-2 ring-[#3c3f42]/50'
                            : 'border border-black/80 bg-[#18130f] shadow-[0_2px_5px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.25)]'
                        }`}
                      >
                        {isReelTheme ? (
                          <div
                            style={{
                              transform: `rotate(${tintKnobAngleDeg}deg)`,
                              transition: knobTransition,
                            }}
                            className="w-[74%] h-[74%] rounded-full border border-[#5e6266] bg-gradient-to-b from-[#e8ecef] to-[#a9adb1] flex items-start justify-center pointer-events-none"
                          >
                            <span className="mt-[0.25cqw] w-[0.55cqw] h-[1.4cqw] rounded-full bg-[#E8590C]" />
                          </div>
                        ) : (
                          <>
                            <img
                              src="/tv/tv-knob.webp"
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              style={{
                                transform: `rotate(${tintKnobAngleDeg}deg)`,
                                transition: knobTransition,
                              }}
                              className="w-full h-full object-contain pointer-events-none"
                            />
                            <span
                              aria-hidden="true"
                              style={{ width: '1.05cqw', height: '1.05cqw', top: '0.3cqw' }}
                              className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full border border-black/70 ${
                                tintPresetIndex > 0 ? 'bg-cyan-300' : 'bg-amber-200'
                              }`}
                            />
                          </>
                        )}
                      </button>
                      <div
                        id="tv-tint-label-plate"
                        style={{ height: isReelTheme ? '3.4cqw' : '3.1cqw', padding: '0 0.4cqw' }}
                        className={`w-full rounded-[3px] border shadow-inner flex items-center justify-center overflow-hidden shrink-0 ${
                          isReelTheme ? 'bg-[#EFE9DC] border-[#786e60]' : 'bg-[#120f0d] border-[#443a33]'
                        }`}
                      >
                        <span
                          style={{ fontSize: isReelTheme ? '1.8cqw' : '1.7cqw' }}
                          className={`font-mono font-black uppercase tracking-normal leading-none whitespace-nowrap ${
                            isReelTheme ? 'text-[#2b1a0e]' : 'text-[#f3e6cf]'
                          }`}
                        >
                          {`TINT ${activeTintPreset.code}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* TWO PUSH-BUTTONS BELOW KNOBS: FULL & SCAN */}
                  <div
                    id="retro-tv-analogue-buttons"
                    role="group"
                    aria-label="TV Analogue Push Buttons"
                    style={{ paddingTop: '0.4cqw', gap: '0.45cqw' }}
                    className="w-full grid grid-cols-2 border-t border-white/15 shrink-0"
                  >
                    <button
                      id="tv-btn-fullscreen"
                      type="button"
                      data-pressed={isTvFullscreen ? 'true' : 'false'}
                      onClick={handleToggleTvFullscreen}
                      aria-label={isTvFullscreen ? 'Exit TV Fullscreen' : 'Enter TV Fullscreen'}
                      title="Fullscreen Video (FULL)"
                      style={{ height: isReelTheme ? '5.4cqw' : '4.6cqw' }}
                      className={`rounded-[4px] border border-black/85 ${
                        isTvFullscreen
                          ? 'bg-gradient-to-b from-[#45382b] to-[#261e16] text-amber-300 translate-y-[0.5px]'
                          : isReelTheme
                            ? 'bg-gradient-to-b from-[#f0f3f5] via-[#C9CCCE] to-[#9EA2A6] text-[#1f1914]'
                            : 'bg-gradient-to-b from-[#554c44] via-[#3d352e] to-[#29231e] text-[#f3e6cf]'
                      } shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_4px_rgba(0,0,0,0.75)] flex flex-col items-center justify-center gap-[0.15cqw] cursor-pointer active:translate-y-[1px]`}
                    >
                      {isTvFullscreen ? (
                        <Minimize2 strokeWidth={2.4} style={{ width: '1.8cqw', height: '1.8cqw' }} />
                      ) : (
                        <Maximize2 strokeWidth={2.4} style={{ width: '1.8cqw', height: '1.8cqw' }} />
                      )}
                      <span
                        style={{ fontSize: '1.35cqw' }}
                        className="font-mono font-black uppercase tracking-tight leading-none"
                      >
                        FULL
                      </span>
                    </button>

                    <button
                      id="tv-btn-scanlines"
                      type="button"
                      data-pressed={crtScanlinesOn ? 'true' : 'false'}
                      aria-pressed={crtScanlinesOn}
                      onClick={() => {
                        triggerButtonHaptic(lowPowerMode);
                        setCrtScanlinesOn((v) => !v);
                      }}
                      aria-label="Toggle CRT Scanlines Overlay"
                      title={`CRT Scanlines: ${crtScanlinesOn ? 'ON' : 'OFF'}`}
                      style={{ height: isReelTheme ? '5.4cqw' : '4.6cqw' }}
                      className={`rounded-[4px] border border-black/85 ${
                        crtScanlinesOn
                          ? isReelTheme
                            ? 'bg-gradient-to-b from-[#4a301c] to-[#2e1c0f] text-[#FF9F43] translate-y-[0.5px]'
                            : 'bg-gradient-to-b from-[#45382b] to-[#261e16] text-amber-300 translate-y-[0.5px]'
                          : isReelTheme
                            ? 'bg-gradient-to-b from-[#f0f3f5] via-[#C9CCCE] to-[#9EA2A6] text-[#1f1914]'
                            : 'bg-gradient-to-b from-[#554c44] via-[#3d352e] to-[#29231e] text-[#f3e6cf]'
                      } shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_4px_rgba(0,0,0,0.75)] flex flex-col items-center justify-center gap-[0.15cqw] cursor-pointer active:translate-y-[1px]`}
                    >
                      <Tv strokeWidth={2.4} style={{ width: '1.8cqw', height: '1.8cqw' }} />
                      <span
                        style={{ fontSize: '1.35cqw' }}
                        className="font-mono font-black uppercase tracking-tight leading-none"
                      >
                        SCAN
                      </span>
                    </button>
                  </div>

                  {/* Woven Silver-Thread Speaker Grille for 1960s Console TV */}
                  {isReelTheme && (
                    <div
                      id="r2r-tv-speaker-grille"
                      aria-hidden="true"
                      style={{ height: '7.5cqw', marginTop: '0.5cqw' }}
                      className="r2r-speaker-grille w-full rounded-[2px] border border-[#4a4d50] shadow-inner shrink-0"
                    />
                  )}
                </>
              )}
            </div>
            ))}
          </div>

          {/* 5. Low-Profile Brushed-Silver Tabletop Pedestal Stand with Recessed Dark-Silver Center Neck for Sony Bravia TV */}
          {isCdHifiTheme && (
            <div
              id="bravia-tv-pedestal"
              data-testid="bravia-tv-pedestal"
              aria-hidden="true"
              className="pointer-events-none relative z-[5] -mt-[1px] flex flex-col items-center justify-start w-full shrink-0"
            >
              {/* Recessed Dark-Silver Center Neck */}
              <div className="bravia-silver-pedestal-neck w-[16%] max-w-[68px] min-w-[38px] h-[7px] sm:h-[10px]" />
              {/* Wide Low-Profile Brushed-Silver Tabletop Footplate */}
              <div className="bravia-silver-pedestal-base bravia-pedestal-stand w-[52%] max-w-[220px] min-w-[120px] h-[7px] sm:h-[9px] -mt-[1px] rounded-[2px]" />
            </div>
          )}

          {/* Early-2000s Clear Acrylic Sculpted Pedestal Foot Under Silver Widescreen Monitor */}
          {isClickWheelTheme && (
            <div
              id="cw-lcd-pedestal"
              aria-hidden="true"
              className="pointer-events-none relative z-[5] -mt-[1px] flex flex-col items-center justify-start w-full shrink-0"
            >
              {/* Sculpted Clear Acrylic Support Neck with Bright Specular Refraction Edges */}
              <div className="cw-acrylic-pedestal-leg w-[20%] max-w-[78px] min-w-[44px] h-[11px] sm:h-[15px] rounded-b-[4px]" />
              {/* Curved Clear Acrylic Footplate */}
              <div className="cw-acrylic-pedestal-leg w-[54%] max-w-[208px] min-w-[116px] h-[8px] sm:h-[10px] -mt-[2px] rounded-full" />
            </div>
          )}

          {/* 1998 Beige Tilt-Swivel CRT Monitor Pedestal Base */}
          {isDesktop98Theme && (
            <div
              id="d98-crt-pedestal"
              aria-hidden="true"
              className="pointer-events-none relative z-[5] -mt-[2px] flex flex-col items-center justify-start w-full shrink-0"
            >
              <div className="w-[28%] max-w-[100px] min-w-[54px] h-[7px] sm:h-[9px] bg-gradient-to-r from-[#A59D8A] via-[#D8D1C1] to-[#98907C] border-x border-[#6B6454]" />
              <div className="w-[56%] max-w-[210px] min-w-[120px] h-[8px] sm:h-[10px] -mt-[1px] rounded-t-[4px] rounded-b-[2px] bg-gradient-to-b from-[#DFD9CA] via-[#C7BFA9] to-[#9D9580] border border-[#6B6454] shadow-[0_4px_10px_rgba(0,0,0,0.65)]" />
            </div>
          )}
        </div>

        {/* Free-Floating Draggable Sony RMT-TX102U TV Remote (Exclusive to CD Hi-Fi System Theme) */}
        {isCdHifiTheme && (
          <SonyBraviaRemote
            tvPoweredOn={tvPoweredOn}
            picOffMode={braviaPicOff}
            isMuted={braviaMuted}
            volume={volume}
            isPlaying={effectiveTvPlaying}
            lowPowerMode={lowPowerMode}
            totalTracks={playlistTracks.length}
            externalOpenRequestNonce={braviaRemoteOpenNonce}
            onToggleTvPower={() => {
              handleTogglePowerKnob();
              triggerBraviaOsd('POWER', tvPoweredOn ? 'STANDBY' : 'POWER ON', 'POWER');
            }}
            onCycleTvInput={() => {
              setBraviaInputIndex((prev) => {
                const next = (prev + 1) % BRAVIA_INPUT_LABELS.length;
                const banner = formatBraviaOsdBanner('INPUT', {
                  inputLabel: BRAVIA_INPUT_LABELS[next],
                });
                triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
                return next;
              });
            }}
            onCycleTvChannel={(delta) => {
              if (!tvPoweredOn) return;
              setChannelIndex((prev) => {
                prevBraviaChannelRef.current = prev;
                const next = (prev + delta + totalTvChannels) % totalTvChannels;
                const banner = formatBraviaOsdBanner('CHANNEL', {
                  channelNumber: next + 1,
                  channelLabel: activeSongChannel?.label || activeChannelTheme.name,
                });
                triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
                return next;
              });
              triggerOneShotChannelChange();
            }}
            onJumpChannel={() => {
              if (!tvPoweredOn) return;
              setChannelIndex((prev) => {
                const target = prevBraviaChannelRef.current % totalTvChannels;
                prevBraviaChannelRef.current = prev;
                const banner = formatBraviaOsdBanner('CHANNEL', {
                  channelNumber: target + 1,
                  channelLabel: activeSongChannel?.label || activeChannelTheme.name,
                });
                triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
                return target;
              });
              triggerOneShotChannelChange();
            }}
            onSelectTrackIndex={(trackIdx) => {
              if (trackIdx >= 0 && trackIdx < totalTvChannels && tvPoweredOn) {
                prevBraviaChannelRef.current = channelIndex;
                setChannelIndex(trackIdx);
                triggerOneShotChannelChange();
              }
              if (playlistTracks.length > 0 && onSelectTrack) {
                const clampedIdx = Math.max(0, Math.min(playlistTracks.length - 1, trackIdx));
                const chosen = playlistTracks[clampedIdx];
                if (chosen) {
                  onSelectTrack(chosen.id);
                  triggerBraviaOsd(
                    `DISC TRACK ${String(clampedIdx + 1).padStart(2, '0')}`,
                    `${chosen.title} · ${chosen.artist}`,
                    'HI-FI SYNC'
                  );
                }
              }
            }}
            onChangeVolume={(nextVol) => {
              const clamped = Math.max(0, Math.min(1, Number(nextVol.toFixed(2))));
              onChangeVolume?.(clamped);
              setBraviaMuted(clamped === 0);
              const banner = formatBraviaOsdBanner('VOLUME', {
                volumePct: Math.round(clamped * 100),
                isMuted: clamped === 0,
              });
              triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
            }}
            onToggleMute={() => {
              setBraviaMuted((prev) => {
                const nextMuted = !prev;
                if (nextMuted) {
                  braviaPreMuteVolumeRef.current = volume > 0 ? volume : 0.75;
                  onChangeVolume?.(0);
                } else {
                  onChangeVolume?.(braviaPreMuteVolumeRef.current || 0.75);
                }
                const banner = formatBraviaOsdBanner('MUTING', {
                  isMuted: nextMuted,
                  volumePct: nextMuted ? 0 : Math.round((braviaPreMuteVolumeRef.current || 0.75) * 100),
                });
                triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
                return nextMuted;
              });
            }}
            onTogglePicOff={() => {
              setBraviaPicOff((prev) => {
                const next = !prev;
                const banner = formatBraviaOsdBanner('PIC_OFF', {
                  picOff: next,
                });
                triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
                return next;
              });
            }}
            onTriggerColorShortcut={(color) => {
              const colorMap: Record<'YELLOW' | 'BLUE' | 'RED' | 'GREEN', number> = {
                YELLOW: 1,
                BLUE: 2,
                RED: 3,
                GREEN: 0,
              };
              const nextIdx = colorMap[color] % CRT_TINT_PRESETS.length;
              setTintPresetIndex(nextIdx);
              const preset = CRT_TINT_PRESETS[nextIdx] || CRT_TINT_PRESETS[0];
              triggerBraviaOsd(`COLOR · ${color}`, preset.label, 'PICTURE');
            }}
            onTriggerNetflixMode={() => {
              setTintPresetIndex(1);
              if (tvPoweredOn) {
                triggerOneShotChannelChange();
              }
              const banner = formatBraviaOsdBanner('NETFLIX', {
                channelLabel: `${track.title} · WIDESCREEN 24P`,
              });
              triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
            }}
            onCycleDisplayMode={() => {
              setBraviaDisplayModeIdx((prev) => {
                const next = (prev + 1) % BRAVIA_DISPLAY_MODES.length;
                const banner = formatBraviaOsdBanner('DISPLAY', {
                  displayModeLabel: BRAVIA_DISPLAY_MODES[next],
                  channelLabel: `${track.title} — ${track.artist}`,
                });
                triggerBraviaOsd(banner.title, banner.subtitle, banner.badge);
                return next;
              });
            }}
            onTogglePlay={() => {
              setTvOverridePlaying(null);
              onTogglePlay?.();
              triggerBraviaOsd('TRANSPORT', effectiveTvPlaying ? 'PAUSE ⏸' : 'PLAY ▶', 'HI-FI LINK');
            }}
            onStop={() => {
              onStop?.();
              triggerBraviaOsd('TRANSPORT', 'STOP ■', 'HI-FI LINK');
            }}
            onPrevious={() => {
              onPrevious?.();
              triggerBraviaOsd('TRANSPORT', 'PREV I◀◀', 'HI-FI LINK');
            }}
            onNext={() => {
              onNext?.();
              triggerBraviaOsd('TRANSPORT', 'NEXT ▶▶I', 'HI-FI LINK');
            }}
            onSeekDelta={(deltaSec) => {
              const cur = playbackClockStore.getCurrentTimeSec();
              const nextSec = Math.max(0, Math.min(track.durationSec, cur + deltaSec));
              onSeek?.(nextSec);
              triggerBraviaOsd(
                'SCAN SEEK',
                `${deltaSec > 0 ? 'FF ▶▶' : 'REW ◀◀'} ${formatDuration(nextSec)}`,
                'HI-FI LINK'
              );
            }}
          />
        )}
      </section>
    );
  }
);

