import { retroAudio } from './retroAudioEngine';
import { batterySaverStore } from './batterySaver';

export interface AnimationClockFrame {
  nowMs: number;
  dtMs: number;
  tickSeq: number;
  isIdleReset: boolean;
  isBatterySaver: boolean;
  getVuLevels: () => { left: number; right: number };
  getSpectrumBands: (barCount?: number, eqGains01?: number[]) => number[];
  getWaveformSamples: (sampleCount?: number) => number[];
  readonly vu: { left: number; right: number };
  readonly spectrum: number[];
  readonly waveform: number[];
}

export type AnimationTickFrame = AnimationClockFrame;

export type AnimationClockSubscriber = (frame: AnimationClockFrame) => void;

const NORMAL_STEP_MS = 1000 / 30; // <= 30fps cap
const BATTERY_SAVER_STEP_MS = 1000 / 15; // <= 15fps cap in Battery Saver

class SharedAnimationClock {
  private rafId: number | null = null;
  private subscribers = new Set<AnimationClockSubscriber>();
  private isPlaying = false;
  private isDocumentHidden = false;
  private isStageVisible = true;
  private lastEmitMs = 0;
  private tickSeq = 0;
  private stageObserver: IntersectionObserver | null = null;
  private observedEl: HTMLElement | null = null;

  // Per-tick sample caches so retroAudio is sampled AT MOST ONCE per frame
  private cachedVuTick = -1;
  private cachedVu: { left: number; right: number } = { left: 0.06, right: 0.06 };
  private cachedSpectrumKey = '';
  private cachedSpectrumTick = -1;
  private cachedSpectrum: number[] = [];
  private cachedWaveformTick = -1;
  private cachedWaveformCount = -1;
  private cachedWaveform: number[] = [];

  private shouldBeRunning(): boolean {
    return (
      this.isPlaying &&
      !this.isDocumentHidden &&
      this.isStageVisible &&
      this.subscribers.size > 0
    );
  }

  public setPlaybackContext(ctx: {
    isPlaying: boolean;
    isDocumentHidden: boolean;
  }) {
    const wasRunning = this.shouldBeRunning();
    this.isPlaying = ctx.isPlaying;
    this.isDocumentHidden = ctx.isDocumentHidden;
    const nextRunning = this.shouldBeRunning();

    if (nextRunning && !wasRunning) {
      this.lastEmitMs = 0;
      this.scheduleNext();
    } else if (!nextRunning && wasRunning) {
      this.cancelRaf();
      this.emitIdleReset();
    }
  }

