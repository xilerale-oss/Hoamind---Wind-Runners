import { AUDIO_PATHS, type FlowerType, type RunnerId } from './types';

/**
 * Hybrid HTMLAudio + Web Audio engine for Hoamind - Wind Runners.
 * - Background music: wings.mp3 (forced ON on initial home screen load, looped low bed,
 *   starts on the very first user gesture, respects manual MUSIC ON/OFF & tab visibility)
 * - Flight/glider activation SFX: delta-power.mp3 (decoded Web Audio buffer with clean cooldown/debounce
 *   and smooth crossfade/release so rapid taps never clip or overlap harshly)
 * - Magic beam salvo SFX: shoot1.mp3 (subtle pitch/gain variance per salvo)
 * - Diamond aura shield pickup SFX: power.mp3
 * - Game Over popup SFX: hoamind-victory.mp3 (stops cleanly on restart/revive/menu/visibility loss)
 * - Crisp Web Audio cues for UI clicks, toggles, popups, character select, pickups & impacts,
 *   all routed through a dynamics compressor limiter so SFX cuts cleanly above the music.
 */
class GameAudio {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private musicEnabled = true;
  private musicDucked = false;
  private tabHidden = false;
  private userUnlocked = false;

  // Real uploaded background music track (wings.mp3) — lowered bed so SFX cuts clearly
  private musicEl: HTMLAudioElement | null = null;
  private readonly MUSIC_VOL_FULL = 0.18;
  private readonly MUSIC_VOL_DUCK = 0.07;

  // Decoded Web Audio buffers for zero-latency SFX playback
  private deltaPowerBuffer: AudioBuffer | null = null;
  private shootBuffer: AudioBuffer | null = null;
  private powerBuffer: AudioBuffer | null = null;
  private victoryBuffer: AudioBuffer | null = null;
  private buffersLoading = false;

  // Clean cooldown/debounce & active voice tracking for delta-power.mp3
  private lastDeltaMs = 0;
  private readonly DELTA_COOLDOWN_MS = 180;
  private activeDeltaSource: AudioBufferSourceNode | null = null;
  private activeDeltaGain: GainNode | null = null;
  private wasHoldingInAir = false;

  // Active voice tracking for hoamind-victory.mp3 (prevents overlapping glitches on instant restart)
  private activeVictorySource: AudioBufferSourceNode | null = null;
  private activeVictoryGain: GainNode | null = null;

  // Reusable noise buffer for subtle gliding wind bed
  private noiseBuffer: AudioBuffer | null = null;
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

