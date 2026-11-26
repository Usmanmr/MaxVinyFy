import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat1,
  Sparkles,
  Disc3,
} from 'lucide-react';
import {
  formatDuration,
  formatConsoleClockAndDate,
  resolveActiveArtworkState,
  clampHolderBoxDragOffset,
  shouldRunActiveAnimationLoops,
  triggerButtonHaptic,
} from '../utils/playerLogic';
import { useDoubleTapHideArt } from '../hooks/useDoubleTapHideArt';
import {
  AURORA_PALETTE,
  AURORA_TRACK_CHANGE_TIMELINE_MS,
  AURORA_TIME_SHEAR_MS,
  BLADE_RUNNER_HOLO_PALETTE,
  auroraHexToRgba,
  extractTwoAuroraAccentsFromRgbSamples,
  generateAuroraDiscRings,
  computeAuroraParallaxTilt,
  generateAuroraParticles,
  stepAuroraParticles,
  calculateAuroraShardDragTilt,
  getAuroraTrackChangePhase,
  computeAuroraBeamBend,
  computeAuroraColumnDragValue,
  computeAuroraOrbitTrackOrbs,
  type AuroraDualAccents,
  type AuroraParticle,
  type AuroraTrackChangePhase,
} from '../utils/auroraLogic';
import { playbackClockStore, usePlaybackSecond } from '../utils/playbackStore';
import { sharedAnimationClock } from '../utils/animationClock';
import { useBatterySaver } from '../utils/batterySaver';
import { useThemeAssets } from '../utils/themeStyleManager';
import { useThemeLifecycleGuard } from '../utils/themeLifecycleGuard';
import { retroAudio } from '../utils/retroAudioEngine';
import { SyncedLyricsPanel } from './SyncedLyricsPanel';
import auroraDeckCss from '../themes/auroraDeck.css?inline';
import type { TurntableDeckProps } from '../types/deckProps';

const LazyAuroraHoloScene3D = React.lazy(() => import('./aurora/AuroraHoloScene3D'));

export interface AuroraDeckProps extends TurntableDeckProps {
  auroraAccents?: AuroraDualAccents;
}

function getSafeClockSnapshot(): { timeText: string; dateText: string } {
  const now = new Date();
  const formatted = formatConsoleClockAndDate(now);
  return {
    timeText: formatted.timeText,
    dateText: formatted.dateText,
  };
}

/**
 * Updates CSS custom properties (--bead-x, --bead-y) on a liquid-glass bead button
 * directly via DOM style without triggering React state updates.
 */
function handleGlassBeadPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const xPct = (((e.clientX - rect.left) / rect.width) * 100).toFixed(1);
  const yPct = (((e.clientY - rect.top) / rect.height) * 100).toFixed(1);
  el.style.setProperty('--bead-x', `${xPct}%`);
  el.style.setProperty('--bead-y', `${yPct}%`);
}

const AuroraSeekRow = React.memo<{
  durationSec: number;
  isStandby: boolean;
  primaryHex: string;
  secondaryHex: string;
  onSeek: (targetSec: number) => void;
}>(({ durationSec, isStandby, primaryHex, secondaryHex, onSeek }) => {
  const currentSec = usePlaybackSecond();
  const seekTrackRef = useRef<HTMLDivElement | null>(null);
  const [isSeekScrubbing, setIsSeekScrubbing] = useState<boolean>(false);
  const [scrubPreviewPct, setScrubPreviewPct] = useState<number | null>(null);
  const [beamBendDyPx, setBeamBendDyPx] = useState<number>(0);

  const safeDuration = Math.max(1, durationSec || 1);
  const clampedSec = isStandby ? 0 : Math.min(safeDuration, Math.max(0, currentSec));
  const progressPct = isStandby
    ? 0
    : scrubPreviewPct !== null
      ? scrubPreviewPct
      : Math.min(100, Math.max(0, (clampedSec / safeDuration) * 100));

  const updateSeekFromPointer = (clientX: number, clientY: number, commit: boolean) => {
    const el = seekTrackRef.current;
    if (!el || isStandby) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const dy = clientY - (rect.top + rect.height / 2);
    const bent = computeAuroraBeamBend(ratio, dy, true);
    setScrubPreviewPct(bent.percent);
    setBeamBendDyPx(bent.bendDyPx);
    if (commit) {
      const targetSec = Math.round(ratio * safeDuration);
      playbackClockStore.setTime(targetSec, true);
      onSeek(targetSec);
    }
  };

  return (
    <div className="aurora-static-glass-strip relative z-20 flex items-center gap-2.5 px-3 py-1.5 rounded-full shrink-0">
      <span
        id="console-elapsed-time"
        className="font-mono font-extralight text-[11px] text-[#EAF2FF] tabular-nums w-10 text-right shrink-0"
      >
        {formatDuration(clampedSec)}
      </span>

      <div
        id="aurora-seek-bar"
        ref={seekTrackRef}
        role="slider"
        tabIndex={0}
        aria-label="Holographic Light-Beam Seek"
        aria-valuemin={0}
        aria-valuemax={safeDuration}
        aria-valuenow={Math.round(clampedSec)}
        data-scrubbing={isSeekScrubbing ? 'true' : 'false'}
        onPointerDown={(e) => {
          if (isStandby) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setIsSeekScrubbing(true);
          updateSeekFromPointer(e.clientX, e.clientY, true);
        }}
        onPointerMove={(e) => {
          if (!isSeekScrubbing) return;
          updateSeekFromPointer(e.clientX, e.clientY, true);
        }}
        onPointerUp={(e) => {
          e.currentTarget.releasePointerCapture?.(e.pointerId);
          setIsSeekScrubbing(false);
          setScrubPreviewPct(null);
          setBeamBendDyPx(0);
        }}
        onKeyDown={(e) => {
          if (isStandby) return;
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(safeDuration, clampedSec + 5));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, clampedSec - 5));
          }
        }}
        className="relative flex-1 h-5 flex items-center cursor-pointer touch-none"
      >
        <div
          aria-hidden="true"
          style={{
            backgroundImage: `radial-gradient(circle, rgba(0, 229, 255, 0.52) 1.2px, transparent 1.2px)`,
            backgroundSize: '8px 4px',
            backgroundRepeat: 'repeat-x',
            backgroundPosition: 'center',
            transform: `translate3d(0, ${beamBendDyPx * 0.4}px, 0)`,
          }}
          className="w-full h-[3px] rounded-full opacity-80"
        />

        <div
          aria-hidden="true"
          style={{
            width: `${progressPct}%`,
            background: `linear-gradient(90deg, #FF2E88 0%, #00E5FF 65%, #FF9A3C 100%)`,
            boxShadow: `0 0 14px ${primaryHex}, 0 0 24px rgba(255, 46, 136, 0.45)`,
            transform: `translate3d(0, ${beamBendDyPx}px, 0)`,
          }}
          className="absolute left-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full"
        />

        <span
          aria-hidden="true"
          style={{
            left: `${progressPct}%`,
            backgroundColor: '#EAF2FF',
            boxShadow: `0 0 14px #00E5FF, 0 0 22px #FF2E88, 0 0 6px #FFFFFF`,
            transform: `translate3d(-50%, calc(-50% + ${beamBendDyPx}px), 0) scale(${
              isSeekScrubbing ? 1.28 : 1
            })`,
          }}
          className="pointer-events-none absolute top-1/2 w-3 h-3 rounded-full transition-transform duration-100"
        />
      </div>

      <span
        id="console-duration-time"
        className="font-mono font-extralight text-[11px] text-[#8E9AB8] tabular-nums w-10 shrink-0"
      >
        {formatDuration(isStandby ? 0 : durationSec)}
      </span>
    </div>
  );
});
AuroraSeekRow.displayName = 'AuroraSeekRow';

