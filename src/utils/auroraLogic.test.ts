import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  THEME_REGISTRY,
  AURORA_DECK_THEME,
  getThemeById,
  saveThemeId,
  loadSavedThemeId,
} from '../themes/themeRegistry';
import {
  AURORA_PALETTE,
  AURORA_TRACK_CHANGE_TIMELINE_MS,
  AURORA_TIME_SHEAR_MS,
  auroraHexToRgba,
  extractTwoAuroraAccentsFromRgbSamples,
  generateAuroraDiscRings,
  computeAuroraParallaxTilt,
  generateAuroraParticles,
  stepAuroraParticles,
  calculateAuroraShardDragTilt,
  getAuroraTrackChangePhase,
  getAuroraWordRevealTokens,
  computeAuroraBeamBend,
  computeAuroraColumnDragValue,
  computePixelDancerBeatState,
  BLADE_RUNNER_HOLO_PALETTE,
  MAXBOT_GRID_SPEC,
  computeAuroraStageTilt3D,
  stepAuroraStageTiltSpring,
  computeAuroraLaserContactPoint,
  computeAuroraOrbitTrackOrbs,
  computeAuroraOrbFlyInTrajectory,
  computeMaxBot3DPose,
  computeAuroraPlaylistGlobeHeap,
  computeAuroraGlobeScrollTransform,
} from './auroraLogic';

