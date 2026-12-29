import { AUDIO_PATHS, type FlowerType } from './types';

/**
 * Hybrid HTMLAudio + Web Audio engine for Hoamind - Wind Runners.
 * - Background music: wings.mp3 (looped, respects MUSIC ON/OFF toggle & persisted preference)
 * - Flight activation SFX: deltapack.mp3 (debounced/cooldown so rapid taps never stack or clip)
 * - Magic beam salvo SFX: shoot1.mp3 (subtle pitch/gain variance per salvo)
 * - Plus crisp lightweight Web Audio cues for countdown, warnings, flower dings, footsteps & impacts.
 */
class GameAudio {
  private ctx: AudioContext | null = null;
  private musicEnabled = true;
  private musicDucked = false;
  private userUnlocked = false;

  // Real uploaded background music track (wings.mp3)
  private musicEl: HTMLAudioElement | null = null;
  private readonly MUSIC_VOL_FULL = 0.40;
  private readonly MUSIC_VOL_DUCK = 0.18;

  // Decoded Web Audio buffers for zero-latency SFX playback (deltapack.mp3 & shoot1.mp3)
  private deltapackBuffer: AudioBuffer | null = null;
  private shootBuffer: AudioBuffer | null = null;
  private buffersLoading = false;
  private lastDeltapackMs = 0;
  private readonly DELTAPACK_COOLDOWN_MS = 190;
  private activeDeltapackSource: AudioBufferSourceNode | null = null;
  private activeDeltapackGain: GainNode | null = null;

  // Continuous filtered wind layer for responsive glide feel
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windRunning = false;

