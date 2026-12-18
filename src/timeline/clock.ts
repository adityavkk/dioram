import type { SceneSpec } from '../ir/types';
import { clamp } from '../primitives/geometry';
import { compileSchedule, stepStartT } from './evaluate';

export interface ClockOptions {
  loop?: boolean;
  initialT?: number;
  onTick: (t: number) => void;
  onStateChange?: (playing: boolean) => void;
}

export class SceneClock {
  private spec: SceneSpec;
  private loop: boolean;
  private playing = false;
  private t: number;
  private rafId: number | null = null;
  private lastTs: number | null = null;
  private onTick: (t: number) => void;
  private onStateChange?: (playing: boolean) => void;

  constructor(spec: SceneSpec, opts: ClockOptions) {
    this.spec = spec;
    this.loop = opts.loop ?? true;
    this.t = clamp(opts.initialT ?? 0, 0, 1);
    this.onTick = opts.onTick;
    this.onStateChange = opts.onStateChange;
  }

  get progress(): number {
    return this.t;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  setSpec(spec: SceneSpec, preserveT = false, nextT = 0): void {
    this.spec = spec;
    if (!preserveT) {
      this.t = clamp(nextT, 0, 1);
    }
    this.lastTs = null;
    this.onTick(this.t);
  }

  play(): void {
    if (this.playing) return;
    if (this.t >= 0.999 && !this.loop) {
      this.t = 0;
    }
    this.playing = true;
    this.lastTs = null;
    this.onStateChange?.(true);
    this.scheduleNext();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastTs = null;
    this.onStateChange?.(false);
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number): void {
    this.t = clamp(t, 0, 1);
    this.lastTs = null;
    this.onTick(this.t);
  }

  seekStep(index: number, localFrac = 0.001): void {
    this.seek(stepStartT(this.spec, index, localFrac));
  }

  reset(): void {
    this.seek(0);
  }

  destroy(): void {
    this.pause();
  }

  private scheduleNext(): void {
    if (!this.playing || typeof requestAnimationFrame !== 'function') return;
    this.rafId = requestAnimationFrame((ts) => {
      if (!this.playing) return;
      const schedule = compileSchedule(this.spec);
      const totalMs = Math.max(400, schedule.totalMs);
      if (this.lastTs !== null) {
        const dt = Math.min(100, Math.max(0, ts - this.lastTs));
        const next = this.t + dt / totalMs;
        if (next >= 1) {
          if (this.loop) {
            this.t = next % 1;
          } else {
            this.t = 1;
            this.onTick(this.t);
            this.pause();
            return;
          }
        } else {
          this.t = next;
        }
        this.onTick(this.t);
      }
      this.lastTs = ts;
      this.scheduleNext();
    });
  }
}
