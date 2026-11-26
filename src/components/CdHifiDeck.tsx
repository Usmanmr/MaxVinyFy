import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Square,
  Repeat,
  Shuffle,
  Disc3,
  Power,
  Sparkles,
} from 'lucide-react';
import { useDoubleTapHideArt } from '../hooks/useDoubleTapHideArt';
import {
  formatDuration,
  triggerButtonHaptic,
  resolveActiveArtworkState,
} from '../utils/playerLogic';
import {
  CD_LOADING_TIMELINE_MS,
  CD_HIFI_SYSTEM_PROPORTIONS,
  getCdTrayStagePose,
  computeCdVfdSpectrumBars,
  computeCdSpeakerRgbGlow,
  getNextCdRgbPreset,
  getNextCdPresetEq,
  computeCdVfdFilamentState,
  CD_FULL_WIDTH_EQ_BANDS,
  getCdEqPresetBandGainsDb,
  clampCdEqBandGainDb,
  type CdRgbLightingPreset,
  type CdPresetEqMode,
  type CdVfdDisplayMode,
} from '../utils/cdHifiLogic';
import { usePlaybackSecond } from '../utils/playbackStore';
import { sharedAnimationClock } from '../utils/animationClock';
import { useBatterySaver } from '../utils/batterySaver';
import { useThemeAssets } from '../utils/themeStyleManager';
import { useThemeLifecycleGuard } from '../utils/themeLifecycleGuard';
import { retroAudio } from '../utils/retroAudioEngine';
import { SyncedLyricsPanel } from './SyncedLyricsPanel';
import cdHifiCss from '../themes/cdHifi.css?inline';
import type { TurntableDeckProps } from '../types/deckProps';

export interface CdHifiDeckProps extends TurntableDeckProps {
  compactLandscape?: boolean;
  onToggleCrackle?: () => void;
  onChangeCrossfade?: (sec: number) => void;
  onResolvedAlbumArt?: (url: string, samples: [number, number, number][]) => void;
  onAlbumArtUnavailable?: () => void;
}

interface SpeakerDomRefs {
  cone: HTMLDivElement | null;
  dustCap: HTMLDivElement | null;
  ringGlow: HTMLDivElement | null;
  portLeftGlow: HTMLSpanElement | null;
  portRightGlow: HTMLSpanElement | null;
  tweeterGlow: HTMLDivElement | null;
}

const CdVfdTimeReadout = React.memo<{
  receiverPowered: boolean;
  activeDiscSlot: number;
  vfdStatusLabel: string;
  showStatusLabel: boolean;
  vfdDisplayMode: CdVfdDisplayMode;
  durationSec: number;
}>(({ receiverPowered, activeDiscSlot, vfdStatusLabel, showStatusLabel, vfdDisplayMode, durationSec }) => {
  const currentSecond = usePlaybackSecond();
  const safeDuration = Math.max(1, durationSec || 1);
  const remainingSec = Math.max(0, safeDuration - currentSecond);

  return (
    <div
      id="cd-vfd-time-readout"
      className="font-mono text-[9.5px] sm:text-[11px] font-bold tracking-[0.12em] tabular-nums flex items-center gap-1"
    >
      <span className="cd-vfd-amber-glow">
        {receiverPowered ? String(activeDiscSlot).padStart(2, '0') : '--'}
      </span>
      <span className="cd-vfd-cyan-glow">
        {!receiverPowered
          ? '--:--'
          : showStatusLabel
            ? vfdStatusLabel
            : vfdDisplayMode === 'TIME_REMAIN'
              ? `-${formatDuration(remainingSec)}`
              : formatDuration(currentSecond)}
      </span>
    </div>
  );
});
CdVfdTimeReadout.displayName = 'CdVfdTimeReadout';

const CdVfdSeekBar = React.memo<{
  durationSec: number;
  disabled: boolean;
  onSeek: (timeSec: number) => void;
}>(({ durationSec, disabled, onSeek }) => {
  const currentSecond = usePlaybackSecond();
  const safeDuration = Math.max(1, durationSec || 1);
  return (
    <input
      id="cd-vfd-seek-bar"
      type="range"
      min={0}
      max={safeDuration}
      step={1}
      value={Math.min(currentSecond, safeDuration)}
      disabled={disabled}
      onChange={(e) => onSeek(Number(e.target.value))}
      aria-label="CD Optical Track Seek Bar"
      className="w-full h-1 mt-0.5 accent-[#00F0FF] bg-[#0F172A] rounded cursor-pointer"
    />
  );
});
CdVfdSeekBar.displayName = 'CdVfdSeekBar';

