import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import {
  BLADE_RUNNER_HOLO_PALETTE,
  MAXBOT_GRID_SPEC,
  computeAuroraStageTilt3D,
  stepAuroraStageTiltSpring,
  computeAuroraLaserContactPoint,
  computeAuroraOrbitTrackOrbs,
  computeAuroraOrbFlyInTrajectory,
  computeMaxBot3DPose,
  generateAuroraDiscRings,
  type AuroraOrbitOrbDescriptor,
} from '../../utils/auroraLogic';
import { playbackClockStore } from '../../utils/playbackStore';
import { retroAudio } from '../../utils/retroAudioEngine';
import type { TrackItem } from '../../utils/playerLogic';

export interface AuroraHoloScene3DProps {
  track: TrackItem;
  playlistTracks: TrackItem[];
  isPlaying: boolean;
  isStandby: boolean;
  isDocumentHidden: boolean;
  effectiveLowPower: boolean;
  isBatterySaver: boolean;
  prefersReducedMotion: boolean;
  primaryHex: string;
  secondaryHex: string;
  resolvedArtworkUrl: string;
  isTimeShearActive: boolean;
  dancerBoostActive: boolean;
  onTriggerDancerBoost: () => void;
  onSelectTrack?: (trackId: string) => void;
  onWebGLUnavailable: () => void;
}

interface ProjectedOrbScreenPos {
  xPct: number;
  yPct: number;
  visible: boolean;
}

/**
 * Builds a rounded-box BufferGeometry in Three.js using ExtrudeGeometry with smooth bevels
 * so MaxBot's head (84x60, r=26), visor (60x36, r=14), and torso (52x42, r=15) match the 120-grid spec.
 */
