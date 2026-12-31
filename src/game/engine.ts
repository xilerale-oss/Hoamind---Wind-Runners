import { gameAudio } from './audio';
import {
  buildNextIslandPlan,
  createDirectorState,
  type IslandDirectorState,
} from './director';
import { renderGameFrame } from './renderer';
import {
  buildBeamSalvo,
  buildObstacleGeometry,
  canAffordRevive,
  clampDt,
  computeDistanceMeters,
  computeScoreBreakdown,
  createInitialPlayer,
  getArrowRayHitbox,
  getDifficultyTier,
  getNextReviveCost,
  getPlayerHitbox,
  overlapRect,
  stepPlayerPhysics,
} from './rules';
import { loadTieredSprites } from './sprites';
import { loadProgress, saveProgress } from './storage';
import {
  validateAndSanitizeBeamSalvo,
  validateAndSanitizeIslandPlan,
} from './validator';
import {
  AURA_CONFIG,
  FLOWER_VALUES,
  GROUND_ART,
  PHYSICS,
  REVIVE_CONFIG,
  WORLD,
  type ArrowRay,
  type ArrowWarning,
  type AuraPortal,
  type ChunkIntensity,
  type DecorElement,
  type FailReason,
  type Flower,
  type FlowerType,
  type GamePhase,
  type GroundSegment,
  type GroundTileKind,
  type HudSnapshot,
  type Obstacle,
  type Particle,
  type PlayerState,
  type RuinStyle,
  type RunSummary,
  type RunnerId,
  type ScorePopup,
} from './types';

interface PendingArrow {
  delay: number;
  yOffset: number;
  angle: number;
}

export interface EngineCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSummaryReady: (summary: RunSummary) => void;
  onCountdownChange?: (count: 3 | 2 | 1 | 0 | null) => void;
}

const POOL_SIZES = {
  segments: 28,
  decor: 24,
  obstacles: 28,
  arrows: 20,
  warnings: 16,
  flowers: 84,
  auraPortals: 12,
  particles: 160,
  popups: 24,
} as const;

