import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { retroAudio } from '../utils/retroAudioEngine';
import { playbackClockStore } from '../utils/playbackStore';
import type { YouTubeGrabFrame } from '../utils/playerLogic';
import {
  WINAMP_DEFAULT_BANDS_DB,
  WIN98_BOOT_TIMINGS_MS,
  WIN98_SHUTDOWN_TIMINGS_MS,
  WIN98_BSOD_TIMINGS_MS,
  computeBsodTriggerDelayMs,
  computeScatteredFloppyDeskItems,
  formatWin98SystemClock,
  buildWinampMarqueeText,
  type Win98BootStage,
  type Win98PcPowerPhase,
  type Win98BsodPhase,
} from '../utils/pcWinampLogic';
import {
  Dell1998Monitor,
  Dell1998CpuTower,
  Dell1998HorizontalDesktopCpu,
} from './pcwinamp/Dell1998Hardware';
import { FloppyDiskDeskItem } from './pcwinamp/FloppyDiskDeskItem';
import {
  WinampThingerModule,
  WinampMainDeckModule,
  WinampEqualizerModule,
  WinampAlbumArtModule,
  WinampCompactTransportBar,
  WinampPlaylistModule,
  WinampLyricsBarModule,
  WinampSongTitleBar,
} from './pcwinamp/WinampSuiteModules';
import { useDoubleTapHideArt } from '../hooks/useDoubleTapHideArt';
import { useThemeAssets } from '../utils/themeStyleManager';
import { useThemeLifecycleGuard } from '../utils/themeLifecycleGuard';
import pcWinampCss from '../themes/pcWinamp.css?inline';
import type { TurntableDeckProps } from '../types/deckProps';

