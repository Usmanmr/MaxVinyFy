import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Disc3,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Power,
  RotateCcw,
  X,
} from 'lucide-react';
import type { TrackItem } from '../../utils/playerLogic';
import {
  formatWinampLcdTime,
  formatWin98SystemClock,
  buildWinampMarqueeText,
  formatWmp64StatusLabel,
  buildWin98MyComputerDrives,
  formatWin98SongFolderLabel,
  formatWin98ExplorerAddress,
  formatWin98ExplorerStatusText,
  WIN98_C_DRIVE_SYSTEM_FOLDERS,
  type Win98BootStage,
  type Win98PcPowerPhase,
  type Win98BsodPhase,
} from '../../utils/pcWinampLogic';
import { buildYouTubeCandidateQueue } from '../../utils/youtubePlayer';
import { useYouTubeVideoSlot } from '../GlobalYouTubePortal';
import { usePlaybackSecond } from '../../utils/playbackStore';
import { WinampAnalyzerCanvas } from './WinampAnalyzerCanvas';

const CrtWinampTimerReadout = React.memo<{
  remainingTimeMode: boolean;
  durationSec: number;
}>(({ remainingTimeMode, durationSec }) => {
  const elapsedSec = usePlaybackSecond();
  return (
    <span
      data-testid="winamp-lcd-timer"
      className="font-mono text-[clamp(9.5px,4.5cqh,13px)] font-bold leading-none text-[#00FF00] tabular-nums tracking-wider"
    >
      {formatWinampLcdTime(elapsedSec, remainingTimeMode, durationSec)}
    </span>
  );
});

const CrtWinampSeekBar = React.memo<{
  durationSec: number;
  isStandby: boolean;
  onSeek: (sec: number) => void;
}>(({ durationSec, isStandby, onSeek }) => {
  const elapsedSec = usePlaybackSecond();
  const progressPct =
    durationSec > 0 ? Math.max(0, Math.min(100, (elapsedSec / durationSec) * 100)) : 0;
  return (
    <input
      type="range"
      aria-label="Winamp Track Seek"
      min={0}
      max={Math.max(1, durationSec)}
      value={Math.min(durationSec, Math.floor(elapsedSec))}
      disabled={isStandby || durationSec <= 0}
      onChange={(e) => onSeek(Number(e.target.value))}
      style={{
        background: `linear-gradient(90deg, #E6C245 ${progressPct}%, #08090D ${progressPct}%)`,
      }}
      className="w-full h-[4px] accent-[#E6C245] cursor-pointer"
    />
  );
});

const CrtWmpSeekBar = React.memo<{
  durationSec: number;
  isStandby: boolean;
  onSeek: (sec: number) => void;
}>(({ durationSec, isStandby, onSeek }) => {
  const elapsedSec = usePlaybackSecond();
  return (
    <input
      type="range"
      aria-label="Media Player Seek"
      min={0}
      max={Math.max(1, durationSec)}
      value={Math.min(durationSec, Math.floor(elapsedSec))}
      disabled={isStandby || durationSec <= 0}
      onChange={(e) => onSeek(Number(e.target.value))}
      className="w-full h-[4px] accent-[#808080] cursor-pointer"
    />
  );
});

const CrtWmpStatusTime = React.memo<{
  isStandby: boolean;
  isPlaying: boolean;
  isResolvingVideo: boolean;
}>(({ isStandby, isPlaying, isResolvingVideo }) => {
  const elapsedSec = usePlaybackSecond();
  return (
    <>
      {formatWmp64StatusLabel(isStandby, isPlaying, isResolvingVideo)} ·{' '}
      {formatWinampLcdTime(elapsedSec)}
    </>
  );
});

/* ============================================================================
   16-Color Crisp Pixel-Art Inline SVGs (1998 Windows 98 & WMP 6.4 Iconography)
   ============================================================================ */

const PixelMyComputerIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full">
    {/* Monitor Back & Bezel */}
    <rect x="2" y="1" width="12" height="9" fill="#808080" />
    <rect x="2" y="1" width="11" height="8" fill="#E2DDD0" />
    <rect x="3" y="2" width="9" height="6" fill="#000000" />
    <rect x="4" y="3" width="7" height="4" fill="#008080" />
    <rect x="4" y="3" width="2" height="1" fill="#80FFFF" />
    {/* Stand Neck */}
    <rect x="6" y="10" width="4" height="1" fill="#808080" />
    {/* Horizontal Desktop PC Case */}
    <rect x="1" y="11" width="14" height="4" fill="#808080" />
    <rect x="1" y="11" width="13" height="3" fill="#D4CEC0" />
    <rect x="9" y="12" width="4" height="1" fill="#404040" />
    <rect x="3" y="12" width="1" height="1" fill="#00E640" />
  </svg>
);

const PixelRecycleBinIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full">
    {/* Rim */}
    <rect x="3" y="2" width="10" height="2" fill="#E5E7EB" />
    <rect x="4" y="2" width="8" height="1" fill="#808080" />
    {/* Wire Mesh Basket */}
    <rect x="4" y="4" width="8" height="10" fill="#9CA3AF" />
    <rect x="5" y="4" width="6" height="9" fill="#D1D5DB" />
    <rect x="5" y="5" width="1" height="7" fill="#6B7280" />
    <rect x="7" y="5" width="1" height="7" fill="#6B7280" />
    <rect x="10" y="5" width="1" height="7" fill="#6B7280" />
    {/* Green Recycling Triangle */}
    <rect x="6" y="7" width="4" height="1" fill="#00A000" />
    <rect x="5" y="9" width="2" height="2" fill="#00C83C" />
    <rect x="9" y="9" width="2" height="2" fill="#00C83C" />
    <rect x="6" y="11" width="4" height="1" fill="#008000" />
  </svg>
);

const PixelWinampIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full">
    {/* Beveled Dark Metallic Badge */}
    <rect x="1" y="1" width="14" height="14" fill="#11131B" />
    <rect x="1" y="1" width="13" height="13" fill="#2A2D3D" />
    <rect x="2" y="2" width="12" height="12" fill="#1C1E29" />
    {/* Golden Jagged Lightning Bolt */}
    <rect x="8" y="3" width="3" height="2" fill="#FACC15" />
    <rect x="6" y="5" width="4" height="2" fill="#FACC15" />
    <rect x="5" y="7" width="6" height="2" fill="#FDE047" />
    <rect x="7" y="9" width="3" height="2" fill="#F59E0B" />
    <rect x="6" y="11" width="2" height="2" fill="#F59E0B" />
  </svg>
);

const PixelMediaPlayerIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full">
    {/* Perforated Dark Grey Filmstrip Reel (Left) */}
    <rect x="1" y="2" width="7" height="12" fill="#1F2937" />
    <rect x="2" y="3" width="1" height="1" fill="#F9FAFB" />
    <rect x="2" y="6" width="1" height="1" fill="#F9FAFB" />
    <rect x="2" y="9" width="1" height="1" fill="#F9FAFB" />
    <rect x="2" y="12" width="1" height="1" fill="#F9FAFB" />
    <rect x="6" y="3" width="1" height="1" fill="#F9FAFB" />
    <rect x="6" y="12" width="1" height="1" fill="#F9FAFB" />
    <rect x="4" y="4" width="2" height="3" fill="#4B5563" />
    <rect x="4" y="9" width="2" height="3" fill="#4B5563" />
    {/* Overlapping Silver CD Disc (Top-Right) */}
    <rect x="7" y="1" width="6" height="6" fill="#9CA3AF" />
    <rect x="8" y="2" width="5" height="5" fill="#E5E7EB" />
    <rect x="9" y="2" width="2" height="2" fill="#93C5FD" />
    <rect x="10" y="4" width="1" height="1" fill="#1E293B" />
    {/* Speaker Cone + Blue Play Triangle (Bottom-Right) */}
    <rect x="7" y="8" width="4" height="5" fill="#D1D5DB" />
    <rect x="9" y="7" width="4" height="7" fill="#6B7280" />
    <rect x="10" y="8" width="3" height="5" fill="#FACC15" />
    <rect x="11" y="9" width="2" height="3" fill="#2563EB" />
    <rect x="13" y="10" width="1" height="1" fill="#2563EB" />
  </svg>
);

const PixelLoadSpotifyShortcutIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full">
    {/* Beveled Dark Green & Black Spotify Badge */}
    <rect x="2" y="1" width="12" height="13" fill="#0B0F0D" />
    <rect x="2" y="1" width="11" height="12" fill="#1ED760" />
    <rect x="3" y="2" width="10" height="10" fill="#15803D" />
    <rect x="4" y="4" width="8" height="1.5" fill="#052E16" />
    <rect x="4.5" y="6.5" width="7" height="1.5" fill="#052E16" />
    <rect x="5" y="9" width="5.5" height="1.2" fill="#052E16" />
    {/* Classic Win98 White Bottom-Left Shortcut Arrow Box */}
    <rect x="1" y="10" width="6" height="5" fill="#FFFFFF" />
    <rect x="1" y="10" width="6" height="1" fill="#808080" />
    <rect x="2" y="12" width="3" height="1" fill="#000000" />
    <rect x="4" y="11" width="1" height="3" fill="#000000" />
  </svg>
);

const PixelMyMusicFolderIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full">
    {/* Manila Folder Tab & Back */}
    <rect x="1" y="2" width="6" height="2" fill="#D97706" />
    <rect x="1" y="4" width="14" height="10" fill="#B45309" />
    <rect x="2" y="4" width="12" height="9" fill="#FACC15" />
    <rect x="2" y="5" width="12" height="1" fill="#FEF08A" />
    {/* Stamped Musical Eighth Note */}
    <rect x="8" y="6" width="1" height="5" fill="#1E3A8A" />
    <rect x="9" y="6" width="2" height="1" fill="#1E3A8A" />
    <rect x="6" y="10" width="3" height="2" fill="#1E3A8A" />
  </svg>
);

const PixelWin98HardDriveIcon: React.FC<{ isSpotify?: boolean }> = ({ isSpotify = false }) => (
  <svg viewBox="0 0 24 20" shapeRendering="crispEdges" className="w-full h-full">
    {/* Outer 3D Hard Drive Platter Casing */}
    <rect x="1" y="5" width="22" height="11" fill="#404040" />
    <rect x="1" y="5" width="21" height="10" fill="#D4D0C8" />
    <rect x="2" y="6" width="19" height="3" fill="#ECE9D8" />
    <rect x="2" y="10" width="19" height="4" fill="#9E9B92" />
    {/* Front Bezel Faceplate */}
    <rect x="3" y="11" width="17" height="2" fill="#525252" />
    {/* Activity LED (Green or Spotify Emerald) */}
    <rect x="17" y="11" width="2" height="2" fill={isSpotify ? '#1ED760' : '#00FF00'} />
    {isSpotify && (
      <>
        <circle cx="12" cy="7" r="3" fill="#15803D" />
        <rect x="10.5" y="6" width="3" height="0.8" fill="#86EFAC" />
        <rect x="10.5" y="7.4" width="3" height="0.8" fill="#86EFAC" />
      </>
    )}
  </svg>
);

const PixelWin98YellowFolderIcon: React.FC<{ isPlayingTrack?: boolean }> = ({
  isPlayingTrack = false,
}) => (
  <svg viewBox="0 0 20 18" shapeRendering="crispEdges" className="w-full h-full">
    {/* Back Tab */}
    <rect x="1" y="2" width="7" height="2" fill="#8B6914" />
    <rect x="2" y="3" width="6" height="2" fill="#E5B83B" />
    {/* Folder Body Outline */}
    <rect x="1" y="4" width="18" height="12" fill="#5C4409" />
    {/* Folder Front Manila-Yellow Face (#F7D76B -> #E5B83B) */}
    <rect x="2" y="5" width="16" height="10" fill="#E5B83B" />
    <rect x="2" y="5" width="16" height="2" fill="#FFF2B2" />
    <rect x="2" y="7" width="15" height="7" fill="#F7D76B" />
    {isPlayingTrack && (
      <>
        <rect x="11" y="7" width="5" height="6" fill="#000080" />
        <rect x="12" y="8" width="3" height="4" fill="#00FF00" />
      </>
    )}
  </svg>
);

const Win98HourglassCursor: React.FC = () => (
  <svg viewBox="0 0 20 20" shapeRendering="crispEdges" className="w-[22px] h-[22px]">
    {/* Classic Arrow Pointer */}
    <polygon
      points="2,1 2,13 5,10 7,14 9,13 7,9 11,9"
      fill="#FFFFFF"
      stroke="#000000"
      strokeWidth="1"
    />
    {/* Tiny Hourglass */}
    <rect x="12" y="9" width="6" height="1" fill="#000000" />
    <rect x="13" y="10" width="4" height="2" fill="#E5E7EB" />
    <rect x="14" y="12" width="2" height="1" fill="#FACC15" />
    <rect x="13" y="13" width="4" height="2" fill="#E5E7EB" />
    <rect x="12" y="15" width="6" height="1" fill="#000000" />
  </svg>
);

/* ============================================================================
   PART 1.1: Classic 1998 Round Tilt-Swivel Pedestal Stand Below the Monitor
   ============================================================================ */

export const Dell1998RoundSwivelStand: React.FC<{ compact?: boolean }> = React.memo(
  ({ compact = false }) => (
    <div
      id="dell-1998-crt-stand"
      data-testid="dell-1998-crt-stand"
      aria-hidden="true"
      className="relative w-full flex flex-col items-center justify-start shrink-0 select-none pointer-events-none"
    >
      {/* Upper Swivel Neck Collar (~36% of monitor width) */}
      <div
        style={{
          width: '36%',
          height: compact ? '7px' : '11px',
          background:
            'linear-gradient(90deg, #9C9586 0%, #CFC9BA 24%, #DFD9CC 50%, #C6C0B1 78%, #918A7B 100%)',
          boxShadow:
            'inset 0 3px 4px rgba(45, 40, 32, 0.55), inset 0 -1px 2px rgba(255, 255, 255, 0.45)',
          borderLeft: '1px solid #867F70',
          borderRight: '1px solid #867F70',
          borderBottomLeftRadius: '40% 55%',
          borderBottomRightRadius: '40% 55%',
        }}
        className="relative z-10 -mt-[1px]"
      />

      {/* Wide Low-Profile Circular/Elliptical Molded Putty-Beige Disc Base (~58% of monitor width) */}
      <div
        style={{
          width: '58%',
          height: compact ? '11px' : '14px',
          background:
            'radial-gradient(ellipse 85% 90% at 50% 25%, #EAE5D9 0%, #DFD9CC 45%, #C8C1B2 78%, #B5AEA0 100%)',
          border: '1px solid #8C8576',
          borderRadius: '9999px',
          boxShadow:
            'inset 0 2px 2px rgba(255, 255, 255, 0.78), inset 0 -3px 4px rgba(92, 86, 74, 0.72), 0 4px 8px rgba(0, 0, 0, 0.52)',
        }}
        className="relative z-0 -mt-[3px] flex items-center justify-center"
      >
        {/* Inner Swivel Turntable Seam Ring */}
        <div
          style={{
            width: '66%',
            height: '52%',
            borderRadius: '9999px',
            borderTop: '1px solid rgba(110, 103, 88, 0.55)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.65)',
          }}
        />
      </div>
    </div>
  )
);
Dell1998RoundSwivelStand.displayName = 'Dell1998RoundSwivelStand';

