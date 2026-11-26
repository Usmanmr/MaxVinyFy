export const AURORA_PALETTE = {
  voidBg: '#06070C',
  glassBg: 'rgba(255, 255, 255, 0.06)',
  glassBorder: 'rgba(255, 255, 255, 0.14)',
  glassBlurPx: 24,
  cyan: '#4DE1FF',
  violet: '#9D7CFF',
  warmAlert: '#FFB24D',
  textPrimary: '#EAF2FF',
  textDim: '#8E9AB8',
  washLoopColors: ['#7C4DFF', '#00E5FF', '#FF4D9D'] as const,
  washOpacity: 0.06,
  washLoopSec: 30,
  ringCount: 9,
  maxParticles: 24,
  pausedDiscDimOpacity: 0.6,
  titleTrackingEm: 0.08,
  shimmerIntervalMs: 8000,
  wordMaterializeMs: 120,
  orbitPeriodSec: 2,
  playMorphMs: 200,
  parallaxMaxDeg: 6,
  idleShardSwayDeg: 2,
} as const;

export const AURORA_TRACK_CHANGE_TIMELINE_MS = {
  collapseMs: 420,
  splitMs: 780,
  totalMs: 1400,
} as const;

export const AURORA_TIME_SHEAR_MS = 440;

export interface AuroraDualAccents {
  primaryHex: string;
  secondaryHex: string;
  primaryGlowRgba: string;
  secondaryGlowRgba: string;
  primaryHue: number;
  secondaryHue: number;
}

export interface AuroraDiscRing {
  index: number;
  diameterPct: number;
  colorHex: string;
  glowRgba: string;
  opacity: number;
  spinDurationSec: number;
  directionSign: 1 | -1;
}

export interface AuroraParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  opacity: number;
  life01: number;
  accentSlot: 0 | 1;
}

export type AuroraTrackChangePhase = 'idle' | 'collapse' | 'split' | 'bloom';

