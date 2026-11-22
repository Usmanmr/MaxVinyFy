import React, { useEffect, useRef, useState } from 'react';
import {
  buildYouTubeCandidateQueue,
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from '../utils/youtubePlayer';
import { playbackClockStore } from '../utils/playbackStore';
import { batterySaverStore } from '../utils/batterySaver';

export interface YouTubeVideoSlotConfig {
  id: string;
  slotEl: HTMLElement | null;
  candidateQueue: string[];
  isVisible: boolean;
  isPlaying: boolean;
  muted: boolean;
  volumePct: number;
  isFullscreen?: boolean;
  scale?: number;
  borderRadius?: string;
  zIndex?: number;
  tintOverlayRgba?: string;
  scanlinesActive?: boolean;
  seekEvent?: { timeSec: number; nonce: number };
  trackTitle?: string;
  onAllCandidatesFailed?: () => void;
  onPlaybackReadyOrPlaying?: () => void;
}

type SlotListener = () => void;

class YouTubePortalRegistry {
  private slots = new Map<string, YouTubeVideoSlotConfig>();
  private order: string[] = [];
  private listeners = new Set<SlotListener>();

  public upsertSlot(config: YouTubeVideoSlotConfig) {
    const existed = this.slots.has(config.id);
    this.slots.set(config.id, config);
    if (!existed) {
      this.order.push(config.id);
    }
    this.emit();
  }

  public removeSlot(id: string) {
    if (!this.slots.has(id)) return;
    this.slots.delete(id);
    this.order = this.order.filter((item) => item !== id);
    this.emit();
  }

  public getActiveSlot(): YouTubeVideoSlotConfig | null {
    // Prefer fullscreen slot first, otherwise most recently registered visible slot
    for (let i = this.order.length - 1; i >= 0; i--) {
      const slot = this.slots.get(this.order[i]);
      if (slot && slot.isFullscreen && slot.isVisible && slot.slotEl) {
        return slot;
      }
    }
    for (let i = this.order.length - 1; i >= 0; i--) {
      const slot = this.slots.get(this.order[i]);
      if (slot && slot.isVisible && slot.slotEl) {
        return slot;
      }
    }
    // Fall back to any registered slot (even if paused/hidden) to retain metadata/paused context
    for (let i = this.order.length - 1; i >= 0; i--) {
      const slot = this.slots.get(this.order[i]);
      if (slot) return slot;
    }
    return null;
  }

  public subscribe(fn: SlotListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }
}

export const youtubePortalRegistry = new YouTubePortalRegistry();

let nextSlotSeq = 0;

export function useYouTubeVideoSlot(
  config: Omit<YouTubeVideoSlotConfig, 'id' | 'slotEl'> & { enabled: boolean }
): React.RefObject<HTMLDivElement | null> {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const idRef = useRef<string>('');
  if (!idRef.current) {
    nextSlotSeq += 1;
    idRef.current = `yt-slot-${nextSlotSeq}`;
  }

  const onFailRef = useRef(config.onAllCandidatesFailed);
  const onReadyRef = useRef(config.onPlaybackReadyOrPlaying);
  onFailRef.current = config.onAllCandidatesFailed;
  onReadyRef.current = config.onPlaybackReadyOrPlaying;

  const queueKey = config.candidateQueue.join('|');
  const seekNonce = config.seekEvent?.nonce ?? 0;
  const seekTimeSec = config.seekEvent?.timeSec ?? 0;

  useEffect(() => {
    const slotId = idRef.current;
    if (!config.enabled || !slotRef.current) {
      youtubePortalRegistry.removeSlot(slotId);
      return;
    }

    youtubePortalRegistry.upsertSlot({
      id: slotId,
      slotEl: slotRef.current,
      candidateQueue: config.candidateQueue,
      isVisible: config.isVisible,
      isPlaying: config.isPlaying,
      muted: config.muted,
      volumePct: config.volumePct,
      isFullscreen: config.isFullscreen,
      scale: config.scale,
      borderRadius: config.borderRadius,
      zIndex: config.zIndex,
      tintOverlayRgba: config.tintOverlayRgba,
      scanlinesActive: config.scanlinesActive,
      seekEvent: config.seekEvent,
      trackTitle: config.trackTitle,
      onAllCandidatesFailed: () => onFailRef.current?.(),
      onPlaybackReadyOrPlaying: () => onReadyRef.current?.(),
    });
  }, [
    config.enabled,
    queueKey,
    config.isVisible,
    config.isPlaying,
    config.muted,
    config.volumePct,
    config.isFullscreen,
    config.scale,
    config.borderRadius,
    config.zIndex,
    config.tintOverlayRgba,
    config.scanlinesActive,
    seekNonce,
    seekTimeSec,
    config.trackTitle,
  ]);

  useEffect(() => {
    const slotId = idRef.current;
    return () => {
      youtubePortalRegistry.removeSlot(slotId);
    };
  }, []);

  return slotRef;
}

export const GlobalYouTubePortal: React.FC = () => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountNodeHostRef = useRef<HTMLDivElement | null>(null);
  const scaleWrapRef = useRef<HTMLDivElement | null>(null);

  const [activeSlot, setActiveSlot] = useState<YouTubeVideoSlotConfig | null>(() =>
    youtubePortalRegistry.getActiveSlot()
  );

  const playerRef = useRef<YTPlayerInstance | null>(null);
  const isPlayerReadyRef = useRef(false);
  const isMountedRef = useRef(true);
  const loadedVideoIdRef = useRef<string>('');
  const pendingVideoIdRef = useRef<string | null>(null);
  const lastTitleRef = useRef<string>('MaxYoutify Video Player');
  const lastRectWidthRef = useRef<number>(360);

  const [candidateIdx, setCandidateIdx] = useState(0);
  const [allFailed, setAllFailed] = useState(false);
  const [hasPlayedForCurrentVideo, setHasPlayedForCurrentVideo] = useState(false);

  const candidateQueue = activeSlot?.candidateQueue ?? [];
  const queueKey = candidateQueue.join('|');
  const activeVideoId = candidateQueue[candidateIdx] || '';

  // Reset hasPlayedForCurrentVideo when activeVideoId changes
  useEffect(() => {
    setHasPlayedForCurrentVideo(false);
  }, [activeVideoId]);

  const activeSlotRef = useRef(activeSlot);
  activeSlotRef.current = activeSlot;
  const activeVideoIdRef = useRef(activeVideoId);
  activeVideoIdRef.current = activeVideoId;

  const stallTimerRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const safetyRevealTimerRef = useRef<number | null>(null);

  const clearSafetyRevealTimer = () => {
    if (safetyRevealTimerRef.current !== null) {
      window.clearTimeout(safetyRevealTimerRef.current);
      safetyRevealTimerRef.current = null;
    }
  };

  // 2.5s safety reveal guard + immediate getPlayerState() check when slot opens
  useEffect(() => {
    clearSafetyRevealTimer();
    if (!activeSlot || !activeSlot.isVisible || !activeVideoId || allFailed) {
      return;
    }

    const p = playerRef.current;
    if (p && isPlayerReadyRef.current) {
      try {
        const state = p.getPlayerState?.();
        if (
          state === 1 ||
          state === 2 ||
          state === 3 ||
          state === 5 ||
          loadedVideoIdRef.current === activeVideoId
        ) {
          setHasPlayedForCurrentVideo(true);
        }
      } catch {
        // ignore
      }
    }

    safetyRevealTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setHasPlayedForCurrentVideo(true);
      }
    }, 2500);

    return () => {
      clearSafetyRevealTimer();
    };
  }, [activeSlot?.id, activeSlot?.isVisible, activeVideoId, allFailed]);

  useEffect(() => {
    isMountedRef.current = true;
    const unsubscribe = youtubePortalRegistry.subscribe(() => {
      setActiveSlot(youtubePortalRegistry.getActiveSlot());
    });
    return () => {
      isMountedRef.current = false;
      unsubscribe();
    };
  }, []);

  // Reset candidate cursor when queue changes
  useEffect(() => {
    setCandidateIdx(0);
    setAllFailed(candidateQueue.length === 0);
  }, [queueKey, candidateQueue.length]);

  const clearStallTimer = () => {
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  };

  const applyQualityCap = (player: YTPlayerInstance | null) => {
    if (!player?.setPlaybackQuality) return;
    const slot = activeSlotRef.current;
    const isFullscreen = Boolean(slot?.isFullscreen);
    const isBatterySaver = batterySaverStore.getSnapshot().enabled;
    const suggested = isFullscreen
      ? 'hd720'
      : isBatterySaver || lastRectWidthRef.current < 440
        ? 'small'
        : 'medium';
    try {
      player.setPlaybackQuality(suggested);
    } catch {
      // ignore YT quality API error
    }
  };

  const syncAudioMode = (player: YTPlayerInstance | null) => {
    if (!player) return;
    const slot = activeSlotRef.current;
    try {
      if (slot && slot.isVisible && !slot.muted) {
        player.unMute?.();
        player.setVolume?.(Math.max(0, Math.min(100, Math.round(slot.volumePct))));
      } else {
        player.mute?.();
      }
    } catch {
      // ignore cross-origin YT command error
    }
  };

  const advanceCandidate = () => {
    clearStallTimer();
    setCandidateIdx((prev) => {
      const next = prev + 1;
      if (next >= candidateQueue.length) {
        setAllFailed(true);
        activeSlotRef.current?.onAllCandidatesFailed?.();
        return prev;
      }
      return next;
    });
  };

  const startStallWatch = () => {
    clearStallTimer();
    stallTimerRef.current = window.setTimeout(() => {
      const slot = activeSlotRef.current;
      if (!slot || !slot.isVisible || !slot.isPlaying) return;
      advanceCandidate();
    }, 6500);
  };

  // Mount the SINGLE persistent YT.Player ONCE at root (never moved/destroyed across theme switches)
  useEffect(() => {
    if (playerRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setAllFailed(true);
      return;
    }
    const initialVideoId = activeVideoId || buildYouTubeCandidateQueue()[0];
    if (!initialVideoId || !mountNodeHostRef.current) return;

    let cancelled = false;
    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !isMountedRef.current || !mountNodeHostRef.current) return;
        if (playerRef.current) return;

        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const widgetReferrer = typeof window !== 'undefined' ? window.location.href : '';

        const targetEl = document.createElement('div');
        targetEl.style.width = '100%';
        targetEl.style.height = '100%';
        mountNodeHostRef.current.innerHTML = '';
        mountNodeHostRef.current.appendChild(targetEl);

        const initialSlot = activeSlotRef.current;
        const player = new YT.Player(targetEl, {
          width: '100%',
          height: '100%',
          videoId: initialVideoId,
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: initialSlot?.isVisible ? 1 : 0,
            mute: initialSlot?.isVisible && !initialSlot?.muted ? 0 : 1,
            controls: 0,
            modestbranding: 1,
            rel: 0,
            iv_load_policy: 3,
            playsinline: 1,
            enablejsapi: 1,
            origin,
            widget_referrer: widgetReferrer,
          },
          events: {
            onReady: (ev) => {
              if (!isMountedRef.current) return;
              isPlayerReadyRef.current = true;
              loadedVideoIdRef.current = initialVideoId;
              const p = ev.target;
              try {
                const iframeEl = p.getIframe?.();
                if (iframeEl) {
                  iframeEl.id = 'global-youtube-player-iframe';
                  iframeEl.setAttribute('data-testid', 'global-youtube-player-iframe');
                  iframeEl.setAttribute('data-tv-media-fill', 'true');
                  iframeEl.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                  iframeEl.setAttribute(
                    'allow',
                    'autoplay; encrypted-media; picture-in-picture; fullscreen'
                  );
                  iframeEl.style.width = '100%';
                  iframeEl.style.height = '100%';
                  iframeEl.style.border = '0';
                  iframeEl.style.pointerEvents = 'none';
                  iframeEl.title = lastTitleRef.current;
                }
              } catch {
                // ignore DOM attributes
              }

              syncAudioMode(p);
              applyQualityCap(p);

              const slot = activeSlotRef.current;
              const targetId = pendingVideoIdRef.current || activeVideoIdRef.current;
              pendingVideoIdRef.current = null;
              const curSec = Math.max(0, Math.floor(playbackClockStore.getCurrentTimeSec()));

              if (targetId && targetId !== initialVideoId) {
                loadedVideoIdRef.current = targetId;
                if (slot?.isVisible) {
                  p.loadVideoById?.({ videoId: targetId, startSeconds: curSec });
                  setHasPlayedForCurrentVideo(true);
                } else {
                  p.cueVideoById?.({ videoId: targetId, startSeconds: curSec });
                }
                applyQualityCap(p);
                syncAudioMode(p);
              } else if (slot?.isVisible) {
                if (curSec > 0) p.seekTo?.(curSec, true);
                p.playVideo?.();
                setHasPlayedForCurrentVideo(true);
              } else {
                p.pauseVideo?.();
              }
            },
            onStateChange: (ev) => {
              if (!isMountedRef.current) return;
              syncAudioMode(ev.target);
              applyQualityCap(ev.target);
              if (ev.data === 1 || ev.data === 2 || ev.data === 3 || ev.data === 5) {
                setHasPlayedForCurrentVideo(true);
                if (ev.data === 1 || ev.data === 2 || ev.data === 5) {
                  clearStallTimer();
                  activeSlotRef.current?.onPlaybackReadyOrPlaying?.();
                }
              } else if (ev.data === -1 && activeSlotRef.current?.isVisible && activeSlotRef.current?.isPlaying) {
                startStallWatch();
              }
            },
            onError: () => {
              if (!isMountedRef.current) return;
              if (activeSlotRef.current?.isVisible) {
                advanceCandidate();
              }
            },
          },
        });

        playerRef.current = player;
      })
      .catch(() => {
        if (isMountedRef.current) {
          setAllFailed(true);
          activeSlotRef.current?.onAllCandidatesFailed?.();
        }
      });

    return () => {
      cancelled = true;
    };
    // Intentionally runs only until single YT.Player is initialized
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(activeSlot)]);

  // Cleanup only on full app unmount
  useEffect(() => {
    return () => {
      clearStallTimer();
      clearSafetyRevealTimer();
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      try {
        playerRef.current?.destroy?.();
      } catch {
        // ignore destroy
      }
      playerRef.current = null;
      isPlayerReadyRef.current = false;
    };
  }, []);

  // Load/cue video ID when active track or slot video changes
  useEffect(() => {
    if (!activeSlot || !activeVideoId || allFailed) return;
    if (loadedVideoIdRef.current === activeVideoId) return;

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      const p = playerRef.current;
      if (!p || !isPlayerReadyRef.current) {
        pendingVideoIdRef.current = activeVideoId;
        return;
      }
      loadedVideoIdRef.current = activeVideoId;
      const curSec = Math.max(0, Math.floor(playbackClockStore.getCurrentTimeSec()));
      try {
        if (activeSlot.isVisible) {
          startStallWatch();
          p.loadVideoById?.({ videoId: activeVideoId, startSeconds: curSec });
          setHasPlayedForCurrentVideo(true);
        } else {
          clearStallTimer();
          p.cueVideoById?.({ videoId: activeVideoId, startSeconds: curSec });
        }
        syncAudioMode(p);
        applyQualityCap(p);
      } catch {
        advanceCandidate();
      }
    }, 60);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoId, allFailed, Boolean(activeSlot), activeSlot?.isVisible]);

  // Sync play/pause, mute/volume, quality, and discrete title attribute changes
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !isPlayerReadyRef.current) return;

    const slot = activeSlot;
    if (!slot || !slot.isVisible || allFailed || !activeVideoId) {
      clearStallTimer();
      try {
        p.mute?.();
        p.pauseVideo?.();
      } catch {
        // ignore
      }
      return;
    }

    const nextTitle = slot.trackTitle
      ? `YouTube video player - ${slot.trackTitle}`
      : 'MaxYoutify Video Player';
    if (lastTitleRef.current !== nextTitle) {
      lastTitleRef.current = nextTitle;
      try {
        const iframeEl = p.getIframe?.();
        if (iframeEl && iframeEl.title !== nextTitle) {
          iframeEl.title = nextTitle;
        }
      } catch {
        // ignore
      }
    }

    syncAudioMode(p);
    applyQualityCap(p);

    try {
      const playerState = p.getPlayerState?.();
      const audioPos = Math.max(0, Math.floor(playbackClockStore.getCurrentTimeSec()));
      if (loadedVideoIdRef.current !== activeVideoId) {
        loadedVideoIdRef.current = activeVideoId;
        p.loadVideoById?.({ videoId: activeVideoId, startSeconds: audioPos });
        setHasPlayedForCurrentVideo(true);
      } else if (slot.isPlaying || playerState === -1 || playerState === 5) {
        if (audioPos > 0) {
          p.seekTo?.(audioPos, true);
        }
        p.playVideo?.();
        setHasPlayedForCurrentVideo(true);
      } else {
        setHasPlayedForCurrentVideo(true);
        p.pauseVideo?.();
      }
    } catch {
      // ignore
    }
  }, [
    activeSlot?.id,
    activeSlot?.isVisible,
    activeSlot?.isPlaying,
    activeSlot?.muted,
    activeSlot?.volumePct,
    activeSlot?.isFullscreen,
    activeSlot?.trackTitle,
    activeVideoId,
    allFailed,
  ]);

  // Discrete seek sync
  useEffect(() => {
    const slot = activeSlot;
    if (!slot?.seekEvent || slot.seekEvent.nonce === 0 || !slot.isVisible) return;
    const p = playerRef.current;
    if (!p || !isPlayerReadyRef.current) return;
    try {
      p.seekTo?.(Math.max(0, Math.floor(slot.seekEvent.timeSec)), true);
    } catch {
      // ignore
    }
  }, [activeSlot?.seekEvent?.nonce, activeSlot?.seekEvent?.timeSec, activeSlot?.isVisible]);

  // Position overlay host using ResizeObserver + CSS transform without ever moving the iframe DOM node
  useEffect(() => {
    const rootEl = rootRef.current;
    if (!rootEl) return;

    const applyHiddenState = () => {
      rootEl.style.visibility = 'hidden';
      rootEl.style.width = '0px';
      rootEl.style.height = '0px';
      rootEl.style.opacity = '0';
      rootEl.style.transform = 'translate3d(-9999px, -9999px, 0)';
      rootEl.style.zIndex = '-1';
    };

    if (!activeSlot || !activeSlot.isVisible || !activeSlot.slotEl || allFailed || !activeVideoId) {
      applyHiddenState();
      return;
    }

    const slotEl = activeSlot.slotEl;
    const scaleVal = activeSlot.scale ?? 1;
    if (scaleWrapRef.current) {
      scaleWrapRef.current.style.transform = scaleVal === 1 ? 'none' : `scale(${scaleVal})`;
    }
    rootEl.style.borderRadius = activeSlot.borderRadius || '0px';
    rootEl.style.zIndex = String(
      activeSlot.isFullscreen ? 10004 : activeSlot.zIndex ?? 45
    );

    const syncGeometry = () => {
      if (!slotEl.isConnected) {
        applyHiddenState();
        return;
      }
      const rect = slotEl.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) {
        applyHiddenState();
        return;
      }
      const prevSmall = lastRectWidthRef.current < 440;
      lastRectWidthRef.current = rect.width;
      const nowSmall = rect.width < 440;
      if (prevSmall !== nowSmall && playerRef.current && isPlayerReadyRef.current) {
        applyQualityCap(playerRef.current);
      }

      rootEl.style.visibility = 'visible';
      rootEl.style.opacity = hasPlayedForCurrentVideo ? '1' : '0';
      rootEl.style.width = `${rect.width}px`;
      rootEl.style.height = `${rect.height}px`;
      rootEl.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
    };

    syncGeometry();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncGeometry())
        : null;
    ro?.observe(slotEl);
    ro?.observe(document.documentElement);

    window.addEventListener('resize', syncGeometry, { passive: true });
    window.addEventListener('scroll', syncGeometry, { capture: true, passive: true });
    window.addEventListener('yt-portal-sync', syncGeometry);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncGeometry);
      window.removeEventListener('scroll', syncGeometry, { capture: true });
      window.removeEventListener('yt-portal-sync', syncGeometry);
    };
  }, [activeSlot, allFailed, activeVideoId, hasPlayedForCurrentVideo]);

  return (
    <div
      ref={rootRef}
      id="global-youtube-portal-root"
      data-testid="global-youtube-portal-root"
      data-active-slot-id={activeSlot?.id || 'none'}
      data-youtube-video-id={activeVideoId || ''}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '0px',
        height: '0px',
        visibility: 'hidden',
        opacity: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        willChange: 'transform',
        contain: 'layout paint',
      }}
    >
      <div
        ref={scaleWrapRef}
        className="w-full h-full pointer-events-none"
        style={{ transformOrigin: 'center center' }}
      >
        <div ref={mountNodeHostRef} className="w-full h-full pointer-events-none" />
      </div>
      {activeSlot?.tintOverlayRgba && (
        <div
          aria-hidden="true"
          style={{ backgroundColor: activeSlot.tintOverlayRgba }}
          className="pointer-events-none absolute inset-0"
        />
      )}
      {activeSlot?.scanlinesActive && (
        <div
          aria-hidden="true"
          className="crt-scanlines pointer-events-none absolute inset-0 opacity-65"
        />
      )}
    </div>
  );
};