const BookshelfKevlarSpeaker = React.memo<{
  side: 'left' | 'right';
  grooveBassBoost: boolean;
  compact: boolean;
  registerRefs: (side: 'left' | 'right', refs: SpeakerDomRefs) => void;
}>(({ side, grooveBassBoost, compact, registerRefs }) => {
  const coneRef = useRef<HTMLDivElement | null>(null);
  const dustCapRef = useRef<HTMLDivElement | null>(null);
  const ringGlowRef = useRef<HTMLDivElement | null>(null);
  const portLeftGlowRef = useRef<HTMLSpanElement | null>(null);
  const portRightGlowRef = useRef<HTMLSpanElement | null>(null);
  const tweeterGlowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    registerRefs(side, {
      cone: coneRef.current,
      dustCap: dustCapRef.current,
      ringGlow: ringGlowRef.current,
      portLeftGlow: portLeftGlowRef.current,
      portRightGlow: portRightGlowRef.current,
      tweeterGlow: tweeterGlowRef.current,
    });
  }, [side, registerRefs]);

  const initialHex = side === 'left' ? '#00F0FF' : '#FF007F';
  const initialPortHex = side === 'left' ? '#9D00FF' : '#00FF88';

  return (
    <div
      id={`cd-speaker-${side}`}
      data-speaker-side={side}
      data-speaker-width-pct={CD_HIFI_SYSTEM_PROPORTIONS.leftSpeakerWidthPct}
      data-main-speaker-scale={CD_HIFI_SYSTEM_PROPORTIONS.mainSpeakerScaleFactor}
      aria-label={`Sony Hi-Fi ${side === 'left' ? 'Left' : 'Right'} Full-Width Kevlar RGB Bass-Reflex Speaker`}
      className="relative h-full min-h-0 flex flex-col justify-between select-none"
    >
      <div className="relative flex-1 min-h-0 w-full flex items-stretch">
        <div
          data-testid={`cd-main-speaker-cabinet-${side}`}
          className={`cd-speaker-silver-baffle relative w-full h-full min-h-0 rounded-[4px] flex flex-col items-center justify-between ${
            compact ? 'px-1 py-1' : 'px-1.5 py-1.5 sm:px-2.5 sm:py-2'
          } overflow-hidden`}
        >
          {/* Top Hex Corner Screws & Stamped Acoustic Vent Slots */}
          <div className="relative z-20 w-full flex items-center justify-between px-0.5 pb-0.5 shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#2A2E35] border border-[#14171C] shadow-inner" />
            <div className="flex items-center gap-1">
              <span className="w-2.5 h-[2px] rounded-full bg-[#1C1F24]" />
              <span className="font-mono text-[5px] font-bold tracking-[0.16em] text-[#E2E6EB] uppercase drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                SS-RG440 · +6dB
              </span>
              <span className="w-2.5 h-[2px] rounded-full bg-[#1C1F24]" />
            </div>
            <span className="w-2 h-2 rounded-full bg-[#2A2E35] border border-[#14171C] shadow-inner" />
          </div>

          {/* Sculpted Lighter Satin-Silver Side Shoulder Bevels */}
          <div
            aria-hidden="true"
            className="cd-speaker-side-pilaster pointer-events-none absolute inset-y-1.5 left-0 w-[6px] sm:w-[8px] rounded-r-[3px] z-10"
          />
          <div
            aria-hidden="true"
            className="cd-speaker-side-pilaster pointer-events-none absolute inset-y-1.5 right-0 w-[6px] sm:w-[8px] rounded-l-[3px] z-10"
          />

          {/* 3.3 Upper Dual-Driver Silver Fascia Blade Set Against Deep Matte-Black (#0B0C0F) Sculpted Acoustic Side Cutouts */}
          <div
            data-horn-waveguide-pct={CD_HIFI_SYSTEM_PROPORTIONS.hornWaveguideHeightPct}
            style={{ height: `${Math.max(24, CD_HIFI_SYSTEM_PROPORTIONS.hornWaveguideHeightPct + 4)}%` }}
            className={`cd-horn-waveguide relative z-20 w-[92%] ${
              compact ? 'min-h-[24px] px-1' : 'min-h-[36px] sm:min-h-[48px] px-1.5'
            } rounded-[5px] flex items-stretch justify-between overflow-hidden shrink-0`}
          >
            {/* Left Deep Matte-Black (#0B0C0F) Sculpted Acoustic Cutout Cavity */}
            <div className="flex-1 h-full bg-[#0B0C0F] flex flex-col items-center justify-center gap-1 px-1 shadow-[inset_0_3px_8px_rgba(0,0,0,0.98)]">
              <span className="w-full h-[2px] rounded-full bg-[#1C1F24]" />
              <span className="w-[80%] h-[2px] rounded-full bg-[#1C1F24]" />
              <span className="w-full h-[2px] rounded-full bg-[#1C1F24]" />
            </div>

            {/* Center Tapered Brushed-Silver Vertical Fascia Blade Housing Stacked Dual Drivers (Small Top Dome Tweeter + Larger Mid-Tweeter) */}
            <div
              data-testid={`cd-upper-dual-driver-blade-${side}`}
              className="cd-satin-silver-fascia-blade relative z-10 w-[46%] sm:w-[44%] h-full rounded-[3px] py-0.5 flex flex-col items-center justify-around shrink-0"
            >
              {/* Small Top Dome Tweeter */}
              <div className="w-3 h-3 sm:w-4 sm:h-4 rounded-full bg-[#0B0C0F] border border-[#7C828A] shadow-[inset_0_1px_4px_rgba(0,0,0,0.95)] flex items-center justify-center">
                <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-gradient-to-br from-[#E2E6EB] via-[#9399A2] to-[#2A2E35]" />
              </div>
              {/* Larger Lower Mid-Tweeter */}
              <div className="w-4 h-4 sm:w-6 sm:h-6 rounded-full bg-[#0B0C0F] border border-[#636870] shadow-[inset_0_2px_5px_rgba(0,0,0,0.95)] flex items-center justify-center">
                <div
                  ref={tweeterGlowRef}
                  style={{ boxShadow: `0 0 8px ${initialHex}66` }}
                  className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full bg-[conic-gradient(from_45deg,#E2E6EB,#7C828A,#C2C7CE,#1C1F24,#E2E6EB)] border border-white/75 flex items-center justify-center"
                >
                  <span className="w-1 h-1 rounded-full bg-[#1C1F24]" />
                </div>
              </div>
            </div>

            {/* Right Deep Matte-Black (#0B0C0F) Sculpted Acoustic Cutout Cavity */}
            <div className="flex-1 h-full bg-[#0B0C0F] flex flex-col items-center justify-center gap-1 px-1 shadow-[inset_0_3px_8px_rgba(0,0,0,0.98)]">
              <span className="w-full h-[2px] rounded-full bg-[#1C1F24]" />
              <span className="w-[80%] h-[2px] rounded-full bg-[#1C1F24]" />
              <span className="w-full h-[2px] rounded-full bg-[#1C1F24]" />
            </div>
          </div>

          {/* 3.3 Lower Main Woofer Assembly (Satin-Silver Outer Ring + Dark Gunmetal Perforated Mesh Grille + Bright Silver Concentric Inner Ring + Dark Charcoal Dust Cap) */}
          <div className="relative z-20 flex-1 min-h-0 w-full flex flex-col items-center justify-center my-0.5">
            <div
              data-woofer-diameter-pct={CD_HIFI_SYSTEM_PROPORTIONS.wooferDiameterPct}
              style={{
                width: `${CD_HIFI_SYSTEM_PROPORTIONS.wooferDiameterPct}%`,
                maxWidth: compact ? '86px' : '172px',
              }}
              className="cd-woofer-chrome-bezel cd-concentric-lathed-ring relative aspect-square rounded-full p-[5px] sm:p-[8px] flex items-center justify-center z-20"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[2px] rounded-full border border-white/75"
              />
              <div
                ref={ringGlowRef}
                aria-hidden="true"
                data-testid={`cd-rgb-woofer-ring-${side}`}
                style={{
                  opacity: 0.22,
                  borderColor: initialHex,
                  boxShadow: `0 0 12px ${initialHex}, inset 0 0 10px ${initialHex}`,
                }}
                className="pointer-events-none absolute inset-[4px] sm:inset-[6px] rounded-full border-[2px] z-30"
              />

              <div className="relative w-full h-full rounded-full bg-gradient-to-b from-[#14171C] via-[#1C1F24] to-[#0B0C0F] p-[4px] sm:p-[6px] border-[2px] border-[#111317] shadow-[inset_0_4px_10px_rgba(0,0,0,0.96)] flex items-center justify-center overflow-hidden">
                <div
                  ref={coneRef}
                  data-testid={`kevlar-woofer-cone-${side}`}
                  style={{
                    transform: 'scale(1)',
                    willChange: 'transform',
                    boxShadow: 'inset 0 6px 16px rgba(0,0,0,0.88)',
                  }}
                  className="cd-kevlar-cone relative w-full h-full rounded-full border border-[#3B3E44] flex items-center justify-center"
                >
                  {/* Crisp Bright Silver / Light-Grey Concentric Inner Ring Circling Dark Charcoal Dust Cap */}
                  <div
                    aria-hidden="true"
                    data-testid={`cd-woofer-inner-silver-ring-${side}`}
                    className="cd-woofer-inner-silver-ring pointer-events-none absolute inset-[21%] rounded-full"
                  />

                  {/* Dark Charcoal Center Dust Cap (#1C1F24 -> #0E1014) */}
                  <div
                    ref={dustCapRef}
                    style={{
                      transform: 'translate3d(0, 0px, 0)',
                      willChange: 'transform',
                      background: 'radial-gradient(circle at 38% 35%, #2A2E35 0%, #1C1F24 55%, #0E1014 100%)',
                      boxShadow: grooveBassBoost
                        ? `0 0 12px ${initialHex}, 0 4px 10px rgba(0,0,0,0.95)`
                        : '0 4px 10px rgba(0,0,0,0.95)',
                    }}
                    className="relative z-10 w-[38%] h-[38%] rounded-full border border-[#7C828A]/60 flex items-center justify-center"
                  >
                    <div className="w-[42%] h-[42%] rounded-full bg-gradient-to-tr from-transparent via-white/15 to-white/35 opacity-60" />
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 w-[90%] -mt-1 sm:-mt-1.5 flex items-center justify-between px-0.5">
              {(['left-port', 'right-port'] as const).map((portKey, portIdx) => (
                <div
                  key={portKey}
                  data-bass-reflex-port={portKey}
                  data-port-diameter-pct={CD_HIFI_SYSTEM_PROPORTIONS.bassReflexPortDiameterPct}
                  style={{
                    width: `${CD_HIFI_SYSTEM_PROPORTIONS.bassReflexPortDiameterPct + 5}%`,
                    maxWidth: compact ? '28px' : '38px',
                  }}
                  className="cd-concentric-lathed-ring relative aspect-square rounded-full p-[2px] sm:p-[2.5px] border border-[#2A2E35] shadow-[0_3px_8px_rgba(0,0,0,0.85)] flex items-center justify-center"
                >
                  <div className="relative w-full h-full rounded-full bg-[#0B0C0F] shadow-[inset_0_4px_8px_rgba(0,0,0,0.98)] flex items-center justify-center overflow-hidden">
                    <span
                      ref={portIdx === 0 ? portLeftGlowRef : portRightGlowRef}
                      aria-hidden="true"
                      style={{
                        opacity: 0.2,
                        background: `radial-gradient(circle, ${initialPortHex} 0%, transparent 72%)`,
                      }}
                      className="w-[84%] h-[84%] rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3.3 Lower Speaker Chin Badge: Crisp White SONY Wordmark Centered on Dark Gunmetal Lower Chin */}
          <div className="relative z-20 w-full pt-0.5 flex items-center justify-between px-1 shrink-0">
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-[#2A2E35] border border-[#14171C] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]"
            />

            <span
              data-testid={`cd-speaker-chin-sony-${side}`}
              className="font-serif text-[7px] sm:text-[8.5px] font-black tracking-[0.25em] text-white uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
            >
              SONY
            </span>

            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-[#2A2E35] border border-[#14171C] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]"
            />
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="w-full h-[7px] px-[10%] flex items-start justify-between shrink-0"
      >
        <span className="w-[24%] h-full rounded-b-[3px] bg-gradient-to-b from-[#636870] via-[#3B3E44] to-[#1C1F24] border-x border-b border-[#14171C] shadow-md" />
        <span className="w-[24%] h-full rounded-b-[3px] bg-gradient-to-b from-[#636870] via-[#3B3E44] to-[#1C1F24] border-x border-b border-[#14171C] shadow-md" />
      </div>
    </div>
  );
});
BookshelfKevlarSpeaker.displayName = 'BookshelfKevlarSpeaker';

export const CdHifiDeck: React.FC<CdHifiDeckProps> = React.memo(
  ({
    track,
    isPlaying,
    isDocumentHidden = false,
    lowPowerMode = false,
    nightMode = false,
    prefersReducedMotion = false,
    compactLandscape = false,
    hideBoxArt = false,
    pitchPercent,
    volume,
    repeatOne,
    shuffleEnabled,
    themePalette,
    onTogglePlay,
    onStop,
    onPrevious,
    onNext,
    onSeek,
    onChangeVolume,
    onToggleRepeatOne,
    onToggleShuffle,
    onToggleNightMode,
    onToggleHideBoxArt,
    onScratch,
  }) => {
    useThemeAssets('cd-hifi', cdHifiCss);
    useThemeLifecycleGuard('cd-hifi', '#cd-hifi-shelf-system');

    const batterySaver = useBatterySaver();
    const effectiveLowPower = lowPowerMode || batterySaver.enabled;

    const isStandby = track.id === 'standby-empty';
    const {
      onDoubleClick: handleHideArtDoubleClick,
      onPointerDownCapture: handleHideArtPointerDown,
      onPointerUpCapture: handleHideArtPointerUp,
    } = useDoubleTapHideArt({
      enabled: !hideBoxArt,
      onHide: onToggleHideBoxArt,
    });

    // Receiver hardware states
    const [receiverPowered, setReceiverPowered] = useState<boolean>(true);
    const [activeDiscSlot, setActiveDiscSlot] = useState<1 | 2 | 3>(1);
    const [grooveBassBoost, setGrooveBassBoost] = useState<boolean>(true);
    const [presetEqMode, setPresetEqMode] = useState<CdPresetEqMode>('ROCK');
    const [eqBandGainsDb, setEqBandGainsDb] = useState<number[]>(() =>
      getCdEqPresetBandGainsDb('ROCK')
    );
    const [vfdDisplayMode, setVfdDisplayMode] = useState<CdVfdDisplayMode>('SPECTRUM');
    const [rgbPreset, setRgbPreset] = useState<CdRgbLightingPreset>('BEAT_SPECTRUM');
    const [tunerBandLabel, setTunerBandLabel] = useState<'CD' | 'FM 101.5' | 'AM 980'>('CD');
    const [isTrayManuallyOpen, setIsTrayManuallyOpen] = useState<boolean>(false);
    const [vfdFilamentDip, setVfdFilamentDip] = useState<boolean>(false);
    const vfdDipTimerRef = useRef<number | null>(null);

    // Imperative DOM & Canvas refs for zero-React-render 30fps / 15fps Battery-Saver animations
    const speakerRefsRef = useRef<{ left: SpeakerDomRefs | null; right: SpeakerDomRefs | null }>({
      left: null,
      right: null,
    });
    const vfdCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const eqCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const eqHeaderDotRef = useRef<HTMLSpanElement | null>(null);
    const eqHeaderTextRef = useRef<HTMLSpanElement | null>(null);
    const rgbButtonDotRef = useRef<HTMLSpanElement | null>(null);
    const cdBayBacklightRef = useRef<HTMLDivElement | null>(null);
    const volumeArcRef = useRef<HTMLDivElement | null>(null);
    const volumeRingRef = useRef<HTMLDivElement | null>(null);

    const registerSpeakerRefs = useCallback((side: 'left' | 'right', refs: SpeakerDomRefs) => {
      speakerRefsRef.current[side] = refs;
    }, []);

    // Single sharedAnimationClock subscriber updates VFD canvas, 7-band EQ canvas, and speaker cones via direct refs
    useEffect(() => {
      const vfdCanvas = vfdCanvasRef.current;
      const eqCanvas = eqCanvasRef.current;
      if (vfdCanvas) {
        vfdCanvas.width = 48;
        vfdCanvas.height = 24;
      }
      if (eqCanvas) {
        eqCanvas.width = 140;
        eqCanvas.height = 28;
      }
      const vfdCtx = vfdCanvas?.getContext('2d') ?? null;
      const eqCtx = eqCanvas?.getContext('2d') ?? null;

      let lastColorBucket = -1;
      let lastSpeakerUpdateMs = 0;

      const drawVfdCanvas = (bars: ReturnType<typeof computeCdVfdSpectrumBars>, powered: boolean) => {
        if (!vfdCtx) return;
        vfdCtx.clearRect(0, 0, 48, 24);
        const cols = 8;
        const rows = 8;
        const colW = 4;
        const gapX = 2;
        const segH = 2;
        const gapY = 1;
        for (let b = 0; b < cols; b++) {
          const bar = bars[b];
          const lit = powered && bar ? bar.litSegments : 1;
          const peak = powered && bar ? bar.peakSegment : 1;
          const x = b * (colW + gapX);
          for (let s = 0; s < rows; s++) {
            const segNum = s + 1;
            const y = 24 - (s + 1) * (segH + gapY) + gapY;
            if (powered && segNum === peak) {
              vfdCtx.fillStyle = '#5CE1E6';
            } else if (powered && segNum <= lit) {
              vfdCtx.fillStyle = segNum >= 7 ? '#5CE1E6' : '#38BDF8';
            } else {
              vfdCtx.fillStyle = '#0D131A';
            }
            vfdCtx.fillRect(x, y, colW, segH);
          }
        }
      };

      const drawEqCanvas = (bars: ReturnType<typeof computeCdVfdSpectrumBars>, powered: boolean) => {
        if (!eqCtx) return;
        eqCtx.clearRect(0, 0, 140, 28);
        const cols = 7;
        const rows = 10;
        const colW = 16;
        const gapX = 4;
        const segH = 1.8;
        const gapY = 1;
        for (let b = 0; b < cols; b++) {
          const bar = bars[b];
          const lit = powered && bar ? bar.litSegments : 1;
          const peak = powered && bar ? bar.peakSegment : 1;
          const x = b * (colW + gapX) + 2;
          for (let s = 0; s < rows; s++) {
            const segNum = s + 1;
            const y = 28 - (s + 1) * (segH + gapY) + gapY;
            if (powered && segNum === peak) {
              eqCtx.fillStyle = '#5CE1E6';
            } else if (powered && segNum <= lit) {
              eqCtx.fillStyle = segNum >= 8 ? '#5CE1E6' : '#38BDF8';
            } else {
              eqCtx.fillStyle = 'rgba(13, 19, 26, 0.85)';
            }
            eqCtx.fillRect(x, y, colW, segH);
          }
        }
      };

      const applyIdle = () => {
        const idleBars = computeCdVfdSpectrumBars(0, 0, 0, grooveBassBoost, false);
        const idleRgb = computeCdSpeakerRgbGlow(0, 0, 0, rgbPreset, grooveBassBoost, false);
        drawVfdCanvas(idleBars, receiverPowered);
        drawEqCanvas(idleBars, receiverPowered);

        const applySpeakerIdle = (refs: SpeakerDomRefs | null, hex: string, portHex: string) => {
          if (!refs) return;
          if (refs.cone) refs.cone.style.transform = 'scale(1)';
          if (refs.dustCap) refs.dustCap.style.transform = 'translate3d(0, 0px, 0)';
          if (refs.ringGlow) {
            refs.ringGlow.style.opacity = String(idleRgb.ringGlowOpacity);
            refs.ringGlow.style.borderColor = hex;
          }
          if (refs.portLeftGlow) {
            refs.portLeftGlow.style.opacity = String(idleRgb.portGlowOpacity);
            refs.portLeftGlow.style.background = `radial-gradient(circle, ${portHex} 0%, transparent 72%)`;
          }
          if (refs.portRightGlow) {
            refs.portRightGlow.style.opacity = String(idleRgb.portGlowOpacity);
            refs.portRightGlow.style.background = `radial-gradient(circle, ${portHex} 0%, transparent 72%)`;
          }
        };

        applySpeakerIdle(speakerRefsRef.current.left, idleRgb.leftRingHex, idleRgb.leftPortHex);
        applySpeakerIdle(speakerRefsRef.current.right, idleRgb.rightRingHex, idleRgb.rightPortHex);
        if (eqHeaderTextRef.current) {
          eqHeaderTextRef.current.textContent = `FULL-WIDTH BEAT EQ · ${Math.round(
            idleRgb.bassEnergy01 * 100
          )}%`;
        }
      };

      applyIdle();

      const shouldAnimate =
        isPlaying && receiverPowered && !isStandby && !isDocumentHidden && !prefersReducedMotion;

      if (!shouldAnimate) {
        return () => {
          if (vfdCanvas) {
            vfdCanvas.width = 0;
            vfdCanvas.height = 0;
          }
          if (eqCanvas) {
            eqCanvas.width = 0;
            eqCanvas.height = 0;
          }
        };
      }

      const speakerStepMs = effectiveLowPower ? 100 : 50; // <= 20fps speaker DOM updates

      const unsubscribe = sharedAnimationClock.subscribe((frame) => {
        if (frame.isIdleReset) {
          applyIdle();
          return;
        }
        const phaseSec = frame.nowMs / 1000;
        const volScale = Math.max(0.25, Math.min(1, volume));
        const synthL =
          (0.62 +
            0.26 * Math.abs(Math.sin(phaseSec * 4.2 + 0.4)) +
            0.12 * Math.abs(Math.cos(phaseSec * 7.5))) *
          volScale;
        const synthR =
          (0.6 +
            0.28 * Math.abs(Math.cos(phaseSec * 3.9 + 0.8)) +
            0.12 * Math.abs(Math.sin(phaseSec * 6.8))) *
          volScale;
        const leftVu = Math.min(1, Math.max(frame.vu.left * volScale, synthL));
        const rightVu = Math.min(1, Math.max(frame.vu.right * volScale, synthR));

        const bars = computeCdVfdSpectrumBars(leftVu, rightVu, phaseSec, grooveBassBoost, true);
        drawVfdCanvas(bars, true);
        drawEqCanvas(bars, true);

        if (frame.nowMs - lastSpeakerUpdateMs >= speakerStepMs) {
          lastSpeakerUpdateMs = frame.nowMs;
          const rgb = computeCdSpeakerRgbGlow(
            leftVu,
            rightVu,
            phaseSec,
            rgbPreset,
            grooveBassBoost,
            true
          );

          const leftRefs = speakerRefsRef.current.left;
          const rightRefs = speakerRefsRef.current.right;
          if (leftRefs?.cone) leftRefs.cone.style.transform = `scale(${rgb.leftConeScale})`;
          if (leftRefs?.dustCap) {
            leftRefs.dustCap.style.transform = `translate3d(0, ${-rgb.leftDustCapOffsetPx}px, 0)`;
          }
          if (rightRefs?.cone) rightRefs.cone.style.transform = `scale(${rgb.rightConeScale})`;
          if (rightRefs?.dustCap) {
            rightRefs.dustCap.style.transform = `translate3d(0, ${-rgb.rightDustCapOffsetPx}px, 0)`;
          }

          const colorBucket = Math.floor(phaseSec * 2);
          if (colorBucket !== lastColorBucket) {
            lastColorBucket = colorBucket;
            if (leftRefs?.ringGlow) leftRefs.ringGlow.style.borderColor = rgb.leftRingHex;
            if (rightRefs?.ringGlow) rightRefs.ringGlow.style.borderColor = rgb.rightRingHex;
            if (leftRefs?.portLeftGlow) {
              leftRefs.portLeftGlow.style.background = `radial-gradient(circle, ${rgb.leftPortHex} 0%, transparent 72%)`;
            }
            if (leftRefs?.portRightGlow) {
              leftRefs.portRightGlow.style.background = `radial-gradient(circle, ${rgb.leftPortHex} 0%, transparent 72%)`;
            }
            if (rightRefs?.portLeftGlow) {
              rightRefs.portLeftGlow.style.background = `radial-gradient(circle, ${rgb.rightPortHex} 0%, transparent 72%)`;
            }
            if (rightRefs?.portRightGlow) {
              rightRefs.portRightGlow.style.background = `radial-gradient(circle, ${rgb.rightPortHex} 0%, transparent 72%)`;
            }
            if (eqHeaderDotRef.current) eqHeaderDotRef.current.style.backgroundColor = rgb.leftRingHex;
            if (rgbButtonDotRef.current) rgbButtonDotRef.current.style.backgroundColor = rgb.leftRingHex;
            if (cdBayBacklightRef.current) {
              cdBayBacklightRef.current.style.background = `radial-gradient(circle at 50% 50%, ${rgb.leftRingHex}38 0%, transparent 72%)`;
            }
            if (volumeRingRef.current) {
              volumeRingRef.current.style.borderColor = `${rgb.leftRingHex}AA`;
            }
            if (eqHeaderTextRef.current) {
              eqHeaderTextRef.current.textContent = `FULL-WIDTH BEAT EQ · ${Math.round(
                rgb.bassEnergy01 * 100
              )}%`;
            }
          }

          if (leftRefs?.ringGlow) leftRefs.ringGlow.style.opacity = String(rgb.ringGlowOpacity);
          if (rightRefs?.ringGlow) rightRefs.ringGlow.style.opacity = String(rgb.ringGlowOpacity);
        }
      });

      return () => {
        unsubscribe();
        if (vfdCanvas) {
          vfdCanvas.width = 0;
          vfdCanvas.height = 0;
        }
        if (eqCanvas) {
          eqCanvas.width = 0;
          eqCanvas.height = 0;
        }
      };
    }, [
      isPlaying,
      receiverPowered,
      isStandby,
      isDocumentHidden,
      prefersReducedMotion,
      effectiveLowPower,
      volume,
      grooveBassBoost,
      rgbPreset,
    ]);

    const handleSelectEqPreset = useCallback(
      (nextPreset: CdPresetEqMode) => {
        triggerButtonHaptic(effectiveLowPower);
        setPresetEqMode(nextPreset);
        setEqBandGainsDb(getCdEqPresetBandGainsDb(nextPreset));
      },
      [effectiveLowPower]
    );

    const handleAdjustEqBand = useCallback((bandIdx: number, nextDb: number) => {
      const clamped = clampCdEqBandGainDb(nextDb);
      setEqBandGainsDb((prev) => prev.map((v, idx) => (idx === bandIdx ? clamped : v)));
    }, []);

    // 4-Stage Mechanical CD Tray Loading Choreography (~1,600ms via 4 timeouts instead of 32ms polling)
    const [loadingElapsedMs, setLoadingElapsedMs] = useState<number | null>(null);
    const prevTrackIdRef = useRef<string>(track.id);
    const loadingTimersRef = useRef<number[]>([]);

    const clearLoadingTimers = useCallback(() => {
      loadingTimersRef.current.forEach((id) => window.clearTimeout(id));
      loadingTimersRef.current = [];
    }, []);

    const startMechanicalLoadingSequence = useCallback(() => {
      clearLoadingTimers();
      if (prefersReducedMotion || isDocumentHidden) {
        setLoadingElapsedMs(null);
        return;
      }
      if (vfdDipTimerRef.current !== null) {
        window.clearTimeout(vfdDipTimerRef.current);
      }
      setVfdFilamentDip(true);
      vfdDipTimerRef.current = window.setTimeout(() => {
        setVfdFilamentDip(false);
        vfdDipTimerRef.current = null;
      }, 145);

      setLoadingElapsedMs(160);
      loadingTimersRef.current.push(
        window.setTimeout(() => setLoadingElapsedMs(520), CD_LOADING_TIMELINE_MS.trayOpenEndMs),
        window.setTimeout(() => setLoadingElapsedMs(920), CD_LOADING_TIMELINE_MS.discLoadEndMs),
        window.setTimeout(() => setLoadingElapsedMs(1340), CD_LOADING_TIMELINE_MS.trayCloseEndMs),
        window.setTimeout(() => setLoadingElapsedMs(null), CD_LOADING_TIMELINE_MS.laserReadEndMs)
      );
    }, [prefersReducedMotion, isDocumentHidden, clearLoadingTimers]);

    useEffect(() => {
      if (prevTrackIdRef.current !== track.id && !isStandby) {
        prevTrackIdRef.current = track.id;
        setIsTrayManuallyOpen(false);
        setActiveDiscSlot((prev) => ((prev % 3) + 1) as 1 | 2 | 3);
        retroAudio.triggerCdTrackChangeCue();
        startMechanicalLoadingSequence();
      }
    }, [track.id, isStandby, startMechanicalLoadingSequence]);

    useEffect(() => {
      return () => {
        clearLoadingTimers();
        if (vfdDipTimerRef.current !== null) {
          window.clearTimeout(vfdDipTimerRef.current);
        }
      };
    }, [clearLoadingTimers]);

    const stagePose = useMemo(() => {
      if (isTrayManuallyOpen) {
        return {
          phase: 'disc-loading' as const,
          trayExtension01: 1,
          trayTiltDeg: 18,
          discFlightProgress01: 1,
          discDropBouncePx: 0,
          discSeated01: 1,
          magneticClamper01: 0,
          laserFocusPulse01: 0,
          openCloseBtnDepressed: true,
          discSpinDurationSec: 0,
          vfdStatusLabel: 'TRAY OPEN',
        };
      }
      return getCdTrayStagePose(
        loadingElapsedMs,
        isPlaying && receiverPowered,
        isStandby || !receiverPowered
      );
    }, [isTrayManuallyOpen, loadingElapsedMs, isPlaying, receiverPowered, isStandby]);

    const vfdFilament = useMemo(
      () => computeCdVfdFilamentState(nightMode, vfdFilamentDip),
      [nightMode, vfdFilamentDip]
    );

    const [failedArtCount, setFailedArtCount] = useState(0);
    useEffect(() => {
      setFailedArtCount(0);
    }, [track.id]);

    const artState = useMemo(
      () => resolveActiveArtworkState(track, failedArtCount),
      [track, failedArtCount]
    );

    // Draggable CD Jewel Case Holder Box (#album-art-holder-box)
    const [holderOffset, setHolderOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [isDraggingHolder, setIsDraggingHolder] = useState<boolean>(false);
    const holderDragStartRef = useRef<{ x: number; y: number; clientX: number; clientY: number }>({
      x: 0,
      y: 0,
      clientX: 0,
      clientY: 0,
    });
    const holderWasDraggedRef = useRef<boolean>(false);

    const volumeDialDragRef = useRef<{
      active: boolean;
      startX: number;
      startY: number;
      startVol: number;
      centerX: number;
      centerY: number;
    }>({
      active: false,
      startX: 0,
      startY: 0,
      startVol: volume,
      centerX: 0,
      centerY: 0,
    });

    const handleToggleTrayEject = () => {
      triggerButtonHaptic(effectiveLowPower);
      const nextOpen = !isTrayManuallyOpen;
      setIsTrayManuallyOpen(nextOpen);
      retroAudio.triggerCdTrayServoSound(nextOpen);
      if (!nextOpen && !isStandby) {
        startMechanicalLoadingSequence();
      }
    };

    const handleSelectDiscSlot = (slot: 1 | 2 | 3) => {
      triggerButtonHaptic(effectiveLowPower);
      setActiveDiscSlot(slot);
      retroAudio.triggerCdLaserSpinUpSound();
      if (slot !== activeDiscSlot && !isStandby) {
        onNext();
      }
    };

    const handleCycleRgbPreset = () => {
      triggerButtonHaptic(effectiveLowPower);
      setRgbPreset((prev) => getNextCdRgbPreset(prev));
      retroAudio.triggerCdLaserSpinUpSound();
    };

    const volumePct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
    const volumeDialAngleDeg = -135 + (volumePct / 100) * 270;

    return (
      <section
        id="turntable-console-root"
        aria-label="2000s Sony Mini Hi-Fi 3-Disc Component Audio System"
        className="panel-contain relative w-full h-full min-h-0 flex flex-col justify-between select-none overflow-hidden"
      >
        <div
          id="cd-hifi-shelf-system"
          data-system-proportions="34-32-34"
          className="relative flex-1 min-h-0 w-full grid grid-cols-[34%_32%_34%] gap-0 items-stretch"
        >
          {/* LEFT BOOKSHELF SPEAKER (34% Width) */}
          <BookshelfKevlarSpeaker
            side="left"
            grooveBassBoost={grooveBassBoost}
            compact={compactLandscape}
            registerRefs={registerSpeakerRefs}
          />

          {/* CENTRAL RECEIVER UNIT (32% Width) */}
          <div
            id="cd-receiver-unit"
            data-receiver-width-pct={CD_HIFI_SYSTEM_PROPORTIONS.centerReceiverWidthPct}
            className="h-full min-h-0 flex flex-col justify-between select-none"
          >
            <div className="cd-silver-fascia relative flex-1 min-h-0 w-full rounded-[4px] px-1.5 py-1.5 sm:px-2 sm:py-2 flex flex-col justify-between gap-1 overflow-hidden">
              <div className="w-full flex flex-col gap-1 shrink-0">
                <div className="flex items-center justify-between px-1 gap-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <button
                      id="cd-power-standby-btn"
                      type="button"
                      aria-pressed={receiverPowered}
                      onClick={() => {
                        triggerButtonHaptic(effectiveLowPower);
                        setReceiverPowered((prev) => !prev);
                        onToggleNightMode?.();
                      }}
                      title="1/0 Power Standby"
                      aria-label="1/0 Power Standby"
                      className="h-[15px] px-1.5 rounded-[2px] bg-[#161B24] border border-[#475569] flex items-center gap-1 cursor-pointer active:translate-y-[1px] shrink-0"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          receiverPowered
                            ? 'bg-[#22C55E] shadow-[0_0_5px_#22C55E]'
                            : 'bg-[#FF3B30] shadow-[0_0_5px_#FF3B30]'
                        }`}
                      />
                      <Power className="w-2 h-2 text-[#E2E8F0]" />
                      <span className="font-mono text-[5px] font-bold text-[#CBD5E1] leading-none">
                        1/0
                      </span>
                    </button>
                    <span className="font-mono text-[6px] sm:text-[6.5px] font-bold tracking-[0.14em] text-[#334155] uppercase truncate hidden sm:inline">
                      MHC-RG440S
                    </span>
                  </div>
                  <div className="px-2 py-[1px] rounded-[2px] bg-gradient-to-b from-[#F8FAFC] to-[#CBD5E1] border border-[#64748B] shadow-xs shrink-0">
                    <span className="font-display text-[8px] sm:text-[9.5px] font-black tracking-[0.25em] text-[#0F172A]">
                      SONY
                    </span>
                  </div>
                  <span className="font-mono text-[6px] sm:text-[6.5px] font-bold tracking-[0.12em] text-[#1E3A8A] uppercase truncate">
                    3CD · MP3
                  </span>
                </div>

                {/* Smoked-Acrylic Vacuum Fluorescent Display (VFD) Window */}
                <div
                  id="cd-vfd-display"
                  data-vfd-mode={vfdDisplayMode}
                  data-vfd-dim-state={vfdFilament.dimLabel}
                  style={{
                    opacity: vfdFilament.filamentOpacity,
                    transition: prefersReducedMotion ? 'none' : 'opacity 120ms ease-out',
                  }}
                  className="cd-vfd-window relative rounded-[5px] px-2 py-1 flex flex-col justify-between gap-0.5 shrink-0 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-1 border-b border-[#1E293B] pb-0.5">
                    <div className="flex items-center gap-0.5">
                      {([1, 2, 3] as const).map((slotNum) => {
                        const isActiveSlot = activeDiscSlot === slotNum;
                        return (
                          <span
                            key={slotNum}
                            className={`px-1 py-[0.5px] rounded-[2px] font-mono text-[6px] sm:text-[6.5px] font-bold tracking-wider border ${
                              isActiveSlot && receiverPowered
                                ? 'border-[#00F0FF] bg-[#00F0FF]/15 text-[#00F0FF]'
                                : 'border-[#334155]/60 text-[#475569]'
                            }`}
                          >
                            D{slotNum}
                          </span>
                        );
                      })}
                      <span className="ml-0.5 font-mono text-[6.5px] font-bold text-[#FF9F0A] uppercase truncate">
                        {tunerBandLabel}
                      </span>
                    </div>

                    <CdVfdTimeReadout
                      receiverPowered={receiverPowered}
                      activeDiscSlot={activeDiscSlot}
                      vfdStatusLabel={stagePose.vfdStatusLabel}
                      showStatusLabel={
                        stagePose.phase !== 'spinning-play' && stagePose.phase !== 'closed-idle'
                      }
                      vfdDisplayMode={vfdDisplayMode}
                      durationSec={track.durationSec}
                    />
                  </div>

                  {/* Live VFD Spectrum Canvas + Track Scroller */}
                  <div className="flex items-end justify-between gap-1.5 min-h-[24px] sm:min-h-[28px]">
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div className="font-mono text-[7.5px] sm:text-[8.5px] font-bold uppercase tracking-wider truncate cd-vfd-cyan-glow">
                        {!receiverPowered
                          ? 'SYSTEM STANDBY'
                          : isStandby
                            ? 'NO DISC · CONNECT SPOTIFY'
                            : `${track.title} — ${track.artist}`}
                      </div>
                      <CdVfdSeekBar
                        durationSec={track.durationSec}
                        disabled={isStandby || !receiverPowered}
                        onSeek={onSeek}
                      />
                    </div>

                    <div
                      id="cd-vfd-spectrum-matrix"
                      aria-hidden="true"
                      className="flex items-end h-[20px] sm:h-[24px] px-1 py-0.5 rounded bg-[#030508] border border-[#1E293B] shrink-0"
                    >
                      <canvas
                        ref={vfdCanvasRef}
                        width={48}
                        height={24}
                        style={{ imageRendering: 'pixelated' }}
                        className="w-[42px] sm:w-[48px] h-full block"
                      />
                    </div>
                  </div>
                </div>

                {/* TWO ROWS OF THREE BRUSHED-SILVER TACTILE ROCKER BUTTONS BELOW VFD */}
                <div
                  id="cd-vfd-rocker-bars"
                  className="grid grid-cols-3 gap-1 pt-0.5 shrink-0"
                >
                  <button
                    id="cd-rocker-tuner-band"
                    type="button"
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      setTunerBandLabel((prev) =>
                        prev === 'CD' ? 'FM 101.5' : prev === 'FM 101.5' ? 'AM 980' : 'CD'
                      );
                    }}
                    className="cd-silver-rocker-btn h-[16px] sm:h-[18px] rounded-[2px] font-mono text-[5.5px] sm:text-[6.5px] font-extrabold text-[#0F172A] tracking-tighter flex items-center justify-center cursor-pointer active:translate-y-[1px]"
                  >
                    TUNER/BAND
                  </button>

                  <button
                    id="cd-rocker-function"
                    type="button"
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      onScratch('classic');
                    }}
                    className="cd-silver-rocker-btn h-[16px] sm:h-[18px] rounded-[2px] font-mono text-[5.5px] sm:text-[6.5px] font-extrabold text-[#0F172A] tracking-tighter flex items-center justify-center cursor-pointer active:translate-y-[1px]"
                  >
                    FUNCTION
                  </button>

                  <button
                    id="cd-groove-bass-btn"
                    type="button"
                    aria-pressed={grooveBassBoost}
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      setGrooveBassBoost((prev) => !prev);
                    }}
                    className={`h-[16px] sm:h-[18px] rounded-[2px] border font-mono text-[5.5px] sm:text-[6.5px] font-extrabold tracking-tighter flex items-center justify-center gap-0.5 cursor-pointer active:translate-y-[1px] ${
                      grooveBassBoost
                        ? 'bg-[#0F172A] border-[#FF3B30] text-[#FF3B30] shadow-[0_0_6px_rgba(255,59,48,0.4)]'
                        : 'cd-silver-rocker-btn text-[#0F172A]'
                    }`}
                  >
                    <span>GROOVE</span>
                  </button>

                  <button
                    id="cd-btn-shuffle"
                    type="button"
                    aria-pressed={shuffleEnabled}
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      onToggleShuffle();
                    }}
                    aria-label="Toggle Play Mode / Shuffle"
                    className={`h-[16px] sm:h-[18px] rounded-[2px] border font-mono text-[5.5px] sm:text-[6.5px] font-extrabold tracking-tighter flex items-center justify-center gap-0.5 cursor-pointer active:translate-y-[1px] ${
                      shuffleEnabled
                        ? 'bg-[#0F172A] border-[#00F0FF] text-[#00F0FF]'
                        : 'cd-silver-rocker-btn text-[#0F172A]'
                    }`}
                  >
                    <Shuffle className="w-2 h-2 hidden sm:inline" />
                    <span>PLAY MODE</span>
                  </button>

                  <button
                    id="cd-btn-repeat"
                    type="button"
                    aria-pressed={repeatOne}
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      onToggleRepeatOne();
                    }}
                    aria-label="Toggle Repeat Track"
                    className={`h-[16px] sm:h-[18px] rounded-[2px] border font-mono text-[5.5px] sm:text-[6.5px] font-extrabold tracking-tighter flex items-center justify-center gap-0.5 cursor-pointer active:translate-y-[1px] ${
                      repeatOne
                        ? 'bg-[#0F172A] border-[#FF9F0A] text-[#FF9F0A]'
                        : 'cd-silver-rocker-btn text-[#0F172A]'
                    }`}
                  >
                    <Repeat className="w-2 h-2 hidden sm:inline" />
                    <span>REPEAT</span>
                  </button>

                  <button
                    id="cd-vfd-display-mode-btn"
                    type="button"
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      const nextMode: CdVfdDisplayMode =
                        vfdDisplayMode === 'SPECTRUM'
                          ? 'TIME_REMAIN'
                          : vfdDisplayMode === 'TIME_REMAIN'
                            ? 'LYRICS_MATRIX'
                            : 'SPECTRUM';
                      setVfdDisplayMode(nextMode);
                    }}
                    aria-label={`VFD Display Mode (${vfdDisplayMode})`}
                    className="cd-silver-rocker-btn h-[16px] sm:h-[18px] rounded-[2px] font-mono text-[5.5px] sm:text-[6.5px] font-extrabold text-[#0F172A] tracking-tighter flex items-center justify-center cursor-pointer active:translate-y-[1px]"
                  >
                    DISPLAY
                  </button>
                </div>

                {/* 100% FULL-WIDTH BEAT-SYNCHRONIZED MIDDLE EQUALIZER SCREEN (Canvas backed + interactive overlay sliders) */}
                <div
                  id="cd-full-width-equalizer"
                  data-eq-preset={presetEqMode}
                  data-full-width-eq="100pct"
                  aria-label="Full-Width 7-Band Graphic Equalizer"
                  className="cd-full-width-eq-deck -mx-1.5 sm:-mx-2 w-[calc(100%+12px)] sm:w-[calc(100%+16px)] rounded-none border-x-0 px-2 py-1 flex flex-col gap-1 shrink-0"
                >
                  <div className="w-full flex items-center justify-between gap-1 border-b border-[#1E293B] pb-0.5">
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        ref={eqHeaderDotRef}
                        style={{ backgroundColor: '#00F0FF' }}
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                      />
                      <span
                        ref={eqHeaderTextRef}
                        className="font-mono text-[5.5px] sm:text-[6px] font-extrabold tracking-[0.14em] text-[#00F0FF] uppercase truncate"
                      >
                        FULL-WIDTH BEAT EQ · 12%
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {(['ROCK', 'POP', 'JAZZ', 'FLAT'] as const).map((preset) => {
                        const isActivePreset = presetEqMode === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleSelectEqPreset(preset)}
                            aria-pressed={isActivePreset}
                            className={`px-1 py-[0.5px] rounded-[2px] font-mono text-[5px] sm:text-[5.5px] font-extrabold cursor-pointer ${
                              isActivePreset
                                ? 'bg-[#00F0FF]/20 border border-[#00F0FF] text-[#00F0FF]'
                                : 'bg-[#141A26] border border-[#334155] text-[#94A3B8]'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Full-Width 7-Band Interactive Equalizer Sliders + Shared Pixelated Spectrum Canvas */}
                  <div className="relative w-full pt-0.5">
                    <canvas
                      ref={eqCanvasRef}
                      width={140}
                      height={28}
                      aria-hidden="true"
                      style={{ imageRendering: 'pixelated' }}
                      className="pointer-events-none absolute top-0.5 left-0 w-full h-[24px] sm:h-[28px] rounded-[2px] bg-[#04070C]"
                    />
                    <div className="relative z-10 w-full grid grid-cols-7 gap-1 items-end">
                      {CD_FULL_WIDTH_EQ_BANDS.map((freqLabel, bandIdx) => {
                        const gainDb = eqBandGainsDb[bandIdx] ?? 0;
                        const fillPct = Math.round(((gainDb + 12) / 24) * 100);

                        return (
                          <div
                            key={freqLabel}
                            data-eq-band={freqLabel}
                            data-eq-gain-db={gainDb}
                            className="relative flex flex-col items-center gap-0.5 min-w-0"
                          >
                            <div
                              role="slider"
                              tabIndex={0}
                              aria-label={`${freqLabel} Equalizer Band (${gainDb >= 0 ? `+${gainDb}` : gainDb} dB)`}
                              aria-valuemin={-12}
                              aria-valuemax={12}
                              aria-valuenow={gainDb}
                              onClick={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                if (rect.height <= 0) return;
                                const ratio = 1 - (e.clientY - rect.top) / rect.height;
                                handleAdjustEqBand(bandIdx, -12 + ratio * 24);
                              }}
                              className="relative w-full h-[24px] sm:h-[28px] rounded-[2px] border border-[#1E293B]/90 overflow-hidden cursor-ns-resize"
                            >
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-white/25"
                              />
                              <span
                                style={{
                                  bottom: `calc(${fillPct}% - 2.5px)`,
                                  boxShadow: '0 0 6px #00F0FF',
                                }}
                                className="pointer-events-none absolute inset-x-[1.5px] h-[4.5px] rounded-[1px] bg-gradient-to-b from-[#F8FAFC] to-[#94A3B8] border border-[#00F0FF]"
                              />
                            </div>
                            <span className="font-mono text-[4.5px] sm:text-[5px] font-bold text-[#94A3B8] tracking-tighter leading-none truncate">
                              {freqLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* MIDDLE SECTION: DEAD-CENTER MASTER VOLUME ROTARY KNOB + UNIFIED FLUSH TOUCH BAR */}
              <div
                id="cd-center-volume-stage"
                data-volume-axis="dead-center"
                className="relative w-full flex flex-col items-center justify-between gap-1 my-0.5 shrink-0"
              >
                <div className="relative w-full flex flex-col items-center justify-center z-20">
                  <div
                    id="cd-master-volume-well"
                    data-center-aligned="true"
                    data-no-drawer-swipe="true"
                    data-well-diameter-pct={CD_HIFI_SYSTEM_PROPORTIONS.masterVolumeWellDiameterPct}
                    data-knob-diameter-pct={CD_HIFI_SYSTEM_PROPORTIONS.masterVolumeKnobDiameterPct}
                    style={{ touchAction: 'none' }}
                    onWheel={(e) => {
                      e.preventDefault();
                      const delta = e.deltaY < 0 ? 0.04 : -0.04;
                      onChangeVolume(Number(Math.max(0, Math.min(1, volume + delta)).toFixed(2)));
                    }}
                    className="cd-master-volume-well cd-concentric-lathed-ring relative mx-auto w-[84px] h-[84px] sm:w-[104px] sm:h-[104px] rounded-full p-[4px] flex items-center justify-center select-none"
                  >
                    <div className="relative w-full h-full rounded-full bg-[#181A1F] border border-[#2A2E35] shadow-[inset_0_5px_14px_rgba(0,0,0,0.96)] flex items-center justify-center">
                      <div
                        ref={volumeArcRef}
                        aria-hidden="true"
                        style={{
                          background: `conic-gradient(from -135deg, ${
                            volumePct > 85 ? '#4ADE80' : '#5CE1E6'
                          } 0deg, #38BDF8 ${Math.max(
                            4,
                            Math.round((volumePct / 100) * 270)
                          )}deg, rgba(226,230,235,0.16) ${Math.max(
                            4,
                            Math.round((volumePct / 100) * 270)
                          )}deg 270deg, transparent 270deg 360deg)`,
                          WebkitMask:
                            'radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px))',
                          mask: 'radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px))',
                        }}
                        className="pointer-events-none absolute inset-[2px] rounded-full"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-[4px] rounded-full border border-dashed border-white/60"
                      />
                      <div
                        ref={volumeRingRef}
                        aria-hidden="true"
                        style={{
                          borderColor: '#C2C7CEAA',
                          boxShadow: '0 0 8px rgba(92,225,230,0.25), inset 0 0 6px rgba(255,255,255,0.18)',
                        }}
                        className="pointer-events-none absolute inset-[7px] rounded-full border-[1.5px]"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-1.5 left-2 font-mono text-[4px] font-bold text-[#C2C7CE]"
                      >
                        -∞dB
                      </span>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 font-mono text-[4px] font-bold text-[#E2E6EB]"
                      >
                        0dB
                      </span>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-1.5 right-1.5 font-mono text-[4px] font-bold text-[#5CE1E6]"
                      >
                        +6dB
                      </span>
                      <span
                        id="cd-vfd-volume-readout"
                        data-testid="cd-vfd-volume-readout"
                        className="pointer-events-none absolute bottom-[3px] left-1/2 -translate-x-1/2 px-1 rounded-[2px] bg-[#090B0E]/92 border border-[#5CE1E6]/45 font-mono text-[6px] sm:text-[6.5px] font-bold tracking-[0.08em] text-[#5CE1E6] tabular-nums leading-tight z-20"
                      >
                        VOL {String(volumePct).padStart(2, '0')}
                      </span>

                      <div
                        id="cd-master-volume-dial"
                        data-no-drawer-swipe="true"
                        role="slider"
                        tabIndex={0}
                        aria-label="Center Master Volume Rotary Knob"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={volumePct}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
                            e.preventDefault();
                            onChangeVolume(Number(Math.min(1, volume + 0.05).toFixed(2)));
                          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
                            e.preventDefault();
                            onChangeVolume(Number(Math.max(0, volume - 0.05).toFixed(2)));
                          }
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          volumeDialDragRef.current = {
                            active: true,
                            startX: e.clientX,
                            startY: e.clientY,
                            startVol: volume,
                            centerX: rect.left + rect.width / 2,
                            centerY: rect.top + rect.height / 2,
                          };
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // ignore
                          }
                        }}
                        onPointerMove={(e) => {
                          if (!volumeDialDragRef.current.active) return;
                          const { startX, startY, startVol, centerX, centerY } =
                            volumeDialDragRef.current;
                          const dxCenter = e.clientX - centerX;
                          const dyCenter = e.clientY - centerY;
                          const radialDist = Math.hypot(dxCenter, dyCenter);
                          const dragDx = Math.abs(e.clientX - startX);
                          const dragDy = startY - e.clientY;
                          let nextVol = startVol + dragDy / 110;
                          if (radialDist >= 16 && dragDx > Math.abs(dragDy) * 0.65) {
                            const angleDeg =
                              (Math.atan2(dxCenter, -dyCenter) * 180) / Math.PI;
                            const clampedAngle = Math.max(-135, Math.min(135, angleDeg));
                            nextVol = (clampedAngle + 135) / 270;
                          }
                          onChangeVolume(Number(Math.max(0, Math.min(1, nextVol)).toFixed(2)));
                        }}
                        onPointerUp={() => {
                          volumeDialDragRef.current.active = false;
                        }}
                        onPointerCancel={() => {
                          volumeDialDragRef.current.active = false;
                        }}
                        style={{
                          touchAction: 'none',
                          transform: `rotate(${volumeDialAngleDeg}deg)`,
                          transition: prefersReducedMotion ? 'none' : 'transform 65ms ease-out',
                        }}
                        className="cd-master-volume-knob cd-concentric-lathed-ring relative w-[66%] h-[66%] rounded-full border border-white/90 flex items-start justify-center pt-1.5 cursor-grab active:cursor-grabbing"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-[16%] rounded-full border border-black/30"
                        />
                        <span className="relative z-10 w-1.5 h-2 rounded-full bg-[#22C55E] shadow-[0_0_6px_#22C55E]" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* SINGLE UNIFIED CENTERED FLUSH HORIZONTAL TOUCH BAR WITH EMERALD-GREEN ILLUMINATED BUTTON ACCENTS */}
                <div
                  id="cd-center-touch-bar"
                  role="toolbar"
                  aria-label="CD Receiver Transport and Utility Touch Bar"
                  className="cd-touch-bar-strip w-full h-[24px] sm:h-[26px] rounded-[4px] grid grid-cols-7 divide-x divide-[#7C828A]/80 overflow-hidden shrink-0 z-20"
                >
                  <button
                    id="cd-btn-prev"
                    type="button"
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      onPrevious();
                    }}
                    aria-label="Previous CD Track"
                    title="PREV"
                    className="cd-touch-bar-btn flex flex-col items-center justify-center gap-[1px] text-[#0F172A] cursor-pointer active:translate-y-[0.5px]"
                  >
                    <span className="w-2 h-[2px] rounded-full bg-[#22C55E] shadow-[0_0_5px_#22C55E]" />
                    <SkipBack className="w-2.5 h-2.5" />
                    <span className="font-mono text-[4.5px] font-extrabold leading-none tracking-tight">PREV</span>
                  </button>

                  <button
                    id="cd-btn-play-pause"
                    type="button"
                    aria-pressed={isPlaying}
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      onTogglePlay();
                    }}
                    aria-label={isPlaying ? 'Pause CD Playback' : 'Play CD Playback'}
                    title={isPlaying ? 'PAUSE' : 'PLAY'}
                    className="cd-touch-bar-btn relative flex flex-col items-center justify-center gap-[1px] text-[#0F172A] cursor-pointer active:translate-y-[0.5px]"
                  >
                    <span
                      className={`w-2.5 h-[2px] rounded-full ${
                        isPlaying
                          ? 'bg-[#22C55E] shadow-[0_0_6px_#22C55E]'
                          : 'bg-[#4ADE80] shadow-[0_0_4px_#22C55E]'
                      }`}
                    />
                    {isPlaying ? <Pause className="w-2.5 h-2.5 text-[#14532D]" /> : <Play className="w-2.5 h-2.5 text-[#14532D]" />}
                  </button>

                  <button
                    id="cd-btn-stop"
                    type="button"
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      onStop();
                    }}
                    aria-label="Stop CD Playback"
                    title="STOP"
                    className="cd-touch-bar-btn flex flex-col items-center justify-center gap-[1px] text-[#0F172A] cursor-pointer active:translate-y-[0.5px]"
                  >
                    <span className="w-2 h-[2px] rounded-full bg-[#22C55E]/80 shadow-[0_0_4px_#22C55E]" />
                    <Square className="w-2 h-2 fill-current" />
                    <span className="font-mono text-[4.5px] font-extrabold leading-none tracking-tight">STOP</span>
                  </button>

                  <button
                    id="cd-btn-next"
                    type="button"
                    onClick={() => {
                      triggerButtonHaptic(effectiveLowPower);
                      onNext();
                    }}
                    aria-label="Next CD Track"
                    title="NEXT"
                    className="cd-touch-bar-btn flex flex-col items-center justify-center gap-[1px] text-[#0F172A] cursor-pointer active:translate-y-[0.5px]"
                  >
                    <span className="w-2 h-[2px] rounded-full bg-[#22C55E] shadow-[0_0_5px_#22C55E]" />
                    <SkipForward className="w-2.5 h-2.5" />
                    <span className="font-mono text-[4.5px] font-extrabold leading-none tracking-tight">NEXT</span>
                  </button>

                  <button
                    id="cd-touch-eject-btn"
                    type="button"
                    aria-pressed={isTrayManuallyOpen}
                    onClick={handleToggleTrayEject}
                    aria-label="Eject or Close CD Tray"
                    title="EJECT"
                    className="cd-touch-bar-btn flex flex-col items-center justify-center gap-[1px] text-[#0F172A] cursor-pointer active:translate-y-[0.5px]"
                  >
                    <span
                      className={`w-2 h-[2px] rounded-full ${
                        isTrayManuallyOpen
                          ? 'bg-[#4ADE80] shadow-[0_0_6px_#22C55E]'
                          : 'bg-[#22C55E]/85 shadow-[0_0_4px_#22C55E]'
                      }`}
                    />
                    <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 fill-current" aria-hidden="true">
                      <polygon points="6,2 10.5,7 1.5,7" />
                      <rect x="1.5" y="8.5" width="9" height="1.8" rx="0.5" />
                    </svg>
                  </button>

                  <button
                    id="cd-rgb-preset-btn"
                    type="button"
                    onClick={handleCycleRgbPreset}
                    title={`RGB Mode: ${rgbPreset}`}
                    aria-label={`Cycle RGB Speaker Illumination (${rgbPreset})`}
                    className="cd-touch-bar-btn flex flex-col items-center justify-center gap-[1px] text-[#0F172A] cursor-pointer active:translate-y-[0.5px]"
                  >
                    <span
                      ref={rgbButtonDotRef}
                      style={{ backgroundColor: '#22C55E' }}
                      className="w-2 h-[2px] rounded-full shadow-[0_0_5px_#22C55E]"
                    />
                    <span className="flex items-center gap-[1px]">
                      <Sparkles className="w-2 h-2 text-[#15803D]" />
                      <span className="font-mono text-[4.5px] font-extrabold leading-none">RGB</span>
                    </span>
                  </button>

                  <button
                    id="cd-preset-eq-btn"
                    type="button"
                    onClick={() => {
                      const nextPreset = getNextCdPresetEq(presetEqMode);
                      handleSelectEqPreset(nextPreset);
                    }}
                    aria-label={`Preset EQ (${presetEqMode})`}
                    title={`EQ Preset: ${presetEqMode}`}
                    className="cd-touch-bar-btn flex flex-col items-center justify-center gap-[1px] text-[#0F172A] cursor-pointer active:translate-y-[0.5px]"
                  >
                    <span className="w-2 h-[2px] rounded-full bg-[#22C55E] shadow-[0_0_5px_#22C55E]" />
                    <span className="font-mono text-[4.5px] font-extrabold leading-none truncate max-w-full px-0.5">
                      {presetEqMode}
                    </span>
                  </button>
                </div>
              </div>

              {/* LOWER HALF: ENLARGED CD PLAYING AREA / DISC COMPARTMENT */}
              <div
                id="cd-changer-drawer"
                data-tray-phase={stagePose.phase}
                className="relative flex-1 min-h-[146px] sm:min-h-[196px] w-full rounded-[6px] bg-gradient-to-b from-[#2A2E35] via-[#1C1F24] to-[#111317] border-2 border-[#3B3E44] p-1.5 sm:p-2 flex flex-col gap-1 overflow-hidden shadow-[0_6px_16px_rgba(0,0,0,0.88)]"
              >
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <div className="flex items-center gap-0.5 sm:gap-1">
                    {([1, 2, 3] as const).map((slotNum) => {
                      const isActiveSlot = activeDiscSlot === slotNum;
                      return (
                        <button
                          key={slotNum}
                          id={`cd-changer-disc-${slotNum}`}
                          type="button"
                          aria-pressed={isActiveSlot}
                          onClick={() => handleSelectDiscSlot(slotNum)}
                          aria-label={`Select Changer Disc ${slotNum}`}
                          className={`h-[18px] sm:h-[20px] px-1.5 rounded-[3px] border font-mono text-[6.5px] sm:text-[7px] font-bold flex items-center gap-1 cursor-pointer active:translate-y-[1px] ${
                            isActiveSlot
                              ? 'bg-[#181A1F] border-[#22C55E] text-white shadow-[0_0_8px_rgba(34,197,94,0.4)]'
                              : 'cd-silver-rocker-btn text-[#0F172A]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActiveSlot
                                ? 'bg-[#22C55E] shadow-[0_0_5px_#22C55E]'
                                : 'bg-[#475569]'
                            }`}
                          />
                          <span>DISC {slotNum}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      id="cd-changer-exchange-btn"
                      type="button"
                      onClick={() => {
                        triggerButtonHaptic(effectiveLowPower);
                        const nextSlot = ((activeDiscSlot % 3) + 1) as 1 | 2 | 3;
                        setActiveDiscSlot(nextSlot);
                        retroAudio.triggerCdLaserSpinUpSound();
                        startMechanicalLoadingSequence();
                      }}
                      aria-label="Disc Skip Ex-Change Carousel"
                      className="cd-silver-rocker-btn h-[18px] sm:h-[20px] px-1.5 rounded-[3px] font-mono text-[6px] sm:text-[6.5px] font-extrabold text-[#0F172A] cursor-pointer active:translate-y-[1px]"
                    >
                      EX-CHANGE
                    </button>

                    <button
                      id="cd-tray-eject-btn"
                      type="button"
                      aria-pressed={stagePose.openCloseBtnDepressed}
                      onClick={handleToggleTrayEject}
                      aria-label="Open or Close CD Changer Tray"
                      style={{
                        transform: stagePose.openCloseBtnDepressed ? 'translateY(1.5px)' : 'none',
                      }}
                      className="cd-silver-rocker-btn h-[18px] sm:h-[20px] px-1.5 sm:px-2 rounded-[3px] font-mono text-[6px] sm:text-[6.5px] font-extrabold text-[#0F172A] flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>OPEN/CLOSE ⏏</span>
                    </button>
                  </div>
                </div>

                <div
                  id="cd-enlarged-playing-window"
                  data-center-disc-diameter-pct={CD_HIFI_SYSTEM_PROPORTIONS.centerDiscDiameterPct}
                  style={{ perspective: '700px' }}
                  className="cd-smoked-disc-window relative flex-1 min-h-[118px] sm:min-h-[158px] w-full rounded-[5px] flex items-center justify-center px-2 sm:px-3 overflow-hidden"
                >
                  <div
                    ref={cdBayBacklightRef}
                    aria-hidden="true"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 50%, rgba(52, 211, 153, 0.28) 0%, rgba(16, 185, 129, 0.12) 48%, transparent 76%)',
                    }}
                    className="pointer-events-none absolute inset-0 z-0"
                  />

                  <div
                    id="cd-optical-laser-pickup"
                    className="pointer-events-none absolute top-1.5 left-1.5 z-10 flex flex-col items-start gap-0.5"
                  >
                    <div className="flex items-center gap-1">
                      <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#0D1118]/90 border border-[#334155] flex items-center justify-center shadow-inner">
                        <span
                          style={{
                            opacity: Math.max(0.25, stagePose.laserFocusPulse01),
                            transform: `scale(${0.85 + stagePose.laserFocusPulse01 * 0.5})`,
                          }}
                          className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#FF1E27] shadow-[0_0_12px_#FF1E27,0_0_4px_#FFFFFF] transition-transform duration-100"
                        />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-mono text-[5px] sm:text-[5.5px] uppercase tracking-wider text-[#94A3B8] leading-none">
                          780nm LASER
                        </span>
                        <span className="font-mono text-[5.5px] sm:text-[6px] font-bold text-[#FF453A] leading-tight">
                          {stagePose.phase === 'tray-opening'
                            ? 'EJECTING…'
                            : stagePose.phase === 'disc-loading'
                              ? 'CENTER LOAD'
                              : stagePose.phase === 'tray-closing'
                                ? 'RETRACTING'
                                : stagePose.phase === 'laser-reading'
                                  ? 'FOCUS LOCK'
                                  : isPlaying
                                    ? 'HIGH-RPM PLAY'
                                    : 'OPTICAL READY'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* MOTORIZED CD DRAWER TRAY & SPINNING HOLOGRAPHIC COMPACT DISC */}
                  <div
                    id="cd-motorized-tray-assembly"
                    data-zero-offset-trajectory="true"
                    style={{
                      transform: prefersReducedMotion
                        ? 'translate3d(0px,0px,0px) rotateX(0deg)'
                        : `translate3d(0px, ${
                            stagePose.trayExtension01 * 12 + stagePose.discDropBouncePx
                          }px, ${stagePose.trayExtension01 * 26}px) rotateX(${
                            stagePose.trayTiltDeg
                          }deg) scale(${1 + stagePose.trayExtension01 * 0.06})`,
                      transition: prefersReducedMotion
                        ? 'none'
                        : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    className="cd-concentric-lathed-ring relative z-10 mx-auto w-[124px] h-[124px] sm:w-[164px] sm:h-[164px] rounded-full p-[3px] border-2 border-[#64748B] shadow-[0_10px_24px_rgba(0,0,0,0.94)] flex items-center justify-center shrink-0"
                  >
                    <div className="relative w-full h-full rounded-full bg-[#0D1118] border border-[#334155] flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#94A3B8]"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#94A3B8]"
                      />

                      <div
                        id="cd-optical-disc"
                        data-spinning={stagePose.discSpinDurationSec > 0 ? 'true' : 'false'}
                        data-zero-offset-entry="true"
                        style={{
                          animationDuration:
                            stagePose.discSpinDurationSec > 0
                              ? `${stagePose.discSpinDurationSec}s`
                              : '0s',
                          animationPlayState:
                            stagePose.discSpinDurationSec > 0 && !prefersReducedMotion
                              ? 'running'
                              : 'paused',
                          opacity: 0.32 + stagePose.discSeated01 * 0.68,
                          transform:
                            stagePose.phase === 'disc-loading' && !prefersReducedMotion
                              ? `translate3d(0px, ${(1 - stagePose.discFlightProgress01) * -26 + stagePose.discDropBouncePx}px, 0px)`
                              : undefined,
                        }}
                        className="vinyl-platter-gpu-spin cd-optical-disc-rainbow relative w-[93%] h-[93%] rounded-full flex items-center justify-center overflow-hidden"
                      >
                        {!artState.isPlaceholder && artState.activeUrl && (
                          <img
                            src={artState.activeUrl}
                            alt={track.title}
                            draggable={false}
                            referrerPolicy="no-referrer"
                            onError={() => setFailedArtCount((c) => c + 1)}
                            className="pointer-events-none absolute inset-[4%] w-[92%] h-[92%] rounded-full object-cover opacity-82 mix-blend-multiply"
                          />
                        )}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-[2%] rounded-full border border-white/45"
                        />
                        <div className="relative z-10 w-[28%] h-[28%] rounded-full bg-[#E2E8F0]/85 border border-white/95 flex items-center justify-center shadow-inner">
                          <div
                            style={{
                              transform: `scale(${0.82 + stagePose.magneticClamper01 * 0.18})`,
                            }}
                            className="w-[52%] h-[52%] rounded-full bg-[#090D16] border border-[#64748B]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* PHOTOREALISTIC CD JEWEL CASE SLEEVE */}
                  <div
                    id="album-art-holder-box"
                    role="button"
                    tabIndex={hideBoxArt ? -1 : 0}
                    aria-hidden={hideBoxArt ? 'true' : undefined}
                    aria-label={`Draggable Photorealistic CD Jewel Case for ${track.title}`}
                    title="Photorealistic CD Jewel Case · Click to Eject/Reload Disc · Double-Click to Hide"
                    onPointerDownCapture={handleHideArtPointerDown}
                    onPointerUpCapture={handleHideArtPointerUp}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      handleHideArtDoubleClick(e);
                    }}
                    onPointerDown={(e) => {
                      if (hideBoxArt) return;
                      setIsDraggingHolder(true);
                      holderWasDraggedRef.current = false;
                      holderDragStartRef.current = {
                        x: e.clientX - holderOffset.x,
                        y: e.clientY - holderOffset.y,
                        clientX: e.clientX,
                        clientY: e.clientY,
                      };
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                    }}
                    onPointerMove={(e) => {
                      if (!isDraggingHolder) return;
                      const movedDist = Math.hypot(
                        e.clientX - holderDragStartRef.current.clientX,
                        e.clientY - holderDragStartRef.current.clientY
                      );
                      if (movedDist >= 8) {
                        holderWasDraggedRef.current = true;
                      }
                      const dx = Math.max(-40, Math.min(40, e.clientX - holderDragStartRef.current.x));
                      const dy = Math.max(-24, Math.min(24, e.clientY - holderDragStartRef.current.y));
                      setHolderOffset({ x: dx, y: dy });
                    }}
                    onPointerUp={() => {
                      setIsDraggingHolder(false);
                      setHolderOffset({ x: 0, y: 0 });
                    }}
                    onClick={() => {
                      if (holderWasDraggedRef.current) {
                        holderWasDraggedRef.current = false;
                        return;
                      }
                      if (!hideBoxArt && !isDraggingHolder) {
                        startMechanicalLoadingSequence();
                        retroAudio.triggerCdTrackChangeCue();
                      }
                    }}
                    style={{
                      opacity: hideBoxArt ? 0 : 1,
                      transform: `translate3d(${holderOffset.x}px, ${holderOffset.y}px, 0) scale(${
                        hideBoxArt ? 0.94 : 1
                      })`,
                      pointerEvents: hideBoxArt ? 'none' : 'auto',
                      transition: isDraggingHolder
                        ? 'none'
                        : prefersReducedMotion
                          ? 'none'
                          : 'transform 220ms ease-out, opacity 220ms ease-out',
                    }}
                    className="absolute bottom-1.5 right-1.5 z-20 w-[56px] h-[48px] sm:w-[66px] sm:h-[58px] rounded-[3px] bg-[#18202C] border border-white/55 shadow-[0_8px_18px_rgba(0,0,0,0.88)] flex items-stretch overflow-hidden cursor-grab active:cursor-grabbing shrink-0"
                  >
                    <div
                      data-jewel-spine-width="12"
                      className="cd-jewel-ridged-spine w-[12px] h-full border-r border-white/35 flex flex-col items-center justify-between py-1 shrink-0"
                    >
                      <span className="w-[6px] h-[2px] rounded-full bg-white/65" />
                      <span className="w-[2px] flex-1 my-0.5 rounded-full bg-[#00F0FF]/45" />
                      <span className="w-[6px] h-[2px] rounded-full bg-white/65" />
                    </div>

                    <div className="relative flex-1 h-full bg-[#0F172A] flex items-center justify-center overflow-hidden">
                      <div
                        aria-hidden="true"
                        className="cd-optical-disc-rainbow pointer-events-none absolute -right-2 w-10 h-10 rounded-full opacity-75"
                      />
                      {!artState.isPlaceholder && artState.activeUrl ? (
                        <img
                          src={artState.activeUrl}
                          alt={track.title}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="relative z-10 w-[88%] h-full object-cover mr-auto border-r border-white/25"
                        />
                      ) : (
                        <Disc3 className="relative z-10 w-5 h-5 text-[#00F0FF]" />
                      )}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1 right-1.5 z-20 w-1.5 h-1.5 border-t border-r border-white/65"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-1 right-1.5 z-20 w-1.5 h-1.5 border-b border-r border-white/65"
                      />
                      <div
                        aria-hidden="true"
                        className="cd-jewel-acrylic-glare pointer-events-none absolute inset-0 z-20"
                      />
                    </div>
                  </div>
                </div>

                {/* Dark Gunmetal Lower Tray Chin Stamped With Crisp White SONY Logo */}
                <div
                  id="cd-tray-lower-chin-sony"
                  data-testid="cd-tray-lower-chin-sony"
                  className="w-full h-[14px] sm:h-[16px] rounded-[2px] bg-gradient-to-b from-[#2A2E35] to-[#1C1F24] border border-[#3B3E44] flex items-center justify-center shrink-0"
                >
                  <span className="font-serif text-[7px] sm:text-[8.5px] font-black tracking-[0.26em] text-white uppercase leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                    SONY
                  </span>
                </div>
              </div>

              {/* INTEGRATED COMPACT VFD LYRICS READOUT STRIP */}
              <div className="w-full h-[46px] sm:h-[54px] shrink-0">
                <SyncedLyricsPanel
                  track={track}
                  isStandby={isStandby}
                  isPlaying={isPlaying && receiverPowered}
                  isDocumentHidden={isDocumentHidden}
                  lowPowerMode={effectiveLowPower}
                  nightMode={nightMode}
                  playbackRate={1 + pitchPercent / 100}
                  prefersReducedMotion={prefersReducedMotion}
                  themePalette={themePalette}
                  themeId="cd-hifi"
                  onSeek={onSeek}
                  className="w-full h-full"
                />
              </div>
            </div>

            <div
              aria-hidden="true"
              className="w-full h-[8px] px-[10%] flex items-start justify-between shrink-0"
            >
              <span className="w-[24%] h-full rounded-b-[3px] bg-gradient-to-b from-[#94A3B8] via-[#334155] to-[#0F172A] border-x border-b border-[#1E293B] shadow-md" />
              <span className="w-[24%] h-full rounded-b-[3px] bg-gradient-to-b from-[#94A3B8] via-[#334155] to-[#0F172A] border-x border-b border-[#1E293B] shadow-md" />
            </div>
          </div>

          {/* RIGHT BOOKSHELF SPEAKER (34% Width) */}
          <BookshelfKevlarSpeaker
            side="right"
            grooveBassBoost={grooveBassBoost}
            compact={compactLandscape}
            registerRefs={registerSpeakerRefs}
          />
        </div>
      </section>
    );
  }
);