    if (!this.musicEnabled || this.tabHidden) {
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

  public isMusicPlaying(): boolean {
    return !!this.musicEl && !this.musicEl.paused;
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

  public setTabHidden(hidden: boolean): void {
    this.tabHidden = hidden;
    this.syncMusicPlayback();
    if (hidden) {
      this.stopWind();
      this.stopGameOverVictory();
    }
    if (this.ctx && this.masterGain) {
      const target = hidden ? 0.0001 : 1.0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  private ensureAudioGraph(): AudioNode | null {
    if (!this.ctx) return null;
    if (!this.masterGain || !this.sfxBus) {
      const master = this.ctx.createGain();
      master.gain.value = this.tabHidden ? 0.0001 : 1.0;

      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 18;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.14;

      const sfx = this.ctx.createGain();
      sfx.gain.value = 1.0;

      sfx.connect(limiter);
      limiter.connect(master);
      master.connect(this.ctx.destination);

      this.sfxBus = sfx;
      this.masterGain = master;
    }
    return this.sfxBus;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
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
    this.noiseBuffer = buffer;
    return buffer;
  }

  private loadSfxBuffers(): void {
    if (!this.ctx || this.buffersLoading) return;
    this.buffersLoading = true;

    const loadOne = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok || !this.ctx) return null;
        const arr = await res.arrayBuffer();
        if (!this.ctx) return null;
        return await this.ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    };

    void Promise.all([
      loadOne(AUDIO_PATHS.sfxDeltaPower),
      loadOne(AUDIO_PATHS.sfxShoot1),
      loadOne(AUDIO_PATHS.sfxPower),
      loadOne(AUDIO_PATHS.sfxVictory),
    ]).then(([deltaPower, shoot, power, victory]) => {
      this.deltaPowerBuffer = deltaPower;
      this.shootBuffer = shoot;
      this.powerBuffer = power;
      this.victoryBuffer = victory;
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
      if (this.ctx && this.ctx.state === 'suspended' && !this.tabHidden) {
        void this.ctx.resume();
      }
      this.ensureAudioGraph();
      this.ensureWindLoop();
      this.syncMusicPlayback();
      // Decode Tier 2 SFX buffers asynchronously off the gesture hot path
      setTimeout(() => {
        this.loadSfxBuffers();
      }, 0);
    } catch {
      // Audio unavailable
    }
  }

  private getContext(): { ctx: AudioContext; bus: AudioNode } | null {
    if (!this.ctx || this.tabHidden) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const bus = this.ensureAudioGraph();
    if (!bus) return null;
    return { ctx: this.ctx, bus };
  }

  private ensureWindLoop(): void {
    const graph = this.getContext();
    if (!graph || this.windRunning) return;
    const { ctx, bus } = graph;
    try {
      const source = ctx.createBufferSource();
      source.buffer = this.ensureNoiseBuffer(ctx);
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 380;
      filter.Q.value = 0.9;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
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

    if (!active || this.tabHidden) {
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.07);
      this.fadeDeltaVoice(0.05);
      this.wasHoldingInAir = false;
      return;
    }

    const speedFactor = Math.min(1, Math.abs(vy) / 480);
    if (onGround) {
      this.windGain.gain.setTargetAtTime(0.018, now, 0.10);
      this.windFilter.frequency.setTargetAtTime(320, now, 0.12);
      this.windFilter.Q.setTargetAtTime(0.7, now, 0.1);
      if (this.wasHoldingInAir) {
        this.fadeDeltaVoice(0.08);
      }
      this.wasHoldingInAir = false;
    } else if (holding) {
      this.windGain.gain.setTargetAtTime(0.048 + speedFactor * 0.032, now, 0.05);
      this.windFilter.frequency.setTargetAtTime(640 + speedFactor * 420, now, 0.06);
      this.windFilter.Q.setTargetAtTime(1.1, now, 0.06);
      this.wasHoldingInAir = true;
    } else {
      // Gently let delta-power.mp3 tail breathe as the glider softens into descent
      this.windGain.gain.setTargetAtTime(0.036 + speedFactor * 0.028, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(420 + speedFactor * 240, now, 0.08);
      this.windFilter.Q.setTargetAtTime(1.0, now, 0.08);
      if (this.wasHoldingInAir && this.activeDeltaGain) {
        try {
          this.activeDeltaGain.gain.setTargetAtTime(0.28, now, 0.12);
        } catch {
          // Ignore already-stopped node
        }
      }
      this.wasHoldingInAir = false;
    }
  }

  private fadeDeltaVoice(tau = 0.03): void {
    if (this.activeDeltaGain && this.ctx) {
      const src = this.activeDeltaSource;
      const g = this.activeDeltaGain;
      try {
        const now = this.ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, tau);
        if (src) {
          src.stop(now + Math.max(0.08, tau * 4));
        }
      } catch {
        // Ignore already-stopped node
      }
    }
    this.activeDeltaSource = null;
    this.activeDeltaGain = null;
  }

  public stopWind(): void {
    if (this.ctx && this.windGain) {
      this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
    this.fadeDeltaVoice(0.04);
    this.wasHoldingInAir = false;
  }

  /**
   * Real uploaded hang-glider / flight activation SFX: delta-power.mp3
   * Includes clean 180ms cooldown/debounce and smooth fade-out replacement so rapid taps
   * never clip or overlap harshly.
   */
  public playWingLift(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDeltaMs < this.DELTA_COOLDOWN_MS) return;
    this.lastDeltaMs = nowMs;

    const graph = this.getContext();
    if (!graph || !this.deltaPowerBuffer) return;
    const { ctx, bus } = graph;

    try {
      // Smoothly attenuate any active flight voice before triggering a fresh burst
      this.fadeDeltaVoice(0.025);

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.deltaPowerBuffer;
      src.playbackRate.value = 0.97 + Math.random() * 0.07;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.76, now + 0.014);

      src.connect(gain);
      gain.connect(bus);
      src.start(now);

      this.activeDeltaSource = src;
      this.activeDeltaGain = gain;
      src.onended = () => {
        if (this.activeDeltaSource === src) {
          this.activeDeltaSource = null;
          this.activeDeltaGain = null;
        }
      };
    } catch {
      // Ignore transient Web Audio error
    }
  }

  public playCountdownTick(step: 3 | 2 | 1 | 0): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    if (step > 0) {
      const freq = step === 3 ? 440 : step === 2 ? 523.25 : 659.25;
      this.tone(ctx, bus, 'sine', freq, now, 0.25, 0.24);
      this.tone(ctx, bus, 'triangle', freq * 2, now, 0.13, 0.08);
    } else {
      [659.25, 880, 1318.5].forEach((f, i) => {
        this.tone(ctx, bus, 'sine', f, now + i * 0.028, 0.36, 0.24);
        this.tone(ctx, bus, 'triangle', f * 1.5, now + i * 0.028, 0.18, 0.06);
      });
    }
  }

  /**
   * Alarming neon violet charge telegraph right before beam salvos fire (~0.72s).
   */
  public playBeamChargeWarning(salvoCount = 1): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    const intensity = Math.min(1.4, 0.92 + salvoCount * 0.16);

    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(240, now);
    sweep.frequency.exponentialRampToValueAtTime(1080 + salvoCount * 140, now + 0.66);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.66);
    filter.Q.value = 3.2;

    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.linearRampToValueAtTime(0.145 * intensity, now + 0.56);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.70);

    sweep.connect(filter);
    filter.connect(sweepGain);
    sweepGain.connect(bus);
    sweep.start(now);
    sweep.stop(now + 0.72);

    const pipTimes = [0, 0.22, 0.40, 0.54];
    pipTimes.forEach((off, idx) => {
      const freq = 780 + idx * 195 + salvoCount * 55;
      this.tone(ctx, bus, 'triangle', freq, now + off, 0.095, 0.13 * intensity);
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
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;

    if (this.shootBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.shootBuffer;
        const baseRate = 0.96 + (salvoCount - 1) * 0.03;
        src.playbackRate.value = baseRate + (Math.random() - 0.5) * 0.12;

        const gain = ctx.createGain();
        const peak = Math.min(0.88, 0.72 + (salvoCount - 1) * 0.08 + (Math.random() - 0.5) * 0.05);
        gain.gain.setValueAtTime(peak, ctx.currentTime);

        src.connect(gain);
        gain.connect(bus);
        src.start();
        return;
      } catch {
        // Fall through to lightweight fallback
      }
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1750 + salvoCount * 140, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.16);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playFlowerDing(type: FlowerType): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    if (type === 'blue') {
      this.tone(ctx, bus, 'sine', 920 * jitter, now, 0.15, 0.21);
      this.tone(ctx, bus, 'triangle', 1840 * jitter, now, 0.09, 0.08);
    } else if (type === 'violet') {
      this.tone(ctx, bus, 'sine', 740 * jitter, now, 0.24, 0.24);
      this.tone(ctx, bus, 'sine', 1108.7 * jitter, now + 0.045, 0.28, 0.21);
      this.tone(ctx, bus, 'triangle', 1480 * jitter, now + 0.045, 0.20, 0.09);
    } else {
      const notes = [659.25, 880, 1174.66, 1567.98, 2093];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.046;
        this.tone(ctx, bus, 'sine', freq, t, 0.46, 0.25);
        this.tone(ctx, bus, 'triangle', freq * 2, t, 0.26, 0.085);
      });
    }
  }

  public playStep(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    this.tone(ctx, bus, 'triangle', 128 + Math.random() * 28, now, 0.036, 0.055);
  }

  public playLand(onRoof = false): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    this.tone(ctx, bus, 'triangle', onRoof ? 195 : 110, now, 0.085, 0.13);
    this.tone(ctx, bus, 'sine', onRoof ? 330 : 74, now, 0.07, 0.08);
  }

  public playBrazierPass(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playArrowImpact(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    this.tone(ctx, bus, 'square', 260, now, 0.065, 0.11);
    this.tone(ctx, bus, 'triangle', 135, now, 0.11, 0.14);
  }

  public playCrash(): void {
    this.stopWind();
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.42);
    gain.gain.setValueAtTime(0.30, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.46);
    this.tone(ctx, bus, 'triangle', 460, now, 0.15, 0.18);
    this.tone(ctx, bus, 'square', 105, now + 0.04, 0.25, 0.13);
  }

  /** Stop any currently playing hoamind-victory.mp3 voice immediately with smooth short fade */
  public stopGameOverVictory(): void {
    if (this.activeVictoryGain && this.ctx) {
      const src = this.activeVictorySource;
      const g = this.activeVictoryGain;
      try {
        const now = this.ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.02);
        if (src) {
          src.stop(now + 0.08);
        }
      } catch {
        // Ignore already-stopped node
      }
    }
    this.activeVictorySource = null;
    this.activeVictoryGain = null;
  }

  /** Play hoamind-victory.mp3 cleanly when the Game Over popup opens */
  public playGameOverVictory(): void {
    this.stopGameOverVictory();
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;

    if (this.victoryBuffer) {
      try {
        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = this.victoryBuffer;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.84, now + 0.02);

        src.connect(gain);
        gain.connect(bus);
        src.start(now);

        this.activeVictorySource = src;
        this.activeVictoryGain = gain;
        src.onended = () => {
          if (this.activeVictorySource === src) {
            this.activeVictorySource = null;
            this.activeVictoryGain = null;
          }
        };
        return;
      } catch {
        // Fall through to lightweight chime fallback
      }
    }

    this.playGameOverSting();
  }

  public playGameOverSting(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    const notes = [523.25, 440, 349.23, 261.63];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.09;
      this.tone(ctx, bus, 'triangle', freq, t, 0.36, 0.18 - idx * 0.02);
      this.tone(ctx, bus, 'sine', freq * 0.5, t, 0.42, 0.12);
    });
  }

  public playRevive(): void {
    this.stopGameOverVictory();
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.tone(ctx, bus, 'sine', freq, now + i * 0.05, 0.38, 0.22);
      this.tone(ctx, bus, 'triangle', freq * 1.5, now + i * 0.05, 0.18, 0.06);
    });
  }

  /** Real uploaded Diamond Aura Portal pickup SFX: power.mp3 (5s beam & flame immunity) */
  public playAuraPickup(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;

    if (this.powerBuffer) {
      try {
        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = this.powerBuffer;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.86, now + 0.015);

        src.connect(gain);
        gain.connect(bus);
        src.start(now);
        return;
      } catch {
        // Fall through to harmonic chime fallback
      }
    }

    const now = ctx.currentTime;
    const chord = [587.33, 880, 1174.66, 1760, 2349.32];
    chord.forEach((freq, i) => {
      const t = now + i * 0.038;
      this.tone(ctx, bus, 'sine', freq, t, 0.42, 0.22 - i * 0.015);
      this.tone(ctx, bus, 'triangle', freq * 1.5, t, 0.22, 0.065);
    });
  }

  /** Bright glass-like shield deflection ping when aura absorbs a beam or brazier */
  public playAuraDeflect(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    this.tone(ctx, bus, 'triangle', 1040 * jitter, now, 0.14, 0.18);
    this.tone(ctx, bus, 'sine', 1560 * jitter, now + 0.015, 0.18, 0.14);
  }

  public playUiClick(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    this.tone(ctx, bus, 'triangle', 720, now, 0.052, 0.14);
    this.tone(ctx, bus, 'sine', 1080, now + 0.01, 0.036, 0.06);
  }

  public playToggle(on: boolean): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    if (on) {
      this.tone(ctx, bus, 'sine', 520, now, 0.07, 0.13);
      this.tone(ctx, bus, 'triangle', 780, now + 0.04, 0.08, 0.12);
    } else {
      this.tone(ctx, bus, 'sine', 660, now, 0.07, 0.12);
      this.tone(ctx, bus, 'triangle', 440, now + 0.04, 0.08, 0.11);
    }
  }

  public playPopupOpen(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    this.tone(ctx, bus, 'sine', 440, now, 0.12, 0.12);
    this.tone(ctx, bus, 'triangle', 660, now + 0.03, 0.14, 0.09);
  }

  public playPopupClose(): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    this.tone(ctx, bus, 'sine', 580, now, 0.10, 0.11);
    this.tone(ctx, bus, 'triangle', 390, now + 0.025, 0.11, 0.08);
  }

  public playCharacterSelect(runner: RunnerId): void {
    const graph = this.getContext();
    if (!graph) return;
    const { ctx, bus } = graph;
    const now = ctx.currentTime;
    if (runner === 'pampi') {
      this.tone(ctx, bus, 'sine', 587.33, now, 0.16, 0.17);
      this.tone(ctx, bus, 'triangle', 880, now + 0.045, 0.22, 0.13);
    } else {
      this.tone(ctx, bus, 'sine', 440, now, 0.18, 0.18);
      this.tone(ctx, bus, 'triangle', 659.25, now + 0.05, 0.22, 0.13);
    }
  }

  private tone(
    ctx: AudioContext,
    bus: AudioNode,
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
    gain.connect(bus);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const gameAudio = new GameAudio();
