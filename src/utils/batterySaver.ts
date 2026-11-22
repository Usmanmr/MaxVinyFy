import { useSyncExternalStore } from 'react';

export const BATTERY_SAVER_STORAGE_KEY = 'maxyoutify_battery_saver_v1';

export type BatterySaverReason =
  | 'manual-on'
  | 'manual-off'
  | 'touch-mobile'
  | 'low-cpu-cores'
  | 'reduced-motion'
  | 'low-battery'
  | 'desktop-ac';

export interface BatterySaverSnapshot {
  enabled: boolean;
  isManualOverride: boolean;
  reason: BatterySaverReason;
}

export interface BatteryEnvironmentProbe {
  isTouchDevice?: boolean;
  hardwareConcurrency?: number;
  prefersReducedMotion?: boolean;
  batteryLevel?: number | null;
  batteryCharging?: boolean | null;
}

export function readManualBatterySaverOverride(
  storage?: Pick<Storage, 'getItem'> | null
): boolean | null {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return null;
  try {
    const raw = target.getItem(BATTERY_SAVER_STORAGE_KEY);
    if (raw === 'on' || raw === 'true') return true;
    if (raw === 'off' || raw === 'false') return false;
  } catch {
    // ignore storage read errors
  }
  return null;
}

export function resolveBatterySaverState(
  probe: BatteryEnvironmentProbe,
  manualOverride: boolean | null
): BatterySaverSnapshot {
  if (manualOverride === true) {
    return { enabled: true, isManualOverride: true, reason: 'manual-on' };
  }
  if (manualOverride === false) {
    return { enabled: false, isManualOverride: true, reason: 'manual-off' };
  }
  if (probe.prefersReducedMotion) {
    return { enabled: true, isManualOverride: false, reason: 'reduced-motion' };
  }
  if (probe.isTouchDevice) {
    return { enabled: true, isManualOverride: false, reason: 'touch-mobile' };
  }
  if (
    typeof probe.hardwareConcurrency === 'number' &&
    probe.hardwareConcurrency > 0 &&
    probe.hardwareConcurrency <= 4
  ) {
    return { enabled: true, isManualOverride: false, reason: 'low-cpu-cores' };
  }
  if (
    typeof probe.batteryLevel === 'number' &&
    probe.batteryLevel < 0.2 &&
    probe.batteryCharging === false
  ) {
    return { enabled: true, isManualOverride: false, reason: 'low-battery' };
  }
  return { enabled: false, isManualOverride: false, reason: 'desktop-ac' };
}

class BatterySaverStore {
  private snapshot: BatterySaverSnapshot = {
    enabled: false,
    isManualOverride: false,
    reason: 'desktop-ac',
  };
  private batteryLevel: number | null = null;
  private batteryCharging: boolean | null = null;
  private initialized = false;
  private listeners = new Set<() => void>();

  private probeEnvironment(): BatteryEnvironmentProbe {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return {};
    }
    const isTouchDevice =
      'ontouchstart' in window || (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0);
    const hardwareConcurrency =
      typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false;
    return {
      isTouchDevice,
      hardwareConcurrency,
      prefersReducedMotion,
      batteryLevel: this.batteryLevel,
      batteryCharging: this.batteryCharging,
    };
  }

  private applyDomAttribute(enabled: boolean) {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-battery-saver', enabled ? 'true' : 'false');
    }
  }

  public init() {
    if (this.initialized) return;
    this.initialized = true;
    this.recompute();

    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;

    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = () => this.recompute();
      mq.addEventListener?.('change', onChange);
    }

    const navWithBattery = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener?: (type: string, listener: () => void) => void;
      }>;
    };
    if (typeof navWithBattery.getBattery === 'function') {
      navWithBattery
        .getBattery()
        .then((battery) => {
          this.batteryLevel = battery.level;
          this.batteryCharging = battery.charging;
          this.recompute();
          const onBatteryUpdate = () => {
            this.batteryLevel = battery.level;
            this.batteryCharging = battery.charging;
            this.recompute();
          };
          battery.addEventListener?.('levelchange', onBatteryUpdate);
          battery.addEventListener?.('chargingchange', onBatteryUpdate);
        })
        .catch(() => {
          // ignore unsupported Battery Status API
        });
    }
  }

  public recompute() {
    const manual = readManualBatterySaverOverride();
    const next = resolveBatterySaverState(this.probeEnvironment(), manual);
    const changed =
      next.enabled !== this.snapshot.enabled ||
      next.isManualOverride !== this.snapshot.isManualOverride ||
      next.reason !== this.snapshot.reason;
    this.snapshot = next;
    this.applyDomAttribute(next.enabled);
    if (changed) {
      this.emit();
    }
  }

  public setManualOverride(enabled: boolean | null) {
    if (typeof window !== 'undefined') {
      try {
        if (enabled === null) {
          window.localStorage.removeItem(BATTERY_SAVER_STORAGE_KEY);
        } else {
          window.localStorage.setItem(BATTERY_SAVER_STORAGE_KEY, enabled ? 'on' : 'off');
        }
      } catch {
        // ignore storage write errors
      }
    }
    this.recompute();
  }

  public toggle() {
    this.init();
    this.setManualOverride(!this.snapshot.enabled);
  }

  public getSnapshot = (): BatterySaverSnapshot => {
    if (!this.initialized && typeof window !== 'undefined') {
      this.init();
    }
    return this.snapshot;
  };

  public subscribe = (listener: () => void): (() => void) => {
    this.init();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit() {
    this.listeners.forEach((fn) => fn());
  }
}

export const batterySaverStore = new BatterySaverStore();

export function useBatterySaver(): BatterySaverSnapshot {
  return useSyncExternalStore(
    batterySaverStore.subscribe,
    batterySaverStore.getSnapshot,
    batterySaverStore.getSnapshot
  );
}
