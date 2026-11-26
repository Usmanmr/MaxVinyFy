import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Disc3 } from 'lucide-react';
import {
  formatDuration,
  triggerButtonHaptic,
  resolveActiveArtworkState,
  type TrackItem,
} from '../../utils/playerLogic';
import {
  computeAuroraPlaylistGlobeHeap,
  computeAuroraGlobeScrollTransform,
  type AuroraPlaylistGlobeLayoutItem,
} from '../../utils/auroraLogic';

interface AuroraGlobeItemProps {
  item: TrackItem;
  layoutItem: AuroraPlaylistGlobeLayoutItem;
  isCurrent: boolean;
  isPlaying: boolean;
  lowPowerMode: boolean;
  prefersReducedMotion: boolean;
  scrollTopPx: number;
  viewportHeightPx: number;
  scrollVelocityPx: number;
  settleBouncePhaseRad: number;
  parentPlaylistCoverUrl?: string;
  onSelectTrack: (trackId: string) => void;
  onResolvedPerTrackArtwork?: (trackId: string, artworkUrl: string) => void;
}

const AuroraPlaylistGlobeButton = React.memo<AuroraGlobeItemProps>(
  ({
    item,
    layoutItem,
    isCurrent,
    isPlaying,
    lowPowerMode,
    prefersReducedMotion,
    scrollTopPx,
    viewportHeightPx,
    scrollVelocityPx,
    settleBouncePhaseRad,
    parentPlaylistCoverUrl,
    onSelectTrack,
    onResolvedPerTrackArtwork,
  }) => {
    const [failedCount, setFailedCount] = useState<number>(0);
    const [imgLoaded, setImgLoaded] = useState<boolean>(false);
    const [fetchedSongArt, setFetchedSongArt] = useState<string | null>(null);
    const [isHovered, setIsHovered] = useState<boolean>(false);

    useEffect(() => {
      setFailedCount(0);
      setImgLoaded(false);
    }, [item.id, item.artworkUrl]);

    const effectiveTrack = useMemo<TrackItem>(
      () =>
        fetchedSongArt
          ? {
              ...item,
              artworkUrl: fetchedSongArt,
              images: [{ url: fetchedSongArt, width: 640, height: 640 }, ...(item.images || [])],
            }
          : item,
      [item, fetchedSongArt]
    );

    const artState = useMemo(
      () => resolveActiveArtworkState(effectiveTrack, failedCount, parentPlaylistCoverUrl),
      [effectiveTrack, failedCount, parentPlaylistCoverUrl]
    );

    useEffect(() => {
      if (!artState.isPlaceholder || !item.id || !item.title || item.id === 'standby-empty') return;
      let cancelled = false;
      const params = new URLSearchParams({
        trackId: item.id,
        title: item.title,
        artist: item.artist || '',
      });
      fetch(`/api/spotify/track-artwork?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { artworkUrl?: string | null } | null) => {
          if (!cancelled && data?.artworkUrl) {
            setFetchedSongArt(data.artworkUrl);
            setFailedCount(0);
            onResolvedPerTrackArtwork?.(item.id, data.artworkUrl);
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [artState.isPlaceholder, item.id, item.title, item.artist, onResolvedPerTrackArtwork]);

    const visual = useMemo(
      () =>
        computeAuroraGlobeScrollTransform({
          item: layoutItem,
          scrollTopPx,
          viewportHeightPx,
          scrollVelocityPx,
          settleBouncePhaseRad,
          isCurrent,
          prefersReducedMotion,
        }),
      [
        layoutItem,
        scrollTopPx,
        viewportHeightPx,
        scrollVelocityPx,
        settleBouncePhaseRad,
        isCurrent,
        prefersReducedMotion,
      ]
    );

    const hoverScale = isHovered ? visual.scale * 1.13 : visual.scale;
    const hoverLiftY = isHovered ? visual.translateYPx - 6 : visual.translateYPx;

    return (
      <button
        id={`aurora-playlist-globe-${layoutItem.index}`}
        type="button"
        data-track-id={item.id}
        data-globe-size={layoutItem.diameterPx}
        data-globe-rim={layoutItem.rimHex}
        aria-current={isCurrent ? 'true' : undefined}
        aria-label={`Play ${item.title} by ${item.artist}`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
        onClick={() => {
          triggerButtonHaptic(lowPowerMode);
          onSelectTrack(item.id);
        }}
        style={{
          left: `${layoutItem.xCenterPct}%`,
          top: `${layoutItem.yTopPx}px`,
          width: `${layoutItem.diameterPx + 24}px`,
          opacity: visual.opacity,
          transform: `translate3d(calc(-50% + ${visual.translateXPx}px), ${hoverLiftY}px, 0) scale(${hoverScale.toFixed(
            3
          )}) rotate(${visual.rotationDeg}deg)`,
          zIndex: isHovered ? 40 : isCurrent ? 30 : 10 + (layoutItem.index % 5),
        }}
        className="aurora-playlist-globe-btn group absolute flex flex-col items-center text-center cursor-pointer focus-visible:outline-none"
      >
        {/* Circular Glass Sphere with Album Art, Specular Bubble Dome & Neon Rim */}
        <div
          style={{
            width: `${layoutItem.diameterPx}px`,
            height: `${layoutItem.diameterPx}px`,
            borderColor: isCurrent ? '#00E5FF' : layoutItem.rimHex,
            boxShadow: isCurrent
              ? `0 0 24px #00E5FF, 0 0 38px rgba(255, 46, 136, 0.55), inset 0 0 16px rgba(0, 229, 255, 0.55)`
              : isHovered
                ? `0 0 20px ${layoutItem.rimHex}, inset 0 0 12px ${layoutItem.rimHex}66`
                : `0 8px 22px rgba(5, 6, 15, 0.78), 0 0 12px ${layoutItem.rimHex}55, inset 0 0 10px ${layoutItem.rimHex}44`,
          }}
          className={`relative rounded-full border-[1.5px] bg-[#05060F]/85 overflow-visible flex items-center justify-center ${
            isCurrent && isPlaying && !prefersReducedMotion && !lowPowerMode
              ? 'aurora-globe-beat-pulse'
              : ''
          }`}
        >
          {/* Rotating Neon Outer Ring for Currently Playing Globe */}
          {isCurrent && (
            <span
              aria-hidden="true"
              className="aurora-globe-active-ring pointer-events-none absolute -inset-[5px] rounded-full border-[1.5px] border-dashed border-[#00E5FF]"
              style={{
                boxShadow: '0 0 14px rgba(0, 229, 255, 0.75)',
              }}
            />
          )}

          {/* Clipped Inner Sphere Surface */}
          <div className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center">
            {!artState.isPlaceholder && artState.activeUrl ? (
              <img
                src={artState.activeUrl}
                alt={`${item.title} globe artwork`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setImgLoaded(true)}
                onError={() => {
                  setImgLoaded(false);
                  setFailedCount((prev) => prev + 1);
                }}
                className={`w-full h-full object-cover transition-opacity duration-150 ${
                  imgLoaded ? 'opacity-90' : 'opacity-0'
                }`}
              />
            ) : (
              <Disc3 strokeWidth={1.5} className="w-6 h-6 text-[#00E5FF]/80" />
            )}

            {/* Glass Sphere Refraction & Bubble Dome Caustic Highlight */}
            <div
              aria-hidden="true"
              style={{
                background:
                  'radial-gradient(circle at 30% 24%, rgba(255,255,255,0.48) 0%, rgba(0,229,255,0.16) 28%, transparent 58%), radial-gradient(circle at 72% 78%, rgba(255,46,136,0.28) 0%, transparent 52%)',
              }}
              className="pointer-events-none absolute inset-0 rounded-full"
            />
          </div>

          {/* Tiny Duration Chip on Lower Rim */}
          <span
            style={{
              borderColor: isCurrent ? '#00E5FF' : `${layoutItem.rimHex}88`,
            }}
            className="pointer-events-none absolute -bottom-1 right-0 z-20 px-1.5 py-[0.5px] rounded-full bg-[#05060F]/92 border font-mono text-[8.5px] font-light tabular-nums text-[#EAF2FF] shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
          >
            {formatDuration(item.durationSec)}
          </span>
        </div>

        {/* Small Curved / Centred Holographic Caption Under the Globe */}
        <div
          style={{
            borderColor: isCurrent ? 'rgba(0, 229, 255, 0.55)' : 'rgba(255, 255, 255, 0.12)',
            boxShadow: isCurrent ? '0 0 12px rgba(0, 229, 255, 0.28)' : 'none',
          }}
          className="mt-1 px-2 py-0.5 rounded-full bg-[#05060F]/82 border max-w-full"
        >
          <p
            style={
              isCurrent
                ? { textShadow: '0 0 10px rgba(0, 229, 255, 0.65)' }
                : undefined
            }
            className={`font-display text-[10px] sm:text-[10.5px] tracking-[0.03em] truncate leading-tight ${
              isCurrent ? 'text-[#00E5FF] font-medium' : 'text-[#EAF2FF]'
            }`}
          >
            {item.title}
          </p>
          <p className="font-mono text-[8.5px] font-extralight text-[#8E9AB8] truncate leading-tight">
            {item.artist}
          </p>
        </div>
      </button>
    );
  }
);
AuroraPlaylistGlobeButton.displayName = 'AuroraPlaylistGlobeButton';