export class WindRunnersEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private rafId = 0;
  private lastTimestamp = 0;
  private resizeObserver: ResizeObserver | null = null;
  private viewW: number = WORLD.WIDTH;
  private viewH: number = WORLD.HEIGHT;

  // Game state
  private phase: GamePhase = 'title';
  private runner: RunnerId = 'pampi';
  private scrollDist = 0;
  private time = 0;
  private elapsedSeconds = 0;
  private lastHudPush = 0;

  // Countdown & brief "GO!" flash
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private goFlashTimer = 0;

  // Scoring & Ding economy
  private blueCount = 0;
  private violetCount = 0;
  private goldCount = 0;
  private activeStreak = 0;
  private bestStreak = 0;
  private lastFlowerCollectTime = -99;
  private revivesUsed = 0;
  private bestScore = 0;
  private bestDistance = 0;
  private dingBank: number = REVIVE_CONFIG.WELCOME_DING_BANK;
  private runBanked = false;

  // Marked death & juice timers
  private hitstopTimer = 0;
  private failDelayTimer = 0;
  private trauma = 0;
  private hitFlash = 0;
  private crashVignette = 0;

  // Seamless island sequencing director & dynamic beam salvos
  private director: IslandDirectorState = createDirectorState();
  private nextChunkX = 0;
  private pendingArrows: PendingArrow[] = [];
  private volleyCounter = 0;
  private groundSeed = 1;
  private beamSalvoTimer = 5.4;
  private intensityZones: Array<{ endX: number; intensity: ChunkIntensity }> = [];
  private volleyCounts = new Map<number, number>();
  private playedVolleys = new Set<number>();

  // Zero-GC pooled entity arrays
  private player: PlayerState = createInitialPlayer();
  private segments: GroundSegment[] = [];
  private decor: DecorElement[] = [];
  private obstacles: Obstacle[] = [];
  private arrows: ArrowRay[] = [];
  private warnings: ArrowWarning[] = [];
  private flowers: Flower[] = [];
  private auraPortals: AuraPortal[] = [];
  private particles: Particle[] = [];
  private popups: ScorePopup[] = [];
  private particleCursor = 0;

  private boostEmitAccum = 0;
  private smokeEmitAccum = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D Canvas context unavailable');
    this.ctx = context;
    this.callbacks = callbacks;

    const progress = loadProgress();
    this.runner = progress.runner;
    this.bestScore = progress.bestScore;
    this.bestDistance = progress.bestDistance;
    this.dingBank = progress.dingBank;
    gameAudio.setMusicEnabled(true);

    this.initPools();
    this.resetWorldForMenu();
    this.handleResize();
    this.bindObservers();

    void loadTieredSprites(this.runner);
    this.syncBodyState();
  }

  private initPools(): void {
    this.segments = Array.from({ length: POOL_SIZES.segments }, () => ({
      active: false,
      x: 0,
      w: 0,
      tileKind: 'ground_mid_ruins',
      styleSeed: 0,
      ruinStyle: 'low_merlon',
      isBridgeDeck: false,
    }));
    this.decor = Array.from({ length: POOL_SIZES.decor }, () => ({
      active: false,
      kind: 'arch_tall',
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      layer: 'back',
      seed: 0,
    }));
    this.obstacles = Array.from({ length: POOL_SIZES.obstacles }, () => ({
      active: false,
      kind: 'brazier_ground',
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      hitbox: { x: 0, y: 0, w: 0, h: 0 },
      flameHitbox: undefined,
      flameExtinguished: false,
      solidForArrows: true,
      animPhase: 0,
      mountHeight: 0,
      passedSoundPlayed: false,
    }));
    this.arrows = Array.from({ length: POOL_SIZES.arrows }, () => ({
      active: false,
      x: 0,
      y: 0,
      angle: 0,
      length: 162,
      speed: PHYSICS.ARROW_SPEED,
      phase: 0,
    }));
    this.warnings = Array.from({ length: POOL_SIZES.warnings }, () => ({
      active: false,
      y: 0,
      angle: 0,
      timer: 0,
      duration: PHYSICS.ARROW_WARNING_DURATION,
      volleyId: 0,
    }));
    this.flowers = Array.from({ length: POOL_SIZES.flowers }, () => ({
      active: false,
      type: 'blue',
      x: 0,
      y: 0,
      radius: 25,
      bobPhase: 0,
    }));
    this.auraPortals = Array.from({ length: POOL_SIZES.auraPortals }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: AURA_CONFIG.PICKUP_RADIUS,
      phase: 0,
    }));
    this.particles = Array.from({ length: POOL_SIZES.particles }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 4,
      color: '#ffffff',
      alpha: 1,
      gravity: 0,
    }));
    this.popups = Array.from({ length: POOL_SIZES.popups }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -60,
      text: '',
      color: '#ffe07d',
      life: 0,
      maxLife: 0.78,
      scale: 1,
    }));
  }

  private clearPools(): void {
    this.segments.forEach((s) => (s.active = false));
    this.decor.forEach((d) => (d.active = false));
    this.obstacles.forEach((o) => (o.active = false));
    this.arrows.forEach((a) => (a.active = false));
    this.warnings.forEach((w) => (w.active = false));
    this.flowers.forEach((f) => (f.active = false));
    this.auraPortals.forEach((p) => (p.active = false));
    this.particles.forEach((p) => (p.active = false));
    this.popups.forEach((p) => (p.active = false));
    this.pendingArrows = [];
  }

  private spawnSegment(
    x: number,
    w: number,
    tileKind: GroundTileKind = 'ground_mid_ruins',
    ruinStyle: RuinStyle = 'low_merlon',
    isBridgeDeck = false,
  ): GroundSegment | null {
    const slot = this.segments.find((s) => !s.active);
    if (!slot) return null;
    slot.active = true;
    slot.x = x;
    slot.w = w;
    slot.tileKind = tileKind;
    slot.styleSeed = this.groundSeed++;
    slot.ruinStyle = ruinStyle;
    slot.isBridgeDeck = isBridgeDeck;
    return slot;
  }

  private resetWorldForMenu(): void {
    gameAudio.stopWind();
    this.clearPools();
    this.player = createInitialPlayer();
    this.scrollDist = 0;
    this.elapsedSeconds = 0;
    this.blueCount = 0;
    this.violetCount = 0;
    this.goldCount = 0;
    this.activeStreak = 0;
    this.bestStreak = 0;
    this.revivesUsed = 0;
    this.runBanked = false;
    this.crashVignette = 0;
    this.countdownTimer = 0;
    this.goFlashTimer = 0;
    this.callbacks.onCountdownChange?.(null);

    this.spawnSegment(0, GROUND_ART.FULL_W, 'ground_start_gate', 'low_merlon', false);
    this.spawnSegment(GROUND_ART.FULL_W, GROUND_ART.FULL_W, 'ground_mid_ruins', 'low_merlon', false);
    this.spawnSegment(GROUND_ART.FULL_W * 2, GROUND_ART.FULL_W, 'ground_mid_ruins', 'low_merlon', false);

    const slot = this.obstacles.find((o) => !o.active);
    if (slot) {
      const geo = buildObstacleGeometry('brazier_low', 740, 0);
      slot.active = true;
      slot.kind = 'brazier_low';
      slot.x = geo.x;
      slot.y = geo.y;
      slot.w = geo.w;
      slot.h = geo.h;
      slot.hitbox = geo.hitbox;
      slot.flameHitbox = geo.flameHitbox;
      slot.flameExtinguished = false;
      slot.solidForArrows = true;
      slot.animPhase = 0;
      slot.passedSoundPlayed = true;
    }

    for (let i = 0; i < 4; i++) {
      this.spawnFlower('blue', 540 + i * 68, WORLD.GROUND_Y - 52);
    }
  }

  public startRun(): void {
    gameAudio.stopWind();
    gameAudio.stopGameOverVictory();
    this.clearPools();
    this.player = createInitialPlayer();
    this.player.holding = false;
    this.player.prevHolding = false;

    this.elapsedSeconds = 0;
    this.blueCount = 0;
    this.violetCount = 0;
    this.goldCount = 0;
    this.activeStreak = 0;
    this.bestStreak = 0;
    this.lastFlowerCollectTime = -99;
    this.revivesUsed = 0;
    this.runBanked = false;
    this.hitstopTimer = 0;
    this.failDelayTimer = 0;
    this.trauma = 0;
    this.hitFlash = 0;
    this.crashVignette = 0;
    this.director = createDirectorState();
    this.nextChunkX = 0;
    this.intensityZones = [];
    // Suppress magic beams cleanly during opening ~5.2s grace window
    this.beamSalvoTimer = 5.2;

    // Build safe grace opening island (ground_start_gate -> ground_mid_ruins -> ground_end_right_gap -> bridge)
    this.spawnNextChunk();
    while (this.nextChunkX < WORLD.WIDTH + 560) {
      this.spawnNextChunk();
    }

    // Enter crisp 3-second countdown overlay before world begins scrolling
    this.countdownTimer = 3.0;
    this.lastCountdownInt = 3;
    this.goFlashTimer = 0;
    this.setPhase('countdown');
    this.callbacks.onCountdownChange?.(3);
    gameAudio.playCountdownTick(3);
    this.pushHud(true);
  }

  /**
   * Revive right at crash point by spending 500 DING (max 1 per run).
   * Restores exact distance, multiplier, streak, and collected flowers with ~1.45s invulnerability.
   */
  public reviveRun(): boolean {
    const cost = getNextReviveCost(this.revivesUsed);
    if (cost === null || !canAffordRevive(this.dingBank, this.revivesUsed)) return false;

    this.dingBank -= cost;
    this.revivesUsed++;
    const progress = loadProgress();
    saveProgress({ ...progress, dingBank: this.dingBank, runner: this.runner });

    // Clear immediate hazards directly around the runner so revive never chain-kills
    for (let i = 0; i < this.arrows.length; i++) {
      const a = this.arrows[i];
      if (a.active && a.x < WORLD.PLAYER_X + 460) a.active = false;
    }
    for (let i = 0; i < this.warnings.length; i++) {
      this.warnings[i].active = false;
    }
    this.pendingArrows = [];
    this.beamSalvoTimer = Math.max(this.beamSalvoTimer, 2.2);

    const overFloor = this.segments.some(
      (s) => s.active && this.player.x >= s.x - 16 && this.player.x <= s.x + s.w + 16,
    );
    if (!overFloor) {
      this.spawnSegment(this.player.x - 160, 320, 'bridge', 'low_merlon', true);
    }

    this.player.alive = true;
    this.player.y = Math.min(WORLD.GROUND_Y - 96, Math.max(160, this.player.y));
    this.player.vy = -120;
    this.player.onGround = false;
    this.player.holding = false;
    this.player.prevHolding = false;
    this.player.animState = 'glide-down';
    this.player.tilt = 0;
    this.player.failReason = null;
    this.player.invulnTimer = REVIVE_CONFIG.INVULN_DURATION;

    this.crashVignette = 0;
    this.trauma = 0.2;
    this.hitFlash = 0;
    this.failDelayTimer = 0;
    this.hitstopTimer = 0;

    gameAudio.playRevive();
    this.emitBurst(this.player.x, this.player.y - 42, 24, '#ffe07d', 210);
    this.lastTimestamp = performance.now();
    this.setPhase('playing');
    this.pushHud(true);
    return true;
  }

  /** Called when player declines revive or lacks Dings — banks run Dings & finalizes records */
  public finalizeSummary(): void {
    gameAudio.stopWind();
    if (!this.runBanked) {
      this.runBanked = true;
      const summary = this.buildSummarySnapshot();
      this.dingBank += summary.flowerScore;
      if (summary.finalScore > this.bestScore) this.bestScore = summary.finalScore;
      if (summary.distanceMeters > this.bestDistance) this.bestDistance = summary.distanceMeters;

      const cur = loadProgress();
      saveProgress({
        ...cur,
        bestScore: this.bestScore,
        bestDistance: this.bestDistance,
        dingBank: this.dingBank,
        runner: this.runner,
      });

      this.setPhase('gameover');
      this.callbacks.onSummaryReady({
        ...summary,
        bestScore: this.bestScore,
        bestDistance: this.bestDistance,
        dingBank: this.dingBank,
      });
      return;
    }
    this.setPhase('gameover');
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    gameAudio.setMusicDucked(next === 'paused' || next === 'revive' || next === 'gameover');
    this.syncBodyState();
    this.callbacks.onPhaseChange(next);
  }

  public setRunner(runner: RunnerId): void {
    this.runner = runner;
    this.syncBodyState();
    if (this.phase === 'playing') this.pushHud(true);
  }

  public setHolding(holding: boolean): void {
    if (this.phase !== 'playing' || !this.player.alive) {
      this.player.holding = false;
      return;
    }
    this.player.holding = holding;
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.player.holding = false;
      gameAudio.stopWind();
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.lastTimestamp = performance.now();
      this.setPhase('playing');
    }
  }

  public openCharacterSelect(): void {
    this.player.holding = false;
    gameAudio.stopWind();
    gameAudio.stopGameOverVictory();
    this.resetWorldForMenu();
    this.setPhase('select');
  }

  public returnToMenu(): void {
    this.player.holding = false;
    gameAudio.stopWind();
    gameAudio.stopGameOverVictory();
    this.resetWorldForMenu();
    this.setPhase('title');
  }

  public getDingBank(): number {
    return this.dingBank;
  }

  private syncBodyState(): void {
    document.body.dataset.state = this.phase;
    document.body.dataset.runner = this.runner;
  }

  private bindObservers(): void {
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.viewW = Math.max(1, rect.width);
    this.viewH = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.viewW * dpr);
    this.canvas.height = Math.round(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  public startLoop(): void {
    if (this.rafId) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const dt = clampDt((now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      this.update(dt);
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    gameAudio.stopWind();
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
  }

  private spawnFlower(type: FlowerType, x: number, y: number): void {
    const slot = this.flowers.find((f) => !f.active);
    if (!slot) return;
    slot.active = true;
    slot.type = type;
    slot.x = x;
    slot.y = y;
    slot.radius = type === 'gold' ? 30 : type === 'violet' ? 25 : 23;
    slot.bobPhase = x * 0.013;
  }

  private spawnAuraPortal(x: number, y: number): void {
    const slot = this.auraPortals.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = AURA_CONFIG.PICKUP_RADIUS;
    slot.phase = x * 0.011;
  }

  private spawnArrowWarning(y: number, angle: number, volleyId: number): void {
    const slot = this.warnings.find((w) => !w.active);
    if (!slot) return;
    slot.active = true;
    slot.y = Math.max(WORLD.CEILING_Y + 46, Math.min(WORLD.GROUND_Y - 40, y));
    slot.angle = angle;
    slot.duration = PHYSICS.ARROW_WARNING_DURATION;
    slot.timer = PHYSICS.ARROW_WARNING_DURATION;
    slot.volleyId = volleyId;
  }

  private spawnArrowRay(y: number, angle: number, playAudio: boolean, salvoSize: number): void {
    const slot = this.arrows.find((a) => !a.active);
    if (!slot) return;
    slot.active = true;
    slot.x = WORLD.WIDTH + 14;
    slot.y = y;
    slot.angle = angle;
    slot.length = 166;
    slot.speed = PHYSICS.ARROW_SPEED;
    slot.phase = Math.random() * Math.PI * 2;
    if (playAudio) {
      gameAudio.playArrowRayZip(salvoSize);
    }
  }

  private getActiveChunkIntensity(): ChunkIntensity {
    for (let i = 0; i < this.intensityZones.length; i++) {
      const z = this.intensityZones[i];
      if (z.endX >= this.player.x) {
        return z.intensity;
      }
    }
    return 'rise';
  }

  private triggerBeamSalvo(): void {
    const activeIntensity = this.getActiveChunkIntensity();
    // Keep opening ~5.14s grace corridor strictly beam-free
    if (activeIntensity === 'grace') {
      this.beamSalvoTimer = 0.85;
      return;
    }

    const dist = computeDistanceMeters(this.elapsedSeconds);
    const tierInfo = getDifficultyTier(dist);
    const effectiveMaxCount: 1 | 2 | 3 = tierInfo.maxSalvoCount;

    let count: 1 | 2 | 3 = 1;
    const roll = Math.random();
    if (effectiveMaxCount === 3) {
      if (roll < tierInfo.threeBeamChance) {
        count = 3;
      } else if (roll < tierInfo.threeBeamChance + tierInfo.twoBeamChance) {
        count = 2;
      }
    } else if (effectiveMaxCount === 2) {
      if (roll < tierInfo.twoBeamChance) {
        count = 2;
      }
    }

    const rawBeams = buildBeamSalvo(count, Math.random);
    const validatedBeams = validateAndSanitizeBeamSalvo(
      rawBeams,
      count,
      Math.random,
      import.meta.env.DEV ? (msg) => console.warn('[WindRunners Validator]', msg) : undefined,
    );
    const beams = validatedBeams.value;
    const volleyId = ++this.volleyCounter;
    for (let i = 0; i < beams.length; i++) {
      this.spawnArrowWarning(WORLD.GROUND_Y + beams[i].yOffset, beams[i].angle, volleyId);
    }
    gameAudio.playBeamChargeWarning(beams.length);

    // Step-by-step magic-beam crescendo strictly driven by distance tier (floor 1.90s for fair dodge windows)
    const baseDelay = 3.9 + Math.random() * 1.2;
    this.beamSalvoTimer = Math.max(1.9, baseDelay * tierInfo.beamIntervalMult);
  }

  private emitParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    gravity = 0,
    alpha = 0.9,
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.gravity = gravity;
    p.alpha = alpha;
  }

  private emitPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    const slot = this.popups.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -70;
    slot.text = text;
    slot.color = color;
    slot.life = 0.8;
    slot.maxLife = 0.8;
    slot.scale = scale;
  }

  private emitBurst(x: number, y: number, count: number, color: string, speed = 175): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.emitParticle(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 35,
        3 + Math.random() * 3.5,
        color,
        0.38 + Math.random() * 0.25,
        280,
      );
    }
  }

  private spawnNextChunk(): void {
    const isFirstIsland = this.director.islandsSpawned === 0;
    const rawPlan = buildNextIslandPlan(this.director, this.elapsedSeconds, Math.random);
    const validated = validateAndSanitizeIslandPlan(
      rawPlan,
      isFirstIsland,
      import.meta.env.DEV ? (msg) => console.warn('[WindRunners Validator]', msg) : undefined,
    );
    const plan = validated.value;
    const originX = this.nextChunkX;

    for (const tile of plan.groundTiles) {
      this.spawnSegment(originX + tile.dx, tile.w, tile.tileKind, 'low_merlon', tile.isBridgeDeck);
    }

    for (const def of plan.obstacles) {
      const slot = this.obstacles.find((o) => !o.active);
      if (!slot) break;
      const geo = buildObstacleGeometry(def.kind, originX + def.dx, def.yOffset);
      slot.active = true;
      slot.kind = def.kind;
      slot.x = geo.x;
      slot.y = geo.y;
      slot.w = geo.w;
      slot.h = geo.h;
      slot.hitbox = geo.hitbox;
      slot.flameHitbox = geo.flameHitbox;
      slot.flameExtinguished = false;
      slot.solidForArrows = geo.solidForArrows;
      slot.mountHeight = geo.mountHeight;
      slot.animPhase = Math.random() * Math.PI * 2;
      slot.passedSoundPlayed = false;
    }

    for (const f of plan.flowers) {
      this.spawnFlower(f.type, originX + f.dx, WORLD.GROUND_Y + f.yOffset);
    }

    for (const ap of plan.auraPortals) {
      this.spawnAuraPortal(originX + ap.dx, WORLD.GROUND_Y + ap.yOffset);
    }

    for (const a of plan.arrows) {
      this.pendingArrows.push({ delay: a.delay, yOffset: a.yOffset, angle: 0 });
    }

    this.nextChunkX = originX + plan.totalSpan;
    this.intensityZones.push({ endX: this.nextChunkX, intensity: plan.intensity });
  }

  private triggerFail(reason: FailReason): void {
    if (!this.player.alive || this.player.invulnTimer > 0) return;
    this.player.alive = false;
    this.player.holding = false;
    this.player.animState = 'fail-broken';
    this.player.failReason = reason;
    this.player.vy = reason === 'gap' ? Math.max(this.player.vy, 160) : -260;
    this.hitstopTimer = 0.085;
    this.failDelayTimer = 0.88;
    this.trauma = 0.95;
    this.hitFlash = 1.0;
    this.crashVignette = 1.0;

    gameAudio.playCrash();
    this.emitBurst(this.player.x, this.player.y - 42, 24, '#ffe07d', 240);
    this.emitBurst(this.player.x, this.player.y - 48, 14, '#525763', 150);
  }

  private buildSummarySnapshot(): RunSummary {
    const dist = computeDistanceMeters(this.elapsedSeconds);
    const breakdown = computeScoreBreakdown(
      dist,
      this.blueCount,
      this.violetCount,
      this.goldCount,
      this.bestStreak,
    );
    const nextCost = getNextReviveCost(this.revivesUsed);
    return {
      ...breakdown,
      runner: this.runner,
      failReason: this.player.failReason,
      bestScore: Math.max(this.bestScore, breakdown.finalScore),
      bestDistance: Math.max(this.bestDistance, breakdown.distanceMeters),
      isNewBestScore: breakdown.finalScore > this.bestScore,
      isNewBestDistance: breakdown.distanceMeters > this.bestDistance,
      elapsedSeconds: this.elapsedSeconds,
      revivesUsed: this.revivesUsed,
      maxRevives: REVIVE_CONFIG.MAX_REVIVES,
      nextReviveCost: nextCost,
      dingBank: this.dingBank,
      canAffordRevive: nextCost !== null && this.dingBank >= nextCost,
    };
  }

  private updateParticlesAndPopups(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      pop.life -= dt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 0.94;
    }
  }

  private update(dt: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 5.0);

    if (this.phase === 'paused' || this.phase === 'revive') {
      gameAudio.stopWind();
      return;
    }

    if (this.phase === 'title' || this.phase === 'select') {
      const menuSpeed = WORLD.SCROLL_SPEED * 0.40;
      this.scrollDist += menuSpeed * dt;
      this.player.runCycle += (menuSpeed * dt) / (WORLD.STRIDE_LENGTH_PX * 2);
      this.player.y = WORLD.GROUND_Y;
      this.player.animState = 'run';

      let rightmost = 0;
      for (let i = 0; i < this.segments.length; i++) {
        const s = this.segments[i];
        if (!s.active) continue;
        s.x -= menuSpeed * dt;
        if (s.x + s.w > rightmost) rightmost = s.x + s.w;
      }
      for (let i = 0; i < this.segments.length; i++) {
        const s = this.segments[i];
        if (!s.active) continue;
        if (s.x + s.w < -120) {
          s.tileKind = 'ground_mid_ruins';
          s.w = GROUND_ART.FULL_W;
          s.x = rightmost;
          rightmost += s.w;
        }
      }
      for (let i = 0; i < this.obstacles.length; i++) {
        const o = this.obstacles[i];
        if (!o.active) continue;
        o.x -= menuSpeed * dt;
        o.hitbox.x -= menuSpeed * dt;
        if (o.flameHitbox) o.flameHitbox.x -= menuSpeed * dt;
        if (o.x + o.w < -100) {
          const nextX = Math.max(WORLD.WIDTH + 160, rightmost - 300);
          const shift = nextX - o.x;
          o.x = nextX;
          o.hitbox.x += shift;
          if (o.flameHitbox) o.flameHitbox.x += shift;
        }
      }
      for (let i = 0; i < this.flowers.length; i++) {
        const f = this.flowers[i];
        if (!f.active) continue;
        f.x -= menuSpeed * dt;
        if (f.x < -80) f.x = WORLD.WIDTH + 140;
      }
      this.updateParticlesAndPopups(dt);
      return;
    }

    if (this.phase === 'countdown') {
      // Gentle poised anticipation animation at the grand entrance gate
      this.countdownTimer -= dt;
      this.player.y = WORLD.GROUND_Y;
      this.player.animState = 'run';
      this.player.runCycle += dt * 0.9;
      this.updateParticlesAndPopups(dt);

      const nextInt = Math.max(0, Math.ceil(this.countdownTimer));
      if (nextInt !== this.lastCountdownInt && nextInt >= 1 && nextInt <= 3) {
        this.lastCountdownInt = nextInt;
        this.callbacks.onCountdownChange?.(nextInt as 3 | 2 | 1);
        gameAudio.playCountdownTick(nextInt as 3 | 2 | 1);
      }

      if (this.countdownTimer <= 0) {
        this.goFlashTimer = 0.52;
        this.callbacks.onCountdownChange?.(0);
        gameAudio.playCountdownTick(0);
        this.lastTimestamp = performance.now();
        this.setPhase('playing');
        this.pushHud(true);
      }
      return;
    }

    if (this.phase === 'gameover') {
      this.crashVignette = Math.max(0, this.crashVignette - dt * 0.7);
      this.updateParticlesAndPopups(dt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticlesAndPopups(dt);
      return;
    }

    // Clear brief "GO!" flash cleanly after launch
    if (this.goFlashTimer > 0) {
      this.goFlashTimer -= dt;
      if (this.goFlashTimer <= 0) {
        this.callbacks.onCountdownChange?.(null);
      }
    }

    // Marked crash beat before opening Revive / Animated Summary Modal
    if (!this.player.alive) {
      gameAudio.stopWind();
      this.failDelayTimer -= dt;
      this.player.vy += PHYSICS.GRAVITY * dt * 0.85;
      this.player.y += this.player.vy * dt;
      this.player.tilt += dt * 2.4;
      this.smokeEmitAccum += dt;
      if (this.smokeEmitAccum >= 0.045) {
        this.smokeEmitAccum = 0;
        this.emitParticle(
          this.player.x - 16,
          this.player.y - 68,
          -70 - Math.random() * 45,
          -55 - Math.random() * 45,
          7 + Math.random() * 5,
          '#4b4f5a',
          0.55,
          -40,
          0.68,
        );
      }
      this.updateParticlesAndPopups(dt);
      if (this.failDelayTimer <= 0) {
        gameAudio.playGameOverVictory();
        const summary = this.buildSummarySnapshot();
        if (summary.nextReviveCost !== null) {
          this.setPhase('revive');
          this.callbacks.onSummaryReady(summary);
        } else {
          this.finalizeSummary();
        }
      }
      return;
    }

    // --- Active gameplay tick (CONSTANT brisk base horizontal scroll speed!) ---
    this.crashVignette = Math.max(0, this.crashVignette - dt * 2.5);
    const dx = WORLD.SCROLL_SPEED * dt;
    this.elapsedSeconds += dt;
    this.scrollDist += dx;
    this.nextChunkX -= dx;
    for (let i = this.intensityZones.length - 1; i >= 0; i--) {
      this.intensityZones[i].endX -= dx;
      if (this.intensityZones[i].endX < -240) {
        this.intensityZones.splice(i, 1);
      }
    }

    // 1. Scroll & recycle ground segments
    for (let i = 0; i < this.segments.length; i++) {
      const s = this.segments[i];
      if (!s.active) continue;
      s.x -= dx;
      if (s.x + s.w < -180) s.active = false;
    }

    if (this.nextChunkX <= WORLD.WIDTH + 560) {
      this.spawnNextChunk();
    }

    // 2. Scroll decor
    for (let i = 0; i < this.decor.length; i++) {
      const d = this.decor[i];
      if (!d.active) continue;
      d.x -= dx;
      if (d.x + d.w < -180) d.active = false;
    }

    // 3. Step runner & snappy flight physics (including NON-LETHAL walkable archway roofs!)
    const phys = stepPlayerPhysics(
      this.player,
      dt,
      this.segments,
      WORLD.SCROLL_SPEED,
      this.obstacles,
    );
    if (phys.stepped) {
      gameAudio.playStep();
      for (let i = 0; i < 2; i++) {
        this.emitParticle(
          this.player.x - 16 - i * 6,
          this.player.y - 3,
          -150 - Math.random() * 55,
          -18 - Math.random() * 32,
          3.5 + Math.random() * 2.5,
          '#e8d3a9',
          0.3,
          25,
          0.58,
        );
      }
    }
    if (phys.justLifted) {
      gameAudio.playWingLift();
      this.emitBurst(this.player.x - 10, this.player.y - 26, 6, '#b6f7f2', 115);
    }
    if (phys.justLanded) {
      gameAudio.playLand(phys.landedOnRoof);
      this.emitBurst(
        this.player.x,
        this.player.y - 2,
        phys.landedOnRoof ? 8 : 6,
        phys.landedOnRoof ? '#d8e4f0' : '#ead2a4',
        100,
      );
    }
    if (phys.fellInGap) {
      this.player.invulnTimer = 0;
      this.triggerFail('gap');
      return;
    }

    // Continuous velocity-modulated flight/glide wind sound bed
    gameAudio.updateWind(true, this.player.onGround, this.player.holding, this.player.vy);

    if (!this.player.onGround && this.player.holding) {
      this.boostEmitAccum += dt;
      if (this.boostEmitAccum >= 0.025) {
        this.boostEmitAccum = 0;
        this.emitParticle(
          this.player.x - 24,
          this.player.y - 28,
          -160 - Math.random() * 60,
          140 + Math.random() * 90,
          3.5 + Math.random() * 3,
          Math.random() > 0.35 ? '#8af7ea' : '#fff0b8',
          0.26,
          60,
          0.85,
        );
      }
    }

    // 4. Scroll & collide obstacles (archway hitbox is intentionally empty/non-lethal!)
    const playerBox = getPlayerHitbox(this.player);
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.active) continue;
      obs.x -= dx;
      obs.hitbox.x -= dx;
      if (obs.flameHitbox) obs.flameHitbox.x -= dx;
      if (obs.x + obs.w < -160) {
        obs.active = false;
        continue;
      }

      // Warm ember whoosh when skimming safely past a brazier
      if (
        !obs.passedSoundPlayed &&
        (obs.kind === 'brazier_low' || obs.kind === 'brazier_pedestal' || obs.kind === 'brazier_ground' || obs.kind === 'brazier_parapet') &&
        obs.x + obs.w * 0.5 < this.player.x
      ) {
        obs.passedSoundPlayed = true;
        if (Math.abs(this.player.y - (obs.y + obs.h * 0.5)) <= 135) {
          gameAudio.playBrazierPass();
        }
      }

      if (this.player.invulnTimer > 0) continue;

      // 4a. STRICTLY SOLID wall / body / stone brazier base — NEVER immune to Diamond Aura!
      if (obs.hitbox.w > 0 && overlapRect(playerBox, obs.hitbox)) {
        const reason: FailReason =
          obs.kind === 'watchtower_solid' || obs.kind === 'house_solid'
            ? 'watchtower'
            : obs.kind === 'archway_passable'
              ? 'archway'
              : obs.kind === 'spiked_gate'
                ? 'gate'
                : 'brazier';
        this.triggerFail(reason);
        return;
      }

      // 4b. Upper brazier flame hazard — ONLY fire/flame zone is shielded by the 5s Diamond Aura!
      if (
        obs.flameHitbox &&
        !obs.flameExtinguished &&
        obs.flameHitbox.w > 0 &&
        overlapRect(playerBox, obs.flameHitbox)
      ) {
        if (this.player.auraTimer > 0) {
          obs.flameExtinguished = true;
          gameAudio.playAuraDeflect();
          this.emitBurst(
            obs.flameHitbox.x + obs.flameHitbox.w * 0.5,
            obs.flameHitbox.y + obs.flameHitbox.h * 0.5,
            16,
            '#8ff7ff',
            220,
          );
        } else {
          this.triggerFail('brazier');
          return;
        }
      }
    }

    // 5. Dynamic escalating magic beam salvos (1, 2, or 3 simultaneous angled beams!)
    this.beamSalvoTimer -= dt;
    if (this.beamSalvoTimer <= 0) {
      this.triggerBeamSalvo();
    }

    for (let i = this.pendingArrows.length - 1; i >= 0; i--) {
      this.pendingArrows[i].delay -= dt;
      if (this.pendingArrows[i].delay <= 0) {
        const def = this.pendingArrows.splice(i, 1)[0];
        this.spawnArrowWarning(WORLD.GROUND_Y + def.yOffset, def.angle, ++this.volleyCounter);
        gameAudio.playBeamChargeWarning(1);
      }
    }

    // Count ready warnings per tick using pooled collections (zero per-frame GC allocation)
    const volleyCounts = this.volleyCounts;
    volleyCounts.clear();
    for (let i = 0; i < this.warnings.length; i++) {
      const w = this.warnings[i];
      if (!w.active) continue;
      w.timer -= dt;
      if (w.timer <= 0) {
        volleyCounts.set(w.volleyId, (volleyCounts.get(w.volleyId) ?? 0) + 1);
      }
    }

    const playedVolleys = this.playedVolleys;
    playedVolleys.clear();
    for (let i = 0; i < this.warnings.length; i++) {
      const w = this.warnings[i];
      if (!w.active || w.timer > 0) continue;
      w.active = false;
      const playSnap = !playedVolleys.has(w.volleyId);
      playedVolleys.add(w.volleyId);
      this.spawnArrowRay(w.y, w.angle, playSnap, volleyCounts.get(w.volleyId) ?? 1);
    }

    // 6. Angled magic beam movement & collisions
    for (let i = 0; i < this.arrows.length; i++) {
      const ray = this.arrows[i];
      if (!ray.active) continue;
      const stepX = ray.speed * Math.cos(ray.angle) * dt;
      const stepY = ray.speed * Math.sin(ray.angle) * dt;
      ray.x -= stepX;
      ray.y -= stepY;
      if (ray.x + ray.length < -180 || ray.y < -120 || ray.y > WORLD.HEIGHT + 120) {
        ray.active = false;
        continue;
      }

      const rayBox = getArrowRayHitbox(ray);
      if (this.player.invulnTimer <= 0 && overlapRect(playerBox, rayBox)) {
        ray.active = false;
        if (this.player.auraTimer > 0) {
          // Diamond Aura deflects magic beam salvos harmlessly!
          gameAudio.playAuraDeflect();
          this.emitBurst(ray.x + 8, ray.y, 16, '#96f6ff', 230);
          continue;
        }
        this.triggerFail('arrow');
        return;
      }

      for (let j = 0; j < this.obstacles.length; j++) {
        const obs = this.obstacles[j];
        if (!obs.active || !obs.solidForArrows) continue;
        if (overlapRect(rayBox, obs.hitbox)) {
          ray.active = false;
          gameAudio.playArrowImpact();
          this.emitBurst(ray.x + 6, ray.y, 12, '#ffe39c', 180);
          break;
        }
      }
    }

    // 7. Collect crystal lotus flowers
    const pCenterX = this.player.x;
    const pCenterY = this.player.y - WORLD.PLAYER_HEIGHT * 0.5;
    for (let i = 0; i < this.flowers.length; i++) {
      const f = this.flowers[i];
      if (!f.active) continue;
      f.x -= dx;
      if (f.x < -80) {
        f.active = false;
        continue;
      }

      const ddx = f.x - pCenterX;
      const ddy = f.y - pCenterY;
      const hitDist = f.radius + 32;
      if (ddx * ddx + ddy * ddy <= hitDist * hitDist) {
        f.active = false;
        if (f.type === 'blue') this.blueCount++;
        else if (f.type === 'violet') this.violetCount++;
        else this.goldCount++;

        if (this.elapsedSeconds - this.lastFlowerCollectTime <= 3.8) this.activeStreak++;
        else this.activeStreak = 1;
        this.lastFlowerCollectTime = this.elapsedSeconds;
        if (this.activeStreak > this.bestStreak) this.bestStreak = this.activeStreak;

        const val = FLOWER_VALUES[f.type];
        const color = f.type === 'gold' ? '#ffe07d' : f.type === 'violet' ? '#c9a6ff' : '#85e0ff';
        gameAudio.playFlowerDing(f.type);
        this.emitBurst(
          f.x,
          f.y,
          f.type === 'gold' ? 20 : f.type === 'violet' ? 11 : 7,
          color,
          f.type === 'gold' ? 240 : 145,
        );
        this.emitPopup(
          f.x,
          f.y - 18,
          `+${val.toLocaleString()}`,
          color,
          f.type === 'gold' ? 1.4 : f.type === 'violet' ? 1.14 : 0.94,
        );
        if (f.type === 'gold') this.trauma = Math.max(this.trauma, 0.25);
        this.pushHud(true);
      }
    }

    // 8. Collect & explicitly recycle off-screen Diamond Aura Portals
    for (let i = 0; i < this.auraPortals.length; i++) {
      const p = this.auraPortals[i];
      if (!p.active) continue;
      p.x -= dx;
      if (p.x < -120) {
        p.active = false;
        continue;
      }
      const ddx = p.x - pCenterX;
      const ddy = p.y - pCenterY;
      const hitDist = p.radius + 32;
      if (ddx * ddx + ddy * ddy <= hitDist * hitDist) {
        p.active = false;
        this.player.auraTimer = AURA_CONFIG.DURATION;
        gameAudio.playAuraPickup();
        this.emitBurst(p.x, p.y, 24, '#8ff7ff', 240);
        this.emitBurst(p.x, p.y, 12, '#e2b8ff', 170);
        this.emitPopup(p.x, p.y - 26, '5s', '#a6f8ff', 1.25);
        this.pushHud(true);
      }
    }

    if (this.activeStreak > 0 && this.elapsedSeconds - this.lastFlowerCollectTime > 4.2) {
      this.activeStreak = 0;
    }

    this.updateParticlesAndPopups(dt);
    if (this.time - this.lastHudPush >= 0.085) this.pushHud(false);
  }

  private pushHud(force: boolean): void {
    if (!force && this.time - this.lastHudPush < 0.075) return;
    this.lastHudPush = this.time;

    const dist = computeDistanceMeters(this.elapsedSeconds);
    const tierInfo = getDifficultyTier(dist);
    const b = computeScoreBreakdown(
      dist,
      this.blueCount,
      this.violetCount,
      this.goldCount,
      Math.max(this.activeStreak, this.bestStreak),
    );

    this.callbacks.onHudUpdate({
      phase: this.phase,
      distanceMeters: dist,
      score: b.finalScore,
      runDings: b.flowerScore,
      dingBank: this.dingBank,
      flowerTotal: b.totalFlowers,
      blueCount: this.blueCount,
      violetCount: this.violetCount,
      goldCount: this.goldCount,
      multiplier: b.multiplier.total,
      streak: this.activeStreak,
      runner: this.runner,
      revivesUsed: this.revivesUsed,
      tier: tierInfo.tier,
      tierLabel: tierInfo.label,
      auraTimeLeft: this.player.auraTimer,
      auraDuration: AURA_CONFIG.DURATION,
    });
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    const scaleX = this.viewW / WORLD.WIDTH;
    const scaleY = this.viewH / WORLD.HEIGHT;
    const scale = Math.max(scaleX, scaleY * 0.92);
    const fitScale = Math.min(scaleX, scaleY);
    const finalScale = this.viewW / this.viewH < 1.25 ? fitScale : scale;
    const offsetX = (this.viewW - WORLD.WIDTH * finalScale) * 0.5;
    const offsetY = this.viewH - WORLD.HEIGHT * finalScale;

    if (offsetY > 0) {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      bgGrad.addColorStop(0, '#2a2a4f');
      bgGrad.addColorStop(1, '#132238');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    const shakeMag = this.trauma * this.trauma * 15;
    const shakeX = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag : 0;
    const shakeY = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag : 0;

    ctx.save();
    ctx.translate(offsetX, Math.max(0, offsetY) + (offsetY < 0 ? offsetY * 0.72 : 0));
    ctx.scale(finalScale, finalScale);

    renderGameFrame(ctx, {
      scrollDist: this.scrollDist,
      time: this.time,
      runner: this.runner,
      player: this.player,
      segments: this.segments,
      decor: this.decor,
      obstacles: this.obstacles,
      arrows: this.arrows,
      warnings: this.warnings,
      flowers: this.flowers,
      auraPortals: this.auraPortals,
      particles: this.particles,
      popups: this.popups,
      shakeX,
      shakeY,
      hitFlash: this.hitFlash,
      crashVignette: this.crashVignette,
      showMenuDemo: this.phase === 'title' || this.phase === 'select',
    });

    ctx.restore();
  }
}