export const AuroraDeck: React.FC<AuroraDeckProps> = React.memo(({
  track,
  playlistTracks,
  isPlaying,
  isDocumentHidden,
  lowPowerMode,
  prefersReducedMotion,
  rpm,
  pitchPercent,
  volume,
  repeatOne,
  shuffleEnabled,
  hideBoxArt = false,
  onToggleHideBoxArt,
  viewportLayout,
  themePalette,
  auroraAccents,
  onTogglePlay,
  onStop,
  onPrevious,
  onNext,
  onSeek,
  onChangePitch,
  onChangeVolume,
  onToggleRepeatOne,
  onToggleShuffle,
  onScratch,
  onSelectTrack,
  onResolvedPerTrackArtwork,
}) => {
  useThemeAssets('aurora-deck', auroraDeckCss);
  useThemeLifecycleGuard('aurora-deck', '[data-aurora-console-root="true"]');

  const batterySaver = useBatterySaver();
  const effectiveLowPower = lowPowerMode || batterySaver.enabled;
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const doubleTapHideHandlers = useDoubleTapHideArt({
    enabled: !hideBoxArt,
    onHide: onToggleHideBoxArt,
  });
  const isStandby = track.id === 'standby-empty' || track.durationSec <= 0;
  const activeLoopsEnabled = shouldRunActiveAnimationLoops(
    isPlaying,
    isDocumentHidden,
    prefersReducedMotion,
    effectiveLowPower
  );

  // Blade Runner 2049 Hologram Dual Accents (#00E5FF electric cyan, #FF2E88 hot magenta, #7B5CFF violet, #FF9A3C amber)
  const resolvedAccents = useMemo<AuroraDualAccents>(() => {
    if (auroraAccents) return auroraAccents;
    return extractTwoAuroraAccentsFromRgbSamples(
      [],
      isStandby ? 'standby-empty' : `${track.id}-${track.title}`
    );
  }, [auroraAccents, isStandby, track.id, track.title]);

  const primaryHex = resolvedAccents.primaryHex || BLADE_RUNNER_HOLO_PALETTE.electricCyan;
  const secondaryHex = resolvedAccents.secondaryHex || BLADE_RUNNER_HOLO_PALETTE.hotMagenta;
  const discRings = useMemo(
    () => generateAuroraDiscRings(primaryHex, secondaryHex),
    [primaryHex, secondaryHex]
  );

  // Subtle mount initialization shimmer cue
  useEffect(() => {
    retroAudio.triggerAuroraLoadCue();
  }, []);

  // Artwork resolution + fallback
  const [artworkAttempt, setArtworkAttempt] = useState<number>(0);
  const [artworkBroken, setArtworkBroken] = useState<boolean>(false);
  const artworkState = useMemo(
    () => resolveActiveArtworkState(track, artworkAttempt),
    [track, artworkAttempt]
  );
  const resolvedArtworkUrl = artworkState.activeUrl || '';
  const hasMoreFallbackCandidates = artworkAttempt + 1 < artworkState.candidates.length;

  useEffect(() => {
    setArtworkAttempt(0);
    setArtworkBroken(false);
  }, [track.id, track.artworkUrl]);

  useEffect(() => {
    if (!isStandby && !resolvedArtworkUrl && onResolvedPerTrackArtwork) {
      let cancelled = false;
      const params = new URLSearchParams({
        trackId: track.id,
        title: track.title,
        artist: track.artist || '',
      });
      fetch(`/api/spotify/track-artwork?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data?.artworkUrl) {
            onResolvedPerTrackArtwork(track.id, data.artworkUrl);
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [
    isStandby,
    resolvedArtworkUrl,
    track.id,
    track.title,
    track.artist,
    onResolvedPerTrackArtwork,
  ]);

  // Clock / date updates at 15s cadence, halted when hidden
  const [clockSnapshot, setClockSnapshot] = useState(getSafeClockSnapshot);
  useEffect(() => {
    if (isDocumentHidden) return;
    setClockSnapshot(getSafeClockSnapshot());
    const id = window.setInterval(() => {
      setClockSnapshot((prev) => {
        const next = getSafeClockSnapshot();
        return prev.timeText === next.timeText && prev.dateText === next.dateText ? prev : next;
      });
    }, 15000);
    return () => window.clearInterval(id);
  }, [isDocumentHidden]);

  const timeParts = clockSnapshot.timeText.split(':');
  const clockHours = timeParts[0] || clockSnapshot.timeText;
  const clockMinutesAndAmPm = timeParts.slice(1).join(':');

  // Track-change <= 1.5s choreography: collapse -> split -> bloom + synth riser/bloom SFX
  const prevTrackIdRef = useRef<string>(track.id);
  const [trackChangePhase, setTrackChangePhase] = useState<AuroraTrackChangePhase>('idle');

  useEffect(() => {
    if (prevTrackIdRef.current === track.id) return;
    prevTrackIdRef.current = track.id;

    if (prefersReducedMotion || effectiveLowPower || isDocumentHidden) {
      setTrackChangePhase('idle');
      return;
    }

    retroAudio.triggerAuroraTrackChangeCue(AURORA_TRACK_CHANGE_TIMELINE_MS.splitMs);
    setTrackChangePhase('collapse');
    const splitTimer = window.setTimeout(() => {
      setTrackChangePhase(getAuroraTrackChangePhase(AURORA_TRACK_CHANGE_TIMELINE_MS.collapseMs));
    }, AURORA_TRACK_CHANGE_TIMELINE_MS.collapseMs);
    const bloomTimer = window.setTimeout(() => {
      setTrackChangePhase(getAuroraTrackChangePhase(AURORA_TRACK_CHANGE_TIMELINE_MS.splitMs));
    }, AURORA_TRACK_CHANGE_TIMELINE_MS.splitMs);
    const doneTimer = window.setTimeout(() => {
      setTrackChangePhase('idle');
    }, AURORA_TRACK_CHANGE_TIMELINE_MS.totalMs);

    return () => {
      window.clearTimeout(splitTimer);
      window.clearTimeout(bloomTimer);
      window.clearTimeout(doneTimer);
    };
  }, [track.id, prefersReducedMotion, effectiveLowPower, isDocumentHidden]);

  // 2D fallback parallax refs (only active when WebGL is unavailable)
  const stageRef = useRef<HTMLDivElement | null>(null);
  const holoDiscRef = useRef<HTMLDivElement | null>(null);
  const parallaxRef = useRef<{ rotateXDeg: number; rotateYDeg: number }>({
    rotateXDeg: 0,
    rotateYDeg: 0,
  });

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!webglUnavailable || prefersReducedMotion || effectiveLowPower) return;
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const next = computeAuroraParallaxTilt(nx, ny);
      parallaxRef.current = next;
      const discEl = holoDiscRef.current;
      if (discEl) {
        discEl.style.transform = `rotateX(${next.rotateXDeg}deg) rotateY(${next.rotateYDeg}deg)`;
      }
    },
    [webglUnavailable, prefersReducedMotion, effectiveLowPower]
  );

  const handleStagePointerLeave = useCallback(() => {
    if (!webglUnavailable) return;
    parallaxRef.current = { rotateXDeg: 0, rotateYDeg: 0 };
    const discEl = holoDiscRef.current;
    if (discEl) {
      discEl.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
  }, [webglUnavailable]);

  // 2D fallback particles & dancer boost state
  const particleLimit = effectiveLowPower ? 0 : 12;
  const initialParticles = useMemo(
    () => (particleLimit > 0 ? generateAuroraParticles(particleLimit) : []),
    [particleLimit]
  );
  const particlesStateRef = useRef<AuroraParticle[]>(initialParticles);
  particlesStateRef.current = initialParticles;
  const particleElRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const [dancerBoostActive, setDancerBoostActive] = useState<boolean>(false);
  const dancerBoostTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dancerBoostTimerRef.current !== null) {
        window.clearTimeout(dancerBoostTimerRef.current);
      }
    };
  }, []);

  const handleTriggerDancerBoost = useCallback(() => {
    triggerButtonHaptic(effectiveLowPower);
    if (dancerBoostTimerRef.current !== null) {
      window.clearTimeout(dancerBoostTimerRef.current);
    }
    setDancerBoostActive(true);
    dancerBoostTimerRef.current = window.setTimeout(() => {
      setDancerBoostActive(false);
      dancerBoostTimerRef.current = null;
    }, 900);
  }, [effectiveLowPower]);

  // 2D fallback particle stepper (runs only if WebGL fallback is active)
  useEffect(() => {
    if (!webglUnavailable || !activeLoopsEnabled) return;
    const unsubscribe = sharedAnimationClock.subscribe((frame) => {
      if (frame.isIdleReset) return;
      if (particleLimit > 0 && particlesStateRef.current.length > 0) {
        particlesStateRef.current = stepAuroraParticles(
          particlesStateRef.current,
          frame.dtMs / 1000,
          true
        );
        const list = particlesStateRef.current;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          const el = particleElRefs.current[i];
          if (el && p) {
            el.style.opacity = p.opacity.toFixed(2);
            el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${p.scale.toFixed(2)})`;
          }
        }
      }
    });
    return () => unsubscribe();
  }, [webglUnavailable, activeLoopsEnabled, particleLimit]);

  // Time-Shear scratch counter-rotation burst
  const [isTimeShearActive, setIsTimeShearActive] = useState<boolean>(false);
  const timeShearTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (timeShearTimerRef.current !== null) {
        window.clearTimeout(timeShearTimerRef.current);
      }
    };
  }, []);

  const handleTimeShear = () => {
    triggerButtonHaptic(effectiveLowPower);
    onScratch('classic');
    if (prefersReducedMotion || effectiveLowPower) return;
    if (timeShearTimerRef.current !== null) {
      window.clearTimeout(timeShearTimerRef.current);
    }
    setIsTimeShearActive(true);
    timeShearTimerRef.current = window.setTimeout(() => {
      setIsTimeShearActive(false);
      timeShearTimerRef.current = null;
    }, AURORA_TIME_SHEAR_MS);
  };

  // Draggable Glass Shard Holder (#album-art-holder-box)
  const [shardOffset, setShardOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isShardDragging, setIsShardDragging] = useState<boolean>(false);
  const [shardDragDelta, setShardDragDelta] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const shardDragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const handleShardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsShardDragging(true);
    setShardDragDelta({ x: 0, y: 0 });
    shardDragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: shardOffset.x,
      startY: shardOffset.y,
    };
  };

  const handleShardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!shardDragStartRef.current) return;
    const dx = e.clientX - shardDragStartRef.current.clientX;
    const dy = e.clientY - shardDragStartRef.current.clientY;
    setShardDragDelta({ x: dx, y: dy });
    const clamped = clampHolderBoxDragOffset({
      offsetX: shardDragStartRef.current.startX + dx,
      offsetY: shardDragStartRef.current.startY + dy,
      boardWidth: 260,
      boardHeight: 210,
      boxSize: 120,
      homeCenterX: 168,
      homeCenterY: 105,
      snapRadiusPx: 10,
    });
    setShardOffset({ x: clamped.offsetX, y: clamped.offsetY });
  };

  const handleShardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!shardDragStartRef.current) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    shardDragStartRef.current = null;
    setIsShardDragging(false);
    setShardDragDelta({ x: 0, y: 0 });
  };

  const shardMagneticTiltDeg = isShardDragging
    ? calculateAuroraShardDragTilt(shardDragDelta.x, shardDragDelta.y, true)
    : 0;

  // Vertical Light-Column Pointer Dragging (Volume + Pitch)
  const volumeColRef = useRef<HTMLDivElement | null>(null);
  const pitchColRef = useRef<HTMLDivElement | null>(null);
  const [draggingColumn, setDraggingColumn] = useState<'volume' | 'pitch' | null>(null);

  const handleColumnPointer = (
    kind: 'volume' | 'pitch',
    clientY: number,
    el: HTMLDivElement | null
  ) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    if (kind === 'volume') {
      const nextPct = computeAuroraColumnDragValue(ratio, 0, 100, 1);
      onChangeVolume(Number((nextPct / 100).toFixed(2)));
    } else {
      const nextPitch = computeAuroraColumnDragValue(ratio, -8, 8, 0.5);
      onChangePitch(nextPitch);
    }
  };

  const volumeFillPct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
  const pitchFillPct = Math.round(((Math.max(-8, Math.min(8, pitchPercent)) + 8) / 16) * 100);

  const isCompactLandscape = viewportLayout === 'mobile-landscape';
  const playbackRateFactor = Math.max(0.6, (rpm === 45 ? 45 / 33.3333 : 1) * (1 + pitchPercent / 100));

  const fallbackOrbs = useMemo(() => {
    if (!webglUnavailable) return [];
    const list =
      playlistTracks && playlistTracks.length > 0
        ? playlistTracks
        : track && track.id !== 'standby-empty'
          ? [track]
          : [];
    const compact = typeof window !== 'undefined' ? window.innerWidth < 640 : false;
    return computeAuroraOrbitTrackOrbs(list, track.id, compact, 0, true);
  }, [webglUnavailable, playlistTracks, track]);

  const handleWebGLUnavailable = useCallback(() => {
    setWebglUnavailable(true);
  }, []);

  return (
    <section
      id="turntable-console-card"
      data-aurora-console-root="true"
      data-aurora-active={activeLoopsEnabled ? 'true' : 'false'}
      data-aurora-reduced={prefersReducedMotion || effectiveLowPower ? 'true' : 'false'}
      data-aurora-track-phase={trackChangePhase}
      aria-label="Aurora Deck Holographic Instrument Console"
      className="aurora-blade-stage-card panel-contain relative w-full h-full min-h-0 rounded-[22px] px-3 sm:px-5 py-2.5 sm:py-3.5 flex flex-col justify-between gap-1.5 sm:gap-2.5 overflow-hidden text-[#EAF2FF]"
    >
      {/* Projected Light Scanline & Chromatic Haze Overlay (No flat grey panels) */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(ellipse 62% 52% at 50% 44%, rgba(0, 229, 255, 0.16) 0%, rgba(123, 92, 255, 0.09) 42%, transparent 74%), radial-gradient(ellipse 48% 36% at 78% 68%, rgba(255, 46, 136, 0.12) 0%, transparent 65%), radial-gradient(ellipse 55% 28% at 50% 92%, rgba(255, 154, 60, 0.11) 0%, transparent 70%)`,
        }}
        className="pointer-events-none absolute inset-0 z-0"
      />
      <div
        aria-hidden="true"
        className="aurora-stage-scanlines pointer-events-none absolute inset-0 z-[2]"
      />

      {/* Top Holographic Title Strip: Wide-Tracked Shimmer Title + Telemetry Clock */}
      <header className="relative z-20 flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="relative inline-block max-w-full overflow-hidden rounded">
            <h2
              id="console-song-title"
              style={{
                textShadow: `0 0 14px rgba(0, 229, 255, 0.45), 0 0 28px rgba(255, 46, 136, 0.22)`,
              }}
              className={`font-display font-light tracking-[0.08em] text-[#EAF2FF] truncate ${
                isCompactLandscape
                  ? 'text-[16px] leading-tight'
                  : 'text-[19px] sm:text-[24px] leading-tight'
              }`}
            >
              {isStandby ? 'Awaiting Signal Input' : track.title}
            </h2>
            {!prefersReducedMotion && !effectiveLowPower && (
              <span
                id="aurora-title-shimmer"
                aria-hidden="true"
                style={{
                  background: `linear-gradient(105deg, transparent 20%, rgba(0, 229, 255, 0.48) 48%, rgba(255, 46, 136, 0.38) 56%, transparent 80%)`,
                }}
                className="aurora-title-shimmer-beam pointer-events-none absolute inset-y-0 -left-1/2 w-1/2"
              />
            )}
          </div>
          <p
            id="console-song-artist"
            className="font-sans text-[12px] sm:text-[13px] tracking-[0.04em] text-[#8E9AB8] truncate mt-0.5"
          >
            {isStandby ? 'Load a playlist to illuminate field' : `${track.artist} · ${track.album}`}
          </p>
        </div>

        {/* Thin-Mono Clock & Date Telemetry Display */}
        <div className="flex flex-col items-end shrink-0 text-right">
          <div
            id="console-clock-readout"
            style={{
              textShadow: `0 0 12px rgba(0, 229, 255, 0.42)`,
            }}
            className="font-mono font-extralight text-[13px] sm:text-[16px] tracking-wider text-[#EAF2FF] leading-none flex items-center"
          >
            <span>{clockHours}</span>
            <span className="aurora-clock-colon-pulse mx-[1px] text-[#00E5FF]">:</span>
            <span>{clockMinutesAndAmPm}</span>
          </div>
          <span
            id="console-date-readout"
            className="font-mono font-extralight text-[9.5px] sm:text-[10.5px] tracking-[0.14em] text-[#FF9A3C]/85 uppercase mt-1 leading-none"
          >
            {clockSnapshot.dateText}
          </span>
        </div>
      </header>

      {/* Center 3D Hologram Stage: Centered Laser Player Disc + Floating Orbs + MaxBot 3D + Right-Pinned Columns */}
      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
        className="relative z-10 flex-1 min-h-[195px] sm:min-h-[238px] w-full flex items-center justify-center"
      >
        {/* Full-Width Centered Stage Container (#aurora-holo-stage) */}
        <div
          id="aurora-holo-stage"
          className="relative w-full h-full min-h-[195px] sm:min-h-[238px] flex items-center justify-center overflow-hidden"
        >
          {!webglUnavailable ? (
            <React.Suspense
              fallback={
                <div className="relative w-full h-full flex items-center justify-center">
                  <div
                    id="aurora-holo-grid"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] opacity-0"
                  >
                    <div id="aurora-laser-scanline" className="w-full h-[2px]" />
                  </div>
                  <div
                    id="aurora-holo-disc"
                    className="relative mx-auto w-[156px] h-[156px] sm:w-[200px] sm:h-[200px] lg:w-[238px] lg:h-[238px] rounded-full border border-[#00E5FF]/35 flex items-center justify-center"
                  >
                    <div id="aurora-light-needle" className="opacity-0" />
                    <div id="aurora-needle-particles" className="opacity-0" />
                    <div id="aurora-rings-orbit-wrap" className="absolute inset-0 rounded-full" />
                    <div id="vinyl-record-spinner" className="w-1/3 h-1/3 rounded-full">
                      <div id="vinyl-center-artwork" className="w-full h-full rounded-full" />
                    </div>
                  </div>
                  <button
                    id="aurora-pixel-neon-dancer"
                    type="button"
                    aria-label="MaxBot 3D Hologram Dancer"
                    className="absolute right-[16%] bottom-2 w-16 h-24 opacity-0"
                  />
                </div>
              }
            >
              <LazyAuroraHoloScene3D
                track={track}
                playlistTracks={playlistTracks || []}
                isPlaying={isPlaying}
                isStandby={isStandby}
                isDocumentHidden={isDocumentHidden}
                effectiveLowPower={effectiveLowPower}
                isBatterySaver={batterySaver.enabled}
                prefersReducedMotion={prefersReducedMotion}
                primaryHex={primaryHex}
                secondaryHex={secondaryHex}
                resolvedArtworkUrl={resolvedArtworkUrl}
                isTimeShearActive={isTimeShearActive}
                dancerBoostActive={dancerBoostActive}
                onTriggerDancerBoost={handleTriggerDancerBoost}
                onSelectTrack={onSelectTrack}
                onWebGLUnavailable={handleWebGLUnavailable}
              />
            </React.Suspense>
          ) : (
            /* Graceful 2D Hologram Stage Fallback When WebGL Is Unavailable */
            <div className="relative w-full h-full flex items-center justify-center">
              <div
                id="aurora-holo-grid"
                aria-hidden="true"
                className="aurora-holo-grid-floor pointer-events-none absolute inset-x-0 bottom-0 h-[56%] z-0 opacity-75"
              >
                <div
                  id="aurora-laser-scanline"
                  className="aurora-laser-scanline w-full h-[2px] bg-[#00E5FF]"
                />
              </div>

              <div
                id="aurora-holo-disc"
                ref={holoDiscRef}
                data-ring-count={discRings.length}
                className="aurora-disc-transition relative mx-auto w-[176px] h-[176px] sm:w-[206px] sm:h-[206px] lg:w-[238px] lg:h-[238px] flex items-center justify-center"
              >
                <div
                  id="aurora-rings-orbit-wrap"
                  className={`relative w-full h-full flex items-center justify-center ${
                    isTimeShearActive ? 'aurora-time-shear-burst' : ''
                  }`}
                >
                  {discRings.map((ring) => (
                    <div
                      key={ring.index}
                      data-aurora-ring={ring.index}
                      aria-hidden="true"
                      style={{
                        width: `${ring.diameterPct}%`,
                        height: `${ring.diameterPct}%`,
                        opacity: ring.opacity,
                        borderColor: auroraHexToRgba(ring.colorHex, Math.min(0.9, ring.opacity + 0.08)),
                      }}
                      className="pointer-events-none absolute rounded-full border border-dashed"
                    />
                  ))}
                </div>

                <div
                  id="vinyl-record-spinner"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
                >
                  <div
                    id="vinyl-center-artwork"
                    className="w-[34%] h-[34%] rounded-full overflow-hidden border border-[#00E5FF]/60 bg-[#05060F]/75 flex items-center justify-center"
                  >
                    {!isStandby && resolvedArtworkUrl && !artworkBroken ? (
                      <img
                        src={resolvedArtworkUrl}
                        alt={`${track.title} holographic center`}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        onError={() => {
                          if (hasMoreFallbackCandidates) setArtworkAttempt((a) => a + 1);
                          else setArtworkBroken(true);
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Disc3 strokeWidth={1.3} className="w-7 h-7 text-[#00E5FF]/75" />
                    )}
                  </div>
                </div>

                <div
                  id="aurora-light-needle"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 right-[12%] h-[39%] flex flex-col items-center z-20"
                >
                  <span className="w-2 h-2 rounded-full bg-[#00E5FF]" />
                  <span className="w-[2px] flex-1 bg-[#00E5FF]" />
                  <div id="aurora-needle-particles" className="relative w-0 h-0">
                    {initialParticles.map((p, idx) => (
                      <span
                        key={p.id}
                        ref={(el) => {
                          particleElRefs.current[idx] = el;
                        }}
                        className="absolute left-0 top-0 w-[3.5px] h-[3.5px] rounded-full bg-[#00E5FF] opacity-0"
                      />
                    ))}
                  </div>
                </div>
              </div>

              {fallbackOrbs.map((orb, idx) => (
                <button
                  key={`fallback-orb-${idx}`}
                  id={`aurora-orbit-track-orb-${idx}`}
                  type="button"
                  aria-label={`Play ${orb.title} by ${orb.artist}`}
                  onClick={() => onSelectTrack?.(orb.trackId)}
                  style={{
                    left: `${50 + orb.baseX * 14}%`,
                    top: `${50 - orb.baseY * 22}%`,
                    borderColor: orb.rimHex,
                  }}
                  className="absolute w-8 h-8 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-[#05060F]/80 cursor-pointer"
                />
              ))}

              <button
                id="aurora-pixel-neon-dancer"
                type="button"
                aria-label="MaxBot 3D Hologram Dancer"
                onClick={handleTriggerDancerBoost}
                className="absolute right-[14%] bottom-2 px-2 py-1 rounded-full border border-[#00E5FF]/50 font-mono text-[8px] text-[#00E5FF]"
              >
                MAXBOT
              </button>
            </div>
          )}
        </div>

        {/* Left-Pinned Draggable Glass Shard Holder (#album-art-holder-box) — Positioned Absolutely So Disc Stays Centered */}
        <div
          aria-hidden={hideBoxArt ? 'true' : undefined}
          style={{
            opacity: hideBoxArt ? 0 : 1,
            width: hideBoxArt ? '0px' : undefined,
            overflow: hideBoxArt ? 'hidden' : undefined,
            pointerEvents: hideBoxArt ? 'none' : 'auto',
            transform: `translate3d(${shardOffset.x}px, ${shardOffset.y}px, 0) rotate(${
              isShardDragging ? shardMagneticTiltDeg : 0
            }deg) scale(${hideBoxArt ? 0.94 : 1})`,
            transition: isShardDragging
              ? 'none'
              : prefersReducedMotion
                ? 'none'
                : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
          }}
          className="hidden sm:block absolute left-2 sm:left-3.5 bottom-2 z-30 shrink-0"
        >
          <div
            id="album-art-holder-box"
            role="region"
            aria-label="Draggable Album Art Glass Shard"
            title="Drag glass shard · Double-click to hide album art"
            data-dragging={isShardDragging ? 'true' : 'false'}
            onPointerDown={handleShardPointerDown}
            onPointerDownCapture={doubleTapHideHandlers.onPointerDownCapture}
            onPointerMove={handleShardPointerMove}
            onPointerUp={handleShardPointerUp}
            onPointerUpCapture={doubleTapHideHandlers.onPointerUpCapture}
            onPointerCancel={handleShardPointerUp}
            onDoubleClick={doubleTapHideHandlers.onDoubleClick}
            className={`aurora-static-glass-strip aurora-chromatic-edge ${
              activeLoopsEnabled && !isShardDragging ? 'aurora-shard-sway' : ''
            } relative w-[64px] h-[64px] lg:w-[82px] lg:h-[82px] rounded-[14px] p-1 cursor-grab active:cursor-grabbing touch-none flex flex-col justify-between overflow-hidden`}
          >
            <div className="relative w-full h-full rounded-[10px] overflow-hidden border border-[#00E5FF]/30 bg-[#05060F]/80 flex items-center justify-center">
              {!isStandby && resolvedArtworkUrl && !artworkBroken ? (
                <img
                  src={resolvedArtworkUrl}
                  alt={`${track.title} album shard`}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3 strokeWidth={1.3} className="w-6 h-6 text-[#00E5FF]/80" />
              )}
              <div
                aria-hidden="true"
                style={{
                  background: `linear-gradient(135deg, rgba(0,229,255,0.22) 0%, transparent 45%, rgba(255,46,136,0.18) 100%)`,
                }}
                className="pointer-events-none absolute inset-0"
              />
            </div>
          </div>
        </div>

        {/* Right-Pinned Vertical Light-Columns (#aurora-columns-dock: Pitch & Volume) — Positioned Absolutely So Disc Stays Dead-Centre */}
        <div
          id="aurora-columns-dock"
          className="absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-30 flex items-center gap-2 sm:gap-3 h-[86%] min-h-[122px] max-h-[196px] py-1 shrink-0"
        >
          {/* Pitch Light-Column */}
          <div className="flex flex-col items-center h-full justify-between gap-1">
            <span
              id="aurora-pitch-readout"
              style={{
                textShadow: `0 0 10px rgba(255, 46, 136, 0.55)`,
              }}
              className="font-mono font-extralight text-[9.5px] tracking-wider text-[#EAF2FF] tabular-nums"
            >
              {pitchPercent >= 0 ? `+${pitchPercent.toFixed(1)}` : pitchPercent.toFixed(1)}%
            </span>
            <div
              id="aurora-pitch-column"
              ref={pitchColRef}
              role="slider"
              tabIndex={0}
              aria-label="Pitch Control"
              aria-valuemin={-8}
              aria-valuemax={8}
              aria-valuenow={pitchPercent}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setDraggingColumn('pitch');
                handleColumnPointer('pitch', e.clientY, pitchColRef.current);
              }}
              onPointerMove={(e) => {
                if (draggingColumn === 'pitch') {
                  handleColumnPointer('pitch', e.clientY, pitchColRef.current);
                }
              }}
              onPointerUp={(e) => {
                e.currentTarget.releasePointerCapture?.(e.pointerId);
                setDraggingColumn(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  onChangePitch(Math.min(8, pitchPercent + 0.5));
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  onChangePitch(Math.max(-8, pitchPercent - 0.5));
                }
              }}
              className="relative w-3 sm:w-3.5 flex-1 min-h-[88px] rounded-full bg-[#05060F]/75 border border-[#FF2E88]/40 overflow-hidden cursor-ns-resize touch-none shadow-[0_0_14px_rgba(255,46,136,0.2)]"
            >
              <div
                style={{
                  height: `${pitchFillPct}%`,
                  background: `linear-gradient(180deg, #EAF2FF 0%, #FF2E88 60%, #7B5CFF 100%)`,
                  boxShadow: `0 0 12px #FF2E88`,
                }}
                className="absolute inset-x-[2px] bottom-[2px] rounded-full transition-[height] duration-75"
              />
            </div>
            <span className="font-mono font-extralight text-[8px] uppercase tracking-[0.14em] text-[#8E9AB8]">
              PITCH
            </span>
          </div>

          {/* Volume Light-Column */}
          <div className="flex flex-col items-center h-full justify-between gap-1">
            <span
              id="aurora-volume-readout"
              style={{
                textShadow: `0 0 10px rgba(0, 229, 255, 0.55)`,
              }}
              className="font-mono font-extralight text-[9.5px] tracking-wider text-[#EAF2FF] tabular-nums"
            >
              {volumeFillPct}%
            </span>
            <div
              id="aurora-volume-column"
              ref={volumeColRef}
              role="slider"
              tabIndex={0}
              aria-label="Volume Control"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={volumeFillPct}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setDraggingColumn('volume');
                handleColumnPointer('volume', e.clientY, volumeColRef.current);
              }}
              onPointerMove={(e) => {
                if (draggingColumn === 'volume') {
                  handleColumnPointer('volume', e.clientY, volumeColRef.current);
                }
              }}
              onPointerUp={(e) => {
                e.currentTarget.releasePointerCapture?.(e.pointerId);
                setDraggingColumn(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  onChangeVolume(Math.min(1, Number((volume + 0.05).toFixed(2))));
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  onChangeVolume(Math.max(0, Number((volume - 0.05).toFixed(2))));
                }
              }}
              className="relative w-3 sm:w-3.5 flex-1 min-h-[88px] rounded-full bg-[#05060F]/75 border border-[#00E5FF]/40 overflow-hidden cursor-ns-resize touch-none shadow-[0_0_14px_rgba(0,229,255,0.2)]"
            >
              <div
                style={{
                  height: `${volumeFillPct}%`,
                  background: `linear-gradient(180deg, #EAF2FF 0%, #00E5FF 65%, #7B5CFF 100%)`,
                  boxShadow: `0 0 12px #00E5FF`,
                }}
                className="absolute inset-x-[2px] bottom-[2px] rounded-full transition-[height] duration-75"
              />
            </div>
            <span className="font-mono font-extralight text-[8px] uppercase tracking-[0.14em] text-[#8E9AB8]">
              VOL
            </span>
          </div>
        </div>
      </div>

      {/* Materializing Word-by-Word Holographic Lyrics Strip (Matching Static Glass Family, No backdrop-filter) */}
      <div
        className={`aurora-static-glass-strip relative z-20 shrink-0 rounded-[16px] overflow-hidden ${
          isCompactLandscape ? 'h-[58px]' : 'h-[76px] sm:h-[88px]'
        }`}
      >
        <SyncedLyricsPanel
          track={track}
          isStandby={isStandby}
          isPlaying={isPlaying}
          isDocumentHidden={isDocumentHidden}
          lowPowerMode={effectiveLowPower}
          playbackRate={playbackRateFactor}
          prefersReducedMotion={prefersReducedMotion}
          themePalette={themePalette}
          themeId="aurora-deck"
          auroraPrimaryHex={primaryHex}
          auroraSecondaryHex={secondaryHex}
          onSeek={onSeek}
          className="h-full"
        />
      </div>

      {/* Horizontal Light-Beam Seek Timeline (Matching Static Glass Material) */}
      <AuroraSeekRow
        durationSec={track.durationSec}
        isStandby={isStandby}
        primaryHex={primaryHex}
        secondaryHex={secondaryHex}
        onSeek={onSeek}
      />

      {/* Fluid Liquid-Glass Transport Dock (#aurora-transport-dock) */}
      {/* Layout: #btn-shuffle pinned far LEFT, #btn-repeat pinned far RIGHT, prev/scratch/play-pause/stop/next in exact CENTRE */}
      <div
        id="aurora-transport-dock"
        role="toolbar"
        aria-label="Aurora Deck Transport Controls"
        data-fluid-playing={isPlaying ? 'true' : 'false'}
        className="aurora-fluid-glass-dock relative z-20 mx-auto w-full max-w-[540px] px-3 sm:px-4 py-1.5 rounded-full grid grid-cols-[1fr_auto_1fr] items-center shrink-0"
      >
        {/* Far Left: Shuffle Glass Bead */}
        <div className="flex items-center justify-start">
          <button
            id="btn-shuffle"
            type="button"
            aria-pressed={shuffleEnabled}
            data-pressed={shuffleEnabled ? 'true' : 'false'}
            aria-label="Shuffle"
            title="Toggle Shuffle"
            onPointerMove={handleGlassBeadPointerMove}
            onClick={() => {
              triggerButtonHaptic(effectiveLowPower);
              onToggleShuffle();
            }}
            className={`aurora-glass-bead relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
              shuffleEnabled
                ? 'aurora-glass-bead--active-cyan text-[#00E5FF]'
                : 'text-[#8E9AB8] hover:text-[#EAF2FF]'
            }`}
          >
            <Shuffle strokeWidth={1.75} className="relative z-10 w-3.5 h-3.5" />
            {shuffleEnabled && (
              <span
                aria-hidden="true"
                className="aurora-orbit-ring pointer-events-none absolute inset-[-2px] rounded-full"
              >
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]" />
              </span>
            )}
          </button>
        </div>

        {/* Exact Centre Group: prev / scratch / play-pause (largest, on page centerline) / stop / next */}
        <div className="flex items-center justify-center gap-1.5 sm:gap-2.5">
          <button
            id="btn-prev"
            type="button"
            aria-label="Previous Track"
            title="Previous Track"
            onPointerMove={handleGlassBeadPointerMove}
            onClick={() => {
              triggerButtonHaptic(effectiveLowPower);
              onPrevious();
            }}
            className="aurora-glass-bead relative w-9 h-9 rounded-full text-[#EAF2FF] flex items-center justify-center cursor-pointer"
          >
            <SkipBack strokeWidth={1.75} className="relative z-10 w-3.5 h-3.5" />
          </button>

          <button
            id="btn-scratch-turntable"
            type="button"
            aria-label="Time-Shear"
            title="Time-Shear (brief holo-ring counter-rotation + audio stutter)"
            data-time-shear-active={isTimeShearActive ? 'true' : 'false'}
            onPointerMove={handleGlassBeadPointerMove}
            onClick={handleTimeShear}
            className={`aurora-glass-bead relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
              isTimeShearActive
                ? 'aurora-glass-bead--active-cyan text-[#EAF2FF]'
                : 'text-[#00E5FF] hover:text-[#EAF2FF]'
            }`}
          >
            <Sparkles strokeWidth={1.75} className="relative z-10 w-3.5 h-3.5" />
          </button>

          <button
            id="btn-play-pause"
            type="button"
            aria-pressed={isPlaying}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause' : 'Play'}
            onPointerMove={handleGlassBeadPointerMove}
            onClick={() => {
              triggerButtonHaptic(effectiveLowPower);
              if (!isPlaying) {
                retroAudio.triggerAuroraStartCue();
              }
              onTogglePlay();
            }}
            className={`aurora-glass-bead aurora-glass-bead--hero relative w-11 h-11 sm:w-12 sm:h-12 rounded-full text-[#EAF2FF] flex items-center justify-center cursor-pointer ${
              isPlaying ? 'aurora-glass-bead--active-cyan' : ''
            }`}
          >
            <Play
              strokeWidth={1.85}
              className={`relative z-10 w-4 h-4 sm:w-5 sm:h-5 fill-current translate-x-[1px] transition-[opacity,transform] duration-200 ${
                isPlaying ? 'opacity-0 scale-50' : 'opacity-100 scale-100'
              }`}
            />
            <Pause
              strokeWidth={1.85}
              className={`absolute z-10 w-4 h-4 sm:w-5 sm:h-5 fill-current transition-[opacity,transform] duration-200 ${
                isPlaying ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
              }`}
            />
          </button>

          <button
            id="btn-stop"
            type="button"
            aria-label="Stop Playback"
            title="Stop"
            onPointerMove={handleGlassBeadPointerMove}
            onClick={() => {
              triggerButtonHaptic(effectiveLowPower);
              retroAudio.triggerAuroraStopCue();
              onStop();
            }}
            className="aurora-glass-bead relative w-9 h-9 rounded-full text-[#EAF2FF] hover:text-[#FF9A3C] flex items-center justify-center cursor-pointer"
          >
            <Square strokeWidth={1.75} className="relative z-10 w-3.5 h-3.5" />
          </button>

          <button
            id="btn-next"
            type="button"
            aria-label="Next Track"
            title="Next Track"
            onPointerMove={handleGlassBeadPointerMove}
            onClick={() => {
              triggerButtonHaptic(effectiveLowPower);
              onNext();
            }}
            className="aurora-glass-bead relative w-9 h-9 rounded-full text-[#EAF2FF] flex items-center justify-center cursor-pointer"
          >
            <SkipForward strokeWidth={1.75} className="relative z-10 w-3.5 h-3.5" />
          </button>
        </div>

        {/* Far Right: Repeat Glass Bead (Note: #btn-rpm-toggle removed from this theme only) */}
        <div className="flex items-center justify-end">
          <button
            id="btn-repeat"
            type="button"
            aria-pressed={repeatOne}
            data-pressed={repeatOne ? 'true' : 'false'}
            aria-label="Repeat Track"
            title="Toggle Repeat"
            onPointerMove={handleGlassBeadPointerMove}
            onClick={() => {
              triggerButtonHaptic(effectiveLowPower);
              onToggleRepeatOne();
            }}
            className={`aurora-glass-bead relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
              repeatOne
                ? 'aurora-glass-bead--active-magenta text-[#FF2E88]'
                : 'text-[#8E9AB8] hover:text-[#EAF2FF]'
            }`}
          >
            <Repeat1 strokeWidth={1.75} className="relative z-10 w-3.5 h-3.5" />
            {repeatOne && (
              <span
                aria-hidden="true"
                className="aurora-orbit-ring pointer-events-none absolute inset-[-2px] rounded-full"
              >
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#FF2E88] shadow-[0_0_8px_#FF2E88]" />
              </span>
            )}
          </button>
        </div>
      </div>
    </section>
  );
});