/* ============================================================================
   Props Interfaces
   ============================================================================ */

interface Dell1998MonitorProps {
  track: TrackItem;
  trackIndex: number;
  isPlaying: boolean;
  isStandby: boolean;
  volume: number;
  repeatOne: boolean;
  shuffleEnabled: boolean;
  systemTime: Date;
  monitorPoweredOn: boolean;
  monitorPowerTransition?: 'idle' | 'collapsing' | 'expanding';
  pcPowerPhase?: Win98PcPowerPhase;
  bootStage: Win98BootStage;
  bsodPhase?: Win98BsodPhase;
  mediaPlayerOpen: boolean;
  wmpVideoId: string;
  isResolvingVideo: boolean;
  seekEvent?: { timeSec: number; nonce: number };
  compact?: boolean;
  onSkipBoot: () => void;
  onSkipBsod?: () => void;
  onOpenMediaPlayer: () => void;
  onCloseMediaPlayer: () => void;
  onFocusPlaylistModule: () => void;
  onToggleMonitorPower: () => void;
  onTriggerPcShutdown?: () => void;
  onTvFullscreenChange?: (entering: boolean) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (targetSec: number) => void;
  onChangeVolume: (nextVol: number) => void;
  onToggleRepeatOne: () => void;
  onToggleShuffle: () => void;
  onOpenSpotifyModal: () => void;
  playlistTracks?: TrackItem[];
  playlistName?: string;
  playlists?: Array<{ id: string; name: string; tracks?: TrackItem[] }>;
  activePlaylistId?: string;
  onSelectPlaylist?: (playlistId: string) => void;
  onSelectTrack?: (trackId: string) => void;
}

const VIRTUAL_FOLDER_THRESHOLD = 150;
const VIRTUAL_ROW_HEIGHT_PX = 54;