  private ensureMusicElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.musicEl) {
      const el = new Audio(AUDIO_PATHS.musicWings);
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.musicDucked ? this.MUSIC_VOL_DUCK : this.MUSIC_VOL_FULL;
      this.musicEl = el;
    }
    return this.musicEl;
  }

  private syncMusicPlayback(): void {
    const el = this.ensureMusicElement();
    if (!el) return;
    el.volume = this.musicDucked ? this.MUSIC_VOL_DUCK : this.MUSIC_VOL_FULL;

    if (!this.musicEnabled) {
      if (!el.paused) el.pause();
      return;
    }
    if (this.userUnlocked && el.paused) {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay blocked in this environment — will retry on next user gesture
        });
      }
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.syncMusicPlayback();
  }

  public setMusicDucked(ducked: boolean): void {
    this.musicDucked = ducked;
    if (this.musicEl) {
      this.musicEl.volume = ducked ? this.MUSIC_VOL_DUCK : this.MUSIC_VOL_FULL;
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  private loadSfxBuffers(): void {
    if (!this.ctx || this.buffersLoading) return;
    this.buffersLoading = true;

    const loadOne = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        if (!this.ctx) return null;
        return await this.ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    };

    void Promise.all([
      loadOne(AUDIO_PATHS.sfxDeltapack),
      loadOne(AUDIO_PATHS.sfxShoot1),
    ]).then(([delta, shoot]) => {
      this.deltapackBuffer = delta;
      this.shootBuffer = shoot;
    });
  }

  public unlock(): void {
    this.userUnlocked = true;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.ensureWindLoop();
      this.loadSfxBuffers();
      this.syncMusicPlayback();
    } catch {
      // Audio unavailable
    }
  }

  private getContext(): AudioContext | null {
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureWindLoop(): void {
    if (!this.ctx || this.windRunning) return;
    try {
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.08) * 0.45;
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 380;
      filter.Q.value = 0.9;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      source.start();

      this.windSource = source;
      this.windFilter = filter;
      this.windGain = gain;
      this.windRunning = true;
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  public updateWind(active: boolean, onGround: boolean, holding: boolean, vy: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;

    if (!active) {
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    const speedFactor = Math.min(1, Math.abs(vy) / 480);
    if (onGround) {
      this.windGain.gain.setTargetAtTime(0.012, now, 0.12);
      this.windFilter.frequency.setTargetAtTime(320, now, 0.12);
      this.windFilter.Q.setTargetAtTime(0.7, now, 0.1);
    } else if (holding) {
      this.windGain.gain.setTargetAtTime(0.038 + speedFactor * 0.03, now, 0.05);
      this.windFilter.frequency.setTargetAtTime(680 + speedFactor * 480, now, 0.06);
      this.windFilter.Q.setTargetAtTime(1.3, now, 0.06);
    } else {
      this.windGain.gain.setTargetAtTime(0.022 + speedFactor * 0.022, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(420 + speedFactor * 240, now, 0.08);
      this.windFilter.Q.setTargetAtTime(1.0, now, 0.08);
    }
  }

  public stopWind(): void {
    if (this.ctx && this.windGain) {
      this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
    this.stopDeltapackFade();
  }

  private stopDeltapackFade(): void {
    if (this.activeDeltapackGain && this.ctx) {
      try {
        this.activeDeltapackGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      } catch {
        // Ignore already-stopped node
      }
    }
    this.activeDeltapackSource = null;
    this.activeDeltapackGain = null;
  }

  public playCountdownTick(step: 3 | 2 | 1 | 0): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (step > 0) {
      const freq = step === 3 ? 440 : step === 2 ? 523.25 : 659.25;
      this.tone(ctx, 'sine', freq, now, 0.24, 0.11);
      this.tone(ctx, 'triangle', freq * 2, now, 0.12, 0.032);
    } else {
      [659.25, 880, 1318.5].forEach((f, i) => {
        this.tone(ctx, 'sine', f, now + i * 0.025, 0.34, 0.11);
      });
    }
  }

  /**
   * Alarming neon violet charge telegraph right before beam salvos fire (~0.72s).
   */
  public playBeamChargeWarning(salvoCount = 1): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const intensity = Math.min(1.4, 0.88 + salvoCount * 0.16);

    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(240, now);
    sweep.frequency.exponentialRampToValueAtTime(1040 + salvoCount * 140, now + 0.66);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.66);
    filter.Q.value = 3.4;

    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.linearRampToValueAtTime(0.068 * intensity, now + 0.56);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.70);

    sweep.connect(filter);
    filter.connect(sweepGain);
    sweepGain.connect(ctx.destination);
    sweep.start(now);
    sweep.stop(now + 0.72);

    const pipTimes = [0, 0.22, 0.40, 0.54];
    pipTimes.forEach((off, idx) => {
      const freq = 780 + idx * 195 + salvoCount * 55;
      this.tone(ctx, 'triangle', freq, now + off, 0.09, 0.06 * intensity);
    });
  }

  public playArrowWarning(): void {
    this.playBeamChargeWarning(1);
  }

  /**
   * Real uploaded magic beam discharge SFX: shoot1.mp3
   * Triggered once per beam salvo with subtle pitch & gain variation.
   */
  public playArrowRayZip(salvoCount = 1): void {
    const ctx = this.getContext();
    if (ctx && this.shootBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.shootBuffer;
        // Subtle pitch variance + slightly richer punch for multi-beam salvos
        const baseRate = 0.96 + (salvoCount - 1) * 0.03;
        src.playbackRate.value = baseRate + (Math.random() - 0.5) * 0.12;

        const gain = ctx.createGain();
        const peak = Math.min(0.62, 0.42 + (salvoCount - 1) * 0.07 + (Math.random() - 0.5) * 0.05);
        gain.gain.setValueAtTime(peak, ctx.currentTime);

        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        return;
      } catch {
        // Fall through to lightweight fallback
      }
    }

    // Fallback only while shoot1.mp3 finishes decoding on first frame
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1750 + salvoCount * 140, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.16);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playFlowerDing(type: FlowerType): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    if (type === 'blue') {
      this.tone(ctx, 'sine', 900 * jitter, now, 0.13, 0.085);
      this.tone(ctx, 'triangle', 1800 * jitter, now, 0.08, 0.032);
    } else if (type === 'violet') {
      this.tone(ctx, 'sine', 740 * jitter, now, 0.22, 0.105);
      this.tone(ctx, 'sine', 1108.7 * jitter, now + 0.045, 0.25, 0.09);
      this.tone(ctx, 'triangle', 1480 * jitter, now + 0.045, 0.18, 0.038);
    } else {
      const notes = [659.25, 880, 1174.66, 1567.98, 2093];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.046;
        this.tone(ctx, 'sine', freq, t, 0.44, 0.12);
        this.tone(ctx, 'triangle', freq * 2, t, 0.24, 0.035);
      });
    }
  }

  public playStep(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'triangle', 124 + Math.random() * 26, now, 0.034, 0.022);
  }

  public playLand(onRoof = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'triangle', onRoof ? 185 : 108, now, 0.075, 0.052);
    this.tone(ctx, 'sine', onRoof ? 310 : 72, now, 0.06, 0.028);
  }

  public playBrazierPass(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.03, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /**
   * Real uploaded hang-glider / flight activation SFX: deltapack.mp3
   * Includes strict 190ms cooldown/debounce and cleanly replaces any prior activation to prevent stacking/clipping!
   */
  public playWingLift(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDeltapackMs < this.DELTAPACK_COOLDOWN_MS) return;
    this.lastDeltapackMs = nowMs;

    const ctx = this.getContext();
    if (ctx && this.deltapackBuffer) {
      try {
        // Gently fade previous activation if still ringing
        if (this.activeDeltapackGain && this.activeDeltapackSource) {
          this.activeDeltapackGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
        }

        const src = ctx.createBufferSource();
        src.buffer = this.deltapackBuffer;
        src.playbackRate.value = 0.97 + Math.random() * 0.07;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.42, ctx.currentTime);

        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();

        this.activeDeltapackSource = src;
        this.activeDeltapackGain = gain;
        src.onended = () => {
          if (this.activeDeltapackSource === src) {
            this.activeDeltapackSource = null;
            this.activeDeltapackGain = null;
          }
        };
        return;
      } catch {
        // Fall through to lightweight fallback
      }
    }

    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.048, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playArrowImpact(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'square', 260, now, 0.06, 0.042);
    this.tone(ctx, 'triangle', 135, now, 0.1, 0.055);
  }

  public playCrash(): void {
    this.stopWind();
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.4);
    gain.gain.setValueAtTime(0.17, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.44);
    this.tone(ctx, 'triangle', 460, now, 0.14, 0.08);
    this.tone(ctx, 'square', 105, now + 0.04, 0.24, 0.06);
  }

  public playRevive(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.tone(ctx, 'sine', freq, now + i * 0.05, 0.36, 0.095);
    });
  }

  public playUiClick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.tone(ctx, 'triangle', 640, ctx.currentTime, 0.048, 0.045);
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const gameAudio = new GameAudio();
