import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  FolderPlus,
  Disc3,
  Search,
  X,
} from 'lucide-react';
import {
  parseLrcLyrics,
  getActiveLyricIndex,
  buildLrclibGetUrl,
  type TrackItem,
  type SyncedLyricLine,
} from '../../utils/playerLogic';
import type { DoubleTapHideArtBindings } from '../../hooks/useDoubleTapHideArt';
import { usePlaybackSecond } from '../../utils/playbackStore';
import { sharedAnimationClock } from '../../utils/animationClock';
import { WinampAnalyzerCanvas } from './WinampAnalyzerCanvas';
import {
  WINAMP_EQ_BAND_LABELS,
  WINAMP_EQ_PRESETS,
  dbToNormalized01,
  normalized01ToDb,
  computeWinampEqSplinePath,
  formatWinampTrackDuration,
  formatWinampLcdTime,
  formatWinampArtist,
  buildWinampMarqueeText,
  sumPlaylistDurationSec,
} from '../../utils/pcWinampLogic';

/* ============================================================================
   Winamp 3-Line Synced Lyrics Cache & Module (Part 3.2)
   ============================================================================ */

const WINAMP_LYRICS_STORAGE_PREFIX = 'maxyoutify_track_lyrics_v2_';
const winampMemoryLyricsCache = new Map<string, SyncedLyricLine[]>();