export interface AuroraPlaylistGlobesTankProps {
  tracks: TrackItem[];
  activeTrackId: string;
  playlistId: string;
  isPlaying: boolean;
  lowPowerMode: boolean;
  prefersReducedMotion: boolean;
  parentPlaylistCoverUrl?: string;
  scrollContainerRef: React.MutableRefObject<HTMLDivElement | null>;
  onSelectTrack: (trackId: string) => void;
  onResolvedPerTrackArtwork?: (trackId: string, artworkUrl: string) => void;
}

export const AuroraPlaylistGlobesTank: React.FC<AuroraPlaylistGlobesTankProps> = React.memo(
  ({
    tracks,
    activeTrackId,
    playlistId,
    isPlaying,
    lowPowerMode,
    prefersReducedMotion,
    parentPlaylistCoverUrl,
    scrollContainerRef,
    onSelectTrack,
    onResolvedPerTrackArtwork,
  }) => {
    const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
      width: 340,
      height: 300,
    });
    const [scrollState, setScrollState] = useState<{
      scrollTop: number;
      velocity: number;
      settlePhase: number;
    }>({
      scrollTop: 0,
      velocity: 0,
      settlePhase: 0,
    });

    const lastScrollTopRef = useRef<number>(0);
    const settleTimerRef = useRef<number | null>(null);
    const settleRafRef = useRef<number | null>(null);

    const isMobileViewport =
      typeof window !== 'undefined' ? window.innerWidth < 640 : containerSize.width < 340;

    // Observe container dimensions
    useEffect(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const measure = () => {
        setContainerSize({
          width: Math.max(220, el.clientWidth || 340),
          height: Math.max(180, el.clientHeight || 300),
        });
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }, [scrollContainerRef]);

    const heap = useMemo(
      () => computeAuroraPlaylistGlobeHeap(tracks, isMobileViewport, containerSize.width),
      [tracks, isMobileViewport, containerSize.width]
    );

    // Auto-scroll to currently playing globe inside #playlist-tracks-scroll
    useEffect(() => {
      const el = scrollContainerRef.current;
      if (!el || heap.items.length === 0) return;
      const activeItem = heap.items.find((g) => g.trackId === activeTrackId);
      if (!activeItem) return;

      const targetTop = Math.max(
        0,
        activeItem.yTopPx - el.clientHeight * 0.35 + activeItem.diameterPx * 0.5
      );
      if (
        activeItem.yTopPx < el.scrollTop ||
        activeItem.yTopPx + activeItem.diameterPx > el.scrollTop + el.clientHeight
      ) {
        el.scrollTop = targetTop;
        setScrollState((prev) => ({ ...prev, scrollTop: el.scrollTop }));
      }
    }, [activeTrackId, playlistId, heap.items, scrollContainerRef]);

    // Clean up settle bounce timers on unmount
    useEffect(() => {
      return () => {
        if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
        if (settleRafRef.current !== null) cancelAnimationFrame(settleRafRef.current);
      };
    }, []);

    const handleScroll = useCallback(
      (e: React.UIEvent<HTMLDivElement>) => {
        const nextTop = e.currentTarget.scrollTop;
        const dy = nextTop - lastScrollTopRef.current;
        lastScrollTopRef.current = nextTop;

        if (settleTimerRef.current !== null) {
          window.clearTimeout(settleTimerRef.current);
        }
        if (settleRafRef.current !== null) {
          cancelAnimationFrame(settleRafRef.current);
          settleRafRef.current = null;
        }

        setScrollState((prev) => ({
          scrollTop: nextTop,
          velocity: dy,
          settlePhase: prev.settlePhase + 0.22,
        }));

        if (!prefersReducedMotion && !lowPowerMode) {
          settleTimerRef.current = window.setTimeout(() => {
            const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
            const stepBounce = (nowMs: number) => {
              const t = Math.min(1, (nowMs - startMs) / 380);
              const decay = 1 - t;
              setScrollState((prev) => ({
                ...prev,
                velocity: prev.velocity * 0.55 * decay,
                settlePhase: prev.settlePhase + 0.38 * decay,
              }));
              if (t < 1) {
                settleRafRef.current = requestAnimationFrame(stepBounce);
              } else {
                settleRafRef.current = null;
                setScrollState((prev) => ({ ...prev, velocity: 0 }));
              }
            };
            settleRafRef.current = requestAnimationFrame(stepBounce);
          }, 90);
        }
      },
      [prefersReducedMotion, lowPowerMode]
    );

    // Virtualize: only mount globes within overscan window (plus first 12 & current active track)
    const visibleGlobeItems = useMemo(() => {
      const overscanPx = 280;
      const minY = scrollState.scrollTop - overscanPx;
      const maxY = scrollState.scrollTop + containerSize.height + overscanPx;
      return heap.items.filter((g) => {
        if (g.index < 12) return true;
        if (g.trackId === activeTrackId) return true;
        const bottom = g.yTopPx + g.diameterPx + 40;
        return bottom >= minY && g.yTopPx <= maxY;
      });
    }, [heap.items, scrollState.scrollTop, containerSize.height, activeTrackId]);

    return (
      <div
        id="playlist-tracks-scroll"
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="aurora-globes-scroll-tank relative flex-1 overflow-y-auto overflow-x-hidden min-h-0 rounded-[14px]"
      >
        {/* Top Holographic Haze Fade Edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none sticky top-0 inset-x-0 h-7 z-30 bg-gradient-to-b from-[#05060F] via-[#05060F]/70 to-transparent"
        />

        <div
          style={{ height: `${heap.totalHeightPx}px` }}
          className="relative w-full"
        >
          {visibleGlobeItems.map((layoutItem) => {
            const trackItem = tracks[layoutItem.index];
            if (!trackItem) return null;
            return (
              <AuroraPlaylistGlobeButton
                key={`${trackItem.id}-${layoutItem.index}`}
                item={trackItem}
                layoutItem={layoutItem}
                isCurrent={trackItem.id === activeTrackId}
                isPlaying={isPlaying}
                lowPowerMode={lowPowerMode}
                prefersReducedMotion={prefersReducedMotion}
                scrollTopPx={scrollState.scrollTop}
                viewportHeightPx={containerSize.height}
                scrollVelocityPx={scrollState.velocity}
                settleBouncePhaseRad={scrollState.settlePhase}
                parentPlaylistCoverUrl={parentPlaylistCoverUrl}
                onSelectTrack={onSelectTrack}
                onResolvedPerTrackArtwork={onResolvedPerTrackArtwork}
              />
            );
          })}
        </div>
      </div>
    );
  }
);
AuroraPlaylistGlobesTank.displayName = 'AuroraPlaylistGlobesTank';