  public observeStageElement(el: HTMLElement | null) {
    if (this.observedEl === el) return;
    if (this.stageObserver) {
      this.stageObserver.disconnect();
      this.stageObserver = null;
    }
    this.observedEl = el;

    if (!el || typeof IntersectionObserver === 'undefined') {
      this.setStageVisible(true);
      return;
    }

    this.stageObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          this.setStageVisible(entry.isIntersecting || entry.intersectionRatio > 0);
        }
      },
      { threshold: 0.01 }
    );
    this.stageObserver.observe(el);
  }

  public setStageVisible(visible: boolean) {
    if (this.isStageVisible === visible) return;
    const wasRunning = this.shouldBeRunning();
    this.isStageVisible = visible;
    const nextRunning = this.shouldBeRunning();
    if (nextRunning && !wasRunning) {
      this.lastEmitMs = 0;
      this.scheduleNext();
    } else if (!nextRunning && wasRunning) {
      this.cancelRaf();
      this.emitIdleReset();
    }
  }

  public subscribe(fn: AnimationClockSubscriber): () => void {
    const wasRunning = this.shouldBeRunning();
    this.subscribers.add(fn);
    if (!wasRunning && this.shouldBeRunning()) {
      this.lastEmitMs = 0;
      this.scheduleNext();
    }
    return () => {
      this.subscribers.delete(fn);
      if (this.subscribers.size === 0) {
        this.cancelRaf();
      }
    };
  }

  public notifyBatterySaverChange() {
    if (this.shouldBeRunning() && this.rafId === null) {
      this.scheduleNext();
    }
  }

  public getDiagnostics() {
    return {
      isRunning: this.rafId !== null,
      subscriberCount: this.subscribers.size,
      tickSeq: this.tickSeq,
      isPlaying: this.isPlaying,
      isDocumentHidden: this.isDocumentHidden,
      isStageVisible: this.isStageVisible,
    };
  }

  private cancelRaf() {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
  }

  private scheduleNext() {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    if (!this.shouldBeRunning()) return;
    this.rafId = requestAnimationFrame(this.handleFrame);
  }

  private createFrame(nowMs: number, dtMs: number, isIdleReset: boolean): AnimationClockFrame {
    this.tickSeq += 1;
    const tick = this.tickSeq;
    const isBatterySaver = batterySaverStore.getSnapshot().enabled;

    const getVuLevels = () => {
      if (isIdleReset) return { left: 0.06, right: 0.06 };
      if (this.cachedVuTick !== tick) {
        this.cachedVuTick = tick;
        this.cachedVu = retroAudio.getVuLevels();
      }
      return this.cachedVu;
    };

    const getSpectrumBands = (barCount = 19, eqGains01?: number[]) => {
      if (isIdleReset) return new Array<number>(barCount).fill(0);
      const key = `${barCount}:${eqGains01 ? eqGains01.join(',') : ''}`;
      if (this.cachedSpectrumTick !== tick || this.cachedSpectrumKey !== key) {
        this.cachedSpectrumTick = tick;
        this.cachedSpectrumKey = key;
        this.cachedSpectrum = retroAudio.getSpectrumBands(barCount, eqGains01);
      }
      return this.cachedSpectrum;
    };

    const getWaveformSamples = (sampleCount = 38) => {
      if (isIdleReset) return new Array<number>(sampleCount).fill(0);
      if (this.cachedWaveformTick !== tick || this.cachedWaveformCount !== sampleCount) {
        this.cachedWaveformTick = tick;
        this.cachedWaveformCount = sampleCount;
        this.cachedWaveform = retroAudio.getWaveformSamples(sampleCount);
      }
      return this.cachedWaveform;
    };

    return {
      nowMs,
      dtMs,
      tickSeq: tick,
      isIdleReset,
      isBatterySaver,
      getVuLevels,
      getSpectrumBands,
      getWaveformSamples,
      get vu() {
        return getVuLevels();
      },
      get spectrum() {
        return getSpectrumBands(19);
      },
      get waveform() {
        return getWaveformSamples(38);
      },
    };
  }

  private emitIdleReset() {
    if (this.subscribers.size === 0) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const frame = this.createFrame(now, 0, true);
    this.subscribers.forEach((fn) => {
      try {
        fn(frame);
      } catch {
        // isolate subscriber errors
      }
    });
  }

  private handleFrame = (nowMs: number) => {
    this.rafId = null;
    if (!this.shouldBeRunning()) {
      return;
    }

    const isBatterySaver = batterySaverStore.getSnapshot().enabled;
    const minStepMs = isBatterySaver ? BATTERY_SAVER_STEP_MS : NORMAL_STEP_MS;
    if (this.lastEmitMs === 0 || nowMs - this.lastEmitMs >= minStepMs - 1) {
      const dtMs = this.lastEmitMs === 0 ? minStepMs : Math.min(120, nowMs - this.lastEmitMs);
      this.lastEmitMs = nowMs;
      const frame = this.createFrame(nowMs, dtMs, false);
      this.subscribers.forEach((fn) => {
        try {
          fn(frame);
        } catch {
          // isolate subscriber errors
        }
      });
    }

    if (this.shouldBeRunning()) {
      this.scheduleNext();
    }
  };
}

export const sharedAnimationClock = new SharedAnimationClock();