export const PcWinampDeck: React.FC<TurntableDeckProps> = React.memo(
  ({
    track,
    isPlaying,
    prefersReducedMotion,
    volume,
    repeatOne,
    shuffleEnabled,
    hideBoxArt = false,
    onToggleHideBoxArt,
    viewportLayout,
    playlistTracks = [],
    playlistName = 'Spotify Playlist',
    playlists = [],
    activePlaylistId,
    onSelectPlaylist,
    seekEvent,
    onTogglePlay,
    onStop,
    onPrevious,
    onNext,
    onSeek,
    onChangeVolume,
    onToggleRepeatOne,
    onToggleShuffle,
    onOpenSpotifyModal,
    onSelectTrack,
    onResolvedTrackMetadata,
    onPausePlayback,
    onResumePlaybackAt,
    onTvFullscreenChange,
  }) => {
    useThemeAssets('pc-winamp', pcWinampCss);
    useThemeLifecycleGuard('pc-winamp', '#pc-winamp-stage');

    const { doubleTapHideArtBind } = useDoubleTapHideArt(onToggleHideBoxArt);
    const [eqPanelVisible, setEqPanelVisible] = useState(true);
    const [playlistPanelVisible, setPlaylistPanelVisible] = useState(true);
    const isStandby = track.id === 'standby-empty' || track.durationSec <= 0;

    const [windowDims, setWindowDims] = useState(() => ({
      w: typeof window !== 'undefined' ? window.innerWidth : 1280,
      h: typeof window !== 'undefined' ? window.innerHeight : 800,
    }));

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const onResize = () => {
        setWindowDims({ w: window.innerWidth, h: window.innerHeight });
      };
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }, []);

    const isMobilePortrait =
      viewportLayout === 'mobile-portrait' ||
      (windowDims.w <= 767 && windowDims.h > windowDims.w);
    const isMobileLandscape =
      !isMobilePortrait &&
      (viewportLayout === 'mobile-landscape' ||
        (windowDims.w > windowDims.h && windowDims.h <= 580));

    // PART 3: Decoupled CRT Monitor Power vs. CPU Tower Power State Machines
    const [monitorPoweredOn, setMonitorPoweredOn] = useState(true);
    const [monitorPowerTransition, setMonitorPowerTransition] = useState<
      'idle' | 'collapsing' | 'expanding'
    >('idle');
    const [pcPowerPhase, setPcPowerPhase] = useState<Win98PcPowerPhase>('on');
    const [bootStage, setBootStage] = useState<Win98BootStage>(
      prefersReducedMotion ? 'desktop' : 'warmup'
    );
    const [bsodPhase, setBsodPhase] = useState<Win98BsodPhase>('none');

    const [eqEnabled, setEqEnabled] = useState(true);
    const [eqAuto, setEqAuto] = useState(false);
    const [preampDb, setPreampDb] = useState(1);
    const [bandsDb, setBandsDb] = useState<number[]>(() => [...WINAMP_DEFAULT_BANDS_DB]);

    const [systemTime, setSystemTime] = useState<Date>(() => new Date());

    const [floppyLedActive, setFloppyLedActive] = useState(false);
    const [insertingTrackId, setInsertingTrackId] = useState<string | null>(null);
    const [ejectingTrackId, setEjectingTrackId] = useState<string | null>(null);

    const [mediaPlayerOpen, setMediaPlayerOpen] = useState(false);
    const [wmpVideoId, setWmpVideoId] = useState<string>(track.youtubeVideoId || '');
    const [isResolvingVideo, setIsResolvingVideo] = useState(false);
    const [playlistFlash, setPlaylistFlash] = useState(false);

    const prevTrackIdRef = useRef<string>(track.id);
    const trackIdRef = useRef<string>(track.id);
    trackIdRef.current = track.id;

    const flickerTimersRef = useRef<number[]>([]);
    const bootTimersRef = useRef<number[]>([]);
    const monitorTimersRef = useRef<number[]>([]);
    const shutdownTimersRef = useRef<number[]>([]);
    const bsodScheduleTimerRef = useRef<number | null>(null);
    const bsodPhaseTimersRef = useRef<number[]>([]);
    const playlistFlashTimerRef = useRef<number | null>(null);
    const hasBsodTriggeredForTrackRef = useRef<boolean>(false);
    const bsodSavedPlaybackRef = useRef<{ wasPlaying: boolean; savedTimeSec: number }>({
      wasPlaying: false,
      savedTimeSec: 0,
    });

    const videoCacheRef = useRef<Map<string, string>>(new Map());
    const isPlayingRef = useRef(isPlaying);
    isPlayingRef.current = isPlaying;

    const clearBootTimers = useCallback(() => {
      bootTimersRef.current.forEach((t) => window.clearTimeout(t));
      bootTimersRef.current = [];
    }, []);

    const clearShutdownTimers = useCallback(() => {
      shutdownTimersRef.current.forEach((t) => window.clearTimeout(t));
      shutdownTimersRef.current = [];
    }, []);

    const clearMonitorTimers = useCallback(() => {
      monitorTimersRef.current.forEach((t) => window.clearTimeout(t));
      monitorTimersRef.current = [];
    }, []);

    const clearBsodTimers = useCallback(() => {
      if (bsodScheduleTimerRef.current !== null) {
        window.clearTimeout(bsodScheduleTimerRef.current);
        bsodScheduleTimerRef.current = null;
      }
      bsodPhaseTimersRef.current.forEach((t) => window.clearTimeout(t));
      bsodPhaseTimersRef.current = [];
    }, []);

    const runWin98BootSequence = useCallback(
      (accelerated = false) => {
        clearBootTimers();
        if (prefersReducedMotion) {
          setBootStage('desktop');
          return;
        }

        const scale = accelerated ? 0.52 : 1;
        setBootStage('warmup');

        bootTimersRef.current.push(
          window.setTimeout(() => {
            setBootStage('bios');
          }, Math.round(WIN98_BOOT_TIMINGS_MS.biosStartMs * scale))
        );

        bootTimersRef.current.push(
          window.setTimeout(() => {
            setBootStage('splash');
          }, Math.round(WIN98_BOOT_TIMINGS_MS.splashStartMs * scale))
        );

        bootTimersRef.current.push(
          window.setTimeout(() => {
            setBootStage('teal-wait');
          }, Math.round(WIN98_BOOT_TIMINGS_MS.tealStartMs * scale))
        );

        bootTimersRef.current.push(
          window.setTimeout(() => {
            setBootStage('desktop');
          }, Math.round(WIN98_BOOT_TIMINGS_MS.desktopStartMs * scale))
        );
      },
      [clearBootTimers, prefersReducedMotion]
    );

    // Boot once when entering PC / Winamp mode while PC power is ON
    useEffect(() => {
      runWin98BootSequence(false);
      return () => {
        clearBootTimers();
        clearMonitorTimers();
        clearShutdownTimers();
        clearBsodTimers();
        if (playlistFlashTimerRef.current !== null) {
          window.clearTimeout(playlistFlashTimerRef.current);
          playlistFlashTimerRef.current = null;
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleSkipBoot = useCallback(() => {
      clearBootTimers();
      setBootStage('desktop');
    }, [clearBootTimers]);

    // PART 3.1: Decoupled CRT Monitor Power Button (Does NOT pause music or turn off CPU)
    const handleToggleMonitorPower = useCallback(() => {
      if (pcPowerPhase !== 'on') return;
      clearMonitorTimers();

      if (monitorPoweredOn) {
        if (prefersReducedMotion) {
          setMonitorPoweredOn(false);
          setMonitorPowerTransition('idle');
          return;
        }
        setMonitorPowerTransition('collapsing');
        monitorTimersRef.current.push(
          window.setTimeout(() => {
            setMonitorPoweredOn(false);
            setMonitorPowerTransition('idle');
          }, 240)
        );
      } else {
        setMonitorPoweredOn(true);
        if (prefersReducedMotion) {
          setMonitorPowerTransition('idle');
          return;
        }
        setMonitorPowerTransition('expanding');
        monitorTimersRef.current.push(
          window.setTimeout(() => {
            setMonitorPowerTransition('idle');
          }, 180)
        );
      }
    }, [pcPowerPhase, monitorPoweredOn, prefersReducedMotion, clearMonitorTimers]);

    // PART 3.2: CPU Tower Power Button & Start -> Shut Down... (~2.6s Windows 98 Shutdown Sequence)
    const triggerWin98Shutdown = useCallback(() => {
      if (pcPowerPhase !== 'on') return;
      clearBootTimers();
      clearShutdownTimers();
      clearBsodTimers();
      setBsodPhase('none');
      setMediaPlayerOpen(false);

      if (isPlayingRef.current) {
        if (onPausePlayback) {
          onPausePlayback();
        } else {
          onTogglePlay();
        }
      }
      retroAudio.triggerWin98ShutdownChime();

      if (prefersReducedMotion) {
        setPcPowerPhase('off');
        setBootStage('off');
        return;
      }

      setMonitorPoweredOn(true);
      setPcPowerPhase('shutting-down');

      shutdownTimersRef.current.push(
        window.setTimeout(() => {
          setPcPowerPhase('safe-to-turn-off');
        }, WIN98_SHUTDOWN_TIMINGS_MS.safeScreenStartMs)
      );

      shutdownTimersRef.current.push(
        window.setTimeout(() => {
          setPcPowerPhase('off');
          setBootStage('off');
        }, WIN98_SHUTDOWN_TIMINGS_MS.powerOffStartMs)
      );
    }, [
      pcPowerPhase,
      clearBootTimers,
      clearShutdownTimers,
      clearBsodTimers,
      onPausePlayback,
      onTogglePlay,
      prefersReducedMotion,
    ]);

    const handleToggleCpuPower = useCallback(() => {
      if (pcPowerPhase === 'off') {
        clearShutdownTimers();
        setPcPowerPhase('on');
        setMonitorPoweredOn(true);
        setMonitorPowerTransition(prefersReducedMotion ? 'idle' : 'expanding');
        if (!prefersReducedMotion) {
          monitorTimersRef.current.push(
            window.setTimeout(() => {
              setMonitorPowerTransition('idle');
            }, 180)
          );
        }
        runWin98BootSequence(false);
        return;
      }

      if (pcPowerPhase === 'on') {
        triggerWin98Shutdown();
      }
    }, [
      pcPowerPhase,
      clearShutdownTimers,
      prefersReducedMotion,
      runWin98BootSequence,
      triggerWin98Shutdown,
    ]);

    // PART 4: BSOD Recovery & Once-Per-Song Scheduler
    const startBsodRecoverySequence = useCallback(() => {
      clearBsodTimers();
      setBsodPhase('black-flash');

      bsodPhaseTimersRef.current.push(
        window.setTimeout(() => {
          setBsodPhase('recovery-boot');
          setBootStage('splash');
        }, WIN98_BSOD_TIMINGS_MS.blackFlashMs)
      );

      bsodPhaseTimersRef.current.push(
        window.setTimeout(() => {
          setBsodPhase('none');
          setBootStage('desktop');
          const { wasPlaying, savedTimeSec } = bsodSavedPlaybackRef.current;
          if (wasPlaying) {
            if (onResumePlaybackAt) {
              onResumePlaybackAt(savedTimeSec);
            } else {
              onTogglePlay();
            }
          }
        }, WIN98_BSOD_TIMINGS_MS.blackFlashMs + WIN98_BSOD_TIMINGS_MS.recoveryBootMs)
      );
    }, [clearBsodTimers, onResumePlaybackAt, onTogglePlay]);

    const triggerBsodGlitch = useCallback(() => {
      if (
        hasBsodTriggeredForTrackRef.current ||
        pcPowerPhase !== 'on' ||
        bootStage !== 'desktop' ||
        isStandby
      ) {
        return;
      }
      hasBsodTriggeredForTrackRef.current = true;
      clearBsodTimers();

      const savedTimeSec = playbackClockStore.getCurrentTimeSec();
      const wasPlaying = isPlayingRef.current;
      bsodSavedPlaybackRef.current = { wasPlaying, savedTimeSec };

      if (wasPlaying) {
        if (onPausePlayback) {
          onPausePlayback();
        } else {
          onTogglePlay();
        }
      }

      retroAudio.triggerWin98CriticalErrorChord();
      setBsodPhase('bsod');

      bsodPhaseTimersRef.current.push(
        window.setTimeout(() => {
          startBsodRecoverySequence();
        }, WIN98_BSOD_TIMINGS_MS.bsodDisplayMs)
      );
    }, [
      pcPowerPhase,
      bootStage,
      isStandby,
      clearBsodTimers,
      onPausePlayback,
      onTogglePlay,
      startBsodRecoverySequence,
    ]);

    // Reset once-per-song BSOD guard whenever active track changes
    useEffect(() => {
      hasBsodTriggeredForTrackRef.current = false;
      clearBsodTimers();
      setBsodPhase((cur) => (cur === 'none' ? cur : 'none'));
    }, [track.id, clearBsodTimers]);

    // Schedule at most one random BSOD while a song is actively playing on desktop
    useEffect(() => {
      if (
        !isPlaying ||
        isStandby ||
        pcPowerPhase !== 'on' ||
        bootStage !== 'desktop' ||
        bsodPhase !== 'none' ||
        hasBsodTriggeredForTrackRef.current ||
        prefersReducedMotion
      ) {
        if (bsodScheduleTimerRef.current !== null) {
          window.clearTimeout(bsodScheduleTimerRef.current);
          bsodScheduleTimerRef.current = null;
        }
        return;
      }

      const delayMs = computeBsodTriggerDelayMs(track.durationSec);
      bsodScheduleTimerRef.current = window.setTimeout(() => {
        triggerBsodGlitch();
      }, delayMs);

      return () => {
        if (bsodScheduleTimerRef.current !== null) {
          window.clearTimeout(bsodScheduleTimerRef.current);
          bsodScheduleTimerRef.current = null;
        }
      };
    }, [
      isPlaying,
      isStandby,
      pcPowerPhase,
      bootStage,
      bsodPhase,
      track.id,
      track.durationSec,
      prefersReducedMotion,
      triggerBsodGlitch,
    ]);

    const clearFlickerTimers = useCallback(() => {
      flickerTimersRef.current.forEach((t) => window.clearTimeout(t));
      flickerTimersRef.current = [];
    }, []);

    const triggerFloppySeekBurst = useCallback(() => {
      clearFlickerTimers();
      retroAudio.triggerFloppySeekCue();
      const pattern = [0, 80, 160, 240, 320, 400, 480];
      pattern.forEach((delay, idx) => {
        const timerId = window.setTimeout(() => {
          setFloppyLedActive(idx % 2 === 0);
        }, delay);
        flickerTimersRef.current.push(timerId);
      });
      const endTimer = window.setTimeout(() => {
        setFloppyLedActive(false);
      }, 580);
      flickerTimersRef.current.push(endTimer);
    }, [clearFlickerTimers]);

    useEffect(() => {
      if (prevTrackIdRef.current !== track.id) {
        prevTrackIdRef.current = track.id;
        if (!isStandby) {
          triggerFloppySeekBurst();
        }
      }
    }, [track.id, isStandby, triggerFloppySeekBurst]);

    useEffect(() => {
      return () => {
        clearFlickerTimers();
      };
    }, [clearFlickerTimers]);

    // Resolve YouTube videoId dynamically whenever Media Player is open
    useEffect(() => {
      const cached = videoCacheRef.current.get(track.id);
      if (cached) {
        setWmpVideoId(cached);
        setIsResolvingVideo(false);
        return;
      }

      if (track.youtubeVideoId) {
        setWmpVideoId(track.youtubeVideoId);
        setIsResolvingVideo(false);
        return;
      }

      setWmpVideoId('');
      if (!mediaPlayerOpen || isStandby || !track.title) {
        setIsResolvingVideo(false);
        return;
      }

      let cancelled = false;
      const targetTrackId = track.id;
      setIsResolvingVideo(true);

      const params = new URLSearchParams({
        title: track.title,
        artist: track.artist || '',
        trackId: targetTrackId,
        videoId: '',
      });

      fetch(`/api/youtube/search-grabs?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              videoId?: string;
              artworkUrl?: string;
              frames?: YouTubeGrabFrame[];
              channels?: Array<{ videoId: string; frames: YouTubeGrabFrame[] }>;
            } | null
          ) => {
            if (cancelled || trackIdRef.current !== targetTrackId) return;
            setIsResolvingVideo(false);
            const nextVideoId = data?.channels?.[0]?.videoId || data?.videoId || '';
            const nextFrames =
              data?.channels?.[0]?.frames && data.channels[0].frames.length > 0
                ? data.channels[0].frames
                : Array.isArray(data?.frames)
                  ? data.frames
                  : track.tvFrames || [];
            if (nextVideoId) {
              videoCacheRef.current.set(targetTrackId, nextVideoId);
              setWmpVideoId(nextVideoId);
              onResolvedTrackMetadata?.(
                targetTrackId,
                data?.artworkUrl || track.artworkUrl,
                nextVideoId,
                nextFrames
              );
            }
          }
        )
        .catch(() => {
          if (!cancelled) setIsResolvingVideo(false);
        });

      return () => {
        cancelled = true;
      };
    }, [
      mediaPlayerOpen,
      track.id,
      track.title,
      track.artist,
      track.youtubeVideoId,
      track.artworkUrl,
      track.tvFrames,
      isStandby,
      onResolvedTrackMetadata,
    ]);

    // Windows 98 System Tray Clock Interval (15s, updates only when HH:MM AM/PM changes)
    useEffect(() => {
      const updateClock = () => {
        setSystemTime((prev) => {
          const next = new Date();
          return formatWin98SystemClock(prev) === formatWin98SystemClock(next) ? prev : next;
        });
      };
      updateClock();
      const clockInterval = window.setInterval(updateClock, 15000);
      return () => {
        window.clearInterval(clockInterval);
      };
    }, []);

    const trackIndex = useMemo(() => {
      const idx = playlistTracks.findIndex((t) => t.id === track.id);
      return idx >= 0 ? idx : 0;
    }, [playlistTracks, track.id]);

    const floppyDeskItems = useMemo(
      () =>
        computeScatteredFloppyDeskItems(
          playlistTracks,
          track.id,
          isMobileLandscape ? 6 : 10
        ),
      [playlistTracks, track.id, isMobileLandscape]
    );

    const hasValidLoadedPlaylist = useMemo(
      () => playlistTracks.some((t) => t && t.id !== 'standby-empty' && t.durationSec > 0),
      [playlistTracks]
    );

    const handleClickFloppy = useCallback(
      (targetTrackId: string) => {
        setEjectingTrackId(null);
        setInsertingTrackId(targetTrackId);
        triggerFloppySeekBurst();
        if (targetTrackId.startsWith('default-floppy-') || !hasValidLoadedPlaylist || isStandby) {
          onOpenSpotifyModal();
        } else {
          onSelectTrack?.(targetTrackId);
        }
        const resetTimer = window.setTimeout(() => {
          setInsertingTrackId((cur) => (cur === targetTrackId ? null : cur));
        }, 480);
        flickerTimersRef.current.push(resetTimer);
      },
      [hasValidLoadedPlaylist, isStandby, onOpenSpotifyModal, onSelectTrack, triggerFloppySeekBurst]
    );

    // Physical 3.5" Floppy Drive Eject Interaction on Dell CPU Tower
    const handleEjectActiveFloppy = useCallback(() => {
      triggerFloppySeekBurst();
      if (isStandby) return;

      const targetId = track.id;
      if (isPlaying) {
        onTogglePlay();
      }
      setInsertingTrackId(null);
      setEjectingTrackId(targetId);

      const resetTimer = window.setTimeout(() => {
        setEjectingTrackId((cur) => (cur === targetId ? null : cur));
      }, 580);
      flickerTimersRef.current.push(resetTimer);
    }, [isPlaying, isStandby, onTogglePlay, track.id, triggerFloppySeekBurst]);

    const handleFocusPlaylistModule = useCallback(() => {
      const el = document.getElementById('winamp-playlist-module');
      if (el) {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      setPlaylistFlash(true);
      if (playlistFlashTimerRef.current !== null) {
        window.clearTimeout(playlistFlashTimerRef.current);
      }
      playlistFlashTimerRef.current = window.setTimeout(() => setPlaylistFlash(false), 800);
    }, []);

    const handleChangeBandDb = useCallback((idx: number, nextDb: number) => {
      setBandsDb((prev) => prev.map((v, i) => (i === idx ? nextDb : v)));
    }, []);

    const handleApplyPreset = useCallback((nextPreamp: number, nextBands: number[]) => {
      setPreampDb(nextPreamp);
      setBandsDb(nextBands);
      setEqEnabled(true);
    }, []);

    const handleOpenMediaPlayer = useCallback(() => setMediaPlayerOpen(true), []);
    const handleCloseMediaPlayer = useCallback(() => setMediaPlayerOpen(false), []);
    const handleToggleEqVisible = useCallback(() => setEqPanelVisible((v) => !v), []);
    const handleTogglePlaylistVisible = useCallback(() => setPlaylistPanelVisible((v) => !v), []);
    const handleToggleEqEnabled = useCallback(() => setEqEnabled((e) => !e), []);
    const handleToggleEqAuto = useCallback(() => setEqAuto((a) => !a), []);
    const handleEjectCd = useCallback(() => retroAudio.triggerFloppySeekCue(), []);
    const handleSelectTrack = useCallback(
      (id: string) => {
        triggerFloppySeekBurst();
        onSelectTrack?.(id);
      },
      [onSelectTrack, triggerFloppySeekBurst]
    );

    const effectiveBootStage: Win98BootStage =
      bsodPhase === 'recovery-boot' ? 'splash' : bootStage;

    const hddBootFlickerActive = bootStage === 'splash' || bsodPhase === 'bsod';

    const sharedMonitorProps = {
      track,
      trackIndex,
      isPlaying,
      isStandby,
      volume,
      repeatOne,
      shuffleEnabled,
      systemTime,
      monitorPoweredOn,
      monitorPowerTransition,
      pcPowerPhase,
      bootStage: effectiveBootStage,
      bsodPhase,
      mediaPlayerOpen,
      wmpVideoId,
      isResolvingVideo,
      seekEvent,
      onSkipBoot: handleSkipBoot,
      onSkipBsod: startBsodRecoverySequence,
      onOpenMediaPlayer: handleOpenMediaPlayer,
      onCloseMediaPlayer: handleCloseMediaPlayer,
      onFocusPlaylistModule: handleFocusPlaylistModule,
      onToggleMonitorPower: handleToggleMonitorPower,
      onTriggerPcShutdown: triggerWin98Shutdown,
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
      playlistTracks,
      playlistName,
      playlists,
      activePlaylistId,
      onSelectPlaylist,
      onSelectTrack: handleSelectTrack,
    };

    const sharedPlaylistProps = {
      tracks: playlistTracks,
      activeTrackId: track.id,
      isPlaying,
      poweredOff: pcPowerPhase !== 'on',
      highlightFlash: playlistFlash,
      onSelectTrack: handleSelectTrack,
      onTogglePlay,
      onStop,
      onPrevious,
      onNext,
      onOpenSpotifyModal,
    };

    /* =========================================================================
       PART 2: MOBILE PORTRAIT (< 768px & portrait):
       1. Top: Full-Width Proportional 1998 Dell CRT Monitor + Round Swivel Stand
       2. Directly Below Monitor: Full-Width Horizontal Desktop Dell CPU w/ Stacked Right-Side Drives
       3. Below CPU: 3-Line Winamp Lyrics Bar + Song Title Bar + Winamp Library + Fixed Bottom Transport Bar
       ========================================================================= */
    if (isMobilePortrait) {
      return (
        <div
          id="pc-winamp-stage"
          data-testid="pc-winamp-stage"
          data-layout="mobile-portrait"
          style={{
            display: 'grid',
            gridTemplateRows: 'auto minmax(0, 1fr)',
            rowGap: '4px',
            padding:
              'calc(env(safe-area-inset-top, 0px) + 2px) 0px calc(env(safe-area-inset-bottom, 0px) + 56px)',
          }}
          className="w-full h-full min-h-0 overflow-hidden"
        >
          {/* Row 1: Full-Width Proportional CRT Monitor + Round Stand Seated Solidly on Horizontal Desktop CPU */}
          <div
            data-testid="pcw-mobile-vertical-hardware-stack"
            className="relative w-full min-h-0 flex flex-col items-center justify-end overflow-hidden"
          >
            <div className="relative z-20 w-full flex flex-col items-center justify-end">
              <div
                data-testid="pcw-mobile-vertical-monitor-slot"
                style={{ width: '100%' }}
                className="w-full flex items-end justify-center shrink-0"
              >
                <Dell1998Monitor {...sharedMonitorProps} compact={true} />
              </div>

              {/* Directly Below Monitor Round Stand: Full-Width Horizontal Desktop Putty-Beige Dell CPU Case */}
              <Dell1998HorizontalDesktopCpu
                isPlaying={isPlaying}
                floppyLedActive={floppyLedActive}
                hddBootFlicker={hddBootFlickerActive}
                pcPoweredOn={pcPowerPhase !== 'off'}
                compact={true}
                onTogglePower={handleToggleCpuPower}
                onEjectCd={handleEjectCd}
                onPressFloppyEject={handleEjectActiveFloppy}
              />
            </div>

            {/* Contained Tilted Desk Ledge */}
            <div
              aria-hidden="true"
              className="pcw-desk-surface-wrapper relative z-10 w-full -mt-[5px] shrink-0 pointer-events-none overflow-hidden"
            >
              <div className="pcw-tilted-desk-plane h-[10px] w-full rounded-[3px]" />
            </div>
          </div>

          {/* Row 2 (minmax(0, 1fr)): 3-Line Winamp Lyrics Bar + Song Title Bar + Full-Width Winamp Library */}
          <div className="min-h-0 min-w-0 w-full flex flex-col gap-[4px] overflow-hidden">
            <div
              style={{ opacity: pcPowerPhase !== 'on' ? 0.58 : 1 }}
              className="pcw-winamp-chassis w-full p-[3px] rounded-[2px] flex flex-col shrink-0"
            >
              <WinampLyricsBarModule
                track={track}
                isStandby={isStandby}
                poweredOff={pcPowerPhase !== 'on'}
                compact={true}
              />
              <WinampSongTitleBar
                marqueeText={buildWinampMarqueeText(track, trackIndex)}
                isPlaying={isPlaying}
                poweredOff={pcPowerPhase !== 'on'}
                compact={true}
              />
            </div>

            <WinampPlaylistModule {...sharedPlaylistProps} compact={true} />

            <WinampCompactTransportBar
              isPlaying={isPlaying}
              isStandby={isStandby}
              onTogglePlay={onTogglePlay}
              onStop={onStop}
              onPrevious={onPrevious}
              onNext={onNext}
            />
          </div>
        </div>
      );
    }

    /* =========================================================================
       PART 5: MOBILE HORIZONTAL VIEW (orientation: landscape & max-height: 580px)
       Left Zone: Beige Dell CPU Tower + 1998 Dell CRT Monitor + Compact Winamp Main Deck
       Far-Right Column: Dedicated Full-Height Winamp Library / Playlist (#winamp-playlist-module)
       Bottom: Oak Computer Desk w/ 6 Compact Scattered 3.5" Floppy Disks
       ========================================================================= */
    if (isMobileLandscape) {
      const showDeskFloppies =
        floppyDeskItems.length > 0 &&
        (!hideBoxArt || floppyDeskItems.some((item) => item.isDefaultFloppy));

      return (
        <div
          id="pc-winamp-stage"
          data-testid="pc-winamp-stage"
          data-layout="mobile-landscape"
          className="w-full h-full min-h-0 grid grid-rows-[minmax(0,1fr)_auto] overflow-hidden"
        >
          {/* Upper Stage: Left Zone (CPU + CRT Monitor + Compact Winamp Deck) | Far-Right (Winamp Library) */}
          <div
            style={{
              padding: '6px 36px 0 6px',
              gap: '6px',
            }}
            className="pcw-widescreen-top-stage relative z-20 min-h-0 w-full flex items-end justify-between overflow-hidden box-border"
          >
            {/* Left Zone: Hardware + Compact Winamp Main Deck */}
            <div className="flex-1 min-w-0 h-full flex items-end justify-start gap-[6px] overflow-hidden">
              <div className="pcw-rig-bay pb-0 h-full shrink-0">
                <div className="pcw-rig-height-match h-full">
                  <Dell1998CpuTower
                    isPlaying={isPlaying}
                    floppyLedActive={floppyLedActive}
                    hddBootFlicker={hddBootFlickerActive}
                    pcPoweredOn={pcPowerPhase !== 'off'}
                    compact={true}
                    onTogglePower={handleToggleCpuPower}
                    onEjectCd={handleEjectCd}
                    onPressFloppyEject={handleEjectActiveFloppy}
                  />
                  <Dell1998Monitor {...sharedMonitorProps} compact={true} />
                </div>
              </div>

              {/* Center-Right: Compact Winamp Main Deck + 3-Line Lyrics Bar + Enlarged Transport Buttons */}
              <div
                style={{
                  width: 'clamp(172px, 23vw, 224px)',
                  maxHeight: '100%',
                  paddingBottom: '4px',
                }}
                className="min-w-0 flex-1 max-w-[230px] h-full flex flex-col justify-end gap-[3px] overflow-hidden"
              >
                <WinampThingerModule
                  isPlaying={isPlaying}
                  compact={true}
                  poweredOff={pcPowerPhase !== 'on'}
                  eqVisible={eqPanelVisible}
                  playlistVisible={true}
                  onTogglePlay={onTogglePlay}
                  onStop={onStop}
                  onPrevious={onPrevious}
                  onNext={onNext}
                  onToggleEqVisible={handleToggleEqVisible}
                  onTogglePlaylistVisible={handleTogglePlaylistVisible}
                  onOpenSpotifyModal={onOpenSpotifyModal}
                  onOpenMediaPlayer={handleOpenMediaPlayer}
                />
                <WinampMainDeckModule
                  track={track}
                  trackIndex={trackIndex}
                  isPlaying={isPlaying}
                  isStandby={isStandby}
                  volume={volume}
                  repeatOne={repeatOne}
                  shuffleEnabled={shuffleEnabled}
                  compact={true}
                  poweredOff={pcPowerPhase !== 'on'}
                  eqVisible={eqPanelVisible}
                  playlistVisible={true}
                  onToggleEqVisible={handleToggleEqVisible}
                  onTogglePlaylistVisible={handleTogglePlaylistVisible}
                  onTogglePlay={onTogglePlay}
                  onStop={onStop}
                  onPrevious={onPrevious}
                  onNext={onNext}
                  onSeek={onSeek}
                  onChangeVolume={onChangeVolume}
                  onToggleRepeatOne={onToggleRepeatOne}
                  onToggleShuffle={onToggleShuffle}
                  onOpenSpotifyModal={onOpenSpotifyModal}
                />
              </div>
            </div>

            {/* Far-Right Column: Dedicated Full-Height Winamp Library / Playlist */}
            <div
              data-testid="pcw-mobile-landscape-playlist-dock"
              style={{
                width: 'clamp(210px, 31vw, 285px)',
                height: '100%',
                paddingBottom: '4px',
              }}
              className="shrink-0 min-h-0 flex flex-col overflow-hidden"
            >
              <WinampPlaylistModule {...sharedPlaylistProps} compact={true} />
            </div>
          </div>

          {/* Bottom Oak Desk Strip with 6 Compact Scattered 3.5" Floppy Disks */}
          <div
            id="pcw-bottom-computer-desk"
            data-testid="pcw-bottom-computer-desk"
            style={{ height: 'clamp(56px, 14dvh, 76px)' }}
            className="pcw-bottom-computer-desk relative z-10 mt-0"
          >
            <div className="pcw-desk-top-plank flex items-center justify-center px-3 pr-[40px] overflow-hidden">
              {showDeskFloppies && (
                <div
                  id="pcw-desktop-floppy-scatter"
                  data-no-drawer-swipe="true"
                  className="w-full h-full flex items-center justify-around gap-1.5 overflow-hidden"
                >
                  {floppyDeskItems.map((item) => (
                    <FloppyDiskDeskItem
                      key={item.track.id}
                      item={item}
                      isInserting={insertingTrackId === item.track.id}
                      isEjecting={ejectingTrackId === item.track.id}
                      compact={true}
                      sizeVariant="mobile-shelf"
                      onSelect={handleClickFloppy}
                      doubleTapHideArtBind={doubleTapHideArtBind}
                    />
                  ))}
                </div>
              )}
            </div>
            <div aria-hidden="true" className="pcw-desk-front-lip" />
          </div>
        </div>
      );
    }

    /* =========================================================================
       DESKTOP / LAPTOP WIDESCREEN (>= 1024px) WORKSTATION
       Left: Beige Dell CPU Tower (Flush on desk)
       Center: 1998 Dell 4:3 CRT Monitor + Round Stand (Flush on desk)
       Right: Multi-Window Winamp 2.x Suite (THINGER | Main + 3-Line Lyrics + EQ | ALBUM ART | LIBRARY)
       Bottom: Full-Width Oak Computer Desk w/ Chamfered Front Lip & 10 Scattered Floppies
       ========================================================================= */
    const deskHeightCss = 'clamp(110px, 18dvh, 175px)';
    const winampColumnWidthCss = 'clamp(360px, 31vw, 450px)';
    const showDesktopFloppies =
      floppyDeskItems.length > 0 &&
      (!hideBoxArt || floppyDeskItems.some((item) => item.isDefaultFloppy));

    return (
      <div
        id="pc-winamp-stage"
        data-testid="pc-winamp-stage"
        data-layout="desktop"
        className="w-full h-full min-h-0 flex flex-col justify-end overflow-hidden"
      >
        {/* Top Row: Single-Row 3-Module Horizontal Stage (Far Left CPU | Center CRT | Right Full Winamp Suite) */}
        <div
          style={{
            padding: '12px 34px 0 18px',
            gap: 'clamp(12px, 1.8vw, 22px)',
          }}
          className="pcw-widescreen-top-stage relative z-20 flex-1 min-h-0 w-full mx-auto max-w-[1480px] flex items-end justify-between overflow-hidden"
        >
          {/* Left + Center Hardware Bay: CPU Tower + 4:3 CRT Monitor Flush on Oak Desk */}
          <div
            style={{ maxHeight: 'min(68dvh, 560px)' }}
            className="pcw-rig-bay pb-0"
          >
            <div className="pcw-rig-height-match">
              <Dell1998CpuTower
                isPlaying={isPlaying}
                floppyLedActive={floppyLedActive}
                hddBootFlicker={hddBootFlickerActive}
                pcPoweredOn={pcPowerPhase !== 'off'}
                compact={false}
                onTogglePower={handleToggleCpuPower}
                onEjectCd={handleEjectCd}
                onPressFloppyEject={handleEjectActiveFloppy}
              />
              <Dell1998Monitor {...sharedMonitorProps} compact={false} />
            </div>
          </div>

          {/* Right Column: Classic Winamp 2.x Multi-Window Suite */}
          <div
            style={{
              width: winampColumnWidthCss,
              maxHeight: 'min(74dvh, 620px)',
              gap: '5px',
              paddingBottom: '8px',
            }}
            className="h-full min-h-0 shrink-0 flex flex-col overflow-hidden"
          >
            {/* Top Utility Bar: THINGER */}
            <WinampThingerModule
              isPlaying={isPlaying}
              compact={false}
              poweredOff={pcPowerPhase !== 'on'}
              eqVisible={eqPanelVisible}
              playlistVisible={playlistPanelVisible}
              onTogglePlay={onTogglePlay}
              onStop={onStop}
              onPrevious={onPrevious}
              onNext={onNext}
              onToggleEqVisible={handleToggleEqVisible}
              onTogglePlaylistVisible={handleTogglePlaylistVisible}
              onOpenSpotifyModal={onOpenSpotifyModal}
              onOpenMediaPlayer={handleOpenMediaPlayer}
            />

            {/* Upper 2-Column Cluster: Left (Main Deck + Equalizer) | Right (ALBUM ART) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: hideBoxArt ? 'minmax(0, 1fr)' : 'minmax(0, 1.55fr) minmax(0, 1fr)',
                gap: '5px',
              }}
              className="w-full shrink-0 items-stretch"
            >
              <div className="min-w-0 flex flex-col gap-[4px]">
                <WinampMainDeckModule
                  track={track}
                  trackIndex={trackIndex}
                  isPlaying={isPlaying}
                  isStandby={isStandby}
                  volume={volume}
                  repeatOne={repeatOne}
                  shuffleEnabled={shuffleEnabled}
                  compact={false}
                  poweredOff={pcPowerPhase !== 'on'}
                  eqVisible={eqPanelVisible}
                  playlistVisible={playlistPanelVisible}
                  onToggleEqVisible={handleToggleEqVisible}
                  onTogglePlaylistVisible={handleTogglePlaylistVisible}
                  onTogglePlay={onTogglePlay}
                  onStop={onStop}
                  onPrevious={onPrevious}
                  onNext={onNext}
                  onSeek={onSeek}
                  onChangeVolume={onChangeVolume}
                  onToggleRepeatOne={onToggleRepeatOne}
                  onToggleShuffle={onToggleShuffle}
                  onOpenSpotifyModal={onOpenSpotifyModal}
                />

                {eqPanelVisible && (
                  <WinampEqualizerModule
                    eqEnabled={eqEnabled}
                    eqAuto={eqAuto}
                    preampDb={preampDb}
                    bandsDb={bandsDb}
                    isPlaying={isPlaying}
                    compact={false}
                    poweredOff={pcPowerPhase !== 'on'}
                    className="shrink-0"
                    onToggleEqEnabled={handleToggleEqEnabled}
                    onToggleEqAuto={handleToggleEqAuto}
                    onChangePreampDb={setPreampDb}
                    onChangeBandDb={handleChangeBandDb}
                    onApplyPreset={handleApplyPreset}
                  />
                )}
              </div>

              {!hideBoxArt && (
                <div className="min-w-0 h-full">
                  <WinampAlbumArtModule
                    artworkUrl={track.artworkUrl}
                    trackTitle={track.title}
                    hideBoxArt={hideBoxArt}
                    prefersReducedMotion={prefersReducedMotion}
                    compact={false}
                    poweredOff={pcPowerPhase !== 'on'}
                    doubleTapHideArtBind={doubleTapHideArtBind}
                  />
                </div>
              )}
            </div>

            {/* Bottom Full-Width Dock: WINAMP LIBRARY */}
            {playlistPanelVisible && (
              <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
                <WinampPlaylistModule {...sharedPlaylistProps} compact={false} />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Grounded Full-Width Oak/Ash Computer Desk + Chamfered Front Lip + 10 Scattered Floppies */}
        <div
          id="pcw-bottom-computer-desk"
          data-testid="pcw-bottom-computer-desk"
          style={{ height: deskHeightCss }}
          className="pcw-bottom-computer-desk relative z-10 mt-0"
        >
          <div className="pcw-desk-top-plank flex items-center justify-center px-4 pr-[40px] overflow-hidden">
            {showDesktopFloppies && (
              <div
                id="pcw-desktop-floppy-scatter"
                data-no-drawer-swipe="true"
                className="w-full max-w-[1380px] h-full flex items-center justify-around gap-1.5 overflow-hidden"
              >
                {floppyDeskItems.map((item) => (
                  <FloppyDiskDeskItem
                    key={item.track.id}
                    item={item}
                    isInserting={insertingTrackId === item.track.id}
                    isEjecting={ejectingTrackId === item.track.id}
                    compact={windowDims.w < 1220}
                    sizeVariant="desktop"
                    onSelect={handleClickFloppy}
                    doubleTapHideArtBind={doubleTapHideArtBind}
                  />
                ))}
              </div>
            )}
          </div>
          <div aria-hidden="true" className="pcw-desk-front-lip" />
        </div>
      </div>
    );
  }
);