export const Dell1998Monitor: React.FC<Dell1998MonitorProps> = React.memo(
  ({
    track,
    trackIndex,
    isPlaying,
    isStandby,
    volume,
    repeatOne,
    shuffleEnabled,
    systemTime,
    monitorPoweredOn,
    monitorPowerTransition = 'idle',
    pcPowerPhase = 'on',
    bootStage,
    bsodPhase = 'none',
    mediaPlayerOpen,
    wmpVideoId,
    isResolvingVideo,
    seekEvent,
    compact = false,
    onSkipBoot,
    onSkipBsod,
    onOpenMediaPlayer,
    onCloseMediaPlayer,
    onFocusPlaylistModule,
    onToggleMonitorPower,
    onTriggerPcShutdown,
    onTvFullscreenChange,
    onTogglePlay,
    onStop,
    onPrevious,
    onNext,
    onSeek,
    onChangeVolume,
    onToggleRepeatOne,
    onToggleShuffle,
    onOpenSpotifyModal,
    playlistTracks = [],
    playlistName = 'Spotify Playlist',
    playlists = [],
    onSelectPlaylist,
    onSelectTrack,
  }) => {
    const [startMenuOpen, setStartMenuOpen] = useState(false);
    const [programsOpen, setProgramsOpen] = useState(false);
    const [accessoriesOpen, setAccessoriesOpen] = useState(false);
    const [entertainmentOpen, setEntertainmentOpen] = useState(false);

    // PART 2: Live Song Album Art as Windows 98 Desktop Wallpaper
    const [wallpaperErrorUrl, setWallpaperErrorUrl] = useState<string | null>(null);
    const activeArtworkUrl = !isStandby && track.artworkUrl ? track.artworkUrl.trim() : '';
    const hasValidWallpaper = Boolean(
      activeArtworkUrl && wallpaperErrorUrl !== activeArtworkUrl
    );

    // PART 4: Windows 98 "My Computer" File Explorer State & Navigation History
    const [myComputerOpen, setMyComputerOpen] = useState(false);
    const [myComputerMinimized, setMyComputerMinimized] = useState(false);
    const [myComputerMaximized, setMyComputerMaximized] = useState(false);
    const [explorerHistory, setExplorerHistory] = useState<Array<string | null>>([null]);
    const [explorerHistoryIdx, setExplorerHistoryIdx] = useState(0);
    const [selectedExplorerItemId, setSelectedExplorerItemId] = useState<string | null>(null);
    const [explorerScrollTop, setExplorerScrollTop] = useState(0);
    const [myComputerOffset, setMyComputerOffset] = useState<{ x: number; y: number }>({
      x: 0,
      y: 0,
    });

    // CRT Windows Stacking & Media Player Drag State
    const [winampOpen, setWinampOpen] = useState(false);
    const [winampMinimized, setWinampMinimized] = useState(false);
    const [cursorGuideDismissed, setCursorGuideDismissed] = useState(false);
    const [cursorStopIdx, setCursorStopIdx] = useState(0);
    const cursorArmTimeRef = useRef<number>(Date.now() + 450);
    const [mediaPlayerMinimized, setMediaPlayerMinimized] = useState(false);
    const [mediaPlayerMaximized, setMediaPlayerMaximized] = useState(false);
    const [mediaPlayerOffset, setMediaPlayerOffset] = useState<{ x: number; y: number }>({
      x: 0,
      y: 0,
    });
    const [activeCrtWindow, setActiveCrtWindow] = useState<
      'winamp' | 'media-player' | 'my-computer'
    >('winamp');
    const [selectedIconId, setSelectedIconId] = useState<string | null>(null);
    const [visualizerOpen, setVisualizerOpen] = useState(false);
    const [analyzerMode, setAnalyzerMode] = useState<'spectrum' | 'oscilloscope'>('spectrum');
    const [remainingTimeMode, setRemainingTimeMode] = useState(false);
    const [balanceVal, setBalanceVal] = useState(0);
    const [mutedVolBackup, setMutedVolBackup] = useState(0.75);
    const [osdBanner, setOsdBanner] = useState<string | null>(null);
    const [iframeUnavailable, setIframeUnavailable] = useState(false);
    const [isWmpFullscreen, setIsWmpFullscreen] = useState(false);
    const [fsOverlayControlsVisible, setFsOverlayControlsVisible] = useState(true);
    const fsOverlayRef = useRef<HTMLDivElement | null>(null);
    const fsHideTimerRef = useRef<number | null>(null);
    const lastWmpTapMsRef = useRef<number>(0);
    const lastFsTapMsRef = useRef<number>(0);
    const desktopAreaRef = useRef<HTMLDivElement | null>(null);

    const explorerDrives = useMemo(
      () => buildWin98MyComputerDrives(playlists, playlistTracks, playlistName),
      [playlists, playlistTracks, playlistName]
    );

    const currentDriveId = explorerHistory[explorerHistoryIdx] ?? null;
    const activeExplorerDrive = useMemo(
      () =>
        currentDriveId ? explorerDrives.find((d) => d.id === currentDriveId) ?? null : null,
      [currentDriveId, explorerDrives]
    );

    const navigateExplorerTo = useCallback(
      (driveId: string | null) => {
        setExplorerScrollTop(0);
        setSelectedExplorerItemId(null);
        setExplorerHistory((prev) => {
          const sliced = prev.slice(0, explorerHistoryIdx + 1);
          if (sliced[sliced.length - 1] === driveId) return sliced;
          return [...sliced, driveId];
        });
        setExplorerHistoryIdx((prevIdx) => {
          const curId = explorerHistory[prevIdx] ?? null;
          return curId === driveId ? prevIdx : prevIdx + 1;
        });
      },
      [explorerHistory, explorerHistoryIdx]
    );

    const handleExplorerBack = useCallback(() => {
      if (explorerHistoryIdx > 0) {
        setExplorerHistoryIdx((i) => Math.max(0, i - 1));
        setExplorerScrollTop(0);
        setSelectedExplorerItemId(null);
      }
    }, [explorerHistoryIdx]);

    const handleExplorerForward = useCallback(() => {
      if (explorerHistoryIdx < explorerHistory.length - 1) {
        setExplorerHistoryIdx((i) => Math.min(explorerHistory.length - 1, i + 1));
        setExplorerScrollTop(0);
        setSelectedExplorerItemId(null);
      }
    }, [explorerHistory.length, explorerHistoryIdx]);

    const handleExplorerUp = useCallback(() => {
      if (currentDriveId !== null) {
        navigateExplorerTo(null);
      }
    }, [currentDriveId, navigateExplorerTo]);

    const startWindowDrag = useCallback(
      (
        e: React.PointerEvent<HTMLDivElement>,
        kind: 'media-player' | 'my-computer',
        isMaximized: boolean
      ) => {
        if (isMaximized) return;
        if ((e.target as HTMLElement).closest('button')) return;
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const initial = kind === 'media-player' ? mediaPlayerOffset : myComputerOffset;
        setActiveCrtWindow(kind);

        const onMove = (moveEv: PointerEvent) => {
          const dx = Math.max(-75, Math.min(75, initial.x + (moveEv.clientX - startX)));
          const dy = Math.max(-45, Math.min(45, initial.y + (moveEv.clientY - startY)));
          if (kind === 'media-player') {
            setMediaPlayerOffset({ x: dx, y: dy });
            window.dispatchEvent(new CustomEvent('yt-portal-sync'));
          } else {
            setMyComputerOffset({ x: dx, y: dy });
          }
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (kind === 'media-player') {
            window.dispatchEvent(new CustomEvent('yt-portal-sync'));
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      },
      [mediaPlayerOffset, myComputerOffset]
    );

    useEffect(() => {
      if (
        cursorGuideDismissed ||
        bootStage !== 'desktop' ||
        pcPowerPhase !== 'on' ||
        !monitorPoweredOn ||
        winampOpen ||
        mediaPlayerOpen ||
        myComputerOpen
      ) {
        return;
      }
      cursorArmTimeRef.current = Date.now() + 450;
      const timer = window.setInterval(() => {
        setCursorStopIdx((prev) => (prev + 1) % 4);
      }, 1850);
      return () => window.clearInterval(timer);
    }, [
      cursorGuideDismissed,
      bootStage,
      pcPowerPhase,
      monitorPoweredOn,
      winampOpen,
      mediaPlayerOpen,
      myComputerOpen,
    ]);

    const marqueeText = buildWinampMarqueeText(track, trackIndex);

    // Fallback to default YouTube candidate queue if a track's wmpVideoId is still resolving so Media Player never sits empty
    const wmpCandidateQueue = useMemo(
      () => buildYouTubeCandidateQueue(wmpVideoId),
      [wmpVideoId]
    );

    const isWmpPortalVisible = Boolean(
      !isStandby &&
        wmpCandidateQueue.length > 0 &&
        !iframeUnavailable &&
        monitorPoweredOn &&
        pcPowerPhase === 'on' &&
        bsodPhase === 'none' &&
        bootStage === 'desktop' &&
        ((mediaPlayerOpen && !mediaPlayerMinimized) || isWmpFullscreen)
    );

    const wmpVideoSlotRef = useYouTubeVideoSlot({
      enabled:
        !isStandby &&
        wmpCandidateQueue.length > 0 &&
        ((mediaPlayerOpen && !mediaPlayerMinimized) || isWmpFullscreen),
      candidateQueue: wmpCandidateQueue,
      isVisible: isWmpPortalVisible,
      isPlaying: isWmpFullscreen ? true : isPlaying,
      muted: !isWmpFullscreen,
      volumePct: isWmpFullscreen ? 100 : 0,
      isFullscreen: isWmpFullscreen,
      scale: isWmpFullscreen ? 1 : 1.16,
      zIndex: 45,
      seekEvent,
      trackTitle: track.title,
      onAllCandidatesFailed: () => setIframeUnavailable(true),
      onPlaybackReadyOrPlaying: () => setIframeUnavailable(false),
    });

    useEffect(() => {
      if (mediaPlayerOpen && !mediaPlayerMinimized) {
        const id = window.requestAnimationFrame(() => {
          window.dispatchEvent(new CustomEvent('yt-portal-sync'));
        });
        return () => window.cancelAnimationFrame(id);
      }
    }, [
      mediaPlayerOpen,
      mediaPlayerMinimized,
      mediaPlayerMaximized,
      mediaPlayerOffset.x,
      mediaPlayerOffset.y,
      wmpVideoId,
    ]);

    const resetFsControlsTimer = useCallback(() => {
      setFsOverlayControlsVisible(true);
      if (fsHideTimerRef.current !== null) {
        window.clearTimeout(fsHideTimerRef.current);
      }
      fsHideTimerRef.current = window.setTimeout(() => {
        setFsOverlayControlsVisible(false);
      }, 2500);
    }, []);

    const enterWmpFullscreen = useCallback(() => {
      if (
        isStandby ||
        wmpCandidateQueue.length === 0 ||
        iframeUnavailable ||
        !monitorPoweredOn ||
        pcPowerPhase !== 'on'
      ) {
        return;
      }
      setIsWmpFullscreen(true);
      setFsOverlayControlsVisible(true);
      onTvFullscreenChange?.(true);
      resetFsControlsTimer();

      window.setTimeout(() => {
        const el = fsOverlayRef.current;
        if (el && typeof el.requestFullscreen === 'function') {
          el.requestFullscreen().catch(() => {
            // Graceful iOS / embedded fallback uses fixed 100vw x 100dvh portal
          });
        }
      }, 20);
    }, [
      isStandby,
      wmpCandidateQueue.length,
      iframeUnavailable,
      monitorPoweredOn,
      pcPowerPhase,
      onTvFullscreenChange,
      resetFsControlsTimer,
    ]);

    const exitWmpFullscreen = useCallback(() => {
      if (fsHideTimerRef.current !== null) {
        window.clearTimeout(fsHideTimerRef.current);
        fsHideTimerRef.current = null;
      }

      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }

      setIsWmpFullscreen((wasFs) => {
        if (wasFs) {
          onTvFullscreenChange?.(false);
        }
        return false;
      });
    }, [onTvFullscreenChange]);

    useEffect(() => {
      setIframeUnavailable(false);
    }, [track.id, wmpVideoId, mediaPlayerOpen]);

    useEffect(() => {
      if (
        (!monitorPoweredOn ||
          pcPowerPhase !== 'on' ||
          bsodPhase !== 'none' ||
          !mediaPlayerOpen) &&
        isWmpFullscreen
      ) {
        exitWmpFullscreen();
      }
    }, [
      monitorPoweredOn,
      pcPowerPhase,
      bsodPhase,
      mediaPlayerOpen,
      isWmpFullscreen,
      exitWmpFullscreen,
    ]);

    useEffect(() => {
      if (!isWmpFullscreen) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          exitWmpFullscreen();
        }
      };
      const onFsChange = () => {
        if (!document.fullscreenElement) {
          exitWmpFullscreen();
        }
      };
      window.addEventListener('keydown', onKeyDown);
      document.addEventListener('fullscreenchange', onFsChange);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('fullscreenchange', onFsChange);
      };
    }, [isWmpFullscreen, exitWmpFullscreen]);

    useEffect(() => {
      return () => {
        if (fsHideTimerRef.current !== null) {
          window.clearTimeout(fsHideTimerRef.current);
        }
      };
    }, []);

    const triggerOsdToast = (msg: string) => {
      setOsdBanner(msg);
      window.setTimeout(() => {
        setOsdBanner((cur) => (cur === msg ? null : cur));
      }, 1700);
    };

    const handleToggleMute = () => {
      if (volume > 0.01) {
        setMutedVolBackup(volume);
        onChangeVolume(0);
      } else {
        onChangeVolume(mutedVolBackup > 0.05 ? mutedVolBackup : 0.75);
      }
    };

    const launchMediaPlayer = useCallback(() => {
      setMediaPlayerMinimized(false);
      setActiveCrtWindow('media-player');
      onOpenMediaPlayer();
    }, [onOpenMediaPlayer]);

    const launchMyComputer = useCallback(() => {
      setMyComputerOpen(true);
      setMyComputerMinimized(false);
      setActiveCrtWindow('my-computer');
    }, []);

    const closeAllMenus = () => {
      setStartMenuOpen(false);
      setProgramsOpen(false);
      setAccessoriesOpen(false);
      setEntertainmentOpen(false);
    };

    const desktopIcons = [
      {
        id: 'my-computer',
        label: 'My Computer',
        svg: <PixelMyComputerIcon />,
        action: launchMyComputer,
      },
      {
        id: 'recycle-bin',
        label: 'Recycle Bin',
        svg: <PixelRecycleBinIcon />,
        action: () => triggerOsdToast('Recycle Bin (0 objects)'),
      },
      {
        id: 'winamp-icon',
        label: 'Winamp',
        svg: <PixelWinampIcon />,
        action: () => {
          setWinampOpen(true);
          setWinampMinimized(false);
          setActiveCrtWindow('winamp');
        },
      },
      {
        id: 'media-player',
        label: 'Media Player',
        svg: <PixelMediaPlayerIcon />,
        action: launchMediaPlayer,
      },
      {
        id: 'load-spotify',
        label: 'Load Spotify',
        svg: <PixelLoadSpotifyShortcutIcon />,
        action: () => onOpenSpotifyModal(),
      },
      {
        id: 'my-music',
        label: 'My Music',
        svg: <PixelMyMusicFolderIcon />,
        action: () => onFocusPlaylistModule(),
      },
    ];

    const isBooting = monitorPoweredOn && bootStage !== 'desktop' && bootStage !== 'off';

    // Virtualization calculation for playlist drives exceeding 150 tracks
    const folderTracks = activeExplorerDrive?.tracks ?? [];
    const useFolderVirtualization = folderTracks.length > VIRTUAL_FOLDER_THRESHOLD;
    const folderColumns = compact ? 3 : 4;
    const totalFolderRows = Math.ceil(folderTracks.length / folderColumns);
    const startFolderRow = useFolderVirtualization
      ? Math.max(0, Math.floor(explorerScrollTop / VIRTUAL_ROW_HEIGHT_PX) - 2)
      : 0;
    const endFolderRow = useFolderVirtualization
      ? Math.min(totalFolderRows, startFolderRow + 10)
      : totalFolderRows;
    const visibleFolderSlice = useFolderVirtualization
      ? folderTracks.slice(startFolderRow * folderColumns, endFolderRow * folderColumns)
      : folderTracks;

    return (
      <div
        id="dell-1998-crt-assembly"
        data-testid="dell-1998-crt-assembly"
        className="pcw-crt-monitor-housing relative flex flex-col items-center justify-end"
      >
        {/* Main Putty-Beige CRT Housing */}
        <div
          className={`pcw-beige-abs-shell w-full flex-1 min-h-0 ${
            compact
              ? 'p-[6px] pb-[4px] rounded-[7px]'
              : 'p-[10px] sm:p-[12px] pb-[7px] rounded-[10px]'
          } flex flex-col justify-between overflow-hidden`}
        >
          <div className="pcw-beige-abs-grain absolute inset-0 rounded-[inherit]" />

          {/* Stepped Inward-Sloping Bezel + Dark Charcoal Tube Gasket */}
          <div
            className={`pcw-crt-bezel-step relative z-10 flex-1 min-h-0 w-full ${
              compact ? 'p-[3px] rounded-[5px]' : 'p-[5px] rounded-[6px]'
            } flex flex-col items-stretch justify-stretch`}
          >
            <div className="pcw-crt-gasket relative flex-1 w-full h-full min-h-0 rounded-[5px] overflow-hidden">
              {/* PART 1.3: Zero-Black-Bar Full-Fill Win98 CRT Glass Screen (position: absolute; inset: 0) */}
              <div
                data-testid="pcw-crt-glass-screen"
                data-boot-stage={bootStage}
                data-monitor-powered={monitorPoweredOn ? 'true' : 'false'}
                data-pc-power-phase={pcPowerPhase}
                data-bsod-phase={bsodPhase}
                onPointerDown={() => setCursorGuideDismissed(true)}
                onMouseMove={() => {
                  if (Date.now() > cursorArmTimeRef.current) {
                    setCursorGuideDismissed(true);
                  }
                }}
                onClick={() => {
                  setCursorGuideDismissed(true);
                  if (bsodPhase === 'bsod') {
                    onSkipBsod?.();
                    return;
                  }
                  if (isBooting) {
                    onSkipBoot();
                    return;
                  }
                  setSelectedIconId(null);
                  if (startMenuOpen) {
                    closeAllMenus();
                  }
                }}
                className="pcw-crt-glass-screen bg-[#008080]"
              >
                <div
                  className={`relative w-full h-full flex flex-col justify-between ${
                    monitorPowerTransition === 'collapsing'
                      ? 'pcw-crt-power-collapse'
                      : monitorPowerTransition === 'expanding'
                        ? 'pcw-crt-power-expand'
                        : ''
                  }`}
                >
                  {!monitorPoweredOn || pcPowerPhase === 'off' ? (
                    <div
                      aria-label="Monitor Standby"
                      style={{
                        background:
                          'radial-gradient(ellipse 90% 80% at 45% 35%, #1A1E22 0%, #101214 68%, #0A0C0D 100%)',
                      }}
                      className="w-full h-full"
                    />
                  ) : bsodPhase === 'bsod' ? (
                    /* Authentic Windows 98 #0000AA Blue Screen of Death inside 4:3 CRT */
                    <div
                      data-testid="win98-bsod-screen"
                      style={{
                        backgroundColor: '#0000AA',
                        fontFamily: "'Lucida Console', 'Courier New', monospace",
                      }}
                      className="w-full h-full p-[6%] flex flex-col items-center justify-center text-white cursor-pointer select-none"
                      title="Click screen or press any key to restart Windows 98"
                    >
                      <div className="bg-[#AAAAAA] text-[#0000AA] px-2 py-[1px] font-bold text-[clamp(7.5px,3.2cqh,11px)] mb-[4cqh]">
                        Windows
                      </div>
                      <div className="w-full text-[clamp(6.8px,2.8cqh,10px)] leading-[1.35] space-y-[2.5cqh] text-left">
                        <p>
                          A fatal exception 0E has occurred at 0028:C0011E36 in VXD VMM(01) +
                          00010E36. The current application will be terminated.
                        </p>
                        <ul className="space-y-[1.2cqh] pl-1">
                          <li>* Press any key to terminate the current application.</li>
                          <li>
                            * Press CTRL+ALT+DEL again to restart your computer. You will lose
                            any unsaved information in all applications.
                          </li>
                        </ul>
                        <p className="pt-[2cqh] text-center">
                          Press any key or click screen to restart
                          <span className="animate-pulse">_</span>
                        </p>
                      </div>
                    </div>
                  ) : bsodPhase === 'black-flash' ? (
                    <div
                      data-testid="win98-bsod-black-flash"
                      className="w-full h-full bg-[#000000]"
                    />
                  ) : pcPowerPhase === 'shutting-down' ? (
                    /* Classic Windows 98 Shutdown Cloud Screen */
                    <div
                      data-testid="win98-shutdown-cloud"
                      style={{
                        background:
                          'linear-gradient(180deg, #5B9BD5 0%, #83B8E8 52%, #A7D3F5 100%)',
                      }}
                      className="relative w-full h-full flex flex-col justify-between overflow-hidden select-none"
                    >
                      <div
                        aria-hidden="true"
                        style={{
                          background:
                            'radial-gradient(ellipse 65% 42% at 22% 72%, rgba(255,255,255,0.68), transparent 72%), radial-gradient(ellipse 75% 48% at 74% 66%, rgba(255,255,255,0.75), transparent 70%)',
                        }}
                        className="absolute inset-0 pointer-events-none"
                      />
                      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-[8%] text-center">
                        <p
                          style={{ textShadow: '1px 1px 0 rgba(255,255,255,0.65)' }}
                          className="font-sans text-[clamp(13px,6.5cqh,22px)] font-black tracking-tight text-[#0F172A] leading-tight mb-[2cqh]"
                        >
                          Windows<span className="text-[#1D4ED8] ml-[0.12em]">98</span>
                        </p>
                        <p className="font-sans text-[clamp(8.5px,3.6cqh,12.5px)] font-bold text-[#0F172A]">
                          Windows is shutting down...
                        </p>
                      </div>
                    </div>
                  ) : pcPowerPhase === 'safe-to-turn-off' ? (
                    /* Classic Black & Amber Windows 98 Safe-to-Turn-Off Screen */
                    <div
                      data-testid="win98-safe-to-turn-off"
                      className="w-full h-full bg-[#000000] flex items-center justify-center px-[10%] text-center select-none"
                    >
                      <p className="font-sans text-[clamp(10px,4.5cqh,16px)] font-bold text-[#E67E22] leading-snug">
                        It is now safe to turn off
                        <br />
                        your computer.
                      </p>
                    </div>
                  ) : bootStage === 'warmup' ? (
                    /* Stage 1 (0-280ms): Horizontal CRT Cathode-Ray Expansion */
                    <div
                      data-testid="win98-boot-warmup"
                      className="w-full h-full bg-[#000000] flex items-center justify-center cursor-pointer"
                      title="Click to skip Windows 98 startup"
                    >
                      <div className="pcw-crt-warmup-beam w-full h-full bg-gradient-to-b from-black via-white/90 to-black" />
                    </div>
                  ) : bootStage === 'bios' ? (
                    /* Stage 2 (280-650ms): Monochrome Dell BIOS / DOS Flash */
                    <div
                      data-testid="win98-boot-bios"
                      className="w-full h-full bg-[#000000] p-[5%] font-mono text-[clamp(7.5px,3.2cqh,11.5px)] leading-[1.38] text-[#E5E7EB] cursor-pointer"
                      title="Click to skip Windows 98 startup"
                    >
                      <p className="text-white font-bold">Dell System BIOS vA09 (1998)</p>
                      <p>Pentium(R) II Processor 350MHz</p>
                      <p>64MB System RAM ......... OK</p>
                      <p className="mt-[2cqh]">Detecting Pri Master ... QUANTUM 6.4GB</p>
                      <p className="mt-[3cqh] text-[#D1D5DB]">
                        Starting Windows 98<span className="animate-pulse">_</span>
                      </p>
                    </div>
                  ) : bootStage === 'splash' ? (
                    /* Stage 3 (650-2250ms): Classic Windows 98 Cloud Splash Screen */
                    <div
                      data-testid="win98-boot-splash"
                      style={{
                        background:
                          'linear-gradient(180deg, #5B9BD5 0%, #83B8E8 52%, #A7D3F5 100%)',
                      }}
                      className="relative w-full h-full flex flex-col justify-between overflow-hidden cursor-pointer select-none"
                      title="Click to skip Windows 98 startup"
                    >
                      <div
                        aria-hidden="true"
                        style={{
                          background:
                            'radial-gradient(ellipse 65% 42% at 22% 72%, rgba(255,255,255,0.68), transparent 72%), radial-gradient(ellipse 75% 48% at 74% 66%, rgba(255,255,255,0.75), transparent 70%), radial-gradient(ellipse 55% 35% at 48% 30%, rgba(255,255,255,0.38), transparent 70%)',
                        }}
                        className="absolute inset-0 pointer-events-none"
                      />

                      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-[8%]">
                        <div className="flex items-center gap-[3cqw] mb-[2.5cqh]">
                          <div
                            className="grid grid-cols-3 gap-[1.5px] opacity-85"
                            aria-hidden="true"
                          >
                            <span className="w-[3px] h-[3px] bg-white/80" />
                            <span className="w-[3px] h-[3px] bg-[#EF4444]" />
                            <span className="w-[3px] h-[3px] bg-[#22C55E]" />
                            <span className="w-[3px] h-[3px] bg-transparent" />
                            <span className="w-[3px] h-[3px] bg-[#3B82F6]" />
                            <span className="w-[3px] h-[3px] bg-[#FACC15]" />
                          </div>
                          <svg
                            viewBox="0 0 28 24"
                            className="w-[14cqw] h-auto drop-shadow-[1px_2px_0_rgba(0,0,0,0.3)]"
                          >
                            <path
                              d="M2,4 Q8,1 13,4 L11,11 Q6,9 1,11 Z"
                              fill="#E63946"
                              stroke="#111"
                              strokeWidth="1"
                            />
                            <path
                              d="M15,4 Q21,6 26,3 L24,10 Q19,12 13,11 Z"
                              fill="#2ECC71"
                              stroke="#111"
                              strokeWidth="1"
                            />
                            <path
                              d="M1,13 Q6,11 11,13 L9,20 Q4,18 0,20 Z"
                              fill="#3B82F6"
                              stroke="#111"
                              strokeWidth="1"
                            />
                            <path
                              d="M13,13 Q19,14 24,12 L22,19 Q17,21 11,20 Z"
                              fill="#FACC15"
                              stroke="#111"
                              strokeWidth="1"
                            />
                          </svg>
                        </div>
                        <p className="font-sans text-[clamp(8px,3.2cqh,11px)] font-semibold text-[#111827] tracking-tight leading-none">
                          Microsoft<sup className="text-[0.65em]">®</sup>
                        </p>
                        <p
                          style={{ textShadow: '1px 1px 0 rgba(255,255,255,0.65)' }}
                          className="font-sans text-[clamp(14px,7.5cqh,26px)] font-black tracking-tight text-[#0F172A] leading-[1.05]"
                        >
                          Windows<span className="text-[#1D4ED8] ml-[0.12em]">98</span>
                        </p>
                      </div>

                      <div className="relative z-10 w-full h-[5cqh] min-h-[7px] max-h-[12px] border-t border-white/60 pcw-win98-boot-bar shrink-0" />
                    </div>
                  ) : bootStage === 'teal-wait' ? (
                    /* Stage 4 (2250-2450ms): Teal Desktop + Arrow/Hourglass Wait Cursor */
                    <div
                      data-testid="win98-boot-teal-wait"
                      className="w-full h-full bg-[#008080] flex items-center justify-center cursor-wait"
                      title="Click to finish loading"
                    >
                      <Win98HourglassCursor />
                    </div>
                  ) : (
                    /* PART 1.3 & PART 2: Full-Fill Windows 98 Desktop with Live Album Art Wallpaper */
                    <div
                      id="win98-desktop"
                      data-testid="win98-desktop"
                      style={{
                        width: '100%',
                        height: '100%',
                        position: 'absolute',
                        inset: 0,
                        backgroundColor: '#008080',
                      }}
                      className="flex flex-col justify-between overflow-hidden"
                    >
                      {/* Desktop Work Area Above Taskbar */}
                      <div
                        ref={desktopAreaRef}
                        className="relative flex-1 min-h-0 w-full bg-[#008080] overflow-hidden"
                      >
                        {/* Hidden probe image to detect broken artwork URLs and fall back to #008080 teal */}
                        {activeArtworkUrl && (
                          <img
                            src={activeArtworkUrl}
                            alt=""
                            aria-hidden="true"
                            className="hidden"
                            onLoad={() => {
                              if (wallpaperErrorUrl === activeArtworkUrl) {
                                setWallpaperErrorUrl(null);
                              }
                            }}
                            onError={() => setWallpaperErrorUrl(activeArtworkUrl)}
                          />
                        )}

                        {/* PART 2.1: Live Album Art Wallpaper Layer (z-index: 1, 300ms crossfade) */}
                        <div
                          id="win98-desktop-wallpaper"
                          data-testid="win98-desktop-wallpaper"
                          data-has-wallpaper={hasValidWallpaper ? 'true' : 'false'}
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            zIndex: 1,
                            backgroundImage: hasValidWallpaper
                              ? `url("${activeArtworkUrl}")`
                              : 'none',
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                            backgroundRepeat: 'no-repeat',
                            opacity: hasValidWallpaper ? 1 : 0,
                            transition: 'opacity 300ms ease',
                          }}
                          className="pointer-events-none"
                        />

                        {/* PART 2.1: Subtle Dark Atmospheric Scrim (rgba(0, 0, 0, 0.22)) Over Wallpaper */}
                        <div
                          id="win98-desktop-scrim"
                          data-testid="win98-desktop-scrim"
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            zIndex: 2,
                            backgroundColor: hasValidWallpaper
                              ? 'rgba(0, 0, 0, 0.22)'
                              : 'transparent',
                            transition: 'background-color 300ms ease',
                          }}
                          className="pointer-events-none"
                        />

                        {/* Left-Rail Pixel-Art Desktop Icon Grid (z-index: 10) */}
                        <div
                          id="win98-desktop-icons"
                          data-testid="win98-desktop-icons"
                          className="pcw-win98-icon-grid"
                        >
                          {desktopIcons.map((deskIcon) => {
                            const isSelected = selectedIconId === deskIcon.id;
                            return (
                              <button
                                key={deskIcon.id}
                                type="button"
                                data-testid={`win98-icon-${deskIcon.id}`}
                                data-selected={isSelected ? 'true' : 'false'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedIconId(deskIcon.id);
                                  deskIcon.action();
                                }}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedIconId(deskIcon.id);
                                  deskIcon.action();
                                }}
                                onPointerUp={(e) => {
                                  if (e.pointerType === 'touch') {
                                    e.stopPropagation();
                                    setSelectedIconId(deskIcon.id);
                                    deskIcon.action();
                                  }
                                }}
                                className="pcw-win98-icon-tile focus:outline-none"
                                title={`${deskIcon.label} (Double-click to open)`}
                              >
                                <span className="pcw-win98-icon-glyph">{deskIcon.svg}</span>
                                <span className="pcw-win98-icon-label">{deskIcon.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Active Winamp 2.x Main Player Window Inside CRT */}
                        {winampOpen &&
                          !winampMinimized &&
                          !(
                            mediaPlayerOpen &&
                            !mediaPlayerMinimized &&
                            mediaPlayerMaximized
                          ) &&
                          !(myComputerOpen && !myComputerMinimized && myComputerMaximized) && (
                            <div
                              id="crt-winamp-main-window"
                              data-testid="crt-winamp-main-window"
                              data-no-drawer-swipe="true"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveCrtWindow('winamp');
                              }}
                              style={{
                                left: '24%',
                                right: '2.5%',
                                top: '7%',
                                zIndex: activeCrtWindow === 'winamp' ? 36 : 22,
                              }}
                              className="pcw-winamp-chassis absolute p-[1.5cqh] rounded-[1px]"
                            >
                              {/* Classic Winamp Titlebar */}
                              <div className="flex items-center gap-1 h-[4.5cqh] min-h-[10px] mb-[1.2cqh]">
                                <span className="w-[5px] h-[5px] bg-[#E6C245] border border-[#0E1016]" />
                                <span className="flex-1 h-[5px] pcw-winamp-ridges" />
                                <span className="font-mono text-[clamp(6.5px,2.8cqh,8.5px)] font-bold tracking-[0.14em] text-[#E6C245]">
                                  WINAMP
                                </span>
                                <span className="flex-1 h-[5px] pcw-winamp-ridges" />
                                <div className="flex items-center gap-[2px]">
                                  <button
                                    type="button"
                                    aria-label="Minimize Winamp"
                                    onClick={() => setWinampMinimized(true)}
                                    className="w-[9px] h-[9px] bg-[#3A3D4D] border border-[#65697D] text-[7px] leading-none text-white flex items-center justify-center cursor-pointer"
                                  >
                                    _
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Toggle Visualizer"
                                    onClick={() => setVisualizerOpen((v) => !v)}
                                    className="w-[9px] h-[9px] bg-[#3A3D4D] border border-[#65697D] text-[7px] leading-none text-white flex items-center justify-center cursor-pointer"
                                  >
                                    =
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Close Winamp"
                                    onClick={() => {
                                      setWinampOpen(false);
                                      setWinampMinimized(false);
                                    }}
                                    className="w-[9px] h-[9px] bg-[#3A3D4D] border border-[#65697D] text-[7px] leading-none text-white flex items-center justify-center cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </div>
                              </div>

                              {/* LCD Readout Bay */}
                              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-[1.5cqw] mb-[1.4cqh]">
                                <div className="flex flex-col gap-[2px]">
                                  <button
                                    type="button"
                                    onClick={() => setRemainingTimeMode((r) => !r)}
                                    title="Click to toggle elapsed/remaining time"
                                    className="bg-[#000000] border border-[#0E1016] px-1 py-[1.5px] flex items-center gap-1 cursor-pointer"
                                  >
                                    <span className="font-mono text-[clamp(6px,2.5cqh,8px)] text-[#00FF00] leading-none">
                                      {isPlaying ? '▶' : isStandby ? '■' : '❚❚'}
                                    </span>
                                    <CrtWinampTimerReadout
                                      remainingTimeMode={remainingTimeMode}
                                      durationSec={track.durationSec}
                                    />
                                  </button>

                                  <button
                                    type="button"
                                    data-testid="winamp-spectrum-box"
                                    onClick={() =>
                                      setAnalyzerMode((m) =>
                                        m === 'spectrum' ? 'oscilloscope' : 'spectrum'
                                      )
                                    }
                                    title="Click to toggle Spectrum / Oscilloscope"
                                    className="w-[21cqw] max-w-[82px] h-[7.5cqh] min-h-[15px] max-h-[22px] bg-[#000000] border border-[#0D0F14] px-[2px] py-[2px] flex items-end justify-between gap-[1px] cursor-pointer overflow-hidden"
                                  >
                                    <WinampAnalyzerCanvas
                                      mode={analyzerMode}
                                      isPlaying={isPlaying}
                                      isStandby={isStandby}
                                      width={80}
                                      height={20}
                                      barCount={19}
                                    />
                                  </button>
                                </div>

                                <div className="min-w-0 flex flex-col justify-between gap-[2px]">
                                  <div className="bg-[#000000] border border-[#0E1016] px-1 py-[1.5px] overflow-hidden">
                                    <div
                                      data-paused={!isPlaying ? 'true' : 'false'}
                                      className="pcw-marquee-track font-mono text-[clamp(7px,3.1cqh,9.5px)] font-bold text-[#00FF00] leading-none"
                                    >
                                      <span className="pr-4">{marqueeText}</span>
                                      <span className="pr-4" aria-hidden="true">
                                        {marqueeText}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-1 font-mono text-[clamp(6px,2.6cqh,8px)] leading-none">
                                    <div className="flex items-center gap-1">
                                      <span className="bg-[#000000] border border-[#0E1016] px-1 py-[1px] text-[#00FF00]">
                                        128
                                      </span>
                                      <span className="text-[#8E94AB]">kbps</span>
                                      <span className="bg-[#000000] border border-[#0E1016] px-1 py-[1px] text-[#00FF00]">
                                        44
                                      </span>
                                      <span className="text-[#8E94AB]">kHz</span>
                                    </div>
                                    <span className="text-[#00FF00] font-bold">stereo</span>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    <input
                                      type="range"
                                      aria-label="Winamp Volume"
                                      min={0}
                                      max={100}
                                      value={Math.round(volume * 100)}
                                      onChange={(e) =>
                                        onChangeVolume(Number(e.target.value) / 100)
                                      }
                                      style={{
                                        background:
                                          'linear-gradient(90deg, #00C83C 0%, #E6C245 65%, #D62828 100%)',
                                      }}
                                      className="flex-1 min-w-0 h-[4px] accent-[#D0D4E4] cursor-pointer"
                                    />
                                    <input
                                      type="range"
                                      aria-label="Winamp Balance"
                                      min={-50}
                                      max={50}
                                      value={balanceVal}
                                      onChange={(e) => setBalanceVal(Number(e.target.value))}
                                      className="w-[10cqw] max-w-[36px] h-[4px] bg-[#0B0D12] accent-[#D0D4E4] cursor-pointer shrink-0"
                                    />
                                  </div>
                                </div>
                              </div>

                              {/* Seek Bar */}
                              <div className="mb-[1.4cqh] flex items-center">
                                <CrtWinampSeekBar
                                  durationSec={track.durationSec}
                                  isStandby={isStandby}
                                  onSeek={onSeek}
                                />
                              </div>

                              {/* Transport Controls + SHUFFLE / REPEAT */}
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-[2px]">
                                  <button
                                    type="button"
                                    onClick={onPrevious}
                                    aria-label="Winamp Previous"
                                    className="pcw-winamp-btn w-[16px] h-[14px] flex items-center justify-center cursor-pointer"
                                  >
                                    <SkipBack className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onTogglePlay}
                                    aria-label="Winamp Play"
                                    className="pcw-winamp-btn w-[16px] h-[14px] flex items-center justify-center text-[#00FF00] cursor-pointer"
                                  >
                                    <Play className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onTogglePlay}
                                    aria-label="Winamp Pause"
                                    className="pcw-winamp-btn w-[16px] h-[14px] flex items-center justify-center cursor-pointer"
                                  >
                                    <Pause className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onStop}
                                    aria-label="Winamp Stop"
                                    className="pcw-winamp-btn w-[16px] h-[14px] flex items-center justify-center cursor-pointer"
                                  >
                                    <Square className="w-1.5 h-1.5 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onNext}
                                    aria-label="Winamp Next"
                                    className="pcw-winamp-btn w-[16px] h-[14px] flex items-center justify-center cursor-pointer"
                                  >
                                    <SkipForward className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onOpenSpotifyModal}
                                    aria-label="Open Playlist / Eject"
                                    className="pcw-winamp-btn w-[16px] h-[14px] flex items-center justify-center text-[7px] font-bold cursor-pointer"
                                  >
                                    ⏏
                                  </button>
                                </div>

                                <div className="flex items-center gap-[2px]">
                                  <button
                                    type="button"
                                    data-active={shuffleEnabled ? 'true' : 'false'}
                                    onClick={onToggleShuffle}
                                    className={`pcw-winamp-btn h-[14px] px-1 font-mono text-[clamp(6px,2.3cqh,7.5px)] font-bold cursor-pointer ${
                                      shuffleEnabled ? 'text-[#00FF00]' : 'text-[#9EA3B8]'
                                    }`}
                                  >
                                    SHUF
                                  </button>
                                  <button
                                    type="button"
                                    data-active={repeatOne ? 'true' : 'false'}
                                    onClick={onToggleRepeatOne}
                                    className={`pcw-winamp-btn h-[14px] px-1 font-mono text-[clamp(6px,2.3cqh,7.5px)] font-bold cursor-pointer ${
                                      repeatOne ? 'text-[#00FF00]' : 'text-[#9EA3B8]'
                                    }`}
                                  >
                                    REP
                                  </button>
                                </div>
                              </div>

                              {visualizerOpen && (
                                <div className="mt-1 p-1 bg-[#000000] border border-[#0E1016] flex items-center gap-1.5">
                                  {track.artworkUrl ? (
                                    <img
                                      src={track.artworkUrl}
                                      alt={track.title}
                                      className="w-5 h-5 object-cover border border-[#00FF00]/40 shrink-0"
                                    />
                                  ) : (
                                    <Disc3 className="w-4 h-4 text-[#00FF00] shrink-0" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="font-mono text-[7.5px] text-[#00FF00] truncate">
                                      MILKDROP VIS · {track.title}
                                    </p>
                                    <p className="font-mono text-[7px] text-[#E6C245] truncate">
                                      {track.artist} · {track.album}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                        {/* PART 4: Windows 98 "My Computer" File Explorer Window (C: Drive + Playlist Drives & Yellow Song Folders) */}
                        {myComputerOpen && !myComputerMinimized && (
                          <div
                            id="crt-win98-my-computer"
                            data-testid="crt-win98-my-computer"
                            data-no-drawer-swipe="true"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Backspace') {
                                e.preventDefault();
                                handleExplorerUp();
                              }
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCrtWindow('my-computer');
                            }}
                            style={
                              myComputerMaximized
                                ? {
                                    left: '0%',
                                    right: '0%',
                                    top: '0%',
                                    bottom: '0%',
                                    zIndex: activeCrtWindow === 'my-computer' ? 38 : 26,
                                  }
                                : {
                                    left: '21%',
                                    right: '2%',
                                    top: '3.5%',
                                    bottom: '3.5%',
                                    transform: `translate3d(${myComputerOffset.x}px, ${myComputerOffset.y}px, 0)`,
                                    zIndex: activeCrtWindow === 'my-computer' ? 38 : 26,
                                  }
                            }
                            className="pcw-win98-out absolute flex flex-col p-[2px] shadow-[3px_3px_0_rgba(0,0,0,0.5)] focus:outline-none"
                          >
                            {/* 4.1 Titlebar: Classic Royal-Blue-to-Cyan Gradient */}
                            <div
                              onPointerDown={(e) =>
                                startWindowDrag(e, 'my-computer', myComputerMaximized)
                              }
                              style={{
                                background: 'linear-gradient(90deg, #000080 0%, #1084D0 100%)',
                              }}
                              className="h-[clamp(14px,7.2cqh,18px)] px-1 flex items-center justify-between gap-1 shrink-0 cursor-move select-none"
                            >
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="w-[11px] h-[11px] shrink-0">
                                  {activeExplorerDrive ? (
                                    <PixelWin98HardDriveIcon
                                      isSpotify={activeExplorerDrive.kind !== 'system'}
                                    />
                                  ) : (
                                    <PixelMyComputerIcon />
                                  )}
                                </span>
                                <span
                                  data-testid="win98-explorer-title"
                                  className="font-sans text-[clamp(7.5px,3.1cqh,10px)] font-bold text-white truncate"
                                >
                                  {activeExplorerDrive
                                    ? activeExplorerDrive.title
                                    : 'My Computer'}
                                </span>
                              </div>

                              <div className="flex items-center gap-[2px] shrink-0">
                                <button
                                  type="button"
                                  aria-label="Minimize My Computer"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMyComputerMinimized(true);
                                  }}
                                  className="pcw-win98-out w-[12px] h-[11px] flex items-center justify-center font-sans text-[8px] font-bold text-black leading-none cursor-pointer"
                                >
                                  _
                                </button>
                                <button
                                  type="button"
                                  aria-label="Maximize My Computer"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMyComputerMaximized((m) => !m);
                                  }}
                                  className="pcw-win98-out w-[12px] h-[11px] flex items-center justify-center font-sans text-[8px] font-bold text-black leading-none cursor-pointer"
                                >
                                  □
                                </button>
                                <button
                                  type="button"
                                  aria-label="Close My Computer"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMyComputerOpen(false);
                                    setMyComputerMinimized(false);
                                    setMyComputerMaximized(false);
                                  }}
                                  className="pcw-win98-out w-[12px] h-[11px] flex items-center justify-center font-sans text-[8px] font-bold text-black leading-none cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            </div>

                            {/* 4.1 Menu Bar: File Edit View Go Favorites Help */}
                            <div className="px-1 py-[1px] flex items-center gap-[6px] font-sans text-[clamp(6.5px,2.6cqh,8.8px)] text-[#111111] border-b border-[#808080] shrink-0 select-none">
                              {['File', 'Edit', 'View', 'Go', 'Favorites', 'Help'].map((item) => (
                                <span key={item}>{item}</span>
                              ))}
                            </div>

                            {/* 4.1 Navigation Toolbar (Back, Forward, Up) + Address Bar */}
                            <div className="px-1 py-[2px] flex items-center gap-1 border-b border-[#808080] shrink-0">
                              <button
                                type="button"
                                data-testid="win98-explorer-back-btn"
                                disabled={explorerHistoryIdx <= 0}
                                onClick={handleExplorerBack}
                                className={`pcw-win98-out px-1.5 h-[clamp(13px,6cqh,16px)] font-sans text-[clamp(6.5px,2.5cqh,8.5px)] font-bold ${
                                  explorerHistoryIdx <= 0
                                    ? 'text-[#808080] cursor-default'
                                    : 'text-[#111111] cursor-pointer active:translate-y-[0.5px]'
                                }`}
                              >
                                ◄ Back
                              </button>
                              <button
                                type="button"
                                data-testid="win98-explorer-forward-btn"
                                disabled={explorerHistoryIdx >= explorerHistory.length - 1}
                                onClick={handleExplorerForward}
                                className={`pcw-win98-out px-1.5 h-[clamp(13px,6cqh,16px)] font-sans text-[clamp(6.5px,2.5cqh,8.5px)] font-bold ${
                                  explorerHistoryIdx >= explorerHistory.length - 1
                                    ? 'text-[#808080] cursor-default'
                                    : 'text-[#111111] cursor-pointer active:translate-y-[0.5px]'
                                }`}
                              >
                                Fwd ►
                              </button>
                              <button
                                type="button"
                                data-testid="win98-explorer-up-btn"
                                disabled={currentDriveId === null}
                                onClick={handleExplorerUp}
                                className={`pcw-win98-out px-1.5 h-[clamp(13px,6cqh,16px)] font-sans text-[clamp(6.5px,2.5cqh,8.5px)] font-bold ${
                                  currentDriveId === null
                                    ? 'text-[#808080] cursor-default'
                                    : 'text-[#111111] cursor-pointer active:translate-y-[0.5px]'
                                }`}
                              >
                                ▲ Up
                              </button>

                              {/* Recessed White Address Bar */}
                              <div className="flex-1 min-w-0 flex items-center gap-1 ml-0.5">
                                <span className="font-sans text-[clamp(6.2px,2.4cqh,8px)] text-[#333333] shrink-0">
                                  Address
                                </span>
                                <div
                                  data-testid="win98-explorer-address"
                                  className="pcw-win98-in flex-1 min-w-0 bg-[#FFFFFF] px-1 py-[1px] font-sans text-[clamp(6.5px,2.5cqh,8.5px)] text-[#111111] truncate"
                                >
                                  {formatWin98ExplorerAddress(activeExplorerDrive)}
                                </div>
                              </div>
                            </div>

                            {/* 4.2 & 4.3 White Scrollable Content Area (#FFFFFF) */}
                            <div
                              data-testid="win98-explorer-content"
                              onScroll={(e) => setExplorerScrollTop(e.currentTarget.scrollTop)}
                              className="pcw-win98-in flex-1 min-h-0 bg-[#FFFFFF] overflow-y-auto p-1.5"
                            >
                              {!activeExplorerDrive ? (
                                /* Root Drive Grid: Local Disk (C:) + Loaded Spotify Playlist Drives (D:, E:, ...) */
                                <div
                                  data-testid="win98-explorer-drives-grid"
                                  className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-start"
                                >
                                  {explorerDrives.map((drive) => {
                                    const isSelected = selectedExplorerItemId === drive.id;
                                    return (
                                      <button
                                        key={drive.id}
                                        type="button"
                                        data-testid={`win98-drive-${drive.driveLetter.replace(':', '').toLowerCase()}`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedExplorerItemId(drive.id);
                                          if (drive.kind === 'load-spotify') {
                                            onOpenSpotifyModal();
                                          } else {
                                            navigateExplorerTo(drive.id);
                                          }
                                        }}
                                        className={`group p-1 rounded-[1px] flex flex-col items-center text-center cursor-pointer focus:outline-none ${
                                          isSelected
                                            ? 'bg-[#000080] text-white'
                                            : 'hover:bg-[#E0E8F8] text-[#111111]'
                                        }`}
                                        title={`${drive.title} — ${drive.subtitle}`}
                                      >
                                        <span className="w-[26px] h-[22px] mb-0.5 shrink-0">
                                          <PixelWin98HardDriveIcon
                                            isSpotify={drive.kind !== 'system'}
                                          />
                                        </span>
                                        <span
                                          className={`font-sans text-[clamp(7px,2.7cqh,9.5px)] font-bold leading-tight line-clamp-2 ${
                                            isSelected ? 'text-white' : 'text-[#111111]'
                                          }`}
                                        >
                                          {drive.title}
                                        </span>
                                        <span
                                          className={`font-sans text-[clamp(6px,2.2cqh,8px)] leading-tight mt-[1px] truncate max-w-full ${
                                            isSelected ? 'text-[#DCE6FF]' : 'text-[#666666]'
                                          }`}
                                        >
                                          {drive.subtitle}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : activeExplorerDrive.kind === 'system' ? (
                                /* Local Disk (C:) System Folders: Windows, Program Files, Winamp */
                                <div
                                  data-testid="win98-c-drive-folders"
                                  className="grid grid-cols-3 gap-2 items-start"
                                >
                                  {WIN98_C_DRIVE_SYSTEM_FOLDERS.map((sysFolder) => {
                                    const isSelected = selectedExplorerItemId === sysFolder.id;
                                    return (
                                      <button
                                        key={sysFolder.id}
                                        type="button"
                                        data-testid={`win98-sys-folder-${sysFolder.id}`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedExplorerItemId(sysFolder.id);
                                          if (sysFolder.id === 'c-winamp') {
                                            setWinampOpen(true);
                                            setWinampMinimized(false);
                                            setActiveCrtWindow('winamp');
                                          } else {
                                            triggerOsdToast(
                                              `C:\\${sysFolder.name} (${sysFolder.subtitle})`
                                            );
                                          }
                                        }}
                                        className={`p-1 rounded-[1px] flex flex-col items-center text-center cursor-pointer focus:outline-none ${
                                          isSelected
                                            ? 'bg-[#000080] text-white'
                                            : 'hover:bg-[#E0E8F8] text-[#111111]'
                                        }`}
                                      >
                                        <span className="w-[22px] h-[20px] mb-0.5 shrink-0">
                                          <PixelWin98YellowFolderIcon />
                                        </span>
                                        <span className="font-sans text-[clamp(7px,2.6cqh,9px)] font-semibold leading-tight truncate max-w-full">
                                          {sysFolder.name}
                                        </span>
                                        <span
                                          className={`font-sans text-[clamp(5.8px,2.1cqh,7.5px)] truncate max-w-full ${
                                            isSelected ? 'text-[#DCE6FF]' : 'text-[#666666]'
                                          }`}
                                        >
                                          {sysFolder.subtitle}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                /* 4.3 Playlist Drive (D:, E:, ...): Authentic Yellow Windows 98 Song Folders */
                                <div
                                  data-testid="win98-playlist-song-folders"
                                  style={
                                    useFolderVirtualization
                                      ? {
                                          height: `${totalFolderRows * VIRTUAL_ROW_HEIGHT_PX}px`,
                                          position: 'relative',
                                        }
                                      : undefined
                                  }
                                >
                                  <div
                                    style={
                                      useFolderVirtualization
                                        ? {
                                            position: 'absolute',
                                            top: `${startFolderRow * VIRTUAL_ROW_HEIGHT_PX}px`,
                                            left: 0,
                                            right: 0,
                                          }
                                        : undefined
                                    }
                                    className={`grid ${
                                      compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-4'
                                    } gap-1.5 items-start`}
                                  >
                                    {visibleFolderSlice.map((song, localIdx) => {
                                      const globalIdx =
                                        startFolderRow * folderColumns + localIdx;
                                      const isNowPlaying = song.id === track.id;
                                      const isSelected =
                                        selectedExplorerItemId === song.id || isNowPlaying;
                                      const folderLabel = formatWin98SongFolderLabel(
                                        globalIdx,
                                        song.title
                                      );
                                      return (
                                        <button
                                          key={song.id}
                                          type="button"
                                          data-testid={`win98-song-folder-${globalIdx}`}
                                          data-track-id={song.id}
                                          data-now-playing={isNowPlaying ? 'true' : 'false'}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setSelectedExplorerItemId(song.id);
                                            if (
                                              activeExplorerDrive.playlistId &&
                                              activeExplorerDrive.playlistId !==
                                                'active-playlist'
                                            ) {
                                              onSelectPlaylist?.(activeExplorerDrive.playlistId);
                                            }
                                            onSelectTrack?.(song.id);
                                          }}
                                          title={`${folderLabel} — ${song.artist}`}
                                          className={`relative p-1 rounded-[1px] flex flex-col items-center text-center cursor-pointer focus:outline-none ${
                                            isSelected
                                              ? 'bg-[#000080] text-white outline-1 outline-dotted outline-[#FFFF00]'
                                              : 'hover:bg-[#E0E8F8] text-[#111111]'
                                          }`}
                                        >
                                          <div className="relative w-[22px] h-[19px] mb-0.5 shrink-0">
                                            <PixelWin98YellowFolderIcon
                                              isPlayingTrack={isNowPlaying}
                                            />
                                            {isNowPlaying && (
                                              <span
                                                data-testid="win98-folder-now-playing-badge"
                                                className="absolute -top-1 -right-1.5 px-[2px] bg-[#00FF00] text-[#000000] font-mono text-[6.5px] font-black leading-none rounded-[1px] shadow-sm"
                                              >
                                                ♪
                                              </span>
                                            )}
                                          </div>
                                          <span className="w-full font-sans text-[clamp(6.5px,2.4cqh,8.5px)] leading-tight truncate">
                                            {folderLabel}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* 4.1 Sunken Status Bar */}
                            <div
                              data-testid="win98-explorer-status"
                              className="pcw-win98-in mt-[2px] px-1.5 py-[1px] font-sans text-[clamp(6.2px,2.4cqh,8.2px)] text-[#111111] flex items-center justify-between shrink-0"
                            >
                              <span className="truncate">
                                {formatWin98ExplorerStatusText(
                                  activeExplorerDrive,
                                  explorerDrives.length
                                )}
                              </span>
                              <span className="text-[#555555] shrink-0">My Computer</span>
                            </div>
                          </div>
                        )}

                        {/* PART 3: Windows Media Player 6.4 Window (z-index: 40, explicit non-zero portal target slot) */}
                        {mediaPlayerOpen && !mediaPlayerMinimized && (
                          <div
                            id="crt-windows-media-player"
                            data-testid="crt-windows-media-player"
                            data-no-drawer-swipe="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCrtWindow('media-player');
                            }}
                            style={
                              mediaPlayerMaximized
                                ? {
                                    left: '0%',
                                    right: '0%',
                                    top: '0%',
                                    bottom: '0%',
                                    zIndex: 40,
                                  }
                                : {
                                    left: '22%',
                                    right: '2%',
                                    top: '3%',
                                    bottom: '3%',
                                    transform: `translate3d(${mediaPlayerOffset.x}px, ${mediaPlayerOffset.y}px, 0)`,
                                    zIndex: 40,
                                  }
                            }
                            className="pcw-win98-out absolute flex flex-col p-[2px] shadow-[3px_3px_0_rgba(0,0,0,0.5)]"
                          >
                            {/* Titlebar: #000080 -> #1084D0 (Draggable) */}
                            <div
                              onPointerDown={(e) =>
                                startWindowDrag(e, 'media-player', mediaPlayerMaximized)
                              }
                              style={{
                                background: 'linear-gradient(90deg, #000080 0%, #1084D0 100%)',
                              }}
                              className="h-[clamp(14px,7.5cqh,18px)] px-1 flex items-center justify-between gap-1 shrink-0 cursor-move select-none"
                            >
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="w-[11px] h-[11px] shrink-0">
                                  <PixelMediaPlayerIcon />
                                </span>
                                <span className="font-sans text-[clamp(7.5px,3.2cqh,10px)] font-bold text-white truncate">
                                  Media Player - [{isStandby ? 'Ready' : track.title}]
                                </span>
                              </div>
                              <div className="flex items-center gap-[2px] shrink-0">
                                <button
                                  type="button"
                                  aria-label="Minimize Media Player"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMediaPlayerMinimized(true);
                                    window.dispatchEvent(new CustomEvent('yt-portal-sync'));
                                  }}
                                  className="pcw-win98-out w-[12px] h-[11px] flex items-center justify-center font-sans text-[8px] font-bold text-black leading-none cursor-pointer"
                                >
                                  _
                                </button>
                                <button
                                  type="button"
                                  aria-label="Maximize Media Player"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMediaPlayerMaximized((m) => !m);
                                    window.setTimeout(() => {
                                      window.dispatchEvent(new CustomEvent('yt-portal-sync'));
                                    }, 20);
                                  }}
                                  className="pcw-win98-out w-[12px] h-[11px] flex items-center justify-center font-sans text-[8px] font-bold text-black leading-none cursor-pointer"
                                >
                                  □
                                </button>
                                <button
                                  type="button"
                                  aria-label="Close Media Player"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMediaPlayerMaximized(false);
                                    setMediaPlayerMinimized(false);
                                    onCloseMediaPlayer();
                                  }}
                                  className="pcw-win98-out w-[12px] h-[11px] flex items-center justify-center font-sans text-[8px] font-bold text-black leading-none cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            </div>

                            {/* Classic WMP 6.4 Menu Strip */}
                            <div className="px-1 py-[1px] flex items-center gap-[5px] font-sans text-[clamp(6.5px,2.7cqh,9px)] text-[#111111] border-b border-[#808080] shrink-0">
                              {['File', 'View', 'Play', 'Favorites', 'Go', 'Help'].map(
                                (menuItem) => (
                                  <span key={menuItem} className="select-none">
                                    {menuItem}
                                  </span>
                                )
                              )}
                            </div>

                            {/* PART 3.1.1: Explicit Non-Zero Portal Target Slot Inside Media Player */}
                            <div
                              data-testid="wmp-video-viewport"
                              style={{
                                border: '2px inset #808080',
                                flex: 1,
                                width: '100%',
                                minHeight: compact ? '76px' : '110px',
                                position: 'relative',
                                background: '#000000',
                                overflow: 'hidden',
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                const now = Date.now();
                                if (now - lastWmpTapMsRef.current <= 300) {
                                  lastWmpTapMsRef.current = 0;
                                  enterWmpFullscreen();
                                  return;
                                }
                                lastWmpTapMsRef.current = now;
                                if (!isStandby) onTogglePlay();
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                enterWmpFullscreen();
                              }}
                              title="Double-click video for full-screen playback"
                              className="cursor-pointer flex items-center justify-center"
                            >
                              {/* Always-mounted portal target slot so useYouTubeVideoSlot ref is always live */}
                              {!isWmpFullscreen && (
                                <div
                                  ref={wmpVideoSlotRef}
                                  id="wmp-video-portal-slot"
                                  data-testid="wmp-video-portal-slot"
                                  style={{
                                    width: '100%',
                                    height: '100%',
                                    minHeight: compact ? '76px' : '110px',
                                    position: 'absolute',
                                    inset: 0,
                                    background: '#000000',
                                    overflow: 'hidden',
                                  }}
                                  className="pointer-events-none"
                                />
                              )}

                              {/* Click Shield preventing YouTube hover overlays from intercepting double-click */}
                              <div className="absolute inset-0 z-10" aria-hidden="true" />

                              {/* PART 3.1.4: Embed-Restricted / Buffering / Standby Animated Album-Art Visualizer Fallback */}
                              {(isStandby || iframeUnavailable || isResolvingVideo) && (
                                <div
                                  data-testid="wmp-video-fallback-visualizer"
                                  className="relative z-15 w-full h-full flex flex-col items-center justify-center text-center px-2 pointer-events-none"
                                >
                                  {(track.tvFrames?.[0]?.imageUrl || track.artworkUrl) &&
                                    !isStandby && (
                                      <img
                                        src={track.tvFrames?.[0]?.imageUrl || track.artworkUrl}
                                        alt={track.title}
                                        className="absolute inset-0 w-full h-full object-cover opacity-55"
                                      />
                                    )}
                                  <div className="relative z-10 flex flex-col items-center gap-1">
                                    <span className="w-[20px] h-[20px]">
                                      <PixelMediaPlayerIcon />
                                    </span>
                                    <span className="font-mono text-[clamp(6.8px,2.7cqh,9.5px)] text-[#00FF00] bg-black/80 px-1.5 py-0.5 border border-[#00FF00]/40">
                                      {isStandby
                                        ? 'LOAD PLAYLIST TO PLAY VIDEO'
                                        : isResolvingVideo
                                          ? 'CONNECTING VIDEO STREAM...'
                                          : `${track.title} — ${track.artist}`}
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Authentic WMP 6.4 Seek Bar & Transport Footer */}
                            <div className="pt-[2px] flex flex-col gap-[2px] shrink-0">
                              <div className="flex items-center gap-1 px-0.5">
                                <CrtWmpSeekBar
                                  durationSec={track.durationSec}
                                  isStandby={isStandby}
                                  onSeek={onSeek}
                                />
                              </div>

                              <div className="flex items-center justify-between gap-1 px-0.5">
                                <div className="flex items-center gap-[1.5px]">
                                  <button
                                    type="button"
                                    onClick={onTogglePlay}
                                    aria-label="WMP Play"
                                    className="pcw-win98-out w-[15px] h-[14px] flex items-center justify-center text-[#111] cursor-pointer"
                                  >
                                    <Play className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onTogglePlay}
                                    aria-label="WMP Pause"
                                    className="pcw-win98-out w-[15px] h-[14px] flex items-center justify-center text-[#111] cursor-pointer"
                                  >
                                    <Pause className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onStop}
                                    aria-label="WMP Stop"
                                    className="pcw-win98-out w-[15px] h-[14px] flex items-center justify-center text-[#111] cursor-pointer"
                                  >
                                    <Square className="w-1.5 h-1.5 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onPrevious}
                                    aria-label="WMP Previous"
                                    className="pcw-win98-out w-[15px] h-[14px] flex items-center justify-center text-[#111] cursor-pointer"
                                  >
                                    <SkipBack className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onNext}
                                    aria-label="WMP Next"
                                    className="pcw-win98-out w-[15px] h-[14px] flex items-center justify-center text-[#111] cursor-pointer"
                                  >
                                    <SkipForward className="w-2 h-2 fill-current" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleToggleMute}
                                    aria-label="WMP Audio Mute"
                                    className="pcw-win98-out w-[15px] h-[14px] flex items-center justify-center text-[#111] cursor-pointer ml-[2px]"
                                  >
                                    {volume <= 0.01 ? (
                                      <VolumeX className="w-2 h-2 text-[#B91C1C]" />
                                    ) : (
                                      <Volume2 className="w-2 h-2 text-[#1E3A8A]" />
                                    )}
                                  </button>
                                </div>

                                {/* Sunken Black Status Readout */}
                                <div className="bg-[#000000] border border-[#808080] px-1.5 py-[1px] font-mono text-[clamp(6px,2.5cqh,8.5px)] text-[#00FF00] truncate flex-1 text-right tabular-nums">
                                  <CrtWmpStatusTime
                                    isStandby={isStandby}
                                    isPlaying={isPlaying}
                                    isResolvingVideo={isResolvingVideo}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* OSD Toast Banner */}
                        {osdBanner && (
                          <div className="absolute top-2 right-2 z-50 bg-[#000080] border border-[#00FF00] px-2 py-1 font-mono text-[clamp(7px,2.8cqh,9px)] text-[#00FF00] shadow-md">
                            {osdBanner}
                          </div>
                        )}

                        {/* Animated Win98 Pixel Arrow Cursor + #FFFFE1 Tooltip Guide */}
                        {!cursorGuideDismissed &&
                          !winampOpen &&
                          !mediaPlayerOpen &&
                          !myComputerOpen && (
                            <div
                              id="win98-animated-cursor-guide"
                              data-testid="win98-animated-cursor-guide"
                              aria-hidden="true"
                              style={{
                                left:
                                  cursorStopIdx === 0
                                    ? '12%'
                                    : cursorStopIdx === 1
                                      ? '12%'
                                      : cursorStopIdx === 2
                                        ? '12%'
                                        : '8%',
                                top:
                                  cursorStopIdx === 0
                                    ? '12%'
                                    : cursorStopIdx === 1
                                      ? '44%'
                                      : cursorStopIdx === 2
                                        ? '66%'
                                        : '88%',
                                transition:
                                  'left 620ms cubic-bezier(0.22, 1, 0.36, 1), top 620ms cubic-bezier(0.22, 1, 0.36, 1)',
                              }}
                              className="pointer-events-none absolute z-35 flex flex-col items-start"
                            >
                              <svg
                                viewBox="0 0 16 21"
                                width="16"
                                height="21"
                                shapeRendering="crispEdges"
                                className="drop-shadow-[1px_1px_0_rgba(0,0,0,0.45)]"
                              >
                                <polygon
                                  points="1,1 1,16 5,12 8,19 10,18 7,11 12,11"
                                  fill="#FFFFFF"
                                  stroke="#000000"
                                  strokeWidth="1.2"
                                />
                              </svg>
                              <span
                                style={{
                                  backgroundColor: '#FFFFE1',
                                  border: '1px solid #000000',
                                  fontFamily: "'Tahoma', 'MS Sans Serif', sans-serif",
                                }}
                                className="ml-3 -mt-1 px-1 py-[0.5px] text-[9px] leading-tight text-[#000000] whitespace-nowrap shadow-[1px_1px_0_rgba(0,0,0,0.35)]"
                              >
                                {cursorStopIdx === 0
                                  ? 'My Computer'
                                  : cursorStopIdx === 1
                                    ? 'Winamp'
                                    : cursorStopIdx === 2
                                      ? 'Media Player'
                                      : 'Start'}
                              </span>
                            </div>
                          )}
                      </div>

                      {/* Interactive Raised Windows 98 Start Menu (z-index: 80) */}
                      {startMenuOpen && (
                        <div
                          id="win98-start-menu"
                          data-testid="win98-start-menu"
                          onClick={(e) => e.stopPropagation()}
                          style={{ zIndex: 80 }}
                          className="pcw-win98-out absolute left-[2px] bottom-[clamp(18px,11cqh,25px)] w-[148px] flex shadow-[3px_3px_0_rgba(0,0,0,0.45)]"
                        >
                          <div
                            style={{
                              background: 'linear-gradient(to top, #000080 0%, #1084D0 100%)',
                              writingMode: 'vertical-rl',
                            }}
                            className="w-[16px] rotate-180 px-[1px] py-1.5 font-sans text-[10px] font-extrabold text-white tracking-wide flex items-center justify-start shrink-0"
                          >
                            Windows<span className="font-normal opacity-90">98</span>
                          </div>

                          <div className="flex-1 py-0.5 text-[9.5px] font-sans text-[#111111]">
                            {[
                              {
                                label: 'Programs ▸',
                                hasSub: true,
                                action: () => {
                                  setProgramsOpen((p) => !p);
                                  setAccessoriesOpen(false);
                                  setEntertainmentOpen(false);
                                },
                              },
                              { label: 'My Computer', action: launchMyComputer },
                              { label: 'Favorites ▸', action: onOpenSpotifyModal },
                              { label: 'Documents ▸', action: onFocusPlaylistModule },
                              {
                                label: 'Settings ▸',
                                action: () => triggerOsdToast('SoundBlaster 16 IRQ 5'),
                              },
                              {
                                label: 'Help',
                                action: () => triggerOsdToast('Click any floppy disk to play!'),
                              },
                              { label: 'Run...', action: onOpenSpotifyModal },
                            ].map((item) => (
                              <button
                                key={item.label}
                                type="button"
                                onClick={() => {
                                  item.action();
                                  if (!item.hasSub) closeAllMenus();
                                }}
                                className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white flex items-center justify-between cursor-pointer"
                              >
                                <span>{item.label}</span>
                              </button>
                            ))}
                            <div className="my-[2px] border-t border-[#808080] border-b border-white" />
                            <button
                              type="button"
                              onClick={() => {
                                onStop();
                                closeAllMenus();
                              }}
                              className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                            >
                              Log Off...
                            </button>
                            <button
                              type="button"
                              data-testid="win98-start-shutdown-btn"
                              onClick={() => {
                                closeAllMenus();
                                if (onTriggerPcShutdown) {
                                  onTriggerPcShutdown();
                                } else {
                                  onToggleMonitorPower();
                                }
                              }}
                              className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                            >
                              Shut Down...
                            </button>
                          </div>

                          {/* Programs Submenu */}
                          {programsOpen && (
                            <div className="pcw-win98-out absolute left-full top-0 w-[118px] py-0.5 text-[9.5px] text-[#111111]">
                              <button
                                type="button"
                                onClick={() => {
                                  setAccessoriesOpen((a) => !a);
                                  setEntertainmentOpen(false);
                                }}
                                className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                              >
                                Accessories ▸
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  launchMyComputer();
                                  closeAllMenus();
                                }}
                                className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                              >
                                💻 Windows Explorer
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setWinampOpen(true);
                                  setWinampMinimized(false);
                                  setActiveCrtWindow('winamp');
                                  closeAllMenus();
                                }}
                                className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                              >
                                ⚡ Winamp 2.91
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  launchMediaPlayer();
                                  closeAllMenus();
                                }}
                                className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                              >
                                🎞 Media Player
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenSpotifyModal();
                                  closeAllMenus();
                                }}
                                className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                              >
                                🎵 Load Spotify
                              </button>

                              {/* Accessories -> Entertainment -> Media Player */}
                              {accessoriesOpen && (
                                <div className="pcw-win98-out absolute left-full top-0 w-[108px] py-0.5 text-[9.5px] text-[#111111]">
                                  <button
                                    type="button"
                                    onClick={() => setEntertainmentOpen((ent) => !ent)}
                                    className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                                  >
                                    Entertainment ▸
                                  </button>
                                  {entertainmentOpen && (
                                    <div className="pcw-win98-out absolute left-full top-0 w-[104px] py-0.5 text-[9.5px] text-[#111111]">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          launchMediaPlayer();
                                          closeAllMenus();
                                        }}
                                        className="w-full px-2 py-[2.5px] text-left hover:bg-[#000080] hover:text-white cursor-pointer"
                                      >
                                        🎞 Media Player
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Bottom #C0C0C0 3D Beveled Windows 98 Taskbar */}
                      <div
                        id="win98-taskbar"
                        onClick={(e) => e.stopPropagation()}
                        className="pcw-win98-out relative z-30 h-[clamp(18px,11cqh,25px)] px-[3px] flex items-center justify-between gap-1 shrink-0"
                      >
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          <button
                            type="button"
                            data-testid="win98-start-btn"
                            onClick={() => {
                              setStartMenuOpen((o) => !o);
                              setProgramsOpen(false);
                              setAccessoriesOpen(false);
                              setEntertainmentOpen(false);
                            }}
                            className={`${
                              startMenuOpen ? 'pcw-win98-in' : 'pcw-win98-out'
                            } h-[80%] px-1.5 flex items-center gap-1 font-sans text-[clamp(7.5px,3cqh,10px)] font-bold text-[#111111] cursor-pointer shrink-0`}
                          >
                            <span
                              className="grid grid-cols-2 w-[8px] h-[8px] gap-[1px]"
                              aria-hidden="true"
                            >
                              <span className="bg-[#E63946]" />
                              <span className="bg-[#2ECC71]" />
                              <span className="bg-[#3B82F6]" />
                              <span className="bg-[#FACC15]" />
                            </span>
                            <span>Start</span>
                          </button>

                          {/* My Computer Taskbar Tab */}
                          {myComputerOpen && (
                            <button
                              type="button"
                              data-testid="taskbar-my-computer-tab"
                              onClick={() => {
                                setMyComputerMinimized((m) => !m);
                                setActiveCrtWindow('my-computer');
                              }}
                              className={`${
                                !myComputerMinimized && activeCrtWindow === 'my-computer'
                                  ? 'pcw-win98-in font-bold'
                                  : 'pcw-win98-out'
                              } h-[80%] px-1 flex items-center gap-1 min-w-0 max-w-[28cqw] font-sans text-[clamp(7px,2.7cqh,9.5px)] text-[#111111] truncate cursor-pointer`}
                            >
                              <span className="w-[10px] h-[10px] shrink-0">
                                <PixelMyComputerIcon />
                              </span>
                              <span className="truncate">
                                {activeExplorerDrive
                                  ? activeExplorerDrive.title
                                  : 'My Computer'}
                              </span>
                            </button>
                          )}

                          {/* Winamp Taskbar Tab */}
                          {winampOpen && (
                            <button
                              type="button"
                              onClick={() => {
                                setWinampMinimized((m) => !m);
                                setActiveCrtWindow('winamp');
                              }}
                              className={`${
                                !winampMinimized && activeCrtWindow === 'winamp'
                                  ? 'pcw-win98-in font-bold'
                                  : 'pcw-win98-out'
                              } h-[80%] px-1 flex items-center gap-1 min-w-0 max-w-[30cqw] font-sans text-[clamp(7px,2.7cqh,9.5px)] text-[#111111] truncate cursor-pointer`}
                            >
                              <span className="w-[10px] h-[10px] shrink-0">
                                <PixelWinampIcon />
                              </span>
                              <span className="truncate">
                                Winamp - [{isStandby ? 'Ready' : track.title}]
                              </span>
                            </button>
                          )}

                          {/* Media Player Taskbar Tab */}
                          {mediaPlayerOpen && (
                            <button
                              type="button"
                              data-testid="taskbar-media-player-tab"
                              onClick={() => {
                                setMediaPlayerMinimized((m) => !m);
                                setActiveCrtWindow('media-player');
                              }}
                              className={`${
                                !mediaPlayerMinimized && activeCrtWindow === 'media-player'
                                  ? 'pcw-win98-in font-bold'
                                  : 'pcw-win98-out'
                              } h-[80%] px-1 flex items-center gap-1 min-w-0 max-w-[26cqw] font-sans text-[clamp(7px,2.7cqh,9.5px)] text-[#111111] truncate cursor-pointer`}
                            >
                              <span className="w-[10px] h-[10px] shrink-0">
                                <PixelMediaPlayerIcon />
                              </span>
                              <span className="truncate">Media Player</span>
                            </button>
                          )}
                        </div>

                        {/* Recessed System Tray */}
                        <div className="pcw-win98-in h-[80%] px-1.5 flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={handleToggleMute}
                            aria-label={volume <= 0.01 ? 'Unmute Audio' : 'Mute Audio'}
                            className="cursor-pointer flex items-center"
                          >
                            {volume <= 0.01 ? (
                              <VolumeX className="w-2.5 h-2.5 text-[#B91C1C]" />
                            ) : (
                              <Volume2 className="w-2.5 h-2.5 text-[#1E3A8A]" />
                            )}
                          </button>
                          <span className="font-sans text-[clamp(7px,2.6cqh,9px)] font-medium text-[#111111] tabular-nums">
                            {formatWin98SystemClock(systemTime)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* PART 1.3: CRT Phosphor Scanlines + Glass Glint & Vignette (z-index: 90, pointer-events: none) */}
                <div className="pcw-crt-scanlines absolute inset-0 pointer-events-none" />
                <div className="pcw-crt-vignette absolute inset-0 rounded-[4px] pointer-events-none" />
              </div>
            </div>
          </div>

          {/* PART 1.2: Lower Monitor Chin with Dead-Center DELL Badge (left: 50%; transform: translateX(-50%)) */}
          <div
            data-testid="dell-monitor-chin"
            className={`relative z-10 flex items-center justify-between px-1 ${
              compact ? 'pt-[3px]' : 'pt-[5px]'
            } shrink-0`}
          >
            {/* Left Vent Pips */}
            <div className="flex items-center gap-[2px]" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="w-[2px] h-[5px] bg-[#969081] rounded-full" />
              ))}
            </div>

            {/* Dead-Center Embossed 1998 Tilted-E DELL Badge */}
            <div
              id="dell-monitor-chin-logo"
              data-testid="dell-monitor-chin-logo"
              style={{
                position: 'absolute',
                left: '50%',
                transform: 'translateX(-50%)',
              }}
              className="flex items-center justify-center pointer-events-none"
            >
              <span className="font-sans text-[9.5px] font-black tracking-[0.14em] text-[#4A4D52] select-none">
                D<span className="inline-block -rotate-12">E</span>LL
              </span>
            </div>

            {/* Right Controls: OSD Adjustment Buttons + Monitor Power Button & LED */}
            <div className="ml-auto flex items-center gap-1.5">
              {!compact && (
                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeVolume(Math.max(0, volume - 0.1))}
                    className="px-1 h-[11px] rounded-[2px] border border-[#9E9787] bg-[#CEC7B8] text-[7px] font-bold text-[#4A4D52] cursor-pointer"
                    title="Decrease Volume"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeVolume(Math.min(1, volume + 0.1))}
                    className="px-1 h-[11px] rounded-[2px] border border-[#9E9787] bg-[#CEC7B8] text-[7px] font-bold text-[#4A4D52] cursor-pointer"
                    title="Increase Volume"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerOsdToast('TRINITRON 1024×768 75Hz')}
                    className="px-1 h-[11px] rounded-[2px] border border-[#9E9787] bg-[#CEC7B8] text-[6.5px] font-bold text-[#4A4D52] cursor-pointer"
                  >
                    MENU
                  </button>
                </div>
              )}

              <button
                id="crt-power-btn"
                type="button"
                data-testid="crt-power-btn"
                onClick={onToggleMonitorPower}
                title="Toggle CRT Monitor Power"
                className="flex items-center gap-1 cursor-pointer"
              >
                <span
                  data-testid="crt-power-led"
                  style={{
                    backgroundColor:
                      !monitorPoweredOn || pcPowerPhase === 'off' ? '#D97706' : '#00E640',
                    boxShadow:
                      !monitorPoweredOn || pcPowerPhase === 'off'
                        ? '0 0 4px #D97706'
                        : '0 0 5px #00E640',
                  }}
                  className="w-[6px] h-[6px] rounded-full border border-black/35"
                />
                <span className="w-[12px] h-[12px] rounded-full bg-[#CCC6B7] border border-[#8E8878] shadow-[inset_1px_1px_0_#F2EFE6] flex items-center justify-center">
                  <Power className="w-2 h-2 text-[#4A4D52]" />
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* PART 1.1: Classic Round Tilt-Swivel Stand Directly Beneath Monitor Lower Bezel */}
        <Dell1998RoundSwivelStand compact={compact} />

        {/* True Full-Screen Double-Click YouTube Takeover Portal (Uses singleton GlobalYouTubePortal) */}
        {isWmpFullscreen &&
          typeof document !== 'undefined' &&
          createPortal(
            <>
              <div
                ref={fsOverlayRef}
                id="wmp-fullscreen-video-overlay"
                data-testid="wmp-fullscreen-video-overlay"
                style={{
                  position: 'fixed',
                  inset: 0,
                  width: '100vw',
                  height: '100dvh',
                  zIndex: 10002,
                  backgroundColor: '#000000',
                }}
                className="flex items-center justify-center overflow-hidden select-none pointer-events-none"
              >
                <div ref={wmpVideoSlotRef} className="w-full h-full pointer-events-none" />
              </div>

              <div
                onMouseMove={resetFsControlsTimer}
                onTouchStart={resetFsControlsTimer}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  exitWmpFullscreen();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  const now = Date.now();
                  if (now - lastFsTapMsRef.current <= 300) {
                    lastFsTapMsRef.current = 0;
                    exitWmpFullscreen();
                    return;
                  }
                  lastFsTapMsRef.current = now;
                  resetFsControlsTimer();
                }}
                style={{
                  position: 'fixed',
                  inset: 0,
                  zIndex: 10006,
                }}
                className="select-none cursor-pointer"
              >
                <button
                  id="wmp-fullscreen-exit-btn"
                  data-testid="wmp-fullscreen-exit-btn"
                  type="button"
                  aria-label="Exit Full-Screen Video"
                  onClick={(e) => {
                    e.stopPropagation();
                    exitWmpFullscreen();
                  }}
                  style={{
                    top: 'calc(env(safe-area-inset-top, 0px) + 16px)',
                    right: '16px',
                    opacity: fsOverlayControlsVisible ? 1 : 0,
                    pointerEvents: fsOverlayControlsVisible ? 'auto' : 'none',
                  }}
                  className="fixed z-20 w-10 h-10 rounded-full bg-black/70 border border-white/25 text-white flex items-center justify-center transition-opacity duration-300 cursor-pointer hover:bg-black/90"
                >
                  <X className="w-5 h-5" strokeWidth={2} />
                </button>

                <div
                  style={{
                    bottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
                    opacity: fsOverlayControlsVisible ? 0.85 : 0,
                  }}
                  className="fixed left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/70 border border-white/15 font-sans text-[11px] font-medium text-white/90 pointer-events-none transition-opacity duration-300 whitespace-nowrap"
                >
                  Double-click or press Esc to return
                </div>
              </div>
            </>,
            document.body
          )}
      </div>
    );
  }
);
Dell1998Monitor.displayName = 'Dell1998Monitor';