describe('Aurora Deck Theme & Pure Logic Suite', () => {
  it('registers Aurora Deck in THEME_REGISTRY with exact holographic palette tokens and persistence', () => {
    const ids = THEME_REGISTRY.map((t) => t.id);
    assert.ok(ids.includes('aurora-deck'));
    assert.ok(ids.includes('pc-winamp'));
    assert.ok(ids.includes('spotify'));
    assert.equal(THEME_REGISTRY.length, 11);

    const theme = getThemeById('aurora-deck');
    assert.equal(theme.name, 'Aurora Deck');
    assert.equal(AURORA_DECK_THEME.swatch.primaryHex, '#4DE1FF');
    assert.equal(AURORA_DECK_THEME.swatch.secondaryHex, '#06070C');
    assert.equal(AURORA_DECK_THEME.swatch.cabinetHex, '#9D7CFF');
    assert.equal(AURORA_DECK_THEME.swatch.accentHex, '#FFB24D');

    assert.equal(AURORA_PALETTE.voidBg, '#06070C');
    assert.equal(AURORA_PALETTE.cyan, '#4DE1FF');
    assert.equal(AURORA_PALETTE.violet, '#9D7CFF');
    assert.equal(AURORA_PALETTE.warmAlert, '#FFB24D');
    assert.equal(AURORA_PALETTE.textPrimary, '#EAF2FF');
    assert.equal(AURORA_PALETTE.textDim, '#8E9AB8');
    assert.deepEqual(AURORA_PALETTE.washLoopColors, ['#7C4DFF', '#00E5FF', '#FF4D9D']);
    assert.equal(AURORA_PALETTE.washOpacity, 0.06);
    assert.equal(AURORA_PALETTE.washLoopSec, 30);
    assert.equal(AURORA_PALETTE.ringCount, 9);
    assert.equal(AURORA_PALETTE.maxParticles, 24);
    assert.equal(AURORA_PALETTE.pausedDiscDimOpacity, 0.6);
    assert.equal(AURORA_PALETTE.parallaxMaxDeg, 6);
    assert.equal(AURORA_PALETTE.idleShardSwayDeg, 2);
    assert.equal(AURORA_PALETTE.wordMaterializeMs, 120);

    const mem = new Map<string, string>();
    const storageMock: Storage = {
      length: 0,
      clear: () => mem.clear(),
      getItem: (k: string) => mem.get(k) ?? null,
      key: () => null,
      removeItem: (k: string) => {
        mem.delete(k);
      },
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };
    assert.equal(saveThemeId('aurora-deck', storageMock), 'aurora-deck');
    assert.equal(loadSavedThemeId(storageMock), 'aurora-deck');
  });

  it('extracts two distinct dominant art accents and provides holographic cyan/violet standby fallback', () => {
    const standby = extractTwoAuroraAccentsFromRgbSamples([], 'standby-empty');
    assert.equal(standby.primaryHex, AURORA_PALETTE.cyan);
    assert.equal(standby.secondaryHex, AURORA_PALETTE.violet);

    const samples: Array<[number, number, number]> = [
      [255, 65, 54],
      [255, 65, 54],
      [255, 65, 54],
      [40, 210, 245],
      [40, 210, 245],
    ];
    const dual = extractTwoAuroraAccentsFromRgbSamples(samples, 'track-dual');
    assert.notEqual(dual.primaryHex, dual.secondaryHex);
    assert.ok(dual.primaryGlowRgba.startsWith('rgba('));
    assert.ok(dual.secondaryGlowRgba.startsWith('rgba('));
    assert.equal(auroraHexToRgba('#4DE1FF', 0.35), 'rgba(77, 225, 255, 0.35)');
  });

  it('generates 9 alternating concentric disc rings where inner rings are brighter and spin faster', () => {
    const rings = generateAuroraDiscRings('#4DE1FF', '#9D7CFF');
    assert.equal(rings.length, 9);

    for (let i = 0; i < rings.length; i++) {
      const expectedColor = i % 2 === 0 ? '#4DE1FF' : '#9D7CFF';
      assert.equal(rings[i].colorHex, expectedColor);
      if (i > 0) {
        assert.ok(rings[i].diameterPct > rings[i - 1].diameterPct);
        assert.ok(rings[i].opacity < rings[i - 1].opacity); // inner brighter
        assert.ok(rings[i].spinDurationSec > rings[i - 1].spinDurationSec); // inner faster
      }
    }
  });

  it('clamps holo-disc 3D parallax tilt strictly to +-6 degrees', () => {
    assert.deepEqual(computeAuroraParallaxTilt(0, 0), { rotateXDeg: 0, rotateYDeg: 0 });
    assert.deepEqual(computeAuroraParallaxTilt(3, -3), { rotateXDeg: 6, rotateYDeg: 6 });
    assert.deepEqual(computeAuroraParallaxTilt(-5, 5), { rotateXDeg: -6, rotateYDeg: -6 });
  });

  it('caps needle particles at <= 24, recycles when playing, and freezes state when paused/hidden', () => {
    const particles = generateAuroraParticles(999);
    assert.equal(particles.length, 24);

    const frozen = stepAuroraParticles(particles, 0.05, false);
    assert.strictEqual(frozen, particles);

    const stepped = stepAuroraParticles(particles, 0.05, true);
    assert.equal(stepped.length, 24);
    assert.notDeepEqual(stepped, particles);

    // Trigger wrap-around recycling on near-end-of-life particle
    const almostExpired = [{ ...particles[0], life01: 0.99 }];
    const recycled = stepAuroraParticles(almostExpired, 0.05, true);
    assert.ok(recycled[0].life01 < 0.2);
  });

  it('models <= 1.5s track-change collapse -> split -> bloom choreography and Time-Shear window', () => {
    assert.ok(AURORA_TRACK_CHANGE_TIMELINE_MS.totalMs <= 1500);
    assert.equal(AURORA_TIME_SHEAR_MS, 440);
    assert.equal(getAuroraTrackChangePhase(-1), 'idle');
    assert.equal(getAuroraTrackChangePhase(120), 'collapse');
    assert.equal(getAuroraTrackChangePhase(550), 'split');
    assert.equal(getAuroraTrackChangePhase(1050), 'bloom');
    assert.equal(getAuroraTrackChangePhase(1450), 'idle');
  });

  it('splits lyrics into 120ms/word reveal tokens and flattens delays under reduced motion', () => {
    const normalTokens = getAuroraWordRevealTokens('Music as pure light', false);
    assert.deepEqual(normalTokens, [
      { word: 'Music', index: 0, delayMs: 0 },
      { word: 'as', index: 1, delayMs: 120 },
      { word: 'pure', index: 2, delayMs: 240 },
      { word: 'light', index: 3, delayMs: 360 },
    ]);

    const reducedTokens = getAuroraWordRevealTokens('Music as pure light', true);
    assert.ok(reducedTokens.every((t) => t.delayMs === 0));
  });

  it('computes seek beam scrub bend, vertical column drag values, and shard drag magnetic tilt', () => {
    assert.deepEqual(computeAuroraBeamBend(0.5, 40, true), { percent: 50, bendDyPx: 8 });
    assert.deepEqual(computeAuroraBeamBend(0.25, -40, true), { percent: 25, bendDyPx: -8 });
    assert.deepEqual(computeAuroraBeamBend(0.25, 40, false), { percent: 25, bendDyPx: 0 });

    assert.equal(computeAuroraColumnDragValue(0, -16, 16, 1), 16);
    assert.equal(computeAuroraColumnDragValue(1, -16, 16, 1), -16);
    assert.equal(computeAuroraColumnDragValue(0.5, 0, 1, 0.05), 0.5);

    assert.equal(calculateAuroraShardDragTilt(10, 0, false), 2);
    assert.ok(Math.abs(calculateAuroraShardDragTilt(40, 0, true)) <= 9);
  });

  it('computes beat-synchronized Pixel Neon Dancer frames and album-art interaction poses', () => {
    const paused = computePixelDancerBeatState(1500, 120, 0.8, false);
    assert.equal(paused.pose, 'idle-float');
    assert.equal(paused.bounceYPx, 0);

    const dancing = computePixelDancerBeatState(1250, 128, 0.85, true, false);
    assert.notEqual(dancing.pose, 'idle-float');
    assert.ok(dancing.frameIndex >= 0 && dancing.frameIndex < 8);
    assert.ok(dancing.glowAlpha > 0.7);

    const highFive = computePixelDancerBeatState(2100, 128, 0.9, true, true);
    assert.equal(highFive.pose, 'art-highfive');
    assert.ok(highFive.artReachXPx < -5);
  });

  it('computes 3D stage tilt (+-12 X, +-16 Y), spring lerp (~0.08), idle sway (+-3 deg), and reduced motion halving', () => {
    assert.equal(BLADE_RUNNER_HOLO_PALETTE.baseNavy, '#05060F');
    assert.equal(BLADE_RUNNER_HOLO_PALETTE.electricCyan, '#00E5FF');
    assert.equal(BLADE_RUNNER_HOLO_PALETTE.hotMagenta, '#FF2E88');
    assert.equal(BLADE_RUNNER_HOLO_PALETTE.violet, '#7B5CFF');
    assert.equal(BLADE_RUNNER_HOLO_PALETTE.amberHaze, '#FF9A3C');

    const fullTilt = computeAuroraStageTilt3D(1, -1, true, 1000, false);
    assert.equal(fullTilt.targetRotXDeg, 12);
    assert.equal(fullTilt.targetRotYDeg, 16);

    const reducedTilt = computeAuroraStageTilt3D(1, -1, true, 1000, true);
    assert.equal(reducedTilt.targetRotXDeg, 6);
    assert.equal(reducedTilt.targetRotYDeg, 8);

    const reducedIdle = computeAuroraStageTilt3D(0, 0, false, 2500, true);
    assert.deepEqual(reducedIdle, { targetRotXDeg: 0, targetRotYDeg: 0 });

    const normalIdle = computeAuroraStageTilt3D(0, 0, false, 1800, false);
    assert.ok(Math.abs(normalIdle.targetRotXDeg) <= 3);
    assert.ok(Math.abs(normalIdle.targetRotYDeg) <= 3);

    const springStep = stepAuroraStageTiltSpring(0, 0, 12, 16, 0.08);
    assert.equal(springStep.rotXDeg, 0.96);
    assert.equal(springStep.rotYDeg, 1.28);
    assert.equal(springStep.isSettled, false);
  });

  it('moves 3D laser contact from outer ring to inner ring with track progress and lifts off on pause', () => {
    const startContact = computeAuroraLaserContactPoint(0, true, 1.65);
    const endContact = computeAuroraLaserContactPoint(1, true, 1.65);
    const pausedContact = computeAuroraLaserContactPoint(0.5, false, 1.65);

    assert.ok(startContact.radiusNorm > endContact.radiusNorm);
    assert.equal(startContact.liftY, 0);
    assert.ok(pausedContact.liftY > 0);
    assert.ok(pausedContact.beamCoreOpacity < startContact.beamCoreOpacity);
    assert.equal(pausedContact.sparkIntensity, 0);
  });

  it('builds 12 floating playlist orbs on desktop (8 on <640px) with alternating neon rims and curved fly-in trajectory', () => {
    const mockTracks = Array.from({ length: 20 }, (_, idx) => ({
      id: `trk-${idx}`,
      title: `Song ${idx}`,
      artist: `Artist ${idx}`,
      artworkUrl: `https://example.com/art-${idx}.jpg`,
    }));

    const desktopOrbs = computeAuroraOrbitTrackOrbs(mockTracks, 'trk-0', false, 1000, false);
    const mobileOrbs = computeAuroraOrbitTrackOrbs(mockTracks, 'trk-0', true, 1000, false);
    assert.equal(desktopOrbs.length, 12);
    assert.equal(mobileOrbs.length, 8);
    assert.equal(desktopOrbs[0].trackId, 'trk-1');
    assert.equal(desktopOrbs[0].rimHex, '#00E5FF');
    assert.equal(desktopOrbs[1].rimHex, '#FF2E88');
    assert.equal(desktopOrbs[2].rimHex, '#FF9A3C');

    // Battery saver freezes bobbing/orbiting
    const saverA = computeAuroraOrbitTrackOrbs(mockTracks, 'trk-0', false, 500, true);
    const saverB = computeAuroraOrbitTrackOrbs(mockTracks, 'trk-0', false, 4500, true);
    assert.deepEqual(saverA, saverB);

    // Curved fly-in trajectory ends at (0,0,0) and peaks disc flash near landing
    const startOrb = { x: desktopOrbs[0].baseX, y: desktopOrbs[0].baseY, z: desktopOrbs[0].baseZ };
    const midFlight = computeAuroraOrbFlyInTrajectory(startOrb, 0.5);
    const nearLanding = computeAuroraOrbFlyInTrajectory(startOrb, 0.85);
    const landed = computeAuroraOrbFlyInTrajectory(startOrb, 1);

    assert.ok(midFlight.y > startOrb.y * 0.5);
    assert.ok(nearLanding.discFlash01 > 0.5);
    assert.equal(landed.x, 0);
    assert.equal(landed.y, 0);
    assert.equal(landed.z, 0);
    assert.equal(landed.isComplete, true);
  });

  it('enforces MaxBot 120-grid proportions, 4-move 8-bar dance loop, pointer idle look, and orb-fly-in pointing', () => {
    assert.equal(MAXBOT_GRID_SPEC.gridWidth, 120);
    assert.equal(MAXBOT_GRID_SPEC.discHeightRatio, 0.6);
    assert.equal(MAXBOT_GRID_SPEC.hologramOpacity, 0.85);
    assert.equal(MAXBOT_GRID_SPEC.head.width, 84);
    assert.equal(MAXBOT_GRID_SPEC.head.height, 60);
    assert.equal(MAXBOT_GRID_SPEC.head.cornerRadius, 26);
    assert.equal(MAXBOT_GRID_SPEC.visor.width, 60);
    assert.equal(MAXBOT_GRID_SPEC.visor.height, 36);
    assert.equal(MAXBOT_GRID_SPEC.eyes.width, 12);
    assert.equal(MAXBOT_GRID_SPEC.eyes.height, 14);
    assert.equal(MAXBOT_GRID_SPEC.eyes.spacing, 24);
    assert.equal(MAXBOT_GRID_SPEC.ears.width, 14);
    assert.equal(MAXBOT_GRID_SPEC.ears.height, 26);
    assert.equal(MAXBOT_GRID_SPEC.ears.ventLines, 4);
    assert.equal(MAXBOT_GRID_SPEC.torso.width, 52);
    assert.equal(MAXBOT_GRID_SPEC.torso.height, 42);
    assert.equal(MAXBOT_GRID_SPEC.torso.chestScreen.width, 32);
    assert.equal(MAXBOT_GRID_SPEC.torso.chestScreen.height, 18);

    const idleLook = computeMaxBot3DPose({
      timeMs: 1000,
      bpm: 120,
      audioLevel01: 0.7,
      isPlaying: false,
      pointerNormX: 0.8,
      pointerNormY: -0.5,
    });
    assert.equal(idleLook.move, 'idle');
    assert.ok(idleLook.headYawRad > 0.2);

    const pointOrb = computeMaxBot3DPose({
      timeMs: 1000,
      bpm: 120,
      audioLevel01: 0.7,
      isPlaying: true,
      isOrbFlyingIn: true,
    });
    assert.equal(pointOrb.move, 'point-orb');
    assert.ok(pointOrb.leftShoulderPitchRad < -1);

    // At 120 BPM, 1 beat = 500ms, 1 bar = 2000ms, 2 bars = 4000ms
    const seenMoves = new Set<string>();
    for (const barTimeMs of [500, 4500, 8500, 12500]) {
      const pose = computeMaxBot3DPose({
        timeMs: barTimeMs,
        bpm: 120,
        audioLevel01: 0.85,
        isPlaying: true,
      });
      seenMoves.add(pose.move);
    }
    assert.deepEqual(
      Array.from(seenMoves),
      ['side-step', 'two-arm-wave', 'spin', 'robot-arm-pops']
    );
  });

  it('builds deterministic seeded playlist globe heap (72-120px desktop, 56-88px mobile, <=25% overlap) and upward parallax scroll float', () => {
    const tracks = Array.from({ length: 30 }, (_, i) => ({ id: `globe-track-${i}` }));
    const desktopHeapA = computeAuroraPlaylistGlobeHeap(tracks, false, 360);
    const desktopHeapB = computeAuroraPlaylistGlobeHeap(tracks, false, 360);
    const mobileHeap = computeAuroraPlaylistGlobeHeap(tracks, true, 300);

    // Deterministic seeded layout
    assert.deepEqual(desktopHeapA, desktopHeapB);
    assert.equal(desktopHeapA.items.length, 30);
    assert.ok(
      desktopHeapA.items.every(
        (g) => g.diameterPx >= 72 && g.diameterPx <= 120 && g.maxOverlapRatio <= 0.25
      )
    );
    assert.ok(
      mobileHeap.items.every(
        (g) => g.diameterPx >= 56 && g.diameterPx <= 88 && g.maxOverlapRatio <= 0.25
      )
    );

    // Small globes rise faster than large globes during scroll
    const smallItem = { ...desktopHeapA.items[0], sizeNorm01: 0 };
    const largeItem = { ...desktopHeapA.items[1], sizeNorm01: 1 };
    const smallScroll = computeAuroraGlobeScrollTransform({
      item: smallItem,
      scrollTopPx: 40,
      viewportHeightPx: 320,
      scrollVelocityPx: 25,
      settleBouncePhaseRad: 0,
      isCurrent: false,
    });
    const largeScroll = computeAuroraGlobeScrollTransform({
      item: largeItem,
      scrollTopPx: 40,
      viewportHeightPx: 320,
      scrollVelocityPx: 25,
      settleBouncePhaseRad: 0,
      isCurrent: false,
    });
    assert.ok(smallScroll.translateYPx < largeScroll.translateYPx);
  });

  it('keeps Aurora Deck CSS transform/opacity-only, pauses on data-aurora-active="false", and omits brand names', () => {
    const rootDir = process.cwd();
    const cssContent = fs.readFileSync(path.join(rootDir, 'src/themes/auroraDeck.css'), 'utf8');
    const deckContent = fs.readFileSync(path.join(rootDir, 'src/components/AuroraDeck.tsx'), 'utf8');

    assert.ok(cssContent.includes('[data-aurora-active="false"]'));
    assert.ok(cssContent.includes('prefers-reduced-motion: reduce'));
    assert.ok(cssContent.includes('animation-play-state: paused !important'));

    for (const content of [cssContent.toLowerCase(), deckContent.toLowerCase()]) {
      const sanitized = content.replace(/\/api\/spotify\/track-artwork/g, '');
      assert.equal(sanitized.includes('spotify'), false);
      assert.equal(sanitized.includes('1db954'), false);
      assert.equal(sanitized.includes('1ed760'), false);
      assert.equal(sanitized.includes('apple'), false);
      assert.equal(sanitized.includes('sony'), false);
      assert.equal(sanitized.includes('winamp'), false);
    }
  });
});

