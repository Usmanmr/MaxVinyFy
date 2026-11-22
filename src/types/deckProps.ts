import type {
  TrackItem,
  YouTubeGrabFrame,
  DominantThemePalette,
  ViewportLayoutMode,
} from '../utils/playerLogic';

export interface PlaylistSummary {
  id: string;
  name: string;
  coverArtUrl?: string;
  tracks: TrackItem[];
}

export interface TurntableDeckProps {
  track: TrackItem;
  isPlaying: boolean;
  isDocumentHidden: boolean;
  lowPowerMode: boolean;
  nightMode: boolean;
  prefersReducedMotion: boolean;
  rpm: 33 | 45;
  pitchPercent: number;
  volume: number;
  vinylCrackle: boolean;
  needleDropCrackle: boolean;
  crossfadeSec: number;
  repeatOne: boolean;
  shuffleEnabled: boolean;
  isFullScreen: boolean;
  hideBoxArt?: boolean;
  onToggleHideBoxArt?: () => void;
  isDeviceOnlyMode?: boolean;
  onToggleDeviceOnlyMode?: () => void;
  isTvFullscreen?: boolean;
  spotifyConnected: boolean;
  viewportLayout: ViewportLayoutMode;
  themePalette: DominantThemePalette;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (targetSec: number) => void;
  onChangeRpm: (rpm: 33 | 45) => void;
  onChangePitch: (pitch: number) => void;
  onChangeVolume: (vol: number) => void;
  onChangeCrossfadeSec: (sec: number) => void;
  onToggleRepeatOne: () => void;
  onToggleShuffle: () => void;
  onToggleVinylCrackle: () => void;
  onToggleNeedleDropCrackle: () => void;
  onToggleLowPowerMode: () => void;
  onToggleNightMode: () => void;
  onToggleFullScreen: () => void;
  onOpenSpotifyModal: () => void;
  onScratch: (intensity: 'light' | 'classic' | 'backspin') => void;
  onDragTonearmToTime: (targetSec: number) => void;
  parentPlaylistCoverUrl?: string;
  onResolvedPerTrackArtwork?: (trackId: string, artworkUrl: string) => void;
  onResolvedTrackMetadata?: (
    trackId: string,
    artworkUrl: string,
    videoId: string,
    frames: YouTubeGrabFrame[]
  ) => void;
  playlistTracks?: TrackItem[];
  playlistName?: string;
  playlists?: PlaylistSummary[];
  activePlaylistId?: string;
  onSelectPlaylist?: (playlistId: string) => void;
  onSelectTrack?: (trackId: string) => void;
  seekEvent?: { timeSec: number; nonce: number };
  onPausePlayback?: () => void;
  onResumePlaybackAt?: (timeSec: number) => void;
  onTvFullscreenChange?: (entering: boolean) => void;
}