/* ============================================================================
   Desktop & Mobile Landscape Vertical 1998 Beige Dell CPU Tower
   ============================================================================ */

interface Dell1998CpuTowerProps {
  isPlaying: boolean;
  floppyLedActive: boolean;
  hddBootFlicker?: boolean;
  pcPoweredOn?: boolean;
  monitorPoweredOn?: boolean;
  compact?: boolean;
  onTogglePower: () => void;
  onEjectCd: () => void;
  onPressFloppyEject: () => void;
}

export const Dell1998CpuTower: React.FC<Dell1998CpuTowerProps> = React.memo(
  ({
    isPlaying,
    floppyLedActive,
    hddBootFlicker = false,
    pcPoweredOn = true,
    compact = false,
    onTogglePower,
    onEjectCd,
    onPressFloppyEject,
  }) => {
    const [cdTrayOpen, setCdTrayOpen] = useState(false);

    return (
      <aside
        id="dell-1998-cpu-tower"
        data-testid="dell-1998-cpu-tower"
        data-pc-powered={pcPoweredOn ? 'true' : 'false'}
        aria-label="1998 Beige Dell Pentium II Tower"
        className="pcw-cpu-tower-unit relative flex flex-col justify-end select-none"
      >
        {/* Putty-Beige Tower Chassis */}
        <div
          className={`pcw-beige-abs-shell relative w-full flex-1 min-h-0 flex flex-col justify-between ${
            compact ? 'p-[5px] rounded-[6px]' : 'p-[8px] rounded-[8px]'
          } overflow-hidden`}
        >
          <div className="pcw-beige-abs-grain absolute inset-0 rounded-[inherit]" />

          {/* Top Optical 5.25" Drive Stack */}
          <div className="relative z-10 flex flex-col gap-[3px] shrink-0">
            {/* CD-ROM Drive Bay (32X MAX) */}
            <div className="bg-[#CCC6B8] border border-[#969082] shadow-[inset_1px_1px_0_#ECE8DE] p-[3px] rounded-[2px]">
              <div className="flex items-center justify-between gap-1 mb-[2px]">
                <span className="font-sans text-[6px] font-bold text-[#52555A] tracking-wider uppercase truncate">
                  32X MAX
                </span>
                <span className="font-sans text-[5.5px] text-[#666970]">CD</span>
              </div>

              <div
                className={`w-full ${
                  compact ? 'h-[6px]' : 'h-[8px]'
                } bg-gradient-to-b from-[#DFDAD0] to-[#BEB8A8] border border-[#8E887A] rounded-[1px] flex items-center justify-center transition-transform ${
                  cdTrayOpen ? 'translate-y-[1px] brightness-90' : ''
                }`}
              >
                <span className="w-[40%] h-[1px] bg-[#787266]" />
              </div>

              <div className="mt-[2.5px] flex items-center justify-between gap-1">
                <div className="flex items-center gap-[2.5px]">
                  <span className="w-[3.5px] h-[3.5px] rounded-full bg-[#242629] border border-[#7C7668]" />
                  <span className="w-[6px] h-[2px] bg-[#8E8878] rounded-full" />
                  <span
                    className={`w-[3.5px] h-[3.5px] rounded-full ${
                      pcPoweredOn && (isPlaying || cdTrayOpen)
                        ? 'bg-[#00E640] shadow-[0_0_4px_#00E640]'
                        : 'bg-[#404A40]'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCdTrayOpen((o) => !o);
                    onEjectCd();
                  }}
                  aria-label="Eject CD-ROM Tray"
                  title="Open / Close 32X CD-ROM Tray"
                  className="w-[12px] h-[5.5px] bg-[#D6D0C2] border border-[#847E70] rounded-[1px] shadow-[inset_0.5px_0.5px_0_#FFFFFF] cursor-pointer active:translate-y-[0.5px]"
                />
              </div>
            </div>

            {!compact && (
              <div className="h-[11px] bg-[#CBC5B7] border border-[#969082] shadow-[inset_1px_1px_0_#ECE8DE] rounded-[2px]" />
            )}

            {/* Interactive 3.5" Floppy Disk Drive Bay */}
            <div
              id="dell-floppy-drive-bay"
              data-testid="dell-floppy-drive-bay"
              className="bg-[#CEC8BA] border border-[#948E80] shadow-[inset_1px_1px_0_#ECE8DE] p-[3px] rounded-[2px]"
            >
              <div className="relative w-full h-[7px] bg-[#1C1E22] border border-[#7C7668] rounded-[1px] flex items-center justify-center">
                <span className="w-[26%] h-[5px] bg-[#2D3035] border-x border-[#494D54]" />
              </div>

              <div className="mt-[2.5px] flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <span
                    data-testid="cpu-floppy-led"
                    data-led-on={pcPoweredOn && floppyLedActive ? 'true' : 'false'}
                    className={`w-[5.5px] h-[3.5px] rounded-[1px] border border-black/30 ${
                      pcPoweredOn && floppyLedActive
                        ? 'bg-[#00FF3C] shadow-[0_0_6px_#00FF3C]'
                        : 'bg-[#2C3A2E]'
                    }`}
                  />
                  <span className="font-mono text-[5.5px] text-[#5C584D]">3.5&quot;</span>
                </div>

                {/* Protruding Physical Floppy Eject Button */}
                <button
                  type="button"
                  data-testid="cpu-floppy-eject-btn"
                  onClick={onPressFloppyEject}
                  aria-label="Eject 3.5-inch Floppy Disk"
                  title="Eject active 3.5-inch floppy disk"
                  className="w-[14px] h-[6.5px] bg-[#DED8CA] border border-[#7D7768] rounded-[1px] shadow-[inset_1px_1px_0_#FFFFFF] cursor-pointer active:translate-y-[0.5px]"
                />
              </div>
            </div>
          </div>

          {/* Middle Control Column: Power Button, Power LED, HDD Amber LED */}
          <div className="relative z-10 my-auto flex flex-col items-center gap-[4px] py-0.5">
            <div className="flex items-center gap-1.5">
              <button
                id="cpu-power-btn"
                type="button"
                data-testid="cpu-power-btn"
                onClick={onTogglePower}
                aria-label="PC Tower Power Button"
                title={pcPoweredOn ? 'Shut Down Windows 98 PC' : 'Power On Windows 98 PC'}
                className={`${
                  compact ? 'w-[16px] h-[16px]' : 'w-[20px] h-[20px]'
                } rounded-full bg-gradient-to-b from-[#BDB6A6] to-[#DFD9CC] border border-[#7C7668] shadow-[inset_1px_1px_2px_rgba(0,0,0,0.28)] flex items-center justify-center cursor-pointer active:scale-95`}
              >
                <Power className="w-2 h-2 text-[#4A4D52]" />
              </button>

              <div className="flex flex-col gap-[2px]">
                <div className="flex items-center gap-1">
                  <span
                    data-testid="cpu-power-led"
                    className={`w-[4.5px] h-[4.5px] rounded-full ${
                      pcPoweredOn
                        ? 'bg-[#00E640] shadow-[0_0_5px_#00E640]'
                        : 'bg-[#363D36]'
                    }`}
                  />
                  <span className="font-mono text-[5.5px] text-[#5A564C]">PWR</span>
                </div>
                <div className="flex items-center gap-1">
                  <span
                    data-testid="cpu-hdd-led"
                    className={`w-[4.5px] h-[4.5px] rounded-full ${
                      pcPoweredOn && hddBootFlicker
                        ? 'pcw-hdd-led-flicker bg-[#FF8C00]'
                        : pcPoweredOn && (isPlaying || floppyLedActive)
                          ? 'bg-[#FF8C00] shadow-[0_0_5px_#FF8C00]'
                          : 'bg-[#463626]'
                    }`}
                  />
                  <span className="font-mono text-[5.5px] text-[#5A564C]">HDD</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Grille, DELL Badge & Intel Pentium II Sticker */}
          <div className="relative z-10 flex flex-col gap-[3px] shrink-0">
            <div
              aria-hidden="true"
              className="w-full space-y-[1.5px] px-[2px] py-[2px] bg-[#C6C0B2] border border-[#9E9788] rounded-[2px]"
            >
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="w-full h-[1.5px] bg-[#666156] rounded-full" />
              ))}
            </div>

            <div className="flex items-center justify-between gap-1 px-[1px]">
              <span className="font-sans text-[8px] font-black tracking-[0.12em] text-[#4A4D52]">
                D<span className="inline-block -rotate-12">E</span>LL
              </span>

              <div className="flex items-center gap-[2px]">
                <div
                  className="px-1 py-[0.5px] rounded-[1px] border border-[#6898D8] text-[5px] font-sans font-extrabold leading-tight text-white"
                  style={{
                    background: 'linear-gradient(135deg, #1E3A8A 0%, #3B82F6 55%, #1D4ED8 100%)',
                  }}
                >
                  <div>intel</div>
                  <div className="text-[#FACC15] text-[4.5px]">pentium®II</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    );
  }
);
Dell1998CpuTower.displayName = 'Dell1998CpuTower';