function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevelSegments = 3
): THREE.BufferGeometry {
  const r = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  const w = width - r * 2;
  const h = height - r * 2;
  const x0 = -w / 2;
  const y0 = -h / 2;

  const shape = new THREE.Shape();
  shape.moveTo(x0, y0 - r);
  shape.lineTo(x0 + w, y0 - r);
  shape.quadraticCurveTo(x0 + w + r, y0 - r, x0 + w + r, y0);
  shape.lineTo(x0 + w + r, y0 + h);
  shape.quadraticCurveTo(x0 + w + r, y0 + h + r, x0 + w, y0 + h + r);
  shape.lineTo(x0, y0 + h + r);
  shape.quadraticCurveTo(x0 - r, y0 + h + r, x0 - r, y0 + h);
  shape.lineTo(x0 - r, y0);
  shape.quadraticCurveTo(x0 - r, y0 - r, x0, y0 - r);

  const extrudeDepth = Math.max(0.01, depth - r * 1.2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments,
    steps: 1,
    bevelSize: r * 0.55,
    bevelThickness: r * 0.6,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Generates a 256x256 default procedural holographic disc texture for fallback/standby tracks.
 */
function createFallbackHologramTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    grad.addColorStop(0, '#00E5FF');
    grad.addColorStop(0.42, '#7B5CFF');
    grad.addColorStop(0.75, '#FF2E88');
    grad.addColorStop(1, '#05060F');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    for (let r = 28; r < 120; r += 22) {
      ctx.beginPath();
      ctx.arc(128, 128, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const AuroraHoloScene3D: React.FC<AuroraHoloScene3DProps> = ({
  track,
  playlistTracks,
  isPlaying,
  isStandby,
  isDocumentHidden,
  effectiveLowPower,
  isBatterySaver,
  prefersReducedMotion,
  primaryHex,
  secondaryHex,
  resolvedArtworkUrl,
  isTimeShearActive,
  dancerBoostActive,
  onTriggerDancerBoost,
  onSelectTrack,
  onWebGLUnavailable,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [hoveredOrbSlot, setHoveredOrbSlot] = useState<number | null>(null);
  const [tappedOrbSlot, setTappedOrbSlot] = useState<number | null>(null);

  // Projected screen positions for the 12 (or 8) orb buttons so DOM accessibility buttons stay aligned
  const orbButtonsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const orbTooltipRef = useRef<HTMLDivElement | null>(null);

  // Compute initial orb descriptors for React accessible button list
  const activeOrbs = useMemo<AuroraOrbitOrbDescriptor[]>(() => {
    const list =
      playlistTracks && playlistTracks.length > 0
        ? playlistTracks
        : track && track.id !== 'standby-empty'
          ? [track]
          : [];
    return computeAuroraOrbitTrackOrbs(list, track.id, isCompactViewport, 0, isBatterySaver);
  }, [playlistTracks, track, isCompactViewport, isBatterySaver]);

  const activeOrbsRef = useRef<AuroraOrbitOrbDescriptor[]>(activeOrbs);
  activeOrbsRef.current = activeOrbs;

  // Mutable live state ref read inside the Three.js frame loop without React setState
  const livePropsRef = useRef({
    track,
    playlistTracks,
    isPlaying,
    isStandby,
    isDocumentHidden,
    effectiveLowPower,
    isBatterySaver,
    prefersReducedMotion,
    primaryHex,
    secondaryHex,
    resolvedArtworkUrl,
    isTimeShearActive,
    dancerBoostActive,
    isCompactViewport,
    hoveredOrbSlot,
    tappedOrbSlot,
  });
  livePropsRef.current = {
    track,
    playlistTracks,
    isPlaying,
    isStandby,
    isDocumentHidden,
    effectiveLowPower,
    isBatterySaver,
    prefersReducedMotion,
    primaryHex,
    secondaryHex,
    resolvedArtworkUrl,
    isTimeShearActive,
    dancerBoostActive,
    isCompactViewport,
    hoveredOrbSlot,
    tappedOrbSlot,
  };

  // Wake-up callback ref so pointer/orb/prop events can wake the on-demand render loop
  const wakeRenderLoopRef = useRef<() => void>(() => {});

  // Pointer tilt & fly-in animation state refs
  const pointerStateRef = useRef({
    normX: 0,
    normY: 0,
    isInside: false,
    isTouchDragging: false,
    touchStartX: 0,
    touchStartY: 0,
    currentRotXDeg: 0,
    currentRotYDeg: 0,
    lastMoveTimeMs: 0,
  });

  const flyInStateRef = useRef<{
    active: boolean;
    orbSlotIndex: number;
    trackId: string;
    artworkUrl: string;
    startPos: { x: number; y: number; z: number };
    startTimeMs: number;
    durationMs: number;
  } | null>(null);

  const prevTrackIdRef = useRef<string>(track.id);

  // Trigger curved orb fly-in animation when an orb is clicked or when track changes externally
  const triggerOrbFlyIn = useCallback(
    (slotIndex: number, targetTrackId: string, artworkUrl: string, invokeSelectTrack: boolean) => {
      const orbs = activeOrbsRef.current;
      const orbDesc = orbs[slotIndex] || orbs[0];
      const startPos = orbDesc
        ? { x: orbDesc.baseX, y: orbDesc.baseY, z: orbDesc.baseZ }
        : { x: -2.2, y: 0.6, z: -0.4 };

      flyInStateRef.current = {
        active: true,
        orbSlotIndex: slotIndex,
        trackId: targetTrackId,
        artworkUrl,
        startPos,
        startTimeMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
        durationMs: prefersReducedMotion ? 260 : 680,
      };

      if (invokeSelectTrack && onSelectTrack) {
        onSelectTrack(targetTrackId);
      }
      wakeRenderLoopRef.current();
    },
    [onSelectTrack, prefersReducedMotion]
  );

  // Detect external track change (next/prev/auto-advance/playlist click) and play fly-in
  useEffect(() => {
    if (prevTrackIdRef.current !== track.id) {
      const previousId = prevTrackIdRef.current;
      prevTrackIdRef.current = track.id;
      if (
        previousId &&
        track.id !== 'standby-empty' &&
        (!flyInStateRef.current || flyInStateRef.current.trackId !== track.id)
      ) {
        const matchSlot = activeOrbsRef.current.findIndex((o) => o.trackId === track.id);
        triggerOrbFlyIn(
          matchSlot >= 0 ? matchSlot : 0,
          track.id,
          resolvedArtworkUrl || track.artworkUrl || '',
          false
        );
      }
    }
  }, [track.id, track.artworkUrl, resolvedArtworkUrl, triggerOrbFlyIn]);

  // Wake render loop when key visual props change
  useEffect(() => {
    wakeRenderLoopRef.current();
  }, [
    isPlaying,
    primaryHex,
    secondaryHex,
    resolvedArtworkUrl,
    isTimeShearActive,
    dancerBoostActive,
    hoveredOrbSlot,
    tappedOrbSlot,
    activeOrbs.length,
  ]);

  // Viewport width listener for 12 orbs vs 8 orbs (<640px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const compact = window.innerWidth < 640;
      setIsCompactViewport((prev) => (prev !== compact ? compact : prev));
      wakeRenderLoopRef.current();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Main Three.js WebGL scene setup, on-demand render loop, and strict resource disposal
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    // 1. Test WebGL availability and detect software renderer
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      gl =
        canvas.getContext('webgl2', {
          alpha: true,
          antialias: false,
          powerPreference: 'high-performance',
        }) ||
        canvas.getContext('webgl', {
          alpha: true,
          antialias: false,
          powerPreference: 'high-performance',
        });
    } catch {
      gl = null;
    }

    if (!gl) {
      onWebGLUnavailable();
      return;
    }

    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
      if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(rendererStr)) {
        isSoftwareGl = true;
      }
    } catch {
      // ignore
    }

    const isMobileDevice = typeof window !== 'undefined' && window.innerWidth < 768;
    const useAntialias = !isSoftwareGl && !isMobileDevice && !livePropsRef.current.isBatterySaver;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl as WebGLRenderingContext,
        alpha: true,
        antialias: useAntialias,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      onWebGLUnavailable();
      return;
    }

    const computeCappedDpr = () => {
      if (isSoftwareGl || livePropsRef.current.isBatterySaver || livePropsRef.current.effectiveLowPower) {
        return 1.0;
      }
      const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      return Math.min(raw, 1.5);
    };

    renderer.setPixelRatio(computeCappedDpr());
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x05060f, 0);

    // Track every disposable resource so unmount leaves 0 leaks
    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [];
    const texturesToDispose = new Map<string, THREE.Texture>();

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometriesToDispose.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materialsToDispose.push(m);
      return m;
    };

    const fallbackTexture = createFallbackHologramTexture();
    texturesToDispose.set('__fallback__', fallbackTexture);

    // Shared max-256px album-art texture loader
    const pendingUrls = new Set<string>();
    const getOrLoadSharedAlbumTexture = (url: string): THREE.Texture => {
      const cleanUrl = (url || '').trim();
      if (!cleanUrl) return fallbackTexture;
      const existing = texturesToDispose.get(cleanUrl);
      if (existing) return existing;

      if (!pendingUrls.has(cleanUrl)) {
        pendingUrls.add(cleanUrl);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
        img.onload = () => {
          pendingUrls.delete(cleanUrl);
          if (isUnmounted) return;
          const off = document.createElement('canvas');
          off.width = 256;
          off.height = 256;
          const ctx = off.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, 256, 256);
          }
          const tex = new THREE.CanvasTexture(off);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          texturesToDispose.set(cleanUrl, tex);
          wakeRenderLoop();
        };
        img.onerror = () => {
          pendingUrls.delete(cleanUrl);
          texturesToDispose.set(cleanUrl, fallbackTexture);
        };
        img.src = cleanUrl;
      }
      return fallbackTexture;
    };

    // 2. Scene, Fog, Camera, and Root Tilt Groups
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05060f, 0.085);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 40);
    camera.position.set(0, 0.32, 6.1);
    camera.lookAt(0, -0.05, 0);

    // Root stage group tilted by pointer + parallax near/far subgroups
    const stageTiltGroup = new THREE.Group();
    scene.add(stageTiltGroup);

    const farParallaxGroup = new THREE.Group();
    const midStageGroup = new THREE.Group();
    const nearParallaxGroup = new THREE.Group();
    stageTiltGroup.add(farParallaxGroup);
    stageTiltGroup.add(midStageGroup);
    stageTiltGroup.add(nearParallaxGroup);

    // Holographic projection lighting (Cyan key, Magenta rim, Warm Amber haze fill)
    const ambientLight = new THREE.AmbientLight(0x1a1e3a, 1.4);
    scene.add(ambientLight);

    const cyanKeyLight = new THREE.PointLight(0x00e5ff, 3.2, 14);
    cyanKeyLight.position.set(-2.4, 2.6, 3.2);
    stageTiltGroup.add(cyanKeyLight);

    const magentaRimLight = new THREE.PointLight(0xff2e88, 2.8, 14);
    magentaRimLight.position.set(2.6, 1.9, 2.4);
    stageTiltGroup.add(magentaRimLight);

    const amberHazeLight = new THREE.PointLight(0xff9a3c, 1.8, 12);
    amberHazeLight.position.set(0, -1.3, 1.8);
    stageTiltGroup.add(amberHazeLight);

    // =========================================================================
    // A. HOLOGRAPHIC FLOOR GRID & SWEEPING LASER SCANLINE
    // =========================================================================
    const floorGroup = new THREE.Group();
    floorGroup.position.set(0, -1.24, -0.4);
    farParallaxGroup.add(floorGroup);

    const gridHelper = new THREE.GridHelper(13, 28, 0x00e5ff, 0x7b5cff);
    const gridMats = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.28;
      m.blending = THREE.AdditiveBlending;
      m.depthWrite = false;
      trackMat(m);
    });
    trackGeo(gridHelper.geometry);
    floorGroup.add(gridHelper);

    // Warm Amber/Magenta horizon glow strip at the back of the grid
    const horizonGeo = trackGeo(new THREE.PlaneGeometry(13, 2.6));
    const horizonMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff9a3c,
        transparent: true,
        opacity: 0.09,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    horizonMesh.position.set(0, 0.75, -3.4);
    floorGroup.add(horizonMesh);

    // Sweeping laser scanline across the holographic floor
    const scanlineGeo = trackGeo(new THREE.PlaneGeometry(11.5, 0.11));
    const scanlineMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const scanlineMesh = new THREE.Mesh(scanlineGeo, scanlineMat);
    scanlineMesh.rotation.x = -Math.PI / 2;
    scanlineMesh.position.set(0, 0.02, 0);
    floorGroup.add(scanlineMesh);

    // Slow drifting haze / dust particles in 3D space
    const dustCount = 48;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustColors = new Float32Array(dustCount * 3);
    const paletteCols = [
      new THREE.Color('#00E5FF'),
      new THREE.Color('#FF2E88'),
      new THREE.Color('#FF9A3C'),
      new THREE.Color('#7B5CFF'),
    ];
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = ((i * 73) % 100 - 50) * 0.11;
      dustPositions[i * 3 + 1] = ((i * 41) % 100 - 45) * 0.04;
      dustPositions[i * 3 + 2] = ((i * 29) % 100 - 55) * 0.06;
      const c = paletteCols[i % paletteCols.length];
      dustColors[i * 3] = c.r;
      dustColors[i * 3 + 1] = c.g;
      dustColors[i * 3 + 2] = c.b;
    }
    const dustGeo = trackGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
    const dustMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.055,
        vertexColors: true,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    farParallaxGroup.add(dustPoints);

    // =========================================================================
    // B. CENTERED 3D LASER PLAYER DISC (Tilted 58° back toward viewer)
    // =========================================================================
    const discRootGroup = new THREE.Group();
    // Exact horizontal center (X = 0)
    discRootGroup.position.set(0, -0.04, 0.15);
    // Tilted 58° back toward viewer so rings are seen in dramatic 3D perspective
    discRootGroup.rotation.x = THREE.MathUtils.degToRad(-58);
    midStageGroup.add(discRootGroup);

    const DISC_RADIUS = 1.68;

    // Translucent dark navy glass base disc
    const baseDiscGeo = trackGeo(new THREE.CircleGeometry(DISC_RADIUS, 64));
    const baseDiscMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x05060f,
        emissive: 0x00e5ff,
        emissiveIntensity: 0.12,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const baseDiscMesh = new THREE.Mesh(baseDiscGeo, baseDiscMat);
    discRootGroup.add(baseDiscMesh);

    // Outer chromatic additive halo torus around the disc perimeter
    const outerRimGeo = trackGeo(new THREE.TorusGeometry(DISC_RADIUS, 0.022, 12, 84));
    const outerRimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerRimMesh = new THREE.Mesh(outerRimGeo, outerRimMat);
    discRootGroup.add(outerRimMesh);

    const outerChromaticGeo = trackGeo(new THREE.TorusGeometry(DISC_RADIUS + 0.035, 0.012, 8, 84));
    const outerChromaticMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff2e88,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerChromaticMesh = new THREE.Mesh(outerChromaticGeo, outerChromaticMat);
    discRootGroup.add(outerChromaticMesh);

    // 9 Real 3D Concentric Dotted Rings on the 3D Disc Plane
    const ringsSpecs = generateAuroraDiscRings('#00E5FF', '#FF2E88');
    const ringObjects: Array<{
      points: THREE.Points;
      mat: THREE.PointsMaterial;
      traceMat: THREE.MeshBasicMaterial;
      radius: number;
      directionSign: 1 | -1;
      speedRadPerSec: number;
      slotParity: number;
    }> = [];

    ringsSpecs.forEach((rSpec, idx) => {
      const rWorld = (rSpec.diameterPct / 100) * DISC_RADIUS;
      const dotCount = 54 + idx * 14;
      const posArr = new Float32Array(dotCount * 3);
      for (let d = 0; d < dotCount; d++) {
        const theta = (d / dotCount) * Math.PI * 2;
        posArr[d * 3] = Math.cos(theta) * rWorld;
        posArr[d * 3 + 1] = Math.sin(theta) * rWorld;
        posArr[d * 3 + 2] = 0.012 + (idx % 2) * 0.004;
      }
      const ringGeo = trackGeo(new THREE.BufferGeometry());
      ringGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));

      const ringColorHex = idx % 3 === 0 ? '#00E5FF' : idx % 3 === 1 ? '#FF2E88' : '#7B5CFF';
      const ringMat = trackMat(
        new THREE.PointsMaterial({
          color: new THREE.Color(ringColorHex),
          size: 0.042 - idx * 0.002,
          transparent: true,
          opacity: rSpec.opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ringPts = new THREE.Points(ringGeo, ringMat);
      discRootGroup.add(ringPts);

      // Subtle continuous glowing track ring under the dots
      const traceGeo = trackGeo(new THREE.RingGeometry(rWorld - 0.008, rWorld + 0.008, 64));
      const traceMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(ringColorHex),
          transparent: true,
          opacity: rSpec.opacity * 0.25,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const traceMesh = new THREE.Mesh(traceGeo, traceMat);
      traceMesh.position.z = 0.008;
      discRootGroup.add(traceMesh);

      ringObjects.push({
        points: ringPts,
        mat: ringMat,
        traceMat,
        radius: rWorld,
        directionSign: rSpec.directionSign,
        speedRadPerSec: (Math.PI * 2) / rSpec.spinDurationSec,
        slotParity: idx % 2,
      });
    });

    // Center Album Art Medallion on the 3D Disc Plane
    const CENTER_ART_RADIUS = DISC_RADIUS * 0.34;
    const centerArtGeo = trackGeo(new THREE.CircleGeometry(CENTER_ART_RADIUS, 48));
    const centerArtMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: fallbackTexture,
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
      })
    );
    const centerArtMesh = new THREE.Mesh(centerArtGeo, centerArtMat);
    centerArtMesh.position.z = 0.022;
    discRootGroup.add(centerArtMesh);

    // Center Album Art Neon Rim + Landing Flash Ring
    const centerRimGeo = trackGeo(new THREE.TorusGeometry(CENTER_ART_RADIUS + 0.02, 0.018, 12, 64));
    const centerRimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const centerRimMesh = new THREE.Mesh(centerRimGeo, centerRimMat);
    centerRimMesh.position.z = 0.025;
    discRootGroup.add(centerRimMesh);

    const discFlashGeo = trackGeo(new THREE.CircleGeometry(DISC_RADIUS * 0.96, 48));
    const discFlashMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const discFlashMesh = new THREE.Mesh(discFlashGeo, discFlashMat);
    discFlashMesh.position.z = 0.04;
    discRootGroup.add(discFlashMesh);

    // =========================================================================
    // C. 3D LASER EMITTER ARM, VOLUMETRIC BEAM, CONTACT TRACE & SPARK PARTICLES
    // =========================================================================
    const laserArmGroup = new THREE.Group();
    nearParallaxGroup.add(laserArmGroup);

    // Floating holographic emitter head above and to the upper-left of the disc
    const EMITTER_POS = new THREE.Vector3(-1.62, 1.18, 0.45);
    const emitterHeadGroup = new THREE.Group();
    emitterHeadGroup.position.copy(EMITTER_POS);
    laserArmGroup.add(emitterHeadGroup);

    const emitterBodyGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 0.28, 16));
    const emitterBodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161b36,
        emissive: 0x00e5ff,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.8,
        transparent: true,
        opacity: 0.9,
      })
    );
    const emitterBodyMesh = new THREE.Mesh(emitterBodyGeo, emitterBodyMat);
    emitterHeadGroup.add(emitterBodyMesh);

    const emitterHaloGeo = trackGeo(new THREE.TorusGeometry(0.15, 0.016, 10, 32));
    const emitterHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff2e88,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const emitterHaloMesh = new THREE.Mesh(emitterHaloGeo, emitterHaloMat);
    emitterHaloMesh.rotation.x = Math.PI / 2;
    emitterHeadGroup.add(emitterHaloMesh);

    // Volumetric laser beam (bright white-cyan inner core + wide additive glow cone)
    const beamPivotGroup = new THREE.Group();
    beamPivotGroup.position.copy(EMITTER_POS);
    laserArmGroup.add(beamPivotGroup);

    const beamCoreGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.022, 1, 12, 1, true));
    beamCoreGeo.translate(0, -0.5, 0);
    beamCoreGeo.rotateX(Math.PI / 2);
    const beamCoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xeafcff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const beamCoreMesh = new THREE.Mesh(beamCoreGeo, beamCoreMat);
    beamPivotGroup.add(beamCoreMesh);

    const beamConeGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.14, 1, 16, 1, true));
    beamConeGeo.translate(0, -0.5, 0);
    beamConeGeo.rotateX(Math.PI / 2);
    const beamConeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const beamConeMesh = new THREE.Mesh(beamConeGeo, beamConeMat);
    beamPivotGroup.add(beamConeMesh);

    // Bright laser contact point & glowing trace ring on the disc surface
    const contactPointGroup = new THREE.Group();
    discRootGroup.add(contactPointGroup);

    const contactHotspotGeo = trackGeo(new THREE.SphereGeometry(0.055, 16, 16));
    const contactHotspotMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const contactHotspotMesh = new THREE.Mesh(contactHotspotGeo, contactHotspotMat);
    contactPointGroup.add(contactHotspotMesh);

    const contactGlowGeo = trackGeo(new THREE.SphereGeometry(0.13, 16, 16));
    const contactGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const contactGlowMesh = new THREE.Mesh(contactGlowGeo, contactGlowMat);
    contactPointGroup.add(contactGlowMesh);

    // Glowing trace ring on the disc directly under the contact point
    const activeTraceRingGeo = trackGeo(new THREE.RingGeometry(0.98, 1.02, 64));
    const activeTraceRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const activeTraceRingMesh = new THREE.Mesh(activeTraceRingGeo, activeTraceRingMat);
    activeTraceRingMesh.position.z = 0.03;
    discRootGroup.add(activeTraceRingMesh);

    // Contact sparks / particles (#aurora-needle-particles in 3D)
    const sparkCount = 24;
    const sparkPositions = new Float32Array(sparkCount * 3);
    const sparkGeo = trackGeo(new THREE.BufferGeometry());
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    const sparkMat = trackMat(
      new THREE.PointsMaterial({
        color: 0x00e5ff,
        size: 0.055,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    contactPointGroup.add(sparkPoints);

    // =========================================================================
    // D. 12 FLOATING PLAYLIST ORBS IN THE 3D STAGE (8 on <640px)
    // =========================================================================
    const MAX_ORBS = 12;
    const orbsContainerGroup = new THREE.Group();
    nearParallaxGroup.add(orbsContainerGroup);

    const sharedOrbSphereGeo = trackGeo(new THREE.SphereGeometry(0.28, 24, 24));
    const sharedOrbArtGeo = trackGeo(new THREE.CircleGeometry(0.23, 28));
    const sharedOrbRimGeo = trackGeo(new THREE.TorusGeometry(0.285, 0.016, 12, 42));

    const orbPool: Array<{
      group: THREE.Group;
      artMat: THREE.MeshBasicMaterial;
      shellMat: THREE.MeshPhysicalMaterial;
      rimMat: THREE.MeshBasicMaterial;
      worldPos: THREE.Vector3;
    }> = [];

    for (let i = 0; i < MAX_ORBS; i++) {
      const g = new THREE.Group();
      const artMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: fallbackTexture,
          color: 0xffffff,
          transparent: true,
          opacity: 0.94,
          side: THREE.DoubleSide,
        })
      );
      const artMesh = new THREE.Mesh(sharedOrbArtGeo, artMat);
      g.add(artMesh);

      const shellMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x0a1026,
          emissive: 0x00e5ff,
          emissiveIntensity: 0.2,
          roughness: 0.12,
          metalness: 0.1,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
      const shellMesh = new THREE.Mesh(sharedOrbSphereGeo, shellMat);
      g.add(shellMesh);

      const rimColor = BLADE_RUNNER_HOLO_PALETTE.rimCycle[i % 3];
      const rimMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(rimColor),
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const rimMesh = new THREE.Mesh(sharedOrbRimGeo, rimMat);
      g.add(rimMesh);

      orbsContainerGroup.add(g);
      orbPool.push({
        group: g,
        artMat,
        shellMat,
        rimMat,
        worldPos: new THREE.Vector3(),
      });
    }

    // Flying orb mesh for curved Bezier fly-in animation when an orb is clicked or track advances
    const flyingOrbGroup = new THREE.Group();
    flyingOrbGroup.visible = false;
    nearParallaxGroup.add(flyingOrbGroup);

    const flyingArtMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: fallbackTexture,
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
      })
    );
    flyingOrbGroup.add(new THREE.Mesh(sharedOrbArtGeo, flyingArtMat));

    const flyingRimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flyingOrbGroup.add(new THREE.Mesh(sharedOrbRimGeo, flyingRimMat));

    // =========================================================================
    // E. MAXBOT — 3D DANCER (xuMax interActive mascot, 120-grid proportions)
    // =========================================================================
    // Standing on stage floor to the right of the disc, ~60% of the disc's height.
    // Unit scale: 1 grid unit = 0.0115 world units -> total height ~150 units * 0.0115 = 1.72 world units
    const U = 0.0115;
    const maxBotAnchorGroup = new THREE.Group();
    maxBotAnchorGroup.position.set(1.72, -1.16, 0.24);
    midStageGroup.add(maxBotAnchorGroup);

    // Floor projector ring + soft upward holographic light cone under MaxBot's feet
    const projRingGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.018, 12, 48));
    const projRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const projRingMesh = new THREE.Mesh(projRingGeo, projRingMat);
    projRingMesh.rotation.x = Math.PI / 2;
    projRingMesh.position.y = 0.02;
    maxBotAnchorGroup.add(projRingMesh);

    const projConeGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.44, 1.75, 24, 1, true));
    const projConeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.11,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const projConeMesh = new THREE.Mesh(projConeGeo, projConeMat);
    projConeMesh.position.y = 0.88;
    maxBotAnchorGroup.add(projConeMesh);

    // Moving horizontal scanline rings ascending MaxBot's hologram body
    const scanRingGeo = trackGeo(new THREE.TorusGeometry(0.52, 0.009, 8, 36));
    const scanRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const maxBotScanRingA = new THREE.Mesh(scanRingGeo, scanRingMat);
    const maxBotScanRingB = new THREE.Mesh(scanRingGeo, scanRingMat);
    maxBotScanRingA.rotation.x = Math.PI / 2;
    maxBotScanRingB.rotation.x = Math.PI / 2;
    maxBotAnchorGroup.add(maxBotScanRingA);
    maxBotAnchorGroup.add(maxBotScanRingB);

    // MaxBot animated root body group
    const maxBotBodyGroup = new THREE.Group();
    maxBotAnchorGroup.add(maxBotBodyGroup);

    // Shared MaxBot Hologram Materials (~85% opaque, fresnel-like emissive rim glow)
    const violetShellMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#5D52F2'),
        emissive: new THREE.Color('#3427C6'),
        emissiveIntensity: 0.55,
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 0.9,
        transparent: true,
        opacity: MAXBOT_GRID_SPEC.hologramOpacity,
      })
    );
    const coralRimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(MAXBOT_GRID_SPEC.head.coralRimHex),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
      })
    );
    const chromeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#DCE4FF'),
        emissive: new THREE.Color('#00E5FF'),
        emissiveIntensity: 0.35,
        roughness: 0.15,
        metalness: 0.88,
        transparent: true,
        opacity: 0.88,
      })
    );
    const indigoLimbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(MAXBOT_GRID_SPEC.arms.tubeHex),
        emissive: new THREE.Color(MAXBOT_GRID_SPEC.arms.coreHex),
        emissiveIntensity: 0.5,
        roughness: 0.28,
        metalness: 0.35,
        transparent: true,
        opacity: MAXBOT_GRID_SPEC.hologramOpacity,
      })
    );
    const pinkPodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#F9B8DE'),
        emissive: new THREE.Color('#B9649A'),
        emissiveIntensity: 0.48,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 0.88,
      })
    );
    const coralBootMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#FF6B45'),
        emissive: new THREE.Color('#A8331A'),
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.2,
        transparent: true,
        opacity: 0.88,
      })
    );
    const darkSoleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#120A1E'),
        roughness: 0.7,
        transparent: true,
        opacity: 0.9,
      })
    );

    // 1. LEGS & BOOTS (two short indigo capsule legs with chrome band + coral-orange boots with dark sole)
    const createLegAssembly = (sideSign: -1 | 1) => {
      const hipGroup = new THREE.Group();
      hipGroup.position.set(sideSign * 14 * U, 24 * U, 0);

      const legGeo = trackGeo(new THREE.CapsuleGeometry(6.5 * U, 10 * U, 6, 12));
      const legMesh = new THREE.Mesh(legGeo, indigoLimbMat);
      legMesh.position.y = -7 * U;
      hipGroup.add(legMesh);

      const bandGeo = trackGeo(new THREE.TorusGeometry(6.8 * U, 1.3 * U, 8, 20));
      const bandMesh = new THREE.Mesh(bandGeo, chromeMat);
      bandMesh.rotation.x = Math.PI / 2;
      bandMesh.position.y = -7 * U;
      hipGroup.add(bandMesh);

      const bootGeo = trackGeo(createRoundedBoxGeometry(16 * U, 11 * U, 20 * U, 4.5 * U));
      const bootMesh = new THREE.Mesh(bootGeo, coralBootMat);
      bootMesh.position.set(0, -16 * U, 2 * U);
      hipGroup.add(bootMesh);

      const soleGeo = trackGeo(new THREE.BoxGeometry(16.5 * U, 2.8 * U, 21 * U));
      const soleMesh = new THREE.Mesh(soleGeo, darkSoleMat);
      soleMesh.position.set(0, -21.5 * U, 2 * U);
      hipGroup.add(soleMesh);

      maxBotBodyGroup.add(hipGroup);
      return hipGroup;
    };

    const leftLegGroup = createLegAssembly(-1);
    const rightLegGroup = createLegAssembly(1);

    // 2. TORSO (rounded box 52 x 42, radius 15, violet shell & coral rim + chest screen 32 x 18 with 3 vertical lights)
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 46 * U, 0);
    maxBotBodyGroup.add(torsoGroup);

    const torsoGeo = trackGeo(
      createRoundedBoxGeometry(
        MAXBOT_GRID_SPEC.torso.width * U,
        MAXBOT_GRID_SPEC.torso.height * U,
        MAXBOT_GRID_SPEC.torso.depth * U,
        MAXBOT_GRID_SPEC.torso.cornerRadius * U
      )
    );
    const torsoMesh = new THREE.Mesh(torsoGeo, violetShellMat);
    torsoGroup.add(torsoMesh);

    // Coral rim line around torso front
    const torsoRimGeo = trackGeo(
      createRoundedBoxGeometry(
        (MAXBOT_GRID_SPEC.torso.width + 2.2) * U,
        (MAXBOT_GRID_SPEC.torso.height + 2.2) * U,
        2 * U,
        MAXBOT_GRID_SPEC.torso.cornerRadius * U
      )
    );
    const torsoRimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FF6B45'),
        wireframe: true,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
      })
    );
    const torsoRimMesh = new THREE.Mesh(torsoRimGeo, torsoRimMat);
    torsoRimMesh.position.z = (MAXBOT_GRID_SPEC.torso.depth * 0.46) * U;
    torsoGroup.add(torsoRimMesh);

    // Chest screen 32 x 18, dark, with three vertical lights: coral #FF6B45, pink #F9B8DE, mint #4FE0A6
    const chestScreenGeo = trackGeo(
      createRoundedBoxGeometry(
        MAXBOT_GRID_SPEC.torso.chestScreen.width * U,
        MAXBOT_GRID_SPEC.torso.chestScreen.height * U,
        3 * U,
        5 * U
      )
    );
    const chestScreenMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#07051A'),
        roughness: 0.15,
        metalness: 0.3,
      })
    );
    const chestScreenMesh = new THREE.Mesh(chestScreenGeo, chestScreenMat);
    chestScreenMesh.position.set(0, 0, (MAXBOT_GRID_SPEC.torso.depth * 0.5) * U);
    torsoGroup.add(chestScreenMesh);

    const chestLightGeo = trackGeo(new THREE.CapsuleGeometry(2.2 * U, 6.5 * U, 4, 8));
    const chestLightMats = MAXBOT_GRID_SPEC.torso.chestScreen.lights.map((hex) =>
      trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(hex),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    const chestLightMeshes = chestLightMats.map((mat, idx) => {
      const m = new THREE.Mesh(chestLightGeo, mat);
      m.position.set((idx - 1) * 8.5 * U, 0, (MAXBOT_GRID_SPEC.torso.depth * 0.5 + 1.8) * U);
      torsoGroup.add(m);
      return m;
    });

    // 3. NECK (short ribbed chrome cylinder)
    const neckGroup = new THREE.Group();
    neckGroup.position.set(0, 71 * U, 0);
    maxBotBodyGroup.add(neckGroup);

    const neckCylGeo = trackGeo(new THREE.CylinderGeometry(7.5 * U, 8.5 * U, 9 * U, 16));
    const neckMesh = new THREE.Mesh(neckCylGeo, chromeMat);
    neckGroup.add(neckMesh);
    for (let r = -1; r <= 1; r++) {
      const ribGeo = trackGeo(new THREE.TorusGeometry(8.2 * U, 1.1 * U, 6, 18));
      const ribMesh = new THREE.Mesh(ribGeo, chromeMat);
      ribMesh.rotation.x = Math.PI / 2;
      ribMesh.position.y = r * 2.5 * U;
      neckGroup.add(ribMesh);
    }

    // 4. ARMS (chrome ball shoulders, 2-segment indigo tube arms, chrome elbow ball, coral cuff ball, pink mitten hands with 3 fingers + thumb)
    const createArmAssembly = (sideSign: -1 | 1) => {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(sideSign * 31 * U, 60 * U, 0);
      maxBotBodyGroup.add(shoulderPivot);

      const shoulderBallGeo = trackGeo(new THREE.SphereGeometry(6.5 * U, 14, 14));
      shoulderPivot.add(new THREE.Mesh(shoulderBallGeo, chromeMat));

      const upperArmGeo = trackGeo(new THREE.CylinderGeometry(4.2 * U, 4.2 * U, 16 * U, 12));
      const upperArmMesh = new THREE.Mesh(upperArmGeo, indigoLimbMat);
      upperArmMesh.position.y = -9 * U;
      shoulderPivot.add(upperArmMesh);

      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -18 * U, 0);
      shoulderPivot.add(elbowPivot);

      const elbowBallGeo = trackGeo(new THREE.SphereGeometry(5.2 * U, 12, 12));
      elbowPivot.add(new THREE.Mesh(elbowBallGeo, chromeMat));

      const foreArmGeo = trackGeo(new THREE.CylinderGeometry(4.0 * U, 3.8 * U, 15 * U, 12));
      const foreArmMesh = new THREE.Mesh(foreArmGeo, indigoLimbMat);
      foreArmMesh.position.y = -8.5 * U;
      elbowPivot.add(foreArmMesh);

      // Coral cuff ball at the wrist
      const wristCuffGeo = trackGeo(new THREE.SphereGeometry(5.4 * U, 12, 12));
      const wristCuffMesh = new THREE.Mesh(wristCuffGeo, coralBootMat);
      wristCuffMesh.position.y = -16.5 * U;
      elbowPivot.add(wristCuffMesh);

      // Pink mitten hand with three fingers and a thumb
      const handGroup = new THREE.Group();
      handGroup.position.y = -22 * U;
      elbowPivot.add(handGroup);

      const palmGeo = trackGeo(new THREE.SphereGeometry(5.5 * U, 12, 12));
      handGroup.add(new THREE.Mesh(palmGeo, pinkPodMat));

      const fingerGeo = trackGeo(new THREE.CapsuleGeometry(1.5 * U, 4.2 * U, 4, 8));
      for (let f = -1; f <= 1; f++) {
        const fingerMesh = new THREE.Mesh(fingerGeo, pinkPodMat);
        fingerMesh.position.set(f * 2.6 * U, -4.5 * U, 0.8 * U);
        handGroup.add(fingerMesh);
      }
      const thumbMesh = new THREE.Mesh(fingerGeo, pinkPodMat);
      thumbMesh.position.set(-sideSign * 4.8 * U, -1.5 * U, 2.2 * U);
      thumbMesh.rotation.z = sideSign * 0.55;
      handGroup.add(thumbMesh);

      return { shoulderPivot, elbowPivot };
    };

    const leftArm = createArmAssembly(-1);
    const rightArm = createArmAssembly(1);

    // 5. HEAD (wide rounded box 84 w x 60 h, corner radius 26, violet shell + coral rim)
    const headPivotGroup = new THREE.Group();
    headPivotGroup.position.set(0, 104 * U, 0);
    maxBotBodyGroup.add(headPivotGroup);

    const headGeo = trackGeo(
      createRoundedBoxGeometry(
        MAXBOT_GRID_SPEC.head.width * U,
        MAXBOT_GRID_SPEC.head.height * U,
        MAXBOT_GRID_SPEC.head.depth * U,
        MAXBOT_GRID_SPEC.head.cornerRadius * U
      )
    );
    const headMesh = new THREE.Mesh(headGeo, violetShellMat);
    headPivotGroup.add(headMesh);

    // Fresnel cyan/magenta holographic projection rim around head
    const headRimGeo = trackGeo(
      createRoundedBoxGeometry(
        (MAXBOT_GRID_SPEC.head.width + 2.6) * U,
        (MAXBOT_GRID_SPEC.head.height + 2.6) * U,
        3 * U,
        MAXBOT_GRID_SPEC.head.cornerRadius * U
      )
    );
    const headRimMesh = new THREE.Mesh(headRimGeo, coralRimMat);
    headRimMesh.position.z = (MAXBOT_GRID_SPEC.head.depth * 0.45) * U;
    headPivotGroup.add(headRimMesh);

    // 6. VISOR (dark glass panel inset on the face, 60 x 36, radius 14, with diagonal reflection)
    const visorZ = (MAXBOT_GRID_SPEC.head.depth * 0.5 + 0.6) * U;
    const visorGeo = trackGeo(
      createRoundedBoxGeometry(
        MAXBOT_GRID_SPEC.visor.width * U,
        MAXBOT_GRID_SPEC.visor.height * U,
        3.5 * U,
        MAXBOT_GRID_SPEC.visor.cornerRadius * U
      )
    );
    const visorMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#0A0838'),
        emissive: new THREE.Color('#25217E'),
        emissiveIntensity: 0.4,
        roughness: 0.08,
        metalness: 0.2,
        clearcoat: 1,
        transparent: true,
        opacity: 0.94,
      })
    );
    const visorMesh = new THREE.Mesh(visorGeo, visorMat);
    visorMesh.position.set(0, -1 * U, visorZ);
    headPivotGroup.add(visorMesh);

    // Faint diagonal glass reflection across visor
    const reflectionGeo = trackGeo(new THREE.PlaneGeometry(4.5 * U, 26 * U));
    const reflectionMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const reflectionMesh = new THREE.Mesh(reflectionGeo, reflectionMat);
    reflectionMesh.rotation.z = -0.55;
    reflectionMesh.position.set(-14 * U, 2 * U, visorZ + 2.2 * U);
    headPivotGroup.add(reflectionMesh);

    // 7. EYES (two glowing oval eyes, 12 w x 14 h, 24 apart, coral-orange with dark pupil & white catch-light)
    const eyeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FF7A4D'),
      })
    );
    const pupilMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(MAXBOT_GRID_SPEC.eyes.pupilHex),
      })
    );
    const catchLightMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );

    const createEyeAssembly = (sideSign: -1 | 1) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(
        sideSign * (MAXBOT_GRID_SPEC.eyes.spacing * 0.5) * U,
        2.5 * U,
        visorZ + 2.2 * U
      );

      const ovalGeo = trackGeo(new THREE.SphereGeometry(6 * U, 16, 16));
      ovalGeo.scale(1.0, 14 / 12, 0.35);
      eyeGroup.add(new THREE.Mesh(ovalGeo, eyeMat));

      const pupilGeo = trackGeo(new THREE.SphereGeometry(2.6 * U, 12, 12));
      pupilGeo.scale(1, 1.1, 0.35);
      const pupilMesh = new THREE.Mesh(pupilGeo, pupilMat);
      pupilMesh.position.set(0, -0.5 * U, 1.6 * U);
      eyeGroup.add(pupilMesh);

      const catchGeo = trackGeo(new THREE.SphereGeometry(1.4 * U, 10, 10));
      const catchMesh = new THREE.Mesh(catchGeo, catchLightMat);
      catchMesh.position.set(1.8 * U, 2.2 * U, 2.1 * U);
      eyeGroup.add(catchMesh);

      headPivotGroup.add(eyeGroup);
      return eyeGroup;
    };

    const leftEyeGroup = createEyeAssembly(-1);
    const rightEyeGroup = createEyeAssembly(1);

    // 8. MOUTH AND CHEEKS (small pink smile #F9B8DE under the eyes, soft pink blush on each cheek)
    const smileGeo = trackGeo(new THREE.TorusGeometry(5.2 * U, 1.1 * U, 8, 20, Math.PI));
    const smileMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(MAXBOT_GRID_SPEC.mouthAndCheeks.smileHex),
      })
    );
    const smileMesh = new THREE.Mesh(smileGeo, smileMat);
    smileMesh.rotation.z = Math.PI;
    smileMesh.position.set(0, -5.5 * U, visorZ + 2.3 * U);
    headPivotGroup.add(smileMesh);

    const blushGeo = trackGeo(new THREE.CircleGeometry(4.2 * U, 16));
    const blushMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(MAXBOT_GRID_SPEC.mouthAndCheeks.blushHex),
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
      })
    );
    [-1, 1].forEach((sideSign) => {
      const blushMesh = new THREE.Mesh(blushGeo, blushMat);
      blushMesh.position.set(sideSign * 19.5 * U, -6.2 * U, visorZ + 2.2 * U);
      headPivotGroup.add(blushMesh);
    });

    // 9. EARS (pink capsule pod on each side of the head, 14 x 26 with 4 vent lines)
    const earGeo = trackGeo(new THREE.CapsuleGeometry(7 * U, 12 * U, 8, 16));
    const ventGeo = trackGeo(new THREE.BoxGeometry(2.2 * U, 1.2 * U, 9 * U));
    const ventMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#B9649A') }));

    [-1, 1].forEach((sideSign) => {
      const earGroup = new THREE.Group();
      earGroup.position.set(sideSign * (MAXBOT_GRID_SPEC.head.width * 0.5 + 5) * U, 0, 0);
      earGroup.add(new THREE.Mesh(earGeo, pinkPodMat));

      for (let v = 0; v < MAXBOT_GRID_SPEC.ears.ventLines; v++) {
        const ventMesh = new THREE.Mesh(ventGeo, ventMat);
        ventMesh.position.set(sideSign * 6.2 * U, (v - 1.5) * 4.2 * U, 0);
        earGroup.add(ventMesh);
      }
      headPivotGroup.add(earGroup);
    });

    // 10. ANTENNA (short springy zig-zag coil on top of the head ending in a glowing coral "X" bulb with a halo)
    const antennaPivotGroup = new THREE.Group();
    antennaPivotGroup.position.set(0, (MAXBOT_GRID_SPEC.head.height * 0.5) * U, 0);
    headPivotGroup.add(antennaPivotGroup);

    const zigZagPoints = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-4 * U, 5 * U, 0),
      new THREE.Vector3(4 * U, 10 * U, 0),
      new THREE.Vector3(-3 * U, 15 * U, 0),
      new THREE.Vector3(0, 20 * U, 0),
    ];
    const coilCurve = new THREE.CatmullRomCurve3(zigZagPoints);
    const coilGeo = trackGeo(new THREE.TubeGeometry(coilCurve, 20, 1.6 * U, 8, false));
    antennaPivotGroup.add(new THREE.Mesh(coilGeo, chromeMat));

    // Glowing coral "X" bulb (the xuMax X) with a halo
    const xBulbGroup = new THREE.Group();
    xBulbGroup.position.set(0, 24 * U, 0);
    antennaPivotGroup.add(xBulbGroup);

    const xBarGeo = trackGeo(new THREE.CapsuleGeometry(2.1 * U, 9.5 * U, 6, 10));
    const xBarMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FF6B45'),
      })
    );
    const xBarA = new THREE.Mesh(xBarGeo, xBarMat);
    xBarA.rotation.z = Math.PI / 4;
    const xBarB = new THREE.Mesh(xBarGeo, xBarMat);
    xBarB.rotation.z = -Math.PI / 4;
    xBulbGroup.add(xBarA);
    xBulbGroup.add(xBarB);

    const xHaloGeo = trackGeo(new THREE.SphereGeometry(8.5 * U, 14, 14));
    const xHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FF6B45'),
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    xBulbGroup.add(new THREE.Mesh(xHaloGeo, xHaloMat));

    // =========================================================================
    // F. RESIZE OBSERVER, INTERSECTION OBSERVER & ON-DEMAND RENDER LOOP
    // =========================================================================
    let isUnmounted = false;
    let isStageVisible = true;
    let rafId: number | null = null;
    let pendingFenceTimerId: number | null = null;
    let frameCount = 0;

    const updateRendererSize = () => {
      if (isUnmounted || !container) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(150, Math.round(rect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(computeCappedDpr());
      renderer.setSize(w, h, false);
    };

    updateRendererSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateRendererSize();
        wakeRenderLoop();
      });
      resizeObserver.observe(container);
    }

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            isStageVisible = entry.isIntersecting || entry.intersectionRatio > 0;
            if (isStageVisible) {
              wakeRenderLoop();
            }
          }
        },
        { threshold: 0.01 }
      );
      intersectionObserver.observe(container);
    }

    // Software WebGL GPU fence pacer so SwiftShader never queues backlogged frames
    const afterDraw = (nextFn: () => void) => {
      if (isUnmounted) return;
      if (isSoftwareGl && typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const pollFence = () => {
          if (isUnmounted) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          if (!sync) {
            nextFn();
            return;
          }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.CONDITION_SATISFIED || status === gl.ALREADY_SIGNALED) {
            gl.deleteSync(sync);
            nextFn();
          } else {
            pendingFenceTimerId = window.setTimeout(pollFence, 12);
          }
        };
        pendingFenceTimerId = window.setTimeout(pollFence, 8);
      } else {
        nextFn();
      }
    };

    const tempProjVec = new THREE.Vector3();
    const tempTargetVec = new THREE.Vector3();

    const renderSingleFrame = (nowMs: number) => {
      if (isUnmounted) return;
      frameCount += 1;
      const props = livePropsRef.current;
      const pState = pointerStateRef.current;

      // 1. Update Stage Tilt Spring
      const pointerRecentlyMoved = nowMs - pState.lastMoveTimeMs < 650;
      const tiltTarget = computeAuroraStageTilt3D(
        pState.normX,
        pState.normY,
        pState.isInside || pState.isTouchDragging,
        nowMs,
        props.prefersReducedMotion
      );
      const springRes = stepAuroraStageTiltSpring(
        pState.currentRotXDeg,
        pState.currentRotYDeg,
        tiltTarget.targetRotXDeg,
        tiltTarget.targetRotYDeg,
        0.08
      );
      pState.currentRotXDeg = springRes.rotXDeg;
      pState.currentRotYDeg = springRes.rotYDeg;

      const rotXRad = THREE.MathUtils.degToRad(springRes.rotXDeg);
      const rotYRad = THREE.MathUtils.degToRad(springRes.rotYDeg);
      stageTiltGroup.rotation.x = rotXRad;
      stageTiltGroup.rotation.y = rotYRad;

      // Depth parallax: near objects move slightly more than far objects
      nearParallaxGroup.position.x = rotYRad * 0.28;
      nearParallaxGroup.position.y = -rotXRad * 0.22;
      farParallaxGroup.position.x = -rotYRad * 0.18;
      farParallaxGroup.position.y = rotXRad * 0.14;

      // 2. Update Central Disc Album Art Texture & Concentric 3D Rings
      const activeArtTex = getOrLoadSharedAlbumTexture(
        props.resolvedArtworkUrl || props.track.artworkUrl || ''
      );
      if (centerArtMat.map !== activeArtTex) {
        centerArtMat.map = activeArtTex;
        centerArtMat.needsUpdate = true;
      }

      const primaryCol = new THREE.Color(props.primaryHex || '#00E5FF');
      const secondaryCol = new THREE.Color(props.secondaryHex || '#FF2E88');
      outerRimMat.color.copy(primaryCol);
      centerRimMat.color.copy(primaryCol);

      const dtSec = 0.016;
      const spinMult = props.isTimeShearActive ? -3.2 : props.isPlaying ? 1 : 0;
      if (spinMult !== 0 && !props.prefersReducedMotion) {
        centerArtMesh.rotation.z -= dtSec * 0.75 * spinMult;
        ringObjects.forEach((rObj) => {
          rObj.points.rotation.z += dtSec * rObj.speedRadPerSec * rObj.directionSign * spinMult;
        });
      }

      // Subtle holographic flicker on rings
      const flicker = props.prefersReducedMotion ? 1 : 0.94 + Math.sin(nowMs * 0.017) * 0.06;
      baseDiscMat.opacity = (props.isPlaying ? 0.76 : 0.56) * flicker;

      // 3. Update 3D Laser Tonearm Contact Point, Volumetric Beam & Sparks
      const currentTimeSec = playbackClockStore.getCurrentTimeSec();
      const durationSec = Math.max(1, props.track.durationSec || playbackClockStore.getDurationSec() || 180);
      const progress01 = Math.max(0, Math.min(1, currentTimeSec / durationSec));
      const contact = computeAuroraLaserContactPoint(progress01, props.isPlaying, DISC_RADIUS);

      contactPointGroup.position.set(contact.contactX, contact.contactZ, 0.025 + contact.liftY);
      activeTraceRingMesh.scale.setScalar(contact.radiusNorm * DISC_RADIUS);
      activeTraceRingMat.opacity = props.isPlaying ? 0.65 * flicker : 0.18;

      // Aim volumetric beam from floating emitter head to the world position of the contact point
      discRootGroup.updateMatrixWorld(true);
      contactPointGroup.getWorldPosition(tempTargetVec);
      stageTiltGroup.worldToLocal(tempTargetVec);

      const beamDist = EMITTER_POS.distanceTo(tempTargetVec);
      beamPivotGroup.lookAt(
        stageTiltGroup.localToWorld(tempTargetVec.clone())
      );
      beamCoreMesh.scale.set(1, 1, beamDist);
      beamConeMesh.scale.set(1, 1, beamDist);
      beamCoreMat.opacity = contact.beamCoreOpacity * flicker;
      beamConeMat.opacity = contact.beamConeOpacity * flicker;
      contactHotspotMat.opacity = props.isPlaying ? 0.96 : 0.3;
      contactGlowMat.opacity = props.isPlaying ? 0.55 : 0.15;

      // Animate contact sparks
      sparkPoints.visible = props.isPlaying && !props.isBatterySaver;
      if (sparkPoints.visible) {
        const sAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < sparkCount; i++) {
          const phase = ((nowMs * 0.0022 + i * 0.17) % 1);
          const ang = i * 2.39996;
          const r = phase * 0.24;
          sAttr.setXYZ(
            i,
            Math.cos(ang) * r,
            Math.sin(ang) * r,
            phase * 0.22
          );
        }
        sAttr.needsUpdate = true;
      }

      // 4. Update Floor Scanline & Drifting Dust
      if (props.isPlaying && !props.prefersReducedMotion && !props.isBatterySaver) {
        const sweepT = (nowMs * 0.00022) % 1;
        scanlineMesh.position.z = -3.2 + Math.sin(sweepT * Math.PI * 2) * 2.8;
        scanlineMat.opacity = 0.25 + Math.abs(Math.sin(sweepT * Math.PI * 2)) * 0.38;
        dustPoints.visible = true;
        dustPoints.rotation.y = nowMs * 0.00004;
      } else {
        dustPoints.visible = !props.isBatterySaver;
      }

      // 5. Update 12 (or 8) Floating Playlist Orbs & Projected DOM Buttons
      const trackList =
        props.playlistTracks && props.playlistTracks.length > 0
          ? props.playlistTracks
          : props.track && props.track.id !== 'standby-empty'
            ? [props.track]
            : [];
      const orbSnapshots = computeAuroraOrbitTrackOrbs(
        trackList,
        props.track.id,
        props.isCompactViewport,
        props.isPlaying && !props.prefersReducedMotion ? nowMs : 0,
        props.isBatterySaver
      );

      const flyIn = flyInStateRef.current;
      let isOrbFlyingIn = false;
      let currentFlash01 = 0;

      if (flyIn && flyIn.active) {
        const elapsed = nowMs - flyIn.startTimeMs;
        const flyProgress = Math.min(1, elapsed / Math.max(120, flyIn.durationMs));
        const flyPose = computeAuroraOrbFlyInTrajectory(flyIn.startPos, flyProgress);
        isOrbFlyingIn = !flyPose.isComplete;
        currentFlash01 = flyPose.discFlash01;

        flyingOrbGroup.visible = !flyPose.isComplete;
        flyingOrbGroup.position.set(flyPose.x, flyPose.y, flyPose.z);
        flyingOrbGroup.scale.setScalar(flyPose.scale);
        const flyTex = getOrLoadSharedAlbumTexture(flyIn.artworkUrl);
        if (flyingArtMat.map !== flyTex) {
          flyingArtMat.map = flyTex;
          flyingArtMat.needsUpdate = true;
        }

        if (flyPose.isComplete) {
          flyIn.active = false;
          flyingOrbGroup.visible = false;
        }
      } else {
        flyingOrbGroup.visible = false;
      }

      discFlashMat.opacity = currentFlash01 * 0.72;
      discFlashMesh.scale.setScalar(0.5 + currentFlash01 * 0.65);

      const activeHoverSlot =
        props.hoveredOrbSlot !== null ? props.hoveredOrbSlot : props.tappedOrbSlot;

      for (let i = 0; i < MAX_ORBS; i++) {
        const poolItem = orbPool[i];
        const desc = orbSnapshots[i];
        const btnEl = orbButtonsRef.current[i];

        if (!desc) {
          poolItem.group.visible = false;
          if (btnEl) {
            btnEl.style.display = 'none';
          }
          continue;
        }

        const isHiddenByFlyIn = Boolean(
          flyIn && flyIn.active && flyIn.orbSlotIndex === i
        );
        poolItem.group.visible = !isHiddenByFlyIn;
        poolItem.group.position.set(desc.baseX, desc.baseY, desc.baseZ);

        const isHighlighted = activeHoverSlot === i;
        const targetScale = isHighlighted ? 1.34 : 1.0;
        poolItem.group.scale.setScalar(targetScale);

        const orbTex = getOrLoadSharedAlbumTexture(desc.artworkUrl);
        if (poolItem.artMat.map !== orbTex) {
          poolItem.artMat.map = orbTex;
          poolItem.artMat.needsUpdate = true;
        }
        poolItem.rimMat.color.set(desc.rimHex);
        poolItem.rimMat.opacity = isHighlighted ? 1.0 : 0.85;
        poolItem.shellMat.opacity = isHighlighted ? 0.52 : 0.32;

        // Project 3D orb center to 2D screen coordinates for the accessible button overlay
        if (btnEl) {
          poolItem.group.getWorldPosition(tempProjVec);
          tempProjVec.project(camera);
          const xPct = (tempProjVec.x * 0.5 + 0.5) * 100;
          const yPct = (-tempProjVec.y * 0.5 + 0.5) * 100;
          btnEl.style.display = 'block';
          btnEl.style.transform = `translate3d(-50%, -50%, 0) scale(${isHighlighted ? 1.25 : 1})`;
          btnEl.style.left = `${xPct.toFixed(2)}%`;
          btnEl.style.top = `${yPct.toFixed(2)}%`;

          if (isHighlighted && orbTooltipRef.current) {
            orbTooltipRef.current.style.left = `${Math.max(14, Math.min(86, xPct)).toFixed(2)}%`;
            orbTooltipRef.current.style.top = `${Math.max(12, yPct - 11).toFixed(2)}%`;
          }
        }
      }

      // 6. Update MaxBot 3D Dancer (half frame rate in Battery Saver)
      const shouldStepMaxBot = !props.isBatterySaver || frameCount % 2 === 0;
      if (shouldStepMaxBot) {
        const vu = props.isPlaying ? retroAudio.getVuLevels() : { left: 0.15, right: 0.15 };
        const audioLevel01 = Math.min(1, (vu.left + vu.right) * 0.65 + 0.25);
        const pose = computeMaxBot3DPose({
          timeMs: nowMs,
          bpm: 122,
          audioLevel01,
          isPlaying: props.isPlaying,
          pointerNormX: pState.normX,
          pointerNormY: pState.normY,
          isOrbFlyingIn,
          interactionBoost: props.dancerBoostActive,
        });

        const glitchOffsetX = pose.glitchFrame && !props.prefersReducedMotion ? 0.045 : 0;
        maxBotBodyGroup.position.set(pose.sideStepX + glitchOffsetX, pose.bounceY, 0);
        maxBotBodyGroup.rotation.set(0, pose.bodyRotationYRad, pose.bodyTiltZRad);

        headPivotGroup.rotation.set(pose.headBobPitchRad, pose.headYawRad, 0);
        antennaPivotGroup.rotation.z = pose.antennaWobbleRad;

        leftArm.shoulderPivot.rotation.set(pose.leftShoulderPitchRad, 0, pose.leftShoulderRollRad);
        leftArm.elbowPivot.rotation.x = pose.leftElbowPitchRad;

        rightArm.shoulderPivot.rotation.set(
          pose.rightShoulderPitchRad,
          0,
          pose.rightShoulderRollRad
        );
        rightArm.elbowPivot.rotation.x = pose.rightElbowPitchRad;

        leftLegGroup.rotation.x = pose.leftLegWalkRad;
        rightLegGroup.rotation.x = pose.rightLegWalkRad;

        // Blink & happy squint on big beats
        const eyeScaleY = pose.isBlinking ? 0.12 : Math.max(0.38, 1 - pose.eyeSquint01 * 0.52);
        leftEyeGroup.scale.y = eyeScaleY;
        rightEyeGroup.scale.y = eyeScaleY;

        // Chest lights sequential beat pulse
        chestLightMeshes.forEach((mesh, idx) => {
          const intensity = pose.chestLights[idx] ?? 0.5;
          mesh.scale.setScalar(0.85 + intensity * 0.3);
          chestLightMats[idx].opacity = 0.4 + intensity * 0.6;
        });

        // Ascending scanlines on MaxBot's hologram projection
        const scanA = ((nowMs * 0.00055) % 1) * 1.55;
        const scanB = (((nowMs * 0.00055) + 0.5) % 1) * 1.55;
        maxBotScanRingA.position.y = scanA;
        maxBotScanRingB.position.y = scanB;
      }

      renderer.render(scene, camera);

      // Determine whether the render loop needs another frame (On-Demand Rendering)
      const needsNextFrame =
        !props.isDocumentHidden &&
        isStageVisible &&
        (props.isPlaying ||
          !springRes.isSettled ||
          pointerRecentlyMoved ||
          pState.isTouchDragging ||
          isOrbFlyingIn ||
          props.isTimeShearActive ||
          props.dancerBoostActive);

      if (needsNextFrame) {
        afterDraw(() => {
          if (!isUnmounted && rafId === null) {
            rafId = requestAnimationFrame(tickFrame);
          }
        });
      }
    };

    const tickFrame = (nowMs: number) => {
      rafId = null;
      renderSingleFrame(nowMs);
    };

    const wakeRenderLoop = () => {
      if (isUnmounted || livePropsRef.current.isDocumentHidden || !isStageVisible) return;
      if (rafId === null) {
        rafId = requestAnimationFrame(tickFrame);
      }
    };

    wakeRenderLoopRef.current = wakeRenderLoop;
    // Render initial frame immediately
    renderSingleFrame(typeof performance !== 'undefined' ? performance.now() : Date.now());

    // 7. Complete cleanup on unmount (0 leaked geometries, materials, textures, or WebGL contexts)
    return () => {
      isUnmounted = true;
      wakeRenderLoopRef.current = () => {};

      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (pendingFenceTimerId !== null) {
        window.clearTimeout(pendingFenceTimerId);
        pendingFenceTimerId = null;
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (intersectionObserver) {
        intersectionObserver.disconnect();
        intersectionObserver = null;
      }

      geometriesToDispose.forEach((g) => {
        try {
          g.dispose();
        } catch {
          // ignore
        }
      });
      materialsToDispose.forEach((m) => {
        try {
          m.dispose();
        } catch {
          // ignore
        }
      });
      texturesToDispose.forEach((t) => {
        try {
          t.dispose();
        } catch {
          // ignore
        }
      });
      texturesToDispose.clear();

      try {
        renderer.dispose();
        renderer.forceContextLoss();
      } catch {
        // ignore
      }

      // Zero canvas dimensions so useThemeLifecycleGuard detects 0 active canvases
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [onWebGLUnavailable]);

  // Pointer & touch handlers for stage tilt (±12° X, ±16° Y)
  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const normY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;

    pointerStateRef.current.normX = Math.max(-1, Math.min(1, normX));
    pointerStateRef.current.normY = Math.max(-1, Math.min(1, normY));
    pointerStateRef.current.isInside = true;
    pointerStateRef.current.lastMoveTimeMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    wakeRenderLoopRef.current();
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      pointerStateRef.current.isTouchDragging = true;
      pointerStateRef.current.touchStartX = e.clientX;
      pointerStateRef.current.touchStartY = e.clientY;
      wakeRenderLoopRef.current();
    }
  }, []);

  const handlePointerLeaveOrUp = useCallback(() => {
    pointerStateRef.current.isInside = false;
    pointerStateRef.current.isTouchDragging = false;
    pointerStateRef.current.normX = 0;
    pointerStateRef.current.normY = 0;
    pointerStateRef.current.lastMoveTimeMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    wakeRenderLoopRef.current();
  }, []);

  const highlightedOrb =
    hoveredOrbSlot !== null
      ? activeOrbs[hoveredOrbSlot]
      : tappedOrbSlot !== null
        ? activeOrbs[tappedOrbSlot]
        : null;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerLeaveOrUp}
      onPointerLeave={handlePointerLeaveOrUp}
      className="relative w-full h-full flex items-center justify-center select-none overflow-hidden"
    >
      {/* Single WebGL Stage Canvas */}
      <canvas
        id="aurora-3d-stage-canvas"
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full z-10 block"
      />

      {/* Semantic & Layout-Synced DOM Anchors Preserving All Existing Element IDs */}
      <div
        id="aurora-holo-grid"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 bottom-0 h-[55%] z-0 opacity-0"
      >
        <div id="aurora-laser-scanline" className="w-full h-[2px]" />
      </div>

      {/* Centered Laser Player Disc Semantic Anchor (#aurora-holo-disc in exact horizontal center) */}
      <div
        id="aurora-holo-disc"
        data-track-phase="idle"
        className="pointer-events-none relative z-10 mx-auto w-[156px] h-[156px] sm:w-[200px] sm:h-[200px] lg:w-[238px] lg:h-[238px] rounded-full flex items-center justify-center shrink-0"
      >
        <div
          id="aurora-light-needle"
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 left-4 w-16 h-16 opacity-0"
        />
        <div
          id="aurora-needle-particles"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0"
        />
        <div
          id="aurora-rings-orbit-wrap"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full opacity-0"
        />
        <div
          id="vinyl-record-spinner"
          aria-hidden="true"
          className="pointer-events-none relative w-[36%] h-[36%] rounded-full flex items-center justify-center opacity-0"
        >
          <div id="vinyl-center-artwork" className="w-full h-full rounded-full" />
        </div>
      </div>

      {/* Keyboard-Focusable & Pointer-Interactive Overlay Buttons for the 12 (or 8) Floating 3D Track Orbs */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        {activeOrbs.map((orb, idx) => {
          const isHighlighted = hoveredOrbSlot === idx || tappedOrbSlot === idx;
          return (
            <button
              key={`orb-btn-${idx}`}
              id={`aurora-orbit-track-orb-${idx}`}
              ref={(el) => {
                orbButtonsRef.current[idx] = el;
              }}
              type="button"
              data-track-id={orb.trackId}
              data-rim-color={orb.rimHex}
              aria-label={`Play ${orb.title} by ${orb.artist}`}
              onMouseEnter={() => setHoveredOrbSlot(idx)}
              onMouseLeave={() => setHoveredOrbSlot((prev) => (prev === idx ? null : prev))}
              onFocus={() => setHoveredOrbSlot(idx)}
              onBlur={() => setHoveredOrbSlot((prev) => (prev === idx ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                // On touch devices: first tap highlights & shows holographic label, second tap or click plays
                if (
                  e.nativeEvent instanceof PointerEvent &&
                  e.nativeEvent.pointerType === 'touch' &&
                  tappedOrbSlot !== idx
                ) {
                  setTappedOrbSlot(idx);
                  return;
                }
                setTappedOrbSlot(null);
                setHoveredOrbSlot(null);
                triggerOrbFlyIn(idx, orb.trackId, orb.artworkUrl, true);
              }}
              style={{
                left: '50%',
                top: '50%',
                borderColor: isHighlighted ? orb.rimHex : 'transparent',
                boxShadow: isHighlighted ? `0 0 16px ${orb.rimHex}` : 'none',
              }}
              className="pointer-events-auto absolute w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-transparent border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer transition-shadow"
            />
          );
        })}

        {/* Floating Holographic Label Tooltip on Orb Hover / Tap */}
        {highlightedOrb && (
          <div
            ref={orbTooltipRef}
            id="aurora-orb-holo-label"
            role="status"
            style={{
              left: '50%',
              top: '22%',
              transform: 'translate3d(-50%, -100%, 0)',
              borderColor: highlightedOrb.rimHex,
              boxShadow: `0 0 22px ${highlightedOrb.rimHex}44, inset 0 1px 0 rgba(255,255,255,0.28)`,
            }}
            className="pointer-events-none absolute z-30 px-3 py-1.5 rounded-[10px] bg-[#05060F]/90 border text-center max-w-[210px]"
          >
            <p
              style={{ textShadow: `0 0 10px ${highlightedOrb.rimHex}` }}
              className="font-display text-[11.5px] font-medium tracking-[0.04em] text-[#EAF2FF] truncate leading-tight"
            >
              {highlightedOrb.title}
            </p>
            <p className="font-mono text-[9.5px] font-light tracking-[0.06em] text-[#00E5FF] truncate leading-tight mt-0.5">
              {highlightedOrb.artist}
            </p>
          </div>
        )}
      </div>

      {/* MaxBot 3D Dancer Interactive Wrapper (#aurora-pixel-neon-dancer) on Stage Floor Right of Disc */}
      <button
        id="aurora-pixel-neon-dancer"
        type="button"
        aria-label="MaxBot 3D Hologram Dancer — click for high-five groove boost"
        title="Click MaxBot for a beat-synced dance boost"
        data-dancer-active={isPlaying ? 'true' : 'false'}
        data-dancer-boost={dancerBoostActive ? 'true' : 'false'}
        onClick={(e) => {
          e.stopPropagation();
          onTriggerDancerBoost();
        }}
        className="pointer-events-auto absolute right-[13%] sm:right-[17%] lg:right-[19%] bottom-2 z-20 w-[74px] h-[112px] sm:w-[92px] sm:h-[138px] rounded-[16px] bg-transparent border border-transparent hover:border-[#00E5FF]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer flex flex-col items-center justify-end pb-1 group"
      >
        <span className="px-1.5 py-[1px] rounded-full bg-[#05060F]/80 border border-[#00E5FF]/40 font-mono text-[7.5px] uppercase tracking-[0.16em] text-[#00E5FF] opacity-75 group-hover:opacity-100 transition-opacity shadow-[0_0_10px_rgba(0,229,255,0.35)]">
          MAXBOT
        </span>
      </button>
    </div>
  );
};

export default AuroraHoloScene3D;