export interface AuroraWordRevealToken {
  word: string;
  index: number;
  delayMs: number;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rN = r / 255;
  const gN = g / 255;
  const bN = b / 255;
  const max = Math.max(rN, gN, bN);
  const min = Math.min(rN, gN, bN);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rN) h = ((gN - bN) / d + (gN < bN ? 6 : 0)) * 60;
  else if (max === gN) h = ((bN - rN) / d + 2) * 60;
  else h = ((rN - gN) / d + 4) * 60;
  return { h, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const normH = ((h % 360) + 360) % 360;
  const normS = Math.max(0, Math.min(100, s)) / 100;
  const normL = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * normL - 1)) * normS;
  const x = c * (1 - Math.abs(((normH / 60) % 2) - 1));
  const m = normL - c / 2;
  let rP = 0;
  let gP = 0;
  let bP = 0;
  if (normH < 60) [rP, gP, bP] = [c, x, 0];
  else if (normH < 120) [rP, gP, bP] = [x, c, 0];
  else if (normH < 180) [rP, gP, bP] = [0, c, x];
  else if (normH < 240) [rP, gP, bP] = [0, x, c];
  else if (normH < 300) [rP, gP, bP] = [x, 0, c];
  else [rP, gP, bP] = [c, 0, x];
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(rP)}${toHex(gP)}${toHex(bP)}`.toUpperCase();
}

export function auroraHexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '').trim();
  const clampedAlpha = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
    }
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
    }
  }
  return `rgba(77, 225, 255, ${clampedAlpha})`;
}

function circularHueDistanceDeg(a: number, b: number): number {
  const diff = Math.abs(((a - b) % 360 + 360) % 360);
  return Math.min(diff, 360 - diff);
}

/**
 * Extracts TWO distinct dominant luminescent accent colors from album cover RGB samples
 * (with cyan/violet holographic fallbacks when in standby or untinted covers).
 */
export function extractTwoAuroraAccentsFromRgbSamples(
  rgbSamples: Array<[number, number, number]>,
  fallbackSeed = 'aurora'
): AuroraDualAccents {
  const numBins = 18;
  const binWeights = new Array<number>(numBins).fill(0);
  const binHueSums = new Array<number>(numBins).fill(0);
  const binSatSums = new Array<number>(numBins).fill(0);

  for (const [r, g, b] of rgbSamples) {
    const { h, s, l } = rgbToHsl(r, g, b);
    if (l < 10 || l > 90 || s < 16) continue;
    const weight = (s / 100) * (1 - Math.abs(l - 54) / 56);
    if (weight <= 0) continue;
    const binIdx = Math.floor((((h % 360) + 360) % 360) / 360 * numBins) % numBins;
    binWeights[binIdx] += weight;
    binHueSums[binIdx] += h * weight;
    binSatSums[binIdx] += s * weight;
  }

  let primaryBin = -1;
  let primaryMax = 0;
  for (let i = 0; i < numBins; i++) {
    if (binWeights[i] > primaryMax) {
      primaryMax = binWeights[i];
      primaryBin = i;
    }
  }

  if (primaryBin < 0 || primaryMax <= 0) {
    if (!fallbackSeed || fallbackSeed.startsWith('standby-empty')) {
      return {
        primaryHex: AURORA_PALETTE.cyan,
        secondaryHex: AURORA_PALETTE.violet,
        primaryGlowRgba: auroraHexToRgba(AURORA_PALETTE.cyan, 0.35),
        secondaryGlowRgba: auroraHexToRgba(AURORA_PALETTE.violet, 0.35),
        primaryHue: 190,
        secondaryHue: 256,
      };
    }
    let hash = 2166136261;
    for (let i = 0; i < fallbackSeed.length; i++) {
      hash ^= fallbackSeed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const h1 = (hash >>> 0) % 360;
    const h2 = (h1 + 78) % 360;
    const primaryHex = hslToHex(h1, 88, 66);
    const secondaryHex = hslToHex(h2, 86, 70);
    return {
      primaryHex,
      secondaryHex,
      primaryGlowRgba: auroraHexToRgba(primaryHex, 0.35),
      secondaryGlowRgba: auroraHexToRgba(secondaryHex, 0.35),
      primaryHue: h1,
      secondaryHue: h2,
    };
  }

  const primaryHue = Math.round(binHueSums[primaryBin] / binWeights[primaryBin]) % 360;
  const primarySat = Math.round(
    Math.max(78, Math.min(96, (binSatSums[primaryBin] / binWeights[primaryBin]) * 1.15))
  );

  // Find strongest secondary bin at least 28deg away in hue
  let secondaryBin = -1;
  let secondaryMax = 0;
  for (let i = 0; i < numBins; i++) {
    if (binWeights[i] <= 0) continue;
    const candidateHue = Math.round(binHueSums[i] / binWeights[i]) % 360;
    if (circularHueDistanceDeg(primaryHue, candidateHue) < 28) continue;
    if (binWeights[i] > secondaryMax) {
      secondaryMax = binWeights[i];
      secondaryBin = i;
    }
  }

  const secondaryHue =
    secondaryBin >= 0
      ? Math.round(binHueSums[secondaryBin] / binWeights[secondaryBin]) % 360
      : (primaryHue + 68) % 360;
  const secondarySat =
    secondaryBin >= 0
      ? Math.round(
          Math.max(76, Math.min(96, (binSatSums[secondaryBin] / binWeights[secondaryBin]) * 1.15))
        )
      : 88;

  const primaryHex = hslToHex(primaryHue, primarySat, 66);
  const secondaryHex = hslToHex(secondaryHue, secondarySat, 68);

  return {
    primaryHex,
    secondaryHex,
    primaryGlowRgba: auroraHexToRgba(primaryHex, 0.35),
    secondaryGlowRgba: auroraHexToRgba(secondaryHex, 0.35),
    primaryHue,
    secondaryHue,
  };
}

/**
 * Builds the 9 concentric holographic light rings (two colors alternating, inner rings brighter, inner faster).
 */
export function generateAuroraDiscRings(
  primaryHex: string,
  secondaryHex: string
): AuroraDiscRing[] {
  const count = AURORA_PALETTE.ringCount;
  return Array.from({ length: count }, (_, idx) => {
    const progress = idx / (count - 1); // 0 = innermost, 1 = outermost
    const diameterPct = Number((34 + progress * 60).toFixed(2));
    const colorHex = idx % 2 === 0 ? primaryHex : secondaryHex;
    const opacity = Number((0.92 - progress * 0.54).toFixed(3)); // inner rings noticeably brighter
    const spinDurationSec = Number((4.4 + progress * 14.6).toFixed(2)); // inner faster, outer slower
    const directionSign: 1 | -1 = idx % 2 === 0 ? 1 : -1;
    return {
      index: idx,
      diameterPct,
      colorHex,
      glowRgba: auroraHexToRgba(colorHex, Math.max(0.28, opacity * 0.55)),
      opacity,
      spinDurationSec,
      directionSign,
    };
  });
}

/**
 * Clamps mouse parallax tilt for the levitating holo-disc strictly to [-6, +6] degrees.
 */
export function computeAuroraParallaxTilt(
  normX: number,
  normY: number,
  maxDeg: number = AURORA_PALETTE.parallaxMaxDeg
): { rotateXDeg: number; rotateYDeg: number } {
  const safeMax = Math.max(0, Math.min(12, Number.isFinite(maxDeg) ? maxDeg : 6));
  const cx = Math.max(-1, Math.min(1, Number.isFinite(normX) ? normX : 0));
  const cy = Math.max(-1, Math.min(1, Number.isFinite(normY) ? normY : 0));
  return {
    rotateXDeg: Number((-cy * safeMax).toFixed(2)),
    rotateYDeg: Number((cx * safeMax).toFixed(2)),
  };
}

/**
 * Pre-allocates <= 24 transform-only drifting light particles emitted from the needle tip.
 */
export function generateAuroraParticles(count: number = AURORA_PALETTE.maxParticles): AuroraParticle[] {
  const clampedCount = Math.max(1, Math.min(AURORA_PALETTE.maxParticles, Math.floor(count)));
  return Array.from({ length: clampedCount }, (_, idx) => {
    const phase = idx / clampedCount;
    const angle = (idx * 2.39996) % (Math.PI * 2);
    const speed = 14 + (idx % 5) * 4.5;
    return {
      id: idx,
      x: Math.cos(angle) * phase * 22,
      y: Math.sin(angle) * phase * 22 - phase * 18,
      vx: Math.cos(angle) * speed * 0.45 - 6,
      vy: -Math.abs(Math.sin(angle) * speed * 0.6) - 8,
      scale: Number((0.55 + (1 - phase) * 0.7).toFixed(3)),
      opacity: Number((Math.sin(phase * Math.PI) * 0.85).toFixed(3)),
      life01: phase,
      accentSlot: (idx % 2 === 0 ? 0 : 1) as 0 | 1,
    };
  });
}

/**
 * Advances and recycles emitter particles when actively playing; preserves frozen state when paused/hidden.
 */
export function stepAuroraParticles(
  particles: AuroraParticle[],
  dtSec: number,
  isActive: boolean
): AuroraParticle[] {
  if (!isActive || !Number.isFinite(dtSec) || dtSec <= 0) {
    return particles;
  }
  const safeDt = Math.min(0.08, dtSec);
  return particles.map((p) => {
    let nextLife = p.life01 + safeDt * 0.72;
    if (nextLife >= 1) {
      nextLife = nextLife % 1;
      const spreadAngle = ((p.id * 47) % 100) / 100 * Math.PI * 0.9 - Math.PI * 0.95;
      const spd = 16 + (p.id % 4) * 5;
      return {
        ...p,
        x: Math.cos(spreadAngle) * 2,
        y: Math.sin(spreadAngle) * 2,
        vx: Math.cos(spreadAngle) * spd,
        vy: Math.sin(spreadAngle) * spd - 6,
        scale: 1.1,
        opacity: 0.9,
        life01: nextLife,
      };
    }
    const envelope = Math.sin(nextLife * Math.PI);
    return {
      ...p,
      x: Number((p.x + p.vx * safeDt).toFixed(2)),
      y: Number((p.y + p.vy * safeDt).toFixed(2)),
      scale: Number((0.45 + (1 - nextLife) * 0.75).toFixed(3)),
      opacity: Number((Math.max(0, envelope) * 0.88).toFixed(3)),
      life01: Number(nextLife.toFixed(4)),
    };
  });
}

/**
 * Magnetic tilt for the floating glass shard card while dragging toward cursor.
 */
export function calculateAuroraShardDragTilt(
  deltaX: number,
  deltaY: number,
  isDragging: boolean
): number {
  if (!isDragging) return AURORA_PALETTE.idleShardSwayDeg;
  const weighted = (Number.isFinite(deltaX) ? deltaX * 0.18 : 0) - (Number.isFinite(deltaY) ? deltaY * 0.05 : 0);
  return Number(Math.max(-9, Math.min(9, weighted)).toFixed(2));
}

/**
 * Maps elapsed time during <= 1.5s track change into collapse -> split -> bloom phases.
 */
export function getAuroraTrackChangePhase(elapsedMs: number): AuroraTrackChangePhase {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return 'idle';
  if (elapsedMs < AURORA_TRACK_CHANGE_TIMELINE_MS.collapseMs) return 'collapse';
  if (elapsedMs < AURORA_TRACK_CHANGE_TIMELINE_MS.splitMs) return 'split';
  if (elapsedMs < AURORA_TRACK_CHANGE_TIMELINE_MS.totalMs) return 'bloom';
  return 'idle';
}

/**
 * Splits a lyric line into word tokens staggered at 120ms/word for blur+opacity materialization.
 */
export function getAuroraWordRevealTokens(
  lineText: string,
  prefersReducedMotion = false
): AuroraWordRevealToken[] {
  const trimmed = (lineText || '').trim();
  if (!trimmed) return [];
  const words = trimmed.split(/\s+/);
  return words.map((word, index) => ({
    word,
    index,
    delayMs: prefersReducedMotion ? 0 : Math.min(index * AURORA_PALETTE.wordMaterializeMs, 960),
  }));
}

/**
 * Computes horizontal light-beam scrub bend displacement and orb position (0..100%).
 */
export function computeAuroraBeamBend(
  pointerRatio01: number,
  pointerDeltaY: number,
  isScrubbing: boolean
): { percent: number; bendDyPx: number } {
  const clampedRatio = Math.max(0, Math.min(1, Number.isFinite(pointerRatio01) ? pointerRatio01 : 0));
  const rawBend = isScrubbing ? Math.max(-8, Math.min(8, (Number.isFinite(pointerDeltaY) ? pointerDeltaY : 0) * 0.35)) : 0;
  return {
    percent: Number((clampedRatio * 100).toFixed(2)),
    bendDyPx: Number(rawBend.toFixed(2)),
  };
}

/**
 * Maps vertical light-column pointer drag ratio (0 = top, 1 = bottom) to discrete slider value.
 */
export function computeAuroraColumnDragValue(
  pointerRatio01: number,
  minVal: number,
  maxVal: number,
  step = 1
): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(pointerRatio01) ? pointerRatio01 : 0));
  const inverted = 1 - clamped; // top = max, bottom = min
  const raw = minVal + inverted * (maxVal - minVal);
  const stepped = Math.round(raw / step) * step;
  return Number(Math.max(minVal, Math.min(maxVal, stepped)).toFixed(2));
}

export type AuroraDancerPoseId =
  | 'idle-float'
  | 'beat-bop'
  | 'neon-wave'
  | 'spin-groove'
  | 'art-highfive';

export type AuroraPixelDancerPose = AuroraDancerPoseId;

export interface AuroraPixelDancerBeatState {
  pose: AuroraDancerPoseId;
  frameIndex: number;
  bounceYPx: number;
  artReachXPx: number;
  tiltDeg: number;
  glowAlpha: number;
}

/**
 * Computes real-time beat-synchronized dance frames and playful album-art interaction
 * coordinates for the holographic Pixel Neon Dancer on the Aurora stage.
 */
export function computePixelDancerBeatState(
  timeMs: number,
  bpm: number,
  audioLevel01: number,
  isPlaying: boolean,
  interactionBoost = false
): AuroraPixelDancerBeatState {
  if (!isPlaying) {
    return {
      pose: 'idle-float',
      frameIndex: 0,
      bounceYPx: 0,
      artReachXPx: 0,
      tiltDeg: 0,
      glowAlpha: 0.48,
    };
  }

  const safeTimeMs = Number.isFinite(timeMs) && timeMs >= 0 ? timeMs : 0;
  const safeBpm = Number.isFinite(bpm) ? Math.max(72, Math.min(180, bpm)) : 120;
  const safeEnergy = Number.isFinite(audioLevel01)
    ? Math.max(0.15, Math.min(1, audioLevel01))
    : 0.65;

  const beatDurationMs = 60000 / safeBpm;
  const beatCount = safeTimeMs / beatDurationMs;
  const subBeatIdx = Math.floor(beatCount * 2) % 8;
  const beatPhase = (beatCount % 1) * Math.PI * 2;

  const poses: readonly AuroraDancerPoseId[] = [
    'beat-bop',
    'neon-wave',
    'spin-groove',
    'art-highfive',
  ];
  const barIndex = Math.floor(beatCount / 4) % poses.length;
  const pose: AuroraDancerPoseId = interactionBoost ? 'art-highfive' : poses[barIndex];

  const bounceAmp = (interactionBoost ? 7.5 : 5.2) * (0.6 + safeEnergy * 0.5);
  const bounceYPx = Number((-Math.abs(Math.sin(beatPhase)) * bounceAmp).toFixed(2));
  const artReachXPx = Number(
    (
      pose === 'art-highfive'
        ? -8 - Math.abs(Math.cos(beatPhase * 0.5)) * 7
        : -Math.sin(beatPhase * 0.5) * 4.5
    ).toFixed(2)
  );
  const tiltDeg = Number((Math.sin(beatPhase * 0.5) * (interactionBoost ? 8 : 5)).toFixed(2));
  const glowAlpha = Number(Math.min(1, 0.58 + safeEnergy * 0.38).toFixed(2));

  return {
    pose,
    frameIndex: subBeatIdx,
    bounceYPx,
    artReachXPx,
    tiltDeg,
    glowAlpha,
  };
}

/**
 * Blade Runner / Blade Runner 2049 Hologram Art Direction Palette
 */
export const BLADE_RUNNER_HOLO_PALETTE = {
  baseNavy: '#05060F',
  electricCyan: '#00E5FF',
  hotMagenta: '#FF2E88',
  violet: '#7B5CFF',
  amberHaze: '#FF9A3C',
  rimCycle: ['#00E5FF', '#FF2E88', '#FF9A3C'] as const,
} as const;

/**
 * MaxBot 120-wide grid exact proportions specification (xuMax interActive mascot).
 */
export const MAXBOT_GRID_SPEC = {
  gridWidth: 120,
  discHeightRatio: 0.6,
  hologramOpacity: 0.85,
  head: {
    width: 84,
    height: 60,
    depth: 54,
    cornerRadius: 26,
    shellGradient: ['#A39BFF', '#5D52F2', '#3427C6', '#1D1592'] as const,
    coralRimHex: '#FF6B45',
  },
  visor: {
    width: 60,
    height: 36,
    cornerRadius: 14,
    glassGradient: ['#25217E', '#0A0838', '#010019'] as const,
  },
  eyes: {
    width: 12,
    height: 14,
    spacing: 24,
    gradient: ['#FFFAF5', '#FFC4A8', '#FF7A4D', '#E2451E'] as const,
    pupilHex: '#3B0C04',
    catchLightHex: '#FFFFFF',
  },
  mouthAndCheeks: {
    smileHex: '#F9B8DE',
    blushHex: '#F9B8DE',
  },
  ears: {
    width: 14,
    height: 26,
    gradient: ['#FFF2F9', '#F9B8DE', '#B9649A'] as const,
    ventLines: 4,
  },
  antenna: {
    bulbSymbol: 'X',
    bulbHex: '#FF6B45',
  },
  torso: {
    width: 52,
    height: 42,
    depth: 34,
    cornerRadius: 15,
    chestScreen: {
      width: 32,
      height: 18,
      lights: ['#FF6B45', '#F9B8DE', '#4FE0A6'] as const,
    },
  },
  arms: {
    tubeHex: '#2A20A8',
    coreHex: '#4C42E8',
    highlightHex: '#C3BDFF',
    cuffHex: '#FF6B45',
    handHex: '#F9B8DE',
    fingers: 3,
    thumb: 1,
  },
  legs: {
    indigoHex: '#2A20A8',
    bootGradient: ['#FFC0A6', '#FF6B45', '#A8331A'] as const,
    soleHex: '#120A1E',
  },
} as const;

export type MaxBotDanceMoveId =
  | 'idle'
  | 'point-orb'
  | 'side-step'
  | 'two-arm-wave'
  | 'spin'
  | 'robot-arm-pops';

export interface MaxBot3DPose {
  move: MaxBotDanceMoveId;
  bounceY: number;
  sideStepX: number;
  bodyRotationYRad: number;
  bodyTiltZRad: number;
  headBobPitchRad: number;
  headYawRad: number;
  antennaWobbleRad: number;
  leftShoulderPitchRad: number;
  leftShoulderRollRad: number;
  leftElbowPitchRad: number;
  rightShoulderPitchRad: number;
  rightShoulderRollRad: number;
  rightElbowPitchRad: number;
  leftLegWalkRad: number;
  rightLegWalkRad: number;
  chestLights: [number, number, number];
  isBlinking: boolean;
  eyeSquint01: number;
  glitchFrame: boolean;
}

/**
 * Deterministic 32-bit FNV-1a seeded hash for track IDs and reproducible animations.
 */
export function hashAuroraSeed(seed: string): number {
  let h = 2166136261;
  const str = seed || 'aurora';
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Computes 3D stage target tilt from normalized pointer (-1..+1), idle sway (±3°),
 * and prefers-reduced-motion (no sway, tilt halved).
 * Max ±12° on X and ±16° on Y.
 */
export function computeAuroraStageTilt3D(
  normX: number,
  normY: number,
  isPointerInside: boolean,
  timeMs: number,
  prefersReducedMotion = false
): { targetRotXDeg: number; targetRotYDeg: number } {
  const maxX = prefersReducedMotion ? 6 : 12;
  const maxY = prefersReducedMotion ? 8 : 16;

  if (isPointerInside) {
    const cx = Math.max(-1, Math.min(1, Number.isFinite(normX) ? normX : 0));
    const cy = Math.max(-1, Math.min(1, Number.isFinite(normY) ? normY : 0));
    return {
      targetRotXDeg: Number((-cy * maxX).toFixed(3)),
      targetRotYDeg: Number((cx * maxY).toFixed(3)),
    };
  }

  if (prefersReducedMotion) {
    return { targetRotXDeg: 0, targetRotYDeg: 0 };
  }

  const safeTime = Number.isFinite(timeMs) ? timeMs : 0;
  const swayX = Math.sin(safeTime * 0.00075) * 2.2;
  const swayY = Math.cos(safeTime * 0.00055) * 3.0;
  return {
    targetRotXDeg: Number(swayX.toFixed(3)),
    targetRotYDeg: Number(swayY.toFixed(3)),
  };
}

/**
 * Spring lerp (~0.08) for weighty 3D stage tilt with parallax depth multiplier.
 */
export function stepAuroraStageTiltSpring(
  currentXDeg: number,
  currentYDeg: number,
  targetXDeg: number,
  targetYDeg: number,
  lerpFactor = 0.08
): { rotXDeg: number; rotYDeg: number; isSettled: boolean } {
  const alpha = Math.max(0.01, Math.min(1, Number.isFinite(lerpFactor) ? lerpFactor : 0.08));
  const nextX = currentXDeg + (targetXDeg - currentXDeg) * alpha;
  const nextY = currentYDeg + (targetYDeg - currentYDeg) * alpha;
  const isSettled = Math.abs(targetXDeg - nextX) < 0.03 && Math.abs(targetYDeg - nextY) < 0.03;
  return {
    rotXDeg: isSettled ? targetXDeg : Number(nextX.toFixed(4)),
    rotYDeg: isSettled ? targetYDeg : Number(nextY.toFixed(4)),
    isSettled,
  };
}

export interface AuroraLaserContactState {
  radiusNorm: number;
  contactX: number;
  contactZ: number;
  liftY: number;
  beamCoreOpacity: number;
  beamConeOpacity: number;
  sparkIntensity: number;
}

/**
 * Computes 3D laser emitter contact point moving from outer ring (0.92) to inner ring (0.36)
 * as track progresses (0..1). On pause, the beam dims and lifts off the disc surface.
 */
export function computeAuroraLaserContactPoint(
  trackProgress01: number,
  isPlaying: boolean,
  discRadius = 1.65
): AuroraLaserContactState {
  const p = Math.max(0, Math.min(1, Number.isFinite(trackProgress01) ? trackProgress01 : 0));
  const outerRatio = 0.92;
  const innerRatio = 0.36;
  const radiusNorm = Number((outerRatio - p * (outerRatio - innerRatio)).toFixed(4));
  const worldR = radiusNorm * discRadius;
  // Contact along an angled tonearm sweep arc on the tilted disc plane
  const sweepAngleRad = -0.52 + p * 0.34;
  const contactX = Number((-Math.cos(sweepAngleRad) * worldR).toFixed(4));
  const contactZ = Number((Math.sin(sweepAngleRad) * worldR).toFixed(4));
  const liftY = isPlaying ? 0 : 0.24;
  return {
    radiusNorm,
    contactX,
    contactZ,
    liftY,
    beamCoreOpacity: isPlaying ? 0.96 : 0.22,
    beamConeOpacity: isPlaying ? 0.38 : 0.07,
    sparkIntensity: isPlaying ? 1 : 0,
  };
}

export interface AuroraOrbitOrbDescriptor {
  orbSlotIndex: number;
  trackIndex: number;
  trackId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  rimHex: string;
  baseX: number;
  baseY: number;
  baseZ: number;
  orbitRadius: number;
  orbitAngleRad: number;
  bobPhaseRad: number;
  orbRadius: number;
}

/**
 * Generates the next 12 upcoming playlist track orbs (or 8 on screens < 640px)
 * floating in 3D space around the laser player at varied depths and heights.
 */
export function computeAuroraOrbitTrackOrbs<
  T extends { id: string; title: string; artist: string; artworkUrl?: string }
>(
  tracks: readonly T[],
  activeTrackId: string,
  isCompactViewport = false,
  timeMs = 0,
  batterySaver = false
): AuroraOrbitOrbDescriptor[] {
  if (!tracks || tracks.length === 0) return [];
  const targetCount = Math.min(isCompactViewport ? 8 : 12, tracks.length);
  const currentIdx = Math.max(
    0,
    tracks.findIndex((t) => t.id === activeTrackId)
  );

  const safeTimeSec = batterySaver || !Number.isFinite(timeMs) ? 0 : timeMs * 0.001;
  const orbs: AuroraOrbitOrbDescriptor[] = [];

  for (let slot = 0; slot < targetCount; slot++) {
    // Next tracks after activeTrackId (wrapping around playlist)
    const offset = tracks.length > 1 ? slot + 1 : 0;
    const trackIndex = (currentIdx + offset) % tracks.length;
    const item = tracks[trackIndex];
    const seed = hashAuroraSeed(`${item.id}-${slot}`);
    const rimHex = BLADE_RUNNER_HOLO_PALETTE.rimCycle[slot % 3];

    // Distribute around left, top-arc, and right flanks of the central disc so center disc remains unobstructed
    const normalizedSlot = targetCount > 1 ? slot / (targetCount - 1) : 0.5;
    const arcAngle = -Math.PI * 0.88 + normalizedSlot * Math.PI * 1.76;
    const slowOrbit = safeTimeSec * (0.09 + (slot % 3) * 0.025) * (slot % 2 === 0 ? 1 : -1);
    const angle = arcAngle + slowOrbit * 0.25;

    const ringTier = slot % 3; // 0 = inner-high, 1 = mid, 2 = outer-deep
    const orbitRadius = (isCompactViewport ? 2.15 : 2.48) + ringTier * 0.44 + ((seed % 17) / 17) * 0.22;
    const bobPhaseRad = ((seed % 360) * Math.PI) / 180;
    const bobOffset = batterySaver ? 0 : Math.sin(safeTimeSec * 1.45 + bobPhaseRad) * 0.14;

    const baseX = Number((Math.sin(angle) * orbitRadius).toFixed(4));
    const baseY = Number(
      (0.18 + (ringTier - 1) * 0.42 + ((seed % 23) / 23 - 0.5) * 0.35 + bobOffset).toFixed(4)
    );
    const baseZ = Number((Math.cos(angle) * 0.95 - 0.35 - ringTier * 0.32).toFixed(4));

    orbs.push({
      orbSlotIndex: slot,
      trackIndex,
      trackId: item.id,
      title: item.title,
      artist: item.artist,
      artworkUrl: item.artworkUrl || '',
      rimHex,
      baseX,
      baseY,
      baseZ,
      orbitRadius: Number(orbitRadius.toFixed(3)),
      orbitAngleRad: Number(angle.toFixed(4)),
      bobPhaseRad: Number(bobPhaseRad.toFixed(4)),
      orbRadius: isCompactViewport ? 0.26 : 0.29,
    });
  }

  return orbs;
}

export interface AuroraOrbFlyInPose {
  x: number;
  y: number;
  z: number;
  scale: number;
  discFlash01: number;
  isComplete: boolean;
}

/**
 * Evaluates a quadratic Bezier curved fly-in path from an orb's 3D position into the disc center (0, 0, 0).
 */
export function computeAuroraOrbFlyInTrajectory(
  startPos: { x: number; y: number; z: number },
  progress01: number
): AuroraOrbFlyInPose {
  const t = Math.max(0, Math.min(1, Number.isFinite(progress01) ? progress01 : 0));
  // Ease-in-out cubic
  const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  // Apex control point curves high above the laser disc before diving into the center
  const ctrlX = startPos.x * 0.38;
  const ctrlY = Math.max(startPos.y + 1.15, 1.35);
  const ctrlZ = startPos.z * 0.35 + 0.65;

  const oneMinusT = 1 - eased;
  const x = oneMinusT * oneMinusT * startPos.x + 2 * oneMinusT * eased * ctrlX;
  const y = oneMinusT * oneMinusT * startPos.y + 2 * oneMinusT * eased * ctrlY;
  const z = oneMinusT * oneMinusT * startPos.z + 2 * oneMinusT * eased * ctrlZ;

  // Orb swells slightly mid-flight then shrinks into the disc center
  const scale =
    eased < 0.35
      ? 1 + (eased / 0.35) * 0.32
      : Math.max(0.04, 1.32 * (1 - (eased - 0.35) / 0.65));

  // Disc flash peaks right as the orb lands (t = 0.78..1.0)
  const discFlash01 =
    t > 0.68 ? Number(Math.sin(((t - 0.68) / 0.32) * Math.PI).toFixed(3)) : 0;

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    z: Number(z.toFixed(4)),
    scale: Number(scale.toFixed(4)),
    discFlash01,
    isComplete: t >= 1,
  };
}

/**
 * Computes MaxBot's 3D skeletal joint rotations, beat bounce, 4-move 8-bar loop,
 * 3-5s blink cycle, happy squint on big beats, idle pointer look, and orb-fly-in pointing gesture.
 */
export function computeMaxBot3DPose(params: {
  timeMs: number;
  bpm: number;
  audioLevel01: number;
  isPlaying: boolean;
  pointerNormX?: number;
  pointerNormY?: number;
  isOrbFlyingIn?: boolean;
  interactionBoost?: boolean;
}): MaxBot3DPose {
  const safeTimeMs = Number.isFinite(params.timeMs) && params.timeMs >= 0 ? params.timeMs : 0;
  const safeBpm = Number.isFinite(params.bpm) ? Math.max(72, Math.min(180, params.bpm)) : 120;
  const safeEnergy = Number.isFinite(params.audioLevel01)
    ? Math.max(0.15, Math.min(1, params.audioLevel01))
    : 0.65;
  const pX = Math.max(-1, Math.min(1, Number.isFinite(params.pointerNormX) ? params.pointerNormX! : 0));
  const pY = Math.max(-1, Math.min(1, Number.isFinite(params.pointerNormY) ? params.pointerNormY! : 0));

  // Blink every ~3.8 seconds for 150ms
  const blinkCycleMs = safeTimeMs % 3800;
  const isBlinking = blinkCycleMs > 3620;

  // Occasional 1-frame hologram projection glitch every ~5.2s
  const glitchFrame = (Math.floor(safeTimeMs / 45) % 117) === 0;

  // If an orb is flying into the disc, MaxBot turns toward the disc (left, -X) and points at it!
  if (params.isOrbFlyingIn) {
    return {
      move: 'point-orb',
      bounceY: Math.sin(safeTimeMs * 0.012) * 0.04,
      sideStepX: 0,
      bodyRotationYRad: -0.58,
      bodyTiltZRad: 0.08,
      headBobPitchRad: -0.15,
      headYawRad: -0.45,
      antennaWobbleRad: Math.sin(safeTimeMs * 0.025) * 0.28,
      leftShoulderPitchRad: -1.35, // Left arm raised pointing toward center disc
      leftShoulderRollRad: 0.42,
      leftElbowPitchRad: -0.25,
      rightShoulderPitchRad: 0.25,
      rightShoulderRollRad: -0.2,
      rightElbowPitchRad: -0.4,
      leftLegWalkRad: 0.1,
      rightLegWalkRad: -0.1,
      chestLights: [1, 0.9, 1],
      isBlinking,
      eyeSquint01: 0.85,
      glitchFrame,
    };
  }

  // Paused state: gentle breathing, looks toward the mouse pointer, occasional blink
  if (!params.isPlaying) {
    const breath = Math.sin(safeTimeMs * 0.0024);
    return {
      move: 'idle',
      bounceY: Number((breath * 0.025).toFixed(4)),
      sideStepX: 0,
      bodyRotationYRad: Number((pX * 0.22).toFixed(4)),
      bodyTiltZRad: 0,
      headBobPitchRad: Number((-pY * 0.25 + breath * 0.04).toFixed(4)),
      headYawRad: Number((pX * 0.48).toFixed(4)),
      antennaWobbleRad: Number((Math.sin(safeTimeMs * 0.004) * 0.08).toFixed(4)),
      leftShoulderPitchRad: Number((breath * 0.05).toFixed(4)),
      leftShoulderRollRad: 0.14,
      leftElbowPitchRad: -0.22,
      rightShoulderPitchRad: Number((-breath * 0.05).toFixed(4)),
      rightShoulderRollRad: -0.14,
      rightElbowPitchRad: -0.22,
      leftLegWalkRad: 0,
      rightLegWalkRad: 0,
      chestLights: [0.45, 0.35, 0.45],
      isBlinking,
      eyeSquint01: 0,
      glitchFrame: false,
    };
  }

  // Playing state: beat-synchronized dancing
  const beatDurationMs = 60000 / safeBpm;
  const beatCount = safeTimeMs / beatDurationMs;
  const beatPhase = (beatCount % 1) * Math.PI * 2;
  const barCount = beatCount / 4;

  // Cycle through 4 looped moves every 8 bars (2 bars per move = 8-bar full cycle)
  const moves: readonly MaxBotDanceMoveId[] = [
    'side-step',
    'two-arm-wave',
    'spin',
    'robot-arm-pops',
  ];
  const moveIdx = Math.floor(barCount / 2) % moves.length;
  const move: MaxBotDanceMoveId = params.interactionBoost ? 'spin' : moves[moveIdx];

  const amp = (params.interactionBoost ? 1.32 : 1.0) * (0.65 + safeEnergy * 0.55);
  const bounceY = Number((Math.abs(Math.sin(beatPhase)) * 0.14 * amp).toFixed(4));
  const headBobPitchRad = Number((Math.sin(beatPhase) * 0.22 * amp).toFixed(4));
  const antennaWobbleRad = Number((Math.sin(beatPhase * 2 + 0.6) * 0.42 * amp).toFixed(4));

  // Chest lights pulse in sequence on every beat
  const activeLightSlot = Math.floor(beatCount * 2) % 3;
  const chestLights: [number, number, number] = [
    activeLightSlot === 0 ? 1 : 0.35,
    activeLightSlot === 1 ? 1 : 0.35,
    activeLightSlot === 2 ? 1 : 0.35,
  ];

  // Eyes squint happily on big beats
  const beatPeak = Math.max(0, Math.sin(beatPhase));
  const eyeSquint01 =
    safeEnergy > 0.68 || params.interactionBoost
      ? Number(Math.min(1, beatPeak * safeEnergy * 1.15).toFixed(3))
      : 0;

  let sideStepX = 0;
  let bodyRotationYRad = 0;
  let bodyTiltZRad = 0;
  let headYawRad = 0;
  let leftShoulderPitchRad = 0;
  let leftShoulderRollRad = 0.2;
  let leftElbowPitchRad = -0.35;
  let rightShoulderPitchRad = 0;
  let rightShoulderRollRad = -0.2;
  let rightElbowPitchRad = -0.35;
  let leftLegWalkRad = 0;
  let rightLegWalkRad = 0;

  if (move === 'side-step') {
    const halfPhase = beatCount * Math.PI;
    sideStepX = Math.sin(halfPhase * 0.5) * 0.18 * amp;
    bodyTiltZRad = -Math.sin(halfPhase * 0.5) * 0.12 * amp;
    headYawRad = Math.sin(halfPhase * 0.5) * 0.24;
    leftShoulderPitchRad = Math.sin(halfPhase) * 0.75 * amp;
    rightShoulderPitchRad = -Math.sin(halfPhase) * 0.75 * amp;
    leftElbowPitchRad = -0.45 - Math.max(0, Math.sin(halfPhase)) * 0.45;
    rightElbowPitchRad = -0.45 - Math.max(0, -Math.sin(halfPhase)) * 0.45;
    leftLegWalkRad = -Math.sin(halfPhase) * 0.42 * amp;
    rightLegWalkRad = Math.sin(halfPhase) * 0.42 * amp;
  } else if (move === 'two-arm-wave') {
    const wavePhase = beatCount * Math.PI;
    bodyTiltZRad = Math.sin(wavePhase * 0.5) * 0.15 * amp;
    headYawRad = Math.cos(wavePhase * 0.5) * 0.22;
    leftShoulderPitchRad = -2.15 + Math.sin(wavePhase) * 0.35 * amp;
    rightShoulderPitchRad = -2.15 + Math.cos(wavePhase) * 0.35 * amp;
    leftShoulderRollRad = 0.48 + Math.sin(wavePhase) * 0.35 * amp;
    rightShoulderRollRad = -0.48 + Math.sin(wavePhase) * 0.35 * amp;
    leftElbowPitchRad = -0.3 + Math.cos(wavePhase) * 0.45;
    rightElbowPitchRad = -0.3 - Math.cos(wavePhase) * 0.45;
    leftLegWalkRad = Math.sin(wavePhase) * 0.22;
    rightLegWalkRad = -Math.sin(wavePhase) * 0.22;
  } else if (move === 'spin') {
    const spinProgress = (barCount % 2) / 2; // Full 360 spin across 2 bars
    bodyRotationYRad = spinProgress * Math.PI * 2;
    leftShoulderPitchRad = -0.95;
    rightShoulderPitchRad = -0.95;
    leftShoulderRollRad = 0.65;
    rightShoulderRollRad = -0.65;
    leftElbowPitchRad = -0.6;
    rightElbowPitchRad = -0.6;
    leftLegWalkRad = Math.sin(beatPhase) * 0.32;
    rightLegWalkRad = -Math.sin(beatPhase) * 0.32;
  } else if (move === 'robot-arm-pops') {
    // Quantized 90-degree robotic step-locks on each half-beat
    const popStep = Math.floor(beatCount * 2) % 4;
    const popAngles = [
      { lP: -1.45, rP: 0.1, lE: -1.3, rE: -0.2, yaw: -0.28 },
      { lP: -0.2, rP: -1.45, lE: -0.2, rE: -1.3, yaw: 0.28 },
      { lP: -1.45, rP: -1.45, lE: -1.4, rE: -1.4, yaw: 0 },
      { lP: -0.65, rP: -0.65, lE: -0.85, rE: -0.85, yaw: 0.16 },
    ][popStep];
    leftShoulderPitchRad = popAngles.lP * Math.min(1.2, amp);
    rightShoulderPitchRad = popAngles.rP * Math.min(1.2, amp);
    leftElbowPitchRad = popAngles.lE;
    rightElbowPitchRad = popAngles.rE;
    headYawRad = popAngles.yaw;
    bodyTiltZRad = (popStep % 2 === 0 ? 1 : -1) * 0.08 * amp;
  }

  return {
    move,
    bounceY,
    sideStepX: Number(sideStepX.toFixed(4)),
    bodyRotationYRad: Number(bodyRotationYRad.toFixed(4)),
    bodyTiltZRad: Number(bodyTiltZRad.toFixed(4)),
    headBobPitchRad,
    headYawRad: Number(headYawRad.toFixed(4)),
    antennaWobbleRad,
    leftShoulderPitchRad: Number(leftShoulderPitchRad.toFixed(4)),
    leftShoulderRollRad: Number(leftShoulderRollRad.toFixed(4)),
    leftElbowPitchRad: Number(leftElbowPitchRad.toFixed(4)),
    rightShoulderPitchRad: Number(rightShoulderPitchRad.toFixed(4)),
    rightShoulderRollRad: Number(rightShoulderRollRad.toFixed(4)),
    rightElbowPitchRad: Number(rightElbowPitchRad.toFixed(4)),
    leftLegWalkRad: Number(leftLegWalkRad.toFixed(4)),
    rightLegWalkRad: Number(rightLegWalkRad.toFixed(4)),
    chestLights,
    isBlinking,
    eyeSquint01,
    glitchFrame,
  };
}

export interface AuroraPlaylistGlobeLayoutItem {
  index: number;
  trackId: string;
  diameterPx: number;
  sizeNorm01: number; // 0 = smallest, 1 = largest
  columnIndex: number;
  columnCount: number;
  xCenterPct: number;
  offsetXPx: number;
  yTopPx: number;
  rotationDeg: number;
  rimHex: string;
  maxOverlapRatio: number;
}

export interface AuroraPlaylistGlobeHeapResult {
  items: AuroraPlaylistGlobeLayoutItem[];
  totalHeightPx: number;
  columnCount: number;
}

/**
 * Arranges playlist track globes in a loose, seeded-random bubble heap at the bottom of a tank.
 * - Varied sizes: 72–120px on desktop, 56–88px on mobile.
 * - Slightly overlapping, but never covered more than ~25% (maxOverlapRatio <= 0.25).
 * - Preserves top-to-bottom, left-to-right playlist order.
 * - Seeded by track id so layout is identical on every render.
 */
export function computeAuroraPlaylistGlobeHeap(
  tracks: ReadonlyArray<{ id: string }>,
  isMobileViewport = false,
  containerWidthPx = 340
): AuroraPlaylistGlobeHeapResult {
  if (!tracks || tracks.length === 0) {
    return { items: [], totalHeightPx: 0, columnCount: isMobileViewport ? 3 : 3 };
  }

  const minSize = isMobileViewport ? 56 : 72;
  const maxSize = isMobileViewport ? 88 : 120;
  const safeWidth = Math.max(220, Number.isFinite(containerWidthPx) ? containerWidthPx : 340);
  const columnCount = safeWidth >= 430 ? 4 : 3;

  const items: AuroraPlaylistGlobeLayoutItem[] = [];
  const colBottoms = new Array<number>(columnCount).fill(14);

  for (let i = 0; i < tracks.length; i++) {
    const trackId = tracks[i].id || `track-${i}`;
    const seed = hashAuroraSeed(`${trackId}-${i}`);
    const s1 = (seed & 0xffff) / 0xffff;
    const s2 = ((seed >>> 8) & 0xffff) / 0xffff;
    const s3 = ((seed >>> 16) & 0xffff) / 0xffff;

    const diameterPx = Math.round(minSize + s1 * (maxSize - minSize));
    const sizeNorm01 = Number(((diameterPx - minSize) / (maxSize - minSize)).toFixed(3));

    // Left-to-right, top-to-bottom order across columns
    const columnIndex = i % columnCount;
    const colSpanPct = 100 / columnCount;
    const xCenterPct = Number((colSpanPct * (columnIndex + 0.5)).toFixed(2));

    // Bounded horizontal jitter so adjacent globes touch/overlap slightly (<= 22% overlap)
    const maxJitterPx = isMobileViewport ? 7 : 11;
    const offsetXPx = Number(((s2 - 0.5) * 2 * maxJitterPx).toFixed(1));
    const rotationDeg = Number(((s3 - 0.5) * 14).toFixed(2));

    // Slight vertical nesting in the heap while keeping overlap strictly <= 22% (under the 25% cap)
    const rowIdx = Math.floor(i / columnCount);
    const overlapRatio = rowIdx === 0 ? 0 : Number((0.08 + s2 * 0.13).toFixed(3)); // 0.08..0.21 <= 0.25
    const verticalOverlapPx = Math.round(diameterPx * overlapRatio);

    const baseRowY = colBottoms[columnIndex];
    const yTopPx = Math.max(10, baseRowY - (rowIdx > 0 ? verticalOverlapPx : 0));
    // Caption below globe adds ~32px height footprint
    colBottoms[columnIndex] = yTopPx + diameterPx + 32;

    const rimHex = BLADE_RUNNER_HOLO_PALETTE.rimCycle[i % 3];

    items.push({
      index: i,
      trackId,
      diameterPx,
      sizeNorm01,
      columnIndex,
      columnCount,
      xCenterPct,
      offsetXPx,
      yTopPx,
      rotationDeg,
      rimHex,
      maxOverlapRatio: overlapRatio,
    });
  }

  const totalHeightPx = Math.max(...colBottoms, 140) + 48;
  return {
    items,
    totalHeightPx,
    columnCount,
  };
}

export interface AuroraGlobeScrollVisualState {
  translateXPx: number;
  translateYPx: number;
  scale: number;
  opacity: number;
  rotationDeg: number;
}

/**
 * Computes transform-and-opacity-only scroll animation for a playlist globe:
 * - As the user scrolls, globes float UPWARD with parallax by size (small globes rise faster),
 *   gently spreading into tidy staggered columns as they travel.
 * - Fade and shrink into the haze at the top edge while new globes rise in from below.
 * - Settle softly with a small bounce when scrolling stops.
 */
export function computeAuroraGlobeScrollTransform(params: {
  item: AuroraPlaylistGlobeLayoutItem;
  scrollTopPx: number;
  viewportHeightPx: number;
  scrollVelocityPx: number;
  settleBouncePhaseRad: number;
  isCurrent: boolean;
  prefersReducedMotion?: boolean;
}): AuroraGlobeScrollVisualState {
  const {
    item,
    scrollTopPx,
    viewportHeightPx,
    scrollVelocityPx,
    settleBouncePhaseRad,
    isCurrent,
    prefersReducedMotion = false,
  } = params;

  const safeViewH = Math.max(180, Number.isFinite(viewportHeightPx) ? viewportHeightPx : 320);
  const globeCenterY = item.yTopPx + item.diameterPx * 0.5 - scrollTopPx;
  const viewProgress01 = Math.max(-0.35, Math.min(1.35, globeCenterY / safeViewH));

  if (prefersReducedMotion) {
    return {
      translateXPx: item.offsetXPx,
      translateYPx: 0,
      scale: isCurrent ? 1.12 : 1,
      opacity: 1,
      rotationDeg: 0,
    };
  }

  // Small globes (sizeNorm01 near 0) rise faster than large globes
  const speedMultiplier = 1.38 - item.sizeNorm01 * 0.55;
  const activeScrollMag = Math.min(1, Math.abs(scrollVelocityPx) / 28);

  // As globes travel upward (1 -> 0), they spread from their random heap offset into tidy staggered columns
  const tidySpread01 = Math.max(0, Math.min(1, 1 - viewProgress01 * 0.85));
  const translateXPx = Number((item.offsetXPx * (1 - tidySpread01 * 0.72)).toFixed(2));

  // Upward float parallax offset + soft settle bounce when scroll stops
  const floatRisePx = -activeScrollMag * 18 * speedMultiplier - tidySpread01 * 10 * speedMultiplier;
  const settleBouncePx = Math.sin(settleBouncePhaseRad + item.index * 0.65) * 4.5 * speedMultiplier;
  const translateYPx = Number((floatRisePx + settleBouncePx).toFixed(2));

  // Fade and shrink into the haze at the top edge (viewProgress01 < 0.18)
  let topHazeScale = 1;
  let topHazeOpacity = 1;
  if (viewProgress01 < 0.18) {
    const t = Math.max(0, (viewProgress01 + 0.12) / 0.3);
    topHazeScale = 0.74 + t * 0.26;
    topHazeOpacity = 0.22 + t * 0.78;
  } else if (viewProgress01 > 0.92) {
    // Rising in from below
    const b = Math.max(0, 1 - (viewProgress01 - 0.92) / 0.35);
    topHazeScale = 0.84 + b * 0.16;
    topHazeOpacity = 0.35 + b * 0.65;
  }

  const baseScale = isCurrent ? 1.14 : 1;
  const scale = Number((baseScale * topHazeScale).toFixed(3));
  const opacity = Number(Math.max(0.15, Math.min(1, topHazeOpacity)).toFixed(3));
  const rotationDeg = Number((item.rotationDeg * (1 - tidySpread01 * 0.65)).toFixed(2));

  return {
    translateXPx,
    translateYPx,
    scale,
    opacity,
    rotationDeg,
  };
}