/* ============================================================================
   PART 5.1: Mobile Vertical Screen — 1998 Dell OptiPlex / Dimension
   Horizontal Desktop Putty-Beige CPU Case Placed Directly Below the Monitor
   ============================================================================ */

export const Dell1998HorizontalDesktopCpu: React.FC<Dell1998CpuTowerProps> = React.memo(
  ({
    isPlaying,
    floppyLedActive,
    hddBootFlicker = false,
    pcPoweredOn = true,
    onTogglePower,
    onEjectCd,
    onPressFloppyEject,
  }) => {
    const [cdTrayOpen, setCdTrayOpen] = useState(false);

    return (
      <aside
        id="dell-1998-horizontal-cpu"
        data-testid="dell-1998-horizontal-cpu"
        data-pc-powered={pcPoweredOn ? 'true' : 'false'}
        aria-label="1998 Dell OptiPlex Horizontal Desktop PC"
        style={{
          width: '100%',
          height: 'clamp(78px, 11.5dvh, 98px)',
          background: 'linear-gradient(180deg, #E2DDD0 0%, #C7C0B0 58%, #B4ADA0 100%)',
          boxShadow:
            'inset 1.5px 1.5px 0 rgba(255, 255, 255, 0.78), inset -2px -2px 0 rgba(108, 101, 88, 0.82), 0 8px 18px rgba(0, 0, 0, 0.55)',
          border: '1px solid #968F80',
        }}
        className="relative -mt-[2px] rounded-[5px] px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0 select-none overflow-hidden"
      >
        <div className="pcw-beige-abs-grain absolute inset-0 rounded-[inherit]" />

        {/* Subtle Recessed Horizontal Faceplate Molding Line */}
        <div
          aria-hidden="true"
          className="absolute left-2 right-2 top-[4px] h-[1px] bg-[#9E9787] shadow-[0_1px_0_rgba(255,255,255,0.65)] pointer-events-none"
        />

        {/* LEFT SIDE: Dell Branding, Intel Pentium II & Win98 Stickers, Cooling Louvers & Power/Reset Controls */}
        <div className="relative z-10 flex items-center gap-2 shrink-0">
          {/* Branding + Stickers + Louvers Stack */}
          <div className="flex flex-col justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="font-sans text-[10.5px] font-black tracking-[0.13em] text-[#4A4D52]">
                D<span className="inline-block -rotate-12">E</span>LL
              </span>

              {/* Intel Pentium II Sticker */}
              <div
                className="px-1 py-[0.5px] rounded-[1px] border border-[#6898D8] text-[4.8px] font-sans font-extrabold leading-tight text-white"
                style={{
                  background: 'linear-gradient(135deg, #1E3A8A 0%, #3B82F6 55%, #1D4ED8 100%)',
                }}
              >
                <div>intel</div>
                <div className="text-[#FACC15] text-[4.2px]">pentium®II</div>
              </div>

              {/* Miniature Windows 98 Sticker */}
              <div className="px-1 py-[1px] rounded-[1px] bg-[#E5E7EB] border border-[#9CA3AF] flex items-center gap-[2px]">
                <span className="grid grid-cols-2 w-[5px] h-[5px] gap-[0.5px]">
                  <span className="bg-[#E63946]" />
                  <span className="bg-[#2ECC71]" />
                  <span className="bg-[#3B82F6]" />
                  <span className="bg-[#FACC15]" />
                </span>
                <span className="font-sans text-[4.5px] font-black text-[#1E3A8A] leading-none">
                  Win98
                </span>
              </div>
            </div>

            {/* Cooling Intake Louvers */}
            <div
              aria-hidden="true"
              className="grid grid-cols-6 gap-[2px] px-1 py-[2px] bg-[#C2BCAE] border border-[#9C9586] rounded-[1.5px]"
            >
              {[0, 1, 2, 3, 4, 5].map((col) => (
                <span key={col} className="w-[2px] h-[10px] bg-[#5F5A50] rounded-full" />
              ))}
            </div>
          </div>

          {/* Recessed Concave Power Button, Reset Button, Green Power LED & Amber HDD LED */}
          <div className="flex items-center gap-1.5 pl-1.5 border-l border-[#A8A192]">
            <div className="flex flex-col items-center gap-1">
              <button
                id="cpu-power-btn"
                type="button"
                data-testid="cpu-power-btn"
                onClick={onTogglePower}
                aria-label="PC Desktop Power Button"
                title={pcPoweredOn ? 'Shut Down Windows 98 PC' : 'Power On Windows 98 PC'}
                className="w-[22px] h-[22px] rounded-full bg-gradient-to-b from-[#B8B1A1] to-[#E2DDD0] border border-[#7A7466] shadow-[inset_1px_1px_2px_rgba(0,0,0,0.35),0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Power className="w-2.5 h-2.5 text-[#3F4246]" />
              </button>

              {/* Tiny Recessed Reset Button */}
              <button
                type="button"
                onClick={onTogglePower}
                aria-label="PC Reset Button"
                title="Reset PC"
                className="w-[11px] h-[11px] rounded-full bg-[#C6C0B2] border border-[#857F70] flex items-center justify-center cursor-pointer active:scale-90"
              >
                <RotateCcw className="w-1.5 h-1.5 text-[#52555A]" />
              </button>
            </div>

            <div className="flex flex-col gap-[3px]">
              <div className="flex items-center gap-1">
                <span
                  data-testid="cpu-power-led"
                  className={`w-[5px] h-[5px] rounded-full ${
                    pcPoweredOn
                      ? 'bg-[#00E640] shadow-[0_0_5px_#00E640]'
                      : 'bg-[#363D36]'
                  }`}
                />
                <span className="font-mono text-[5.5px] font-bold text-[#524E45]">PWR</span>
              </div>
              <div className="flex items-center gap-1">
                <span
                  data-testid="cpu-hdd-led"
                  className={`w-[5px] h-[5px] rounded-full ${
                    pcPoweredOn && hddBootFlicker
                      ? 'pcw-hdd-led-flicker bg-[#FF8C00]'
                      : pcPoweredOn && (isPlaying || floppyLedActive)
                        ? 'bg-[#FF8C00] shadow-[0_0_5px_#FF8C00]'
                        : 'bg-[#463626]'
                  }`}
                />
                <span className="font-mono text-[5.5px] font-bold text-[#524E45]">HDD</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: Vertically Stacked 5.25" CD-ROM Drive (Top) & 3.5" Floppy Disk Drive (Bottom) */}
        <div
          data-testid="dell-horizontal-stacked-drives"
          style={{ width: '46%' }}
          className="relative z-10 flex flex-col justify-center gap-[5px] shrink-0"
        >
          {/* TOP BAY: 5.25" Horizontal CD-ROM Drive Bay */}
          <div
            data-testid="dell-horizontal-cdrom-bay"
            className="w-full bg-[#D8D2C5] border border-[#948E80] shadow-[inset_1px_1px_0_#ECE8DE] px-1.5 py-[2.5px] rounded-[2px] flex flex-col justify-between"
          >
            {/* Wide CD-ROM Tray Seam with 32X MAX Silkscreen */}
            <div
              className={`w-full h-[9px] bg-gradient-to-b from-[#E0DBD1] to-[#BEB8A8] border border-[#8A8476] rounded-[1px] px-1 flex items-center justify-between transition-transform ${
                cdTrayOpen ? 'translate-y-[1px] brightness-90' : ''
              }`}
            >
              <span className="font-sans text-[5px] font-bold text-[#4D5056] tracking-wider uppercase leading-none">
                32X MAX
              </span>
              <span className="w-[38%] h-[1px] bg-[#746E62]" />
              <span className="font-sans text-[4.8px] font-semibold text-[#666970] leading-none">
                CD-ROM
              </span>
            </div>

            {/* Headphone Jack + Volume Thumbwheel + Pinhole + Access LED + Rectangular Eject Button */}
            <div className="mt-[2px] flex items-center justify-between gap-1">
              <div className="flex items-center gap-[3px]">
                {/* 3.5mm Headphone Jack */}
                <span
                  title="3.5mm Headphone Jack"
                  className="w-[3.5px] h-[3.5px] rounded-full bg-[#1F2124] border border-[#7C7668]"
                />
                {/* Thumbwheel Volume Knob */}
                <span
                  title="Volume Thumbwheel"
                  className="w-[7px] h-[2px] bg-[#7E786A] rounded-full"
                />
                {/* Emergency Eject Pinhole */}
                <span className="w-[2px] h-[2px] rounded-full bg-[#3A3832]" />
                {/* Green Access LED */}
                <span
                  className={`w-[4px] h-[4px] rounded-full ${
                    pcPoweredOn && (isPlaying || cdTrayOpen)
                      ? 'bg-[#00E640] shadow-[0_0_4px_#00E640]'
                      : 'bg-[#404A40]'
                  }`}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setCdTrayOpen((o) => !o);
                  onEjectCd();
                }}
                aria-label="Eject CD-ROM Tray"
                title="Open / Close 32X CD-ROM Tray"
                className="w-[14px] h-[5.5px] bg-[#D8D2C4] border border-[#807A6C] rounded-[1px] shadow-[inset_0.5px_0.5px_0_#FFFFFF] cursor-pointer active:translate-y-[0.5px]"
              />
            </div>
          </div>

          {/* BOTTOM BAY: 3.5" Horizontal Floppy Disk Drive Bay (Strictly Below CD-ROM) */}
          <div
            id="dell-floppy-drive-bay"
            data-testid="dell-floppy-drive-bay"
            className="w-full bg-[#CEC8BA] border border-[#928C7E] shadow-[inset_1px_1px_0_#ECE8DE] px-1.5 py-[2.5px] rounded-[2px] flex flex-col justify-between"
          >
            {/* Dark Insertion Slot with Centered Notch & Spring-Loaded Dust Flap */}
            <div className="relative w-full h-[8px] bg-[#1A1C20] border border-[#787264] rounded-[1px] flex items-center justify-center">
              <span className="w-[34%] h-[6px] bg-[#2D3036] border-x border-[#4D5159]" />
            </div>

            {/* Bottom Row: FDD 3.5" Label + Reactive Green Floppy Activity LED + Protruding Rectangular Eject Button */}
            <div className="mt-[2px] flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[5px] font-bold text-[#5A564C] leading-none">
                  FDD 3.5&quot;
                </span>
                <span
                  data-testid="cpu-floppy-led"
                  data-led-on={pcPoweredOn && floppyLedActive ? 'true' : 'false'}
                  className={`w-[6px] h-[3.5px] rounded-[1px] border border-black/30 ${
                    pcPoweredOn && floppyLedActive
                      ? 'bg-[#00FF00] shadow-[0_0_6px_#00FF00]'
                      : 'bg-[#2C3A2E]'
                  }`}
                />
              </div>

              <button
                type="button"
                data-testid="cpu-floppy-eject-btn"
                onClick={onPressFloppyEject}
                aria-label="Eject 3.5-inch Floppy Disk"
                title="Eject active 3.5-inch floppy disk"
                className="w-[14px] h-[5.5px] bg-[#DFD9CB] border border-[#7A7466] rounded-[1px] shadow-[inset_1px_1px_0_#FFFFFF] cursor-pointer active:translate-y-[0.5px]"
              />
            </div>
          </div>
        </div>
      </aside>
    );
  }
);
Dell1998HorizontalDesktopCpu.displayName = 'Dell1998HorizontalDesktopCpu';