function readCachedWinampSyncedLyrics(trackId: string): SyncedLyricLine[] | null {
  if (!trackId) return null;
  if (winampMemoryLyricsCache.has(trackId)) {
    return winampMemoryLyricsCache.get(trackId)!;
  }
  try {
    const raw = window.localStorage.getItem(`${WINAMP_LYRICS_STORAGE_PREFIX}${trackId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      trackId?: string;
      syncedLines?: SyncedLyricLine[];
    };
    if (parsed && parsed.trackId === trackId && Array.isArray(parsed.syncedLines)) {
      winampMemoryLyricsCache.set(trackId, parsed.syncedLines);
      return parsed.syncedLines;
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

export interface WinampLyricsBarModuleProps {
  track: TrackItem;
  isStandby: boolean;
  poweredOff?: boolean;
  compact?: boolean;
}

export const WinampLyricsBarModule: React.FC<WinampLyricsBarModuleProps> = React.memo(
  ({ track, isStandby, poweredOff = false, compact = false }) => {
    const elapsedSec = usePlaybackSecond();
    const [syncedLines, setSyncedLines] = useState<SyncedLyricLine[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
      if (isStandby || !track || !track.id || track.id === 'standby-empty' || track.durationSec <= 0) {
        setSyncedLines([]);
        setIsLoading(false);
        return;
      }

      const cached = readCachedWinampSyncedLyrics(track.id);
      if (cached !== null) {
        setSyncedLines(cached);
        setIsLoading(false);
        return;
      }

      let cancelled = false;
      setIsLoading(true);

      const loadLyrics = async () => {
        let syncedLrc: string | null = null;
        try {
          const params = new URLSearchParams({
            trackId: track.id,
            track_name: track.title,
            artist_name: track.artist,
            album_name: track.album || '',
            duration: String(Math.round(track.durationSec || 180)),
          });
          const res = await fetch(`/api/lyrics?${params.toString()}`);
          if (res.ok) {
            const data = (await res.json()) as { syncedLyrics?: string | null };
            syncedLrc = data.syncedLyrics || null;
          }
        } catch {
          try {
            const directUrl = buildLrclibGetUrl({
              trackName: track.title,
              artistName: track.artist,
              albumName: track.album || '',
              durationSec: track.durationSec,
            });
            const directRes = await fetch(directUrl);
            if (directRes.ok) {
              const directData = (await directRes.json()) as { syncedLyrics?: string | null };
              syncedLrc = directData.syncedLyrics || null;
            }
          } catch {
            // ignore network error
          }
        }

        if (cancelled) return;
        const parsed = syncedLrc ? parseLrcLyrics(syncedLrc, track.durationSec) : [];
        winampMemoryLyricsCache.set(track.id, parsed);
        setSyncedLines(parsed);
        setIsLoading(false);
      };

      void loadLyrics();
      return () => {
        cancelled = true;
      };
    }, [track, isStandby]);

    const activeIdx = useMemo(() => {
      if (syncedLines.length === 0) return -1;
      return getActiveLyricIndex(syncedLines, elapsedSec);
    }, [syncedLines, elapsedSec]);

    let prevLineText = '· · ·';
    let activeLineText = '♪  WAITING FOR TRACK...  ♪';
    let nextLineText = '· · ·';

    if (poweredOff) {
      activeLineText = '♪  SYSTEM POWERED OFF  ♪';
    } else if (isStandby || !track || track.id === 'standby-empty' || track.durationSec <= 0) {
      activeLineText = '♪  WAITING FOR TRACK...  ♪';
    } else if (isLoading) {
      activeLineText = '♪  LOADING SYNCED LYRICS...  ♪';
    } else if (syncedLines.length > 0 && activeIdx >= 0) {
      prevLineText = activeIdx > 0 ? syncedLines[activeIdx - 1]?.text || '· · ·' : '♪ · · · ♪';
      activeLineText = syncedLines[activeIdx]?.text || '♪ · · · ♪';
      nextLineText =
        activeIdx + 1 < syncedLines.length
          ? syncedLines[activeIdx + 1]?.text || '· · ·'
          : '♪ · · · ♪';
    } else {
      activeLineText = '♪  NO SYNCED LYRICS AVAILABLE  ♪';
    }

    return (
      <div
        id="winamp-lyrics-bar"
        data-testid="winamp-lyrics-bar"
        aria-label="Winamp 3-Line Synced Lyrics Bar"
        style={{
          background: 'linear-gradient(180deg, #26283B 0%, #3A3D58 100%)',
          borderTop: '1px solid #6C708F',
          borderLeft: '1px solid #6C708F',
          borderRight: '1px solid #0D0E17',
          borderBottom: '1px solid #0D0E17',
          padding: '2px',
          marginBottom: compact ? '2px' : '3px',
        }}
        className="w-full rounded-[1.5px] shrink-0 select-none"
      >
        {/* Recessed Pure-Black (#000000) 3-Line LCD Readout Bay */}
        <div
          data-testid="winamp-lyrics-lcd"
          style={{
            height: 'calc(3 * 1.4em + 10px)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '2px',
            padding: '5px 8px',
            boxSizing: 'border-box',
            backgroundColor: '#000000',
            border: '1px solid #0D0E17',
            boxShadow: 'inset 1px 1px 3px rgba(0, 0, 0, 0.95)',
          }}
          className="relative w-full font-mono text-[10.5px]"
        >
          {/* Line 1: Previous Lyric Line (#008F00, opacity 0.72) */}
          <div
            data-testid="winamp-lyric-line-prev"
            style={{
              color: poweredOff ? '#0F380F' : '#008F00',
              opacity: 0.72,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            className="w-full font-mono text-[10px] leading-[1.3] text-center"
          >
            {prevLineText}
          </div>

          {/* Line 2: Active Current Lyric Line (#00FF00, bold, glowing text-shadow) */}
          <div
            data-testid="winamp-lyric-line-active"
            style={{
              color: poweredOff ? '#144214' : '#00FF00',
              textShadow: poweredOff ? 'none' : '0 0 6px rgba(0, 255, 0, 0.45)',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            className="w-full font-mono text-[11px] font-bold leading-[1.3] text-center"
          >
            {activeLineText}
          </div>

          {/* Line 3: Upcoming Next Lyric Line (#008F00, opacity 0.72) */}
          <div
            data-testid="winamp-lyric-line-next"
            style={{
              color: poweredOff ? '#0F380F' : '#008F00',
              opacity: 0.72,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            className="w-full font-mono text-[10px] leading-[1.3] text-center"
          >
            {nextLineText}
          </div>
        </div>
      </div>
    );
  }
);
WinampLyricsBarModule.displayName = 'WinampLyricsBarModule';

export const WinampSongTitleBar: React.FC<{
  marqueeText: string;
  isPlaying: boolean;
  poweredOff?: boolean;
  compact?: boolean;
}> = React.memo(({ marqueeText, isPlaying, poweredOff = false, compact = false }) => (
  <div
    id="winamp-song-title-bar"
    data-testid="winamp-song-title-bar"
    className={`w-full bg-[#000000] border border-[#0D0E17] px-1.5 py-[2.5px] overflow-hidden shrink-0 ${
      compact ? 'mb-[2px]' : 'mb-[3px]'
    }`}
  >
    <div
      data-paused={!isPlaying || poweredOff ? 'true' : 'false'}
      style={{ color: poweredOff ? '#144214' : '#00FF00' }}
      className={`pcw-marquee-track font-mono ${
        compact ? 'text-[8.5px]' : 'text-[9.5px]'
      } font-bold leading-none`}
    >
      <span className="pr-4">{marqueeText}</span>
      <span className="pr-4" aria-hidden="true">
        {marqueeText}
      </span>
    </div>
  </div>
));
WinampSongTitleBar.displayName = 'WinampSongTitleBar';

/* ============================================================================
   Leaf Playback-Second Subcomponents (Isolate 1Hz re-renders from heavy UI)
   ============================================================================ */

const WinampMainLcdTimerButton = React.memo<{
  isPlaying: boolean;
  isStandby: boolean;
  poweredOff: boolean;
  compact: boolean;
  durationSec: number;
  remainingTimeMode: boolean;
  onToggleRemaining: () => void;
}>(({ isPlaying, isStandby, poweredOff, compact, durationSec, remainingTimeMode, onToggleRemaining }) => {
  const elapsedSec = usePlaybackSecond();
  return (
    <button
      type="button"
      onClick={onToggleRemaining}
      title="Click to toggle elapsed/remaining time"
      className={`bg-[#000000] border border-[#0D0E17] ${
        compact ? 'px-1 py-[1px]' : 'px-1.5 py-[2px]'
      } flex items-center justify-between gap-1 cursor-pointer`}
    >
      <span
        style={{ color: poweredOff ? '#144214' : '#00FF00' }}
        className="font-mono text-[7.5px] leading-none"
      >
        {poweredOff ? '■' : isPlaying ? '▶' : isStandby ? '■' : '❚❚'}
      </span>
      <span
        style={{ color: poweredOff ? '#144214' : '#00FF00' }}
        className={`font-mono ${
          compact ? 'text-[10px]' : 'text-[12px]'
        } font-bold leading-none tabular-nums tracking-wider`}
      >
        {formatWinampLcdTime(elapsedSec, remainingTimeMode, durationSec)}
      </span>
    </button>
  );
});
WinampMainLcdTimerButton.displayName = 'WinampMainLcdTimerButton';

const WinampMainSeekBar = React.memo<{
  durationSec: number;
  isStandby: boolean;
  onSeek: (targetSec: number) => void;
}>(({ durationSec, isStandby, onSeek }) => {
  const elapsedSec = usePlaybackSecond();
  const progressPct =
    durationSec > 0 ? Math.max(0, Math.min(100, (elapsedSec / durationSec) * 100)) : 0;

  return (
    <input
      type="range"
      aria-label="Docked Winamp Seek"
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
WinampMainSeekBar.displayName = 'WinampMainSeekBar';

const WinampLibraryTimeBox = React.memo<{ totalSec: number }>(({ totalSec }) => {
  const elapsedSec = usePlaybackSecond();
  return (
    <div className="bg-[#000000] border border-[#0D0E17] px-1.5 py-[2px] font-mono text-[9px] text-[#00FF00] tabular-nums shrink-0">
      {formatWinampLcdTime(elapsedSec)} / {formatWinampLcdTime(totalSec)}
    </div>
  );
});
WinampLibraryTimeBox.displayName = 'WinampLibraryTimeBox';

/* ============================================================================
   Top Mini Bar: THINGER (Classic Winamp Micro Utility Dock)
   ============================================================================ */

interface WinampThingerModuleProps {
  isPlaying: boolean;
  compact?: boolean;
  poweredOff?: boolean;
  eqVisible: boolean;
  playlistVisible: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleEqVisible: () => void;
  onTogglePlaylistVisible: () => void;
  onOpenSpotifyModal: () => void;
  onOpenMediaPlayer?: () => void;
}

export const WinampThingerModule: React.FC<WinampThingerModuleProps> = React.memo(({
  isPlaying,
  compact = false,
  poweredOff = false,
  eqVisible,
  playlistVisible,
  onTogglePlay,
  onStop,
  onPrevious,
  onNext,
  onToggleEqVisible,
  onTogglePlaylistVisible,
  onOpenSpotifyModal,
  onOpenMediaPlayer,
}) => (
  <section
    id="winamp-thinger-module"
    data-testid="winamp-thinger-module"
    data-no-drawer-swipe="true"
    aria-label="Winamp Thinger Bar"
    style={{ opacity: poweredOff ? 0.58 : 1 }}
    className={`pcw-winamp-chassis w-full max-w-full min-w-0 flex items-center justify-between gap-1.5 ${
      compact ? 'px-[4px] py-[2px]' : 'px-[6px] py-[3px]'
    } rounded-[2px] select-none shrink-0 transition-opacity duration-200`}
  >
    <div className="flex items-center gap-1 min-w-0 shrink-0">
      <span className="w-[5px] h-[5px] bg-[#E6C245] border border-[#0D0E17] shrink-0" />
      <span className="font-mono text-[7.5px] font-bold tracking-[0.14em] text-[#E6C245] uppercase">
        THINGER
      </span>
    </div>

    <span className="flex-1 h-[5px] pcw-winamp-ridges min-w-[12px]" />

    <div className="flex items-center gap-[2px] shrink-0">
      <button
        type="button"
        onClick={onPrevious}
        aria-label="Thinger Previous"
        title="Previous"
        className="pcw-winamp-btn w-[17px] h-[15px] flex items-center justify-center cursor-pointer"
      >
        <SkipBack className="w-2 h-2 fill-current" />
      </button>
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Thinger Pause' : 'Thinger Play'}
        title={isPlaying ? 'Pause' : 'Play'}
        className="pcw-winamp-btn w-[17px] h-[15px] flex items-center justify-center text-[#00FF00] cursor-pointer"
      >
        {isPlaying ? (
          <Pause className="w-2 h-2 fill-current" />
        ) : (
          <Play className="w-2 h-2 fill-current" />
        )}
      </button>
      <button
        type="button"
        onClick={onStop}
        aria-label="Thinger Stop"
        title="Stop"
        className="pcw-winamp-btn w-[17px] h-[15px] flex items-center justify-center cursor-pointer"
      >
        <Square className="w-2 h-2 fill-current" />
      </button>
      <button
        type="button"
        onClick={onNext}
        aria-label="Thinger Next"
        title="Next"
        className="pcw-winamp-btn w-[17px] h-[15px] flex items-center justify-center cursor-pointer"
      >
        <SkipForward className="w-2 h-2 fill-current" />
      </button>
      <button
        type="button"
        data-active={eqVisible ? 'true' : 'false'}
        onClick={onToggleEqVisible}
        className={`pcw-winamp-btn h-[15px] px-1 font-mono text-[7px] font-bold cursor-pointer ${
          eqVisible ? 'text-[#00FF00]' : 'text-[#8E94AB]'
        }`}
      >
        EQ
      </button>
      <button
        type="button"
        data-active={playlistVisible ? 'true' : 'false'}
        onClick={onTogglePlaylistVisible}
        className={`pcw-winamp-btn h-[15px] px-1 font-mono text-[7px] font-bold cursor-pointer ${
          playlistVisible ? 'text-[#00FF00]' : 'text-[#8E94AB]'
        }`}
      >
        ML
      </button>
      {onOpenMediaPlayer && (
        <button
          type="button"
          onClick={onOpenMediaPlayer}
          className="pcw-winamp-btn h-[15px] px-1 font-mono text-[7px] font-bold text-[#E6C245] cursor-pointer"
          title="Open Video in Media Player"
        >
          VID
        </button>
      )}
      <button
        type="button"
        onClick={onOpenSpotifyModal}
        aria-label="Add Spotify Tracks"
        title="Load Spotify Playlist"
        className="pcw-winamp-btn h-[15px] px-1 font-mono text-[7px] font-bold text-[#00FF00] cursor-pointer"
      >
        +LOAD
      </button>
    </div>
  </section>
));
WinampThingerModule.displayName = 'WinampThingerModule';

/* ============================================================================
   Upper-Left Window: WINAMP Main Deck (3-Line Lyrics Bar + Song Title + Transport)
   ============================================================================ */

interface WinampMainDeckModuleProps {
  track: TrackItem;
  trackIndex: number;
  isPlaying: boolean;
  isStandby: boolean;
  volume: number;
  repeatOne: boolean;
  shuffleEnabled: boolean;
  compact?: boolean;
  poweredOff?: boolean;
  eqVisible?: boolean;
  playlistVisible?: boolean;
  onToggleEqVisible?: () => void;
  onTogglePlaylistVisible?: () => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (targetSec: number) => void;
  onChangeVolume: (nextVol: number) => void;
  onToggleRepeatOne: () => void;
  onToggleShuffle: () => void;
  onOpenSpotifyModal: () => void;
}

const WINAMP_OAIDV_LETTERS = ['O', 'A', 'I', 'D', 'V'] as const;

export const WinampMainDeckModule: React.FC<WinampMainDeckModuleProps> = React.memo(({
  track,
  trackIndex,
  isPlaying,
  isStandby,
  volume,
  repeatOne,
  shuffleEnabled,
  compact = false,
  poweredOff = false,
  eqVisible = true,
  playlistVisible = true,
  onToggleEqVisible,
  onTogglePlaylistVisible,
  onTogglePlay,
  onStop,
  onPrevious,
  onNext,
  onSeek,
  onChangeVolume,
  onToggleRepeatOne,
  onToggleShuffle,
  onOpenSpotifyModal,
}) => {
  const [analyzerMode, setAnalyzerMode] = useState<'spectrum' | 'oscilloscope'>('spectrum');
  const [remainingTimeMode, setRemainingTimeMode] = useState(false);
  const [balanceVal, setBalanceVal] = useState(0);
  const [oaidvActive, setOaidvActive] = useState<'O' | 'A' | 'I' | 'D' | 'V'>('A');

  const marqueeText = buildWinampMarqueeText(track, trackIndex);
  const handleToggleRemaining = useCallback(() => {
    setRemainingTimeMode((r) => !r);
  }, []);

  return (
    <section
      id="winamp-main-deck-module"
      data-testid="winamp-main-deck-module"
      data-no-drawer-swipe="true"
      aria-label="Winamp Main Player Deck"
      style={{ opacity: poweredOff ? 0.58 : 1 }}
      className={`pcw-winamp-chassis w-full max-w-full min-w-0 flex flex-col justify-between ${
        compact ? 'p-[3px]' : 'p-[5px]'
      } rounded-[2px] select-none shrink-0 transition-opacity duration-200`}
    >
      {/* Classic Winamp Titlebar with Horizontal Golden Ridges */}
      <div
        className={`flex items-center gap-1.5 ${compact ? 'h-[10px] mb-[2px]' : 'h-[12px] mb-[4px]'} shrink-0`}
      >
        <span className="w-[6px] h-[6px] bg-[#E6C245] border border-[#0D0E17] shrink-0" />
        <span className="flex-1 h-[6px] pcw-winamp-ridges" />
        <span
          className={`font-mono ${compact ? 'text-[7px]' : 'text-[8px]'} font-bold tracking-[0.14em] text-[#E6C245] uppercase shrink-0`}
        >
          WINAMP
        </span>
        <span className="flex-1 h-[6px] pcw-winamp-ridges" />
      </div>

      {/* 3-Line Winamp-Themed Synced Lyrics Bar (Strictly Above Song Title Bar) */}
      <WinampLyricsBarModule
        track={track}
        isStandby={isStandby}
        poweredOff={poweredOff}
        compact={compact}
      />

      {/* Song Title Bar (Directly Below 3-Line Lyrics Bar) */}
      <WinampSongTitleBar
        marqueeText={marqueeText}
        isPlaying={isPlaying}
        poweredOff={poweredOff}
        compact={compact}
      />

      {/* LCD Readout Bay: O A I D V + Timer + 19-Band Spectrum | 320 kbps + Vol/Bal + EQ/PL */}
      <div
        className={`grid grid-cols-[auto_minmax(0,1fr)] gap-1.5 ${compact ? 'mb-[2px]' : 'mb-[4px]'}`}
      >
        <div className="flex items-stretch gap-[2px]">
          {/* Vertical O A I D V Clutterbar */}
          <div
            aria-label="Winamp Clutterbar"
            className="bg-[#000000] border border-[#0D0E17] px-[2px] py-[1px] flex flex-col justify-between items-center shrink-0"
          >
            {WINAMP_OAIDV_LETTERS.map((letter) => {
              const active = oaidvActive === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setOaidvActive(letter)}
                  className={`font-mono text-[6px] leading-none font-bold cursor-pointer ${
                    active ? 'text-[#00FF00]' : 'text-[#6C708F] hover:text-[#E6C245]'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col justify-between gap-[2px]">
            <WinampMainLcdTimerButton
              isPlaying={isPlaying}
              isStandby={isStandby}
              poweredOff={poweredOff}
              compact={compact}
              durationSec={track.durationSec}
              remainingTimeMode={remainingTimeMode}
              onToggleRemaining={handleToggleRemaining}
            />

            <button
              type="button"
              onClick={() =>
                setAnalyzerMode((m) => (m === 'spectrum' ? 'oscilloscope' : 'spectrum'))
              }
              title="Click to toggle Spectrum / Oscilloscope"
              className={`${
                compact ? 'w-[62px] h-[14px]' : 'w-[74px] h-[19px]'
              } bg-[#000000] border border-[#0D0E17] px-[2px] py-[2px] flex items-end justify-between cursor-pointer overflow-hidden`}
            >
              <WinampAnalyzerCanvas
                mode={analyzerMode}
                isPlaying={isPlaying && !poweredOff}
                isStandby={isStandby}
                width={compact ? 58 : 70}
                height={compact ? 10 : 15}
                barCount={19}
              />
            </button>
          </div>
        </div>

        <div
          className={`min-w-0 flex flex-col justify-between ${
            compact ? 'gap-[1.5px]' : 'gap-[3px]'
          }`}
        >
          <div className="flex items-center justify-between gap-1 font-mono text-[7.5px] leading-none">
            <div className="flex items-center gap-[3px]">
              <span
                style={{ color: poweredOff ? '#144214' : '#00FF00' }}
                className="bg-[#000000] border border-[#0D0E17] px-1 py-[1px]"
              >
                320
              </span>
              <span className="text-[#9AA0BC]">kbps</span>
              <span
                style={{ color: poweredOff ? '#144214' : '#00FF00' }}
                className="bg-[#000000] border border-[#0D0E17] px-1 py-[1px]"
              >
                44
              </span>
              <span className="text-[#9AA0BC]">kHz</span>
            </div>
            <span
              style={{ color: poweredOff ? '#144214' : '#00FF00' }}
              className="font-bold uppercase text-[7px]"
            >
              STEREO
            </span>
          </div>

          <div className="flex items-center gap-1">
            <input
              type="range"
              aria-label="Docked Winamp Volume"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
              style={{
                background: 'linear-gradient(90deg, #00C83C 0%, #E6C245 65%, #D62828 100%)',
              }}
              className="flex-1 min-w-0 h-[4px] accent-[#D0D4E4] cursor-pointer"
            />
            <input
              type="range"
              aria-label="Docked Winamp Balance"
              min={-50}
              max={50}
              value={balanceVal}
              onChange={(e) => setBalanceVal(Number(e.target.value))}
              className={`${
                compact ? 'w-[24px]' : 'w-[30px]'
              } h-[4px] bg-[#0B0D12] accent-[#D0D4E4] cursor-pointer shrink-0`}
            />
            <div className="flex items-center gap-[2px] shrink-0">
              <button
                type="button"
                data-active={eqVisible ? 'true' : 'false'}
                onClick={onToggleEqVisible}
                className={`pcw-winamp-btn h-[14px] px-1 font-mono text-[6.5px] font-bold cursor-pointer ${
                  eqVisible ? 'text-[#00FF00]' : 'text-[#9EA3B8]'
                }`}
              >
                EQ
              </button>
              <button
                type="button"
                data-active={playlistVisible ? 'true' : 'false'}
                onClick={onTogglePlaylistVisible}
                className={`pcw-winamp-btn h-[14px] px-1 font-mono text-[6.5px] font-bold cursor-pointer ${
                  playlistVisible ? 'text-[#00FF00]' : 'text-[#9EA3B8]'
                }`}
              >
                PL
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Seek Scrubber Bar */}
      <div className={`${compact ? 'mb-[2px]' : 'mb-[4px]'} flex items-center`}>
        <WinampMainSeekBar
          durationSec={track.durationSec}
          isStandby={isStandby}
          onSeek={onSeek}
        />
      </div>

      {/* Enlarged Transport Buttons + SHUFFLE / REPEAT */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex-1 flex items-center gap-[3px]">
          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous"
            className={`pcw-winamp-btn flex-1 ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } flex items-center justify-center cursor-pointer`}
          >
            <SkipBack className="w-3 h-3 fill-current" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label="Play"
            className={`pcw-winamp-btn flex-1 ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } flex items-center justify-center text-[#00FF00] cursor-pointer`}
          >
            <Play className="w-3 h-3 fill-current" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label="Pause"
            className={`pcw-winamp-btn flex-1 ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } flex items-center justify-center cursor-pointer`}
          >
            <Pause className="w-3 h-3 fill-current" />
          </button>
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop"
            className={`pcw-winamp-btn flex-1 ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } flex items-center justify-center cursor-pointer`}
          >
            <Square className="w-2.5 h-2.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next"
            className={`pcw-winamp-btn flex-1 ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } flex items-center justify-center cursor-pointer`}
          >
            <SkipForward className="w-3 h-3 fill-current" />
          </button>
          <button
            type="button"
            onClick={onOpenSpotifyModal}
            aria-label="Open Playlist / Eject"
            className={`pcw-winamp-btn w-[22px] ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } flex items-center justify-center text-[9px] font-bold cursor-pointer shrink-0`}
          >
            ⏏
          </button>
        </div>

        <div className="flex items-center gap-[2px] shrink-0">
          <button
            type="button"
            data-active={shuffleEnabled ? 'true' : 'false'}
            onClick={onToggleShuffle}
            className={`pcw-winamp-btn ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } px-1 font-mono text-[7px] font-bold cursor-pointer ${
              shuffleEnabled ? 'text-[#00FF00]' : 'text-[#9EA3B8]'
            }`}
          >
            SHUFFLE
          </button>
          <button
            type="button"
            data-active={repeatOne ? 'true' : 'false'}
            onClick={onToggleRepeatOne}
            className={`pcw-winamp-btn ${
              compact ? 'h-[20px]' : 'h-[22px]'
            } px-1 font-mono text-[7px] font-bold cursor-pointer ${
              repeatOne ? 'text-[#00FF00]' : 'text-[#9EA3B8]'
            }`}
          >
            REPEAT
          </button>
        </div>
      </div>
    </section>
  );
});
WinampMainDeckModule.displayName = 'WinampMainDeckModule';

/* ============================================================================
   Middle-Left Window: WINAMP EQUALIZER (+12/0/-12 db, Golden Spline, 10 Bands)
   ============================================================================ */

interface VerticalFaderProps {
  label: string;
  dbValue: number;
  onChangeDb: (nextDb: number) => void;
  compact?: boolean;
  registerSlotRef?: (el: HTMLDivElement | null) => void;
  registerGlowRef?: (el: HTMLDivElement | null) => void;
}

const WinampEqVerticalFader: React.FC<VerticalFaderProps> = React.memo(({
  label,
  dbValue,
  onChangeDb,
  compact = false,
  registerSlotRef,
  registerGlowRef,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const norm = dbToNormalized01(dbValue);
  const thumbBottomPct = norm * 78;

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return;
    const ratioFromBottom = 1 - (clientY - rect.top) / rect.height;
    onChangeDb(normalized01ToDb(ratioFromBottom));
  };

  const trackColor = norm > 0.72 ? '#EF4444' : norm > 0.48 ? '#EAB308' : '#22C55E';

  return (
    <div className="flex flex-col items-center gap-[2px] min-w-0 flex-1 select-none">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Winamp EQ ${label} Hz`}
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={dbValue}
        title={`${label} Hz: ${dbValue > 0 ? `+${dbValue}` : dbValue} dB (Double-click to reset)`}
        onDoubleClick={() => onChangeDb(0)}
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if ((e.buttons & 1) === 1 || e.pointerType === 'touch') {
            updateFromClientY(e.clientY);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChangeDb(Math.min(12, dbValue + 1));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChangeDb(Math.max(-12, dbValue - 1));
          }
        }}
        className={`relative ${
          compact ? 'w-[9px] h-[26px]' : 'w-[11px] h-[44px]'
        } bg-[#0B0D12] border border-[#07080C] shadow-[inset_1px_1px_2px_rgba(0,0,0,0.9),1px_1px_0_rgba(120,126,152,0.3)] rounded-[1px] cursor-ns-resize touch-none flex items-center justify-center`}
      >
        {/* Classic Red -> Yellow -> Green Track Slot */}
        <div
          ref={registerSlotRef}
          aria-hidden="true"
          style={{
            background: 'linear-gradient(to bottom, #D62828 0%, #E6C245 48%, #00C83C 100%)',
            opacity: 0.45,
          }}
          className="w-[3px] h-[88%] rounded-full"
        />

        {/* Subtle Live Audio-Reactive Center Glow (GPU-composited scaleY via sharedAnimationClock) */}
        <div
          ref={registerGlowRef}
          aria-hidden="true"
          style={{
            height: '92%',
            backgroundColor: trackColor,
            opacity: 0,
            transform: 'scaleY(0.08)',
            transformOrigin: 'bottom',
          }}
          className="absolute bottom-[4%] w-[4px] rounded-full pointer-events-none"
        />

        {/* Metallic Slotted Winamp Thumb */}
        <div
          aria-hidden="true"
          style={{ bottom: `${thumbBottomPct}%` }}
          className="absolute left-1/2 -translate-x-1/2 w-[11px] h-[7px] rounded-[1px] bg-gradient-to-b from-[#A2A7BD] via-[#676B80] to-[#3B3E4D] border-t border-l border-[#CFD4E8] border-r border-b border-[#11131B] shadow-[0_1px_2px_rgba(0,0,0,0.85)] flex items-center justify-center pointer-events-none"
        >
          <span className="w-[6px] h-[1px] bg-[#00FF00]" />
        </div>
      </div>

      <span className="font-mono text-[6.5px] leading-none text-[#A3A8BD] tracking-tighter">
        {label}
      </span>
    </div>
  );
});
WinampEqVerticalFader.displayName = 'WinampEqVerticalFader';

interface WinampEqualizerModuleProps {
  eqEnabled: boolean;
  eqAuto: boolean;
  preampDb: number;
  bandsDb: number[];
  isPlaying: boolean;
  compact?: boolean;
  poweredOff?: boolean;
  className?: string;
  onToggleEqEnabled: () => void;
  onToggleEqAuto: () => void;
  onChangePreampDb: (db: number) => void;
  onChangeBandDb: (idx: number, db: number) => void;
  onApplyPreset: (preampDb: number, bandsDb: number[]) => void;
}

export const WinampEqualizerModule: React.FC<WinampEqualizerModuleProps> = React.memo(({
  eqEnabled,
  eqAuto,
  preampDb,
  bandsDb,
  isPlaying,
  compact = false,
  poweredOff = false,
  className = '',
  onToggleEqEnabled,
  onToggleEqAuto,
  onChangePreampDb,
  onChangeBandDb,
  onApplyPreset,
}) => {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);
  const glowRefs = useRef<Array<HTMLDivElement | null>>([]);

  const svgHeight = compact ? 13 : 18;
  const { linePoints, areaPoints } = useMemo(
    () => computeWinampEqSplinePath(preampDb, bandsDb, 114, svgHeight),
    [preampDb, bandsDb, svgHeight]
  );

  // Drive live fader glow bars cleanly through singleton sharedAnimationClock without React re-renders
  useEffect(() => {
    const resetMeters = () => {
      for (let i = 0; i < 11; i++) {
        const slot = slotRefs.current[i];
        const glow = glowRefs.current[i];
        if (slot) slot.style.opacity = '0.45';
        if (glow) {
          glow.style.opacity = '0';
          glow.style.transform = 'scaleY(0.08)';
        }
      }
    };

    if (!isPlaying || poweredOff) {
      resetMeters();
      return;
    }

    const unsubscribe = sharedAnimationClock.subscribe((frame) => {
      if (frame.isIdleReset) {
        resetMeters();
        return;
      }
      const preVal = frame.spectrum[0] ?? 0;
      const preSlot = slotRefs.current[0];
      const preGlow = glowRefs.current[0];
      if (preSlot) preSlot.style.opacity = (0.45 + preVal * 0.45).toFixed(2);
      if (preGlow) {
        preGlow.style.opacity = preVal > 0.05 ? '0.55' : '0';
        preGlow.style.transform = `scaleY(${Math.max(0.08, preVal).toFixed(3)})`;
      }

      for (let idx = 0; idx < 10; idx++) {
        const specIdx = Math.min(frame.spectrum.length - 1, Math.floor(idx * 1.8));
        const val = eqEnabled ? (frame.spectrum[specIdx] ?? 0) : 0;
        const slot = slotRefs.current[idx + 1];
        const glow = glowRefs.current[idx + 1];
        if (slot) slot.style.opacity = (0.45 + val * 0.45).toFixed(2);
        if (glow) {
          glow.style.opacity = val > 0.05 ? '0.55' : '0';
          glow.style.transform = `scaleY(${Math.max(0.08, val).toFixed(3)})`;
        }
      }
    });

    return () => {
      unsubscribe();
      resetMeters();
    };
  }, [isPlaying, poweredOff, eqEnabled]);

  return (
    <section
      id="winamp-equalizer-module"
      data-testid="winamp-equalizer-module"
      data-no-drawer-swipe="true"
      aria-label="Winamp Graphic Equalizer"
      style={{ opacity: poweredOff ? 0.58 : 1 }}
      className={`pcw-winamp-chassis relative max-w-full min-w-0 flex flex-col justify-between ${
        compact ? 'p-[3px]' : 'p-[5px]'
      } rounded-[2px] select-none transition-opacity duration-200 ${className}`}
    >
      {/* Top Winamp Titlebar with Horizontal Golden Ridges */}
      <div
        className={`flex items-center gap-1.5 ${compact ? 'h-[10px] mb-[2px]' : 'h-[12px] mb-[3px]'} shrink-0`}
      >
        <span className="w-[6px] h-[6px] bg-[#E6C245] border border-[#0D0E17] shrink-0" />
        <span className="flex-1 h-[6px] pcw-winamp-ridges" />
        <span
          className={`font-mono ${compact ? 'text-[7px]' : 'text-[8px]'} font-bold tracking-[0.14em] text-[#E6C245] uppercase shrink-0`}
        >
          WINAMP EQUALIZER
        </span>
        <span className="flex-1 h-[6px] pcw-winamp-ridges" />
      </div>

      {/* Controls Row: ON / AUTO LED Toggles + Golden EQ Curve Box + PRESETS */}
      <div
        className={`flex items-center justify-between gap-1.5 ${compact ? 'mb-[2px]' : 'mb-[3px]'} shrink-0`}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="winamp-eq-on-btn"
            data-active={eqEnabled ? 'true' : 'false'}
            onClick={onToggleEqEnabled}
            className="pcw-winamp-btn h-[16px] px-1 font-mono text-[7.5px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span
              className={`w-[4.5px] h-[4.5px] rounded-full ${
                eqEnabled ? 'bg-[#00FF00] shadow-[0_0_5px_#00FF00]' : 'bg-[#283328]'
              }`}
            />
            <span className={eqEnabled ? 'text-[#00FF00]' : 'text-[#8C91A6]'}>ON</span>
          </button>
          <button
            type="button"
            data-active={eqAuto ? 'true' : 'false'}
            onClick={onToggleEqAuto}
            className="pcw-winamp-btn h-[16px] px-1 font-mono text-[7.5px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span
              className={`w-[4.5px] h-[4.5px] rounded-full ${
                eqAuto ? 'bg-[#00FF00] shadow-[0_0_5px_#00FF00]' : 'bg-[#283328]'
              }`}
            />
            <span className={eqAuto ? 'text-[#00FF00]' : 'text-[#8C91A6]'}>AUTO</span>
          </button>
        </div>

        {/* Black EQ Curve Visualizer Box */}
        <div className="flex-1 min-w-[64px] max-w-[140px] bg-[#000000] border border-[#0D0E17] shadow-[inset_1px_1px_3px_rgba(0,0,0,0.95),1px_1px_0_rgba(110,115,140,0.35)] px-1 py-[1px] flex items-center justify-center">
          <svg
            viewBox={`0 0 114 ${svgHeight}`}
            className={`w-full ${compact ? 'h-[15px]' : 'h-[18px]'}`}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="pcwEqSplineGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FF2E2E" />
                <stop offset="48%" stopColor="#E6C245" />
                <stop offset="100%" stopColor="#00FF00" />
              </linearGradient>
              <linearGradient id="pcwEqAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(230, 194, 69, 0.25)" />
                <stop offset="100%" stopColor="rgba(0, 255, 0, 0.04)" />
              </linearGradient>
            </defs>
            <line
              x1="0"
              y1={svgHeight / 2}
              x2="114"
              y2={svgHeight / 2}
              stroke="#2C303D"
              strokeWidth="0.7"
              strokeDasharray="2 2"
            />
            <polygon points={areaPoints} fill="url(#pcwEqAreaGrad)" />
            <polyline
              points={linePoints}
              fill="none"
              stroke={eqEnabled ? 'url(#pcwEqSplineGrad)' : '#525666'}
              strokeWidth="1.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Presets Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setPresetsOpen((prev) => !prev)}
            className="pcw-winamp-btn h-[16px] px-1.5 font-mono text-[7.5px] font-bold tracking-wider uppercase cursor-pointer"
          >
            PRESETS
          </button>
          {presetsOpen && (
            <div className="absolute right-0 bottom-full mb-1 z-50 w-28 pcw-winamp-chassis p-1 space-y-0.5">
              {WINAMP_EQ_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onApplyPreset(preset.preampDb, [...preset.bandsDb]);
                    setPresetsOpen(false);
                  }}
                  className="w-full px-1.5 py-1 text-left font-mono text-[9.5px] text-[#00FF00] bg-[#000000] hover:bg-[#0000FF] hover:text-white cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sliders Bay: +12/0/-12 db + PREAMP + 10 Frequency Faders (60Hz .. 16KHz) */}
      <div className="flex items-end gap-1 pt-[2px]">
        <div className="flex items-end gap-1 pr-1 border-r border-[#494D61]">
          <div
            className={`hidden sm:flex flex-col justify-between ${
              compact ? 'h-[36px]' : 'h-[48px]'
            } pb-[8px] font-mono text-[6px] text-[#8F94AA] leading-none text-right`}
          >
            <span>+12</span>
            <span>0db</span>
            <span>-12</span>
          </div>
          <WinampEqVerticalFader
            label="PRE"
            dbValue={preampDb}
            onChangeDb={onChangePreampDb}
            compact={compact}
            registerSlotRef={(el) => {
              slotRefs.current[0] = el;
            }}
            registerGlowRef={(el) => {
              glowRefs.current[0] = el;
            }}
          />
        </div>

        <div className="flex-1 min-w-0 flex items-end justify-between gap-[1px]">
          {WINAMP_EQ_BAND_LABELS.map((bandLabel, idx) => (
            <WinampEqVerticalFader
              key={bandLabel}
              label={bandLabel}
              dbValue={bandsDb[idx] ?? 0}
              onChangeDb={(nextDb) => onChangeBandDb(idx, nextDb)}
              compact={compact}
              registerSlotRef={(el) => {
                slotRefs.current[idx + 1] = el;
              }}
              registerGlowRef={(el) => {
                glowRefs.current[idx + 1] = el;
              }}
            />
          ))}
        </div>
      </div>
    </section>
  );
});
WinampEqualizerModule.displayName = 'WinampEqualizerModule';

/* ============================================================================
   Upper-Right Window: Winamp ALBUM ART Window (Part 1 Double-Click/Tap to Hide)
   ============================================================================ */

interface WinampAlbumArtModuleProps {
  artworkUrl: string;
  trackTitle: string;
  hideBoxArt: boolean;
  prefersReducedMotion: boolean;
  compact?: boolean;
  poweredOff?: boolean;
  doubleTapHideArtBind: DoubleTapHideArtBindings;
}

export const WinampAlbumArtModule: React.FC<WinampAlbumArtModuleProps> = React.memo(({
  artworkUrl,
  trackTitle,
  hideBoxArt,
  prefersReducedMotion,
  compact = false,
  poweredOff = false,
  doubleTapHideArtBind,
}) => (
  <section
    id="album-art-holder-box"
    data-testid="winamp-album-art-module"
    data-no-drawer-swipe="true"
    aria-label="Winamp Album Art"
    aria-hidden={hideBoxArt ? 'true' : undefined}
    title="Double-click or double-tap to hide album art"
    onDoubleClick={doubleTapHideArtBind.onDoubleClick}
    onPointerDownCapture={doubleTapHideArtBind.onPointerDownCapture}
    onPointerUpCapture={doubleTapHideArtBind.onPointerUpCapture}
    style={{
      opacity: hideBoxArt ? 0 : poweredOff ? 0.58 : 1,
      transform: `scale(${hideBoxArt ? 0.94 : 1})`,
      transition: prefersReducedMotion
        ? 'none'
        : 'opacity 220ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
      pointerEvents: hideBoxArt ? 'none' : 'auto',
    }}
    className={`pcw-winamp-chassis h-full w-full min-w-0 flex flex-col justify-between ${
      compact ? 'p-[3px]' : 'p-[5px]'
    } rounded-[2px] select-none cursor-pointer`}
  >
    {/* Top Titlebar */}
    <div
      className={`flex items-center gap-1 ${compact ? 'h-[10px] mb-[2px]' : 'h-[12px] mb-[4px]'} shrink-0`}
    >
      <span className="w-[5px] h-[5px] bg-[#E6C245] border border-[#0D0E17] shrink-0" />
      <span className="flex-1 h-[6px] pcw-winamp-ridges" />
      <span
        className={`font-mono ${compact ? 'text-[6.5px]' : 'text-[7.5px]'} font-bold tracking-[0.12em] text-[#E6C245] uppercase shrink-0`}
      >
        ALBUM ART
      </span>
      <span className="flex-1 h-[6px] pcw-winamp-ridges" />
    </div>

    {/* Recessed Black Viewport Holding Clean Square Cover */}
    <div className="flex-1 min-h-0 w-full bg-[#000000] border border-[#0D0E17] shadow-[inset_1px_1px_3px_rgba(0,0,0,0.95),1px_1px_0_rgba(108,112,143,0.3)] p-[4px] flex items-center justify-center overflow-hidden">
      <div className="relative aspect-square h-full max-w-full max-h-full bg-[#11131C] border border-[#2B2F44] overflow-hidden flex items-center justify-center">
        {artworkUrl ? (
          <img
            src={artworkUrl}
            alt={trackTitle}
            draggable={false}
            className="w-full h-full object-cover select-none"
          />
        ) : (
          <Disc3 className="w-7 h-7 text-[#00FF00]/45" />
        )}
      </div>
    </div>
  </section>
));
WinampAlbumArtModule.displayName = 'WinampAlbumArtModule';

/* ============================================================================
   Mobile Vertical Transport Bar (Thumb-Sized >= 42px Controls per Part 5.4)
   ============================================================================ */

interface WinampCompactTransportBarProps {
  isPlaying: boolean;
  isStandby: boolean;
  eqEnabled?: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleEqEnabled?: () => void;
}

export const WinampCompactTransportBar: React.FC<WinampCompactTransportBarProps> = React.memo(({
  isPlaying,
  onTogglePlay,
  onStop,
  onPrevious,
  onNext,
}) => (
  <section
    id="winamp-compact-transport-bar"
    data-testid="winamp-compact-transport-bar"
    data-no-drawer-swipe="true"
    aria-label="Compact Winamp Transport Bar"
    style={{
      position: 'fixed',
      bottom: 'env(safe-area-inset-bottom, 0px)',
      left: 0,
      right: 0,
      width: '100%',
      zIndex: 60,
      paddingBottom: '5px',
    }}
    className="pcw-winamp-chassis w-full max-w-full min-w-0 px-[8px] pt-[5px] rounded-[2px] flex items-center justify-center shrink-0 select-none"
  >
    {/* Centered Enlarged Thumb-Friendly Transport Buttons (Prev, Play/Pause, Next, Stop) — No Time Counter */}
    <div className="w-full flex items-center justify-center gap-2 min-w-0">
      <button
        type="button"
        onClick={onPrevious}
        aria-label="Previous track"
        style={{ minHeight: '48px', maxWidth: '96px' }}
        className="pcw-winamp-btn flex-1 h-[48px] px-2 flex items-center justify-center cursor-pointer"
      >
        <SkipBack className="w-5 h-5 fill-current" />
      </button>
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        style={{ minHeight: '48px', maxWidth: '96px' }}
        className="pcw-winamp-btn flex-1 h-[48px] px-2 flex items-center justify-center text-[#00FF00] cursor-pointer"
      >
        {isPlaying ? (
          <Pause className="w-5 h-5 fill-current" />
        ) : (
          <Play className="w-5 h-5 fill-current" />
        )}
      </button>
      <button
        type="button"
        onClick={onNext}
        aria-label="Next track"
        style={{ minHeight: '48px', maxWidth: '96px' }}
        className="pcw-winamp-btn flex-1 h-[48px] px-2 flex items-center justify-center cursor-pointer"
      >
        <SkipForward className="w-5 h-5 fill-current" />
      </button>
      <button
        type="button"
        onClick={onStop}
        aria-label="Stop"
        style={{ minHeight: '48px', maxWidth: '96px' }}
        className="pcw-winamp-btn flex-1 h-[48px] px-2 flex items-center justify-center cursor-pointer"
      >
        <Square className="w-[18px] h-[18px] fill-current" />
      </button>
    </div>
  </section>
));
WinampCompactTransportBar.displayName = 'WinampCompactTransportBar';

/* ============================================================================
   WINAMP LIBRARY (Search, #0000FF Highlight, # | Title | Artist | Time Grid)
   ============================================================================ */

const WINAMP_PLAYLIST_GRID_TEMPLATE = '30px minmax(0, 1fr) clamp(72px, 11ch, 96px) 44px';

interface WinampPlaylistRowProps {
  track: TrackItem;
  displayIdx: number;
  isSelected: boolean;
  onSelect: (trackId: string) => void;
}

const WinampPlaylistRow = React.memo<WinampPlaylistRowProps>(
  ({ track, displayIdx, isSelected, onSelect }) => (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      data-testid={`pcw-playlist-row-${displayIdx}`}
      onClick={() => onSelect(track.id)}
      style={{
        gridTemplateColumns: WINAMP_PLAYLIST_GRID_TEMPLATE,
        backgroundColor: isSelected ? '#0000FF' : 'transparent',
        color: isSelected ? '#FFFFFF' : '#00FF00',
      }}
      className="w-full px-1.5 py-[2.5px] grid items-center gap-1.5 text-left font-mono text-[10.5px] leading-[1.3] hover:bg-[#101838] cursor-pointer"
    >
      <span data-testid="winamp-playlist-index-cell" className="tabular-nums truncate text-left">
        {displayIdx + 1}.
      </span>
      <span data-testid="winamp-playlist-title-cell" className="truncate text-left">
        {track.title}
      </span>
      <span
        data-testid="winamp-playlist-artist-cell"
        title={track.artist}
        className="winamp-playlist-artist-cell truncate text-left opacity-90"
      >
        {formatWinampArtist(track.artist)}
      </span>
      <span
        data-testid="winamp-playlist-time-cell"
        className="shrink-0 tabular-nums text-right"
      >
        {formatWinampTrackDuration(track.durationSec)}
      </span>
    </button>
  )
);
WinampPlaylistRow.displayName = 'WinampPlaylistRow';

interface WinampPlaylistModuleProps {
  tracks: TrackItem[];
  activeTrackId: string;
  isPlaying: boolean;
  compact?: boolean;
  poweredOff?: boolean;
  highlightFlash?: boolean;
  onSelectTrack: (trackId: string) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onOpenSpotifyModal: () => void;
}

export const WinampPlaylistModule: React.FC<WinampPlaylistModuleProps> = React.memo(({
  tracks,
  activeTrackId,
  isPlaying,
  compact = false,
  poweredOff = false,
  highlightFlash = false,
  onSelectTrack,
  onTogglePlay,
  onOpenSpotifyModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [cursorTrackId, setCursorTrackId] = useState<string>(activeTrackId);
  const [sortKey, setSortKey] = useState<'original' | 'title' | 'artist' | 'duration'>('original');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  useEffect(() => {
    setCursorTrackId(activeTrackId);
  }, [activeTrackId]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`maxyoutify_winamp_sort_v1_${activeTrackId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.sortKey && parsed.sortDir) {
          setSortKey(parsed.sortKey);
          setSortDir(parsed.sortDir);
        }
      }
    } catch {
      // ignore
    }
  }, [activeTrackId]);

  const saveSortPref = (key: 'original' | 'title' | 'artist' | 'duration', dir: 'asc' | 'desc') => {
    setSortKey(key);
    setSortDir(dir);
    setSortMenuOpen(false);
    try {
      localStorage.setItem(`maxyoutify_winamp_sort_v1_${activeTrackId}`, JSON.stringify({ sortKey: key, sortDir: dir }));
    } catch {
      // ignore
    }
  };

  const handleHeaderClick = (key: 'title' | 'artist' | 'duration') => {
    if (sortKey === key) {
      saveSortPref(key, sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      saveSortPref(key, 'asc');
    }
  };

  const validTracks = useMemo(
    () => tracks.filter((t) => t.id !== 'standby-empty' && t.durationSec > 0),
    [tracks]
  );

  const validIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    validTracks.forEach((tr, i) => map.set(tr.id, i));
    return map;
  }, [validTracks]);

  const sortedTracks = useMemo(() => {
    const list = [...validTracks];
    if (sortKey === 'original') return list;

    const stripThe = (str: string) => {
      const trimmed = (str || '').trim().toLowerCase();
      return trimmed.startsWith('the ') ? trimmed.slice(4).trim() : trimmed;
    };

    list.sort((a, b) => {
      let res = 0;
      if (sortKey === 'title') {
        const at = stripThe(a.title);
        const bt = stripThe(b.title);
        res = at.localeCompare(bt, undefined, { sensitivity: 'accent' });
      } else if (sortKey === 'artist') {
        const aa = stripThe(a.artist);
        const ba = stripThe(b.artist);
        res = aa.localeCompare(ba, undefined, { sensitivity: 'accent' });
      } else if (sortKey === 'duration') {
        res = (a.durationSec || 0) - (b.durationSec || 0);
      }
      return sortDir === 'asc' ? res : -res;
    });

    return list;
  }, [validTracks, sortKey, sortDir]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedTracks;
    return sortedTracks.filter((tr) => tr.title.toLowerCase().includes(q));
  }, [sortedTracks, searchQuery]);

  const totalSec = useMemo(() => sumPlaylistDurationSec(validTracks), [validTracks]);

  const handleRowSelect = useCallback(
    (id: string) => {
      setCursorTrackId(id);
      onSelectTrack(id);
    },
    [onSelectTrack]
  );

  const handlePlaySelected = useCallback(() => {
    if (cursorTrackId && cursorTrackId !== activeTrackId) {
      onSelectTrack(cursorTrackId);
    } else if (!isPlaying) {
      onTogglePlay();
    } else if (filteredTracks[0]) {
      onSelectTrack(filteredTracks[0].id);
    }
  }, [cursorTrackId, activeTrackId, isPlaying, filteredTracks, onSelectTrack, onTogglePlay]);

  const handlePlayAll = useCallback(() => {
    if (validTracks[0]) {
      onSelectTrack(validTracks[0].id);
    } else {
      onOpenSpotifyModal();
    }
  }, [validTracks, onSelectTrack, onOpenSpotifyModal]);

  return (
    <section
      id="winamp-playlist-module"
      data-testid="winamp-playlist-module"
      data-no-drawer-swipe="true"
      aria-label="Winamp Library"
      style={{ opacity: poweredOff ? 0.58 : 1 }}
      className={`pcw-winamp-chassis h-full max-w-full min-w-0 flex-1 min-h-0 flex flex-col ${
        compact ? 'p-[4px]' : 'p-[5px]'
      } rounded-[2px] select-none transition-opacity duration-200 ${
        highlightFlash ? 'pcw-playlist-focus-flash' : ''
      }`}
    >
      {/* Ribbed Titlebar */}
      <div
        className={`flex items-center gap-1.5 ${
          compact ? 'h-[10px] mb-[2px]' : 'h-[12px] mb-[4px]'
        } shrink-0`}
      >
        <span className="w-[6px] h-[6px] bg-[#E6C245] border border-[#0D0E17] shrink-0" />
        <span className="flex-1 h-[6px] pcw-winamp-ridges" />
        <span
          className={`font-mono ${
            compact ? 'text-[7px]' : 'text-[8px]'
          } font-bold tracking-[0.14em] text-[#E6C245] uppercase shrink-0`}
        >
          WINAMP LIBRARY
        </span>
        <span className="flex-1 h-[6px] pcw-winamp-ridges" />
      </div>

      {/* Live Search Bar */}
      <div className="mb-[3px] flex items-center gap-1.5 shrink-0">
        <label
          htmlFor="winamp-library-search"
          className="font-mono text-[8.5px] font-bold text-[#D6DAEB] shrink-0 flex items-center gap-1"
        >
          <Search className="w-2.5 h-2.5 text-[#E6C245]" />
          <span>Search:</span>
        </label>
        <div className="relative flex-1 min-w-0 flex items-center bg-[#000000] border border-[#0D0E17] shadow-[inset_1px_1px_2px_rgba(0,0,0,0.9),1px_1px_0_rgba(108,112,143,0.3)]">
          <input
            id="winamp-library-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter song titles..."
            className="w-full bg-transparent px-1.5 py-[2px] font-mono text-[10px] text-[#00FF00] placeholder:text-[#2D692D] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="pr-1 text-[#8E94AB] hover:text-white cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Sortable Header Row (# | Title | Artist | Time) */}
      <div
        data-testid="winamp-playlist-header"
        style={{ gridTemplateColumns: WINAMP_PLAYLIST_GRID_TEMPLATE }}
        className="bg-[#11131C] border-b border-[#2B2F44] px-1.5 py-1 grid items-center gap-1.5 font-mono text-[9px] font-bold text-[#E6C245] shrink-0 select-none"
      >
        <span className="text-left">#</span>
        <button
          type="button"
          onClick={() => handleHeaderClick('title')}
          className="flex items-center gap-1 hover:text-white cursor-pointer truncate text-left"
        >
          <span>Title</span>
          {sortKey === 'title' && <span>{sortDir === 'asc' ? '▲' : '▼'}</span>}
        </button>
        <button
          type="button"
          onClick={() => handleHeaderClick('artist')}
          className="flex items-center gap-0.5 hover:text-white cursor-pointer truncate text-left"
        >
          <span>Artist</span>
          {sortKey === 'artist' && <span>{sortDir === 'asc' ? '▲' : '▼'}</span>}
        </button>
        <button
          type="button"
          onClick={() => handleHeaderClick('duration')}
          className="hover:text-white cursor-pointer tabular-nums text-right"
        >
          Time {sortKey === 'duration' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
        </button>
      </div>

      {/* Black High-Contrast Monospaced Song-Titles-Only Listing (#0000FF Selection Highlight) */}
      <div className="pcw-winamp-scroll flex-1 min-h-0 bg-[#000000] border border-[#0D0E17] shadow-[inset_1px_1px_3px_rgba(0,0,0,0.95),1px_1px_0_rgba(108,112,143,0.3)] overflow-y-auto px-1 py-1">
        {validTracks.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-1.5 text-center px-3 py-4">
            <p className="font-mono text-[11px] text-[#00FF00]">
              [ NO TRACKS IN WINAMP LIBRARY ]
            </p>
            <button
              type="button"
              onClick={onOpenSpotifyModal}
              className="pcw-winamp-btn px-2.5 py-1 font-mono text-[10px] font-bold text-[#00FF00] cursor-pointer"
            >
              + LOAD SPOTIFY PLAYLIST / SEARCH
            </button>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="h-full flex items-center justify-center px-3 py-4">
            <p className="font-mono text-[10px] text-[#E6C245]">
              No songs matching &quot;{searchQuery}&quot;
            </p>
          </div>
        ) : (
          <div role="listbox" aria-label="Playlist Tracks" className="space-y-[1px]">
            {filteredTracks.map((tr) => {
              const displayIdx = validIndexMap.get(tr.id) ?? 0;
              const isSelected = tr.id === activeTrackId || tr.id === cursorTrackId;
              return (
                <WinampPlaylistRow
                  key={tr.id}
                  track={tr}
                  displayIdx={displayIdx}
                  isSelected={isSelected}
                  onSelect={handleRowSelect}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Footer: Play, Enqueue, Play all, Enqueue all + Sort + ADD + Timer */}
      <div className="mt-[4px] flex flex-wrap items-center justify-between gap-1 shrink-0">
        <div className="relative flex items-center gap-[3px] flex-wrap">
          <button
            type="button"
            onClick={handlePlaySelected}
            className="pcw-winamp-btn h-[19px] px-2 font-mono text-[8px] font-bold text-[#00FF00] cursor-pointer"
          >
            Play
          </button>
          <button
            type="button"
            onClick={onOpenSpotifyModal}
            className="pcw-winamp-btn h-[19px] px-2 font-mono text-[8px] font-bold cursor-pointer"
          >
            Enqueue
          </button>
          <button
            type="button"
            onClick={handlePlayAll}
            className="pcw-winamp-btn h-[19px] px-2 font-mono text-[8px] font-bold cursor-pointer"
          >
            Play all
          </button>
          <button
            type="button"
            onClick={() => setSortMenuOpen((prev) => !prev)}
            className="pcw-winamp-btn h-[19px] px-2 font-mono text-[8px] font-bold text-[#E6C245] cursor-pointer"
          >
            Sort ▾
          </button>
          {sortMenuOpen && (
            <div className="absolute left-0 bottom-full mb-1 z-50 w-36 pcw-winamp-chassis p-1 space-y-0.5 shadow-2xl">
              <button
                type="button"
                onClick={() => saveSortPref('artist', 'asc')}
                className="w-full px-1.5 py-1 text-left font-mono text-[9.5px] text-[#00FF00] bg-[#000000] hover:bg-[#0000FF] hover:text-white cursor-pointer"
              >
                Sort by Artist
              </button>
              <button
                type="button"
                onClick={() => saveSortPref('title', 'asc')}
                className="w-full px-1.5 py-1 text-left font-mono text-[9.5px] text-[#00FF00] bg-[#000000] hover:bg-[#0000FF] hover:text-white cursor-pointer"
              >
                Sort by Title
              </button>
              <button
                type="button"
                onClick={() => saveSortPref('duration', 'asc')}
                className="w-full px-1.5 py-1 text-left font-mono text-[9.5px] text-[#00FF00] bg-[#000000] hover:bg-[#0000FF] hover:text-white cursor-pointer"
              >
                Sort by Duration
              </button>
              <div className="h-[1px] bg-[#494D61] my-0.5" />
              <button
                type="button"
                onClick={() => saveSortPref(sortKey, sortDir === 'asc' ? 'desc' : 'asc')}
                className="w-full px-1.5 py-1 text-left font-mono text-[9.5px] text-[#00FF00] bg-[#000000] hover:bg-[#0000FF] hover:text-white cursor-pointer"
              >
                Reverse order
              </button>
              <button
                type="button"
                onClick={() => saveSortPref('original', 'asc')}
                className="w-full px-1.5 py-1 text-left font-mono text-[9.5px] text-[#00FF00] bg-[#000000] hover:bg-[#0000FF] hover:text-white cursor-pointer"
              >
                Restore original order
              </button>
            </div>
          )}
          <button
            type="button"
            data-testid="winamp-add-file-btn"
            onClick={onOpenSpotifyModal}
            className="pcw-winamp-btn h-[19px] px-1.5 font-mono text-[8px] font-bold text-[#E6C245] inline-flex items-center gap-1 cursor-pointer"
            title="Load Spotify playlist or search tracks"
          >
            <FolderPlus className="w-2.5 h-2.5" />
            <span>+ ADD</span>
          </button>
        </div>

        {/* Track / Total Playlist Time Box */}
        <WinampLibraryTimeBox totalSec={totalSec} />
      </div>
    </section>
  );
});
WinampPlaylistModule.displayName = 'WinampPlaylistModule';
