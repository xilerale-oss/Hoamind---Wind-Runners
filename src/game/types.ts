export type RunnerId = 'pampi' | 'jonsi';
export type Locale = 'en' | 'vn';
export type GamePhase = 'title' | 'select' | 'countdown' | 'playing' | 'paused' | 'revive' | 'gameover';
export type FlowerType = 'blue' | 'violet' | 'gold';
export type GapSize = 'short' | 'medium' | 'long' | 'void_long';
export type RuinStyle = 'low_merlon' | 'stepped_ruin' | 'broken_edge';

export type GroundTileKind =
  | 'ground_start_gate'
  | 'ground_mid_ruins'
  | 'ground_end_right_gap'
  | 'ground_start_left_gap'
  | 'bridge';

export type FlowerLayoutId =
  | 'calm_stream'
  | 'sine_wave'
  | 'high_low_alt'
  | 'bridge_lead'
  | 'arch_dual'
  | 'tower_vault'
  | 'long_void_gold'
  | 'risk_reward_run';

export type ObstacleKind =
  | 'brazier_low'
  | 'brazier_pedestal'
  | 'brazier_ground'
  | 'brazier_parapet'
  | 'brazier_rooftop'
  | 'watchtower_solid'
  | 'house_solid'
  | 'archway_passable'
  | 'spiked_gate';

export type ChunkIntensity = 'grace' | 'calm' | 'rise' | 'peak';

export type ChunkGroupId =
  | 'GATE_WARMUP'
  | 'BREATHER_SANCTUARY'
  | 'RUIN_CHAIN_DUP'
  | 'BRIDGE_CROSSING'
  | 'LONG_VOID_GLIDE'
  | 'HOUSE_ROOF_ROUTE'
  | 'TOWER_DETOUR'
  | 'ARCH_GAUNTLET'
  | 'BRAZIER_RHYTHM'
  | 'AURA_RUSH'
  | 'RECOMBINED_MIX';

export type DecorKind =
  | 'arch_tall'
  | 'watchtower_shell'
  | 'drawbridge_functional'
  | 'drawbridge_broken'
  | 'rubble_pile'
  | 'ruin_pillar';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpriteCrop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  anchorX: number; // Normalized horizontal torso/head pivot [0..1]
}

export interface DifficultyTierInfo {
  tier: 1 | 2 | 3 | 4;
  label: string;
  minDistance: number;
  maxSalvoCount: 1 | 2 | 3;
  twoBeamChance: number;
  threeBeamChance: number;
  beamIntervalMult: number;
  longVoidChance: number;
}

export const DIFFICULTY_TIERS: readonly DifficultyTierInfo[] = [
  {
    tier: 1,
    label: 'Dawn',
    minDistance: 0,
    maxSalvoCount: 1,
    twoBeamChance: 0.0,
    threeBeamChance: 0.0,
    beamIntervalMult: 1.0,
    longVoidChance: 0.30,
  },
  {
    tier: 2,
    label: 'Breeze',
    minDistance: 110,
    maxSalvoCount: 2,
    twoBeamChance: 0.45,
    threeBeamChance: 0.0,
    beamIntervalMult: 0.80,
    longVoidChance: 0.30,
  },
  {
    tier: 3,
    label: 'Gale',
    minDistance: 250,
    maxSalvoCount: 2,
    twoBeamChance: 0.78,
    threeBeamChance: 0.0,
    beamIntervalMult: 0.64,
    longVoidChance: 0.30,
  },
  {
    tier: 4,
    label: 'Tempest',
    minDistance: 450,
    maxSalvoCount: 3,
    twoBeamChance: 0.46,
    threeBeamChance: 0.42,
    beamIntervalMult: 0.50,
    longVoidChance: 0.30,
  },
] as const;

/** Exact paths to all active uploaded image assets (relative for platform/GitHub Pages subpath compatibility) */
export const ASSET_PATHS = {
  bg: './assets/aistudio/bg_mountain_valley_sunrise_16-9_8b348e0b.png',
  cover: './assets/aistudio/hoamind-wind-runners-cover_ca200dea.png',
  icon: './assets/aistudio/hoamind-wind-runners-icon_fd89e8d0.png',
  flowers: './assets/aistudio/hoamind_flowers_gold-violet-blue_acd35efe.png',
  pampiRun: './assets/aistudio/pampi_img1_run_init-mid_delta-folded_c67a6602.png',
  pampiAir: './assets/aistudio/pampi_img2_fly-up_glide-down_fail-broken_954e40f3.png',
  jonsiRun: './assets/aistudio/jonsi_img1_run_init-mid_delta-folded_003163c1.png',
  jonsiAir: './assets/aistudio/jonsi_img2_fly-up_glide-down_fail-broken_387adf9a.png',
  ground_start_gate: './assets/aistudio/ground_start_gate_04835e1a.png',
  ground_mid_ruins: './assets/aistudio/ground_mid_ruins_e287c1b5.png',
  ground_end_right_gap: './assets/aistudio/ground_end_right_gap_e420cc3b.png',
  ground_start_left_gap: './assets/aistudio/ground_start_left_gap_8c004ea2.png',
  sheet_archway_tower_bridge: './assets/aistudio/sheet_archway_tower_bridge_1022f19c.png',
  sheet_low_brazier_pedestal_brazier:
    './assets/aistudio/sheet_low_brazier_pedestal_brazier_31bff0d8.png',
  sheet_house: './assets/aistudio/sheet_house_4789043e.png',
} as const;

/** Exact paths to all 5 active uploaded audio assets (relative for GitHub Pages subpath compatibility) */
export const AUDIO_PATHS = {
  musicWings: './assets/aistudio/wings_c20abba6.mp3',
  sfxDeltaPower: './assets/aistudio/delta-power_3d544907.mp3',
  sfxShoot1: './assets/aistudio/shoot1_f097084a.mp3',
  sfxPower: './assets/aistudio/power_bafc353e.mp3',
  sfxVictory: './assets/aistudio/hoamind-victory_28850a77.mp3',
} as const;

export const SHEET_SIZE = { w: 1344, h: 756 } as const;

/** Exact calibrated scale & source walk line for the 4 illustrated ground strips */
export const GROUND_ART = {
  SCALE: 0.62,
  WALK_LINE_Y: 512,
  FULL_W: Math.round(1344 * 0.62), // 833 px
  HALF_W: Math.round(672 * 0.62), // 417 px
  BRIDGE_DECK_Y: 656,
  BRIDGE_DEFAULT_W: 264,
  BRIDGE_LONG_W: 396,
  BRIDGE_SCALE_Y: 0.68,
} as const;

/** Measured alpha-bounded crops for all illustrated map elements (excludes stray corner marks) */
export const MAP_CROPS = {
  ground_start_gate: { sx: 0, sy: 0, sw: 1344, sh: 756 },
  ground_mid_ruins: { sx: 0, sy: 0, sw: 1344, sh: 756 },
  ground_end_right_gap: { sx: 0, sy: 0, sw: 679, sh: 756 },
  ground_start_left_gap: { sx: 665, sy: 0, sw: 679, sh: 756 },
  archway: {
    sx: 40,
    sy: 321,
    sw: 463,
    sh: 352,
    scale: 0.78,
    renderedW: Math.round(463 * 0.78), // 361
    renderedH: Math.round(352 * 0.78), // 275
    openingClearanceH: Math.round((672 - 522) * 0.78), // 117px clear passage under lintel
    // Walkable rooftop crest Y offset from GROUND_Y (negative = above ground)
    rooftopWalkOffsetY: -Math.round((672 - 366) * 0.78), // ~ -239px (top flat ridge of tiled roof!)
    rooftopInsetX: 38,
  },
  tower: {
    sx: 521,
    sy: 65,
    sw: 305,
    sh: 609,
    scale: 0.58,
    renderedW: Math.round(305 * 0.58), // 177
    renderedH: Math.round(609 * 0.58), // 353
    // Walkable summit roof deck Y offset from GROUND_Y (source ridge y=82, base y=674)
    rooftopWalkOffsetY: -Math.round((674 - 82) * 0.58), // -343px
    rooftopInsetX: 22,
  },
  house: {
    sx: 36,
    sy: 318,
    sw: 1272,
    sh: 356,
    scale: 0.44,
    renderedW: Math.round(1272 * 0.44), // 560
    renderedH: Math.round(356 * 0.44), // 157
    // Walkable tiled roof crest Y offset from GROUND_Y (source ridge y=354, base y=673)
    rooftopWalkOffsetY: -Math.round((673 - 354) * 0.44), // -140px
    rooftopInsetX: 36,
    // Impassable solid body inset strictly to masonry walls (0.075..0.925 of width, below roof eaves)
    wallOffsetX: 44,
    wallW: 472,
    wallTopOffsetFromTop: 54,
  },
  bridge: {
    sx: 846,
    sy: 590,
    sw: 464,
    sh: 98,
    deckOffsetFromTop: 656 - 590,
  },
  low_brazier: {
    sx: 225,
    sy: 370,
    sw: 362,
    sh: 336,
    scale: 0.21,
    renderedW: Math.round(362 * 0.21), // 76
    renderedH: Math.round(336 * 0.21), // 71
  },
  pedestal_brazier: {
    sx: 769,
    sy: 46,
    sw: 356,
    sh: 659,
    scale: 0.23,
    renderedW: Math.round(356 * 0.23), // 82
    renderedH: Math.round(659 * 0.23), // 152
  },
} as const;

export const SPRITE_CROPS = {
  flowers: {
    gold: { sx: 54, sy: 79, sw: 388, sh: 573, anchorX: 0.5 },
    violet: { sx: 478, sy: 81, sw: 388, sh: 571, anchorX: 0.5 },
    blue: { sx: 902, sy: 80, sw: 389, sh: 580, anchorX: 0.5 },
  },
  pampi: {
    run0: { sx: 97, sy: 75, sw: 482, sh: 613, anchorX: 0.559 },
    run1: { sx: 724, sy: 75, sw: 463, sh: 614, anchorX: 0.572 },
    flyUp: { sx: 32, sy: 130, sw: 407, sh: 495, anchorX: 0.54 },
    glideDown: { sx: 459, sy: 152, sw: 442, sh: 452, anchorX: 0.52 },
    failBroken: { sx: 927, sy: 172, sw: 366, sh: 488, anchorX: 0.5 },
  },
  jonsi: {
    run0: { sx: 96, sy: 92, sw: 484, sh: 595, anchorX: 0.577 },
    run1: { sx: 724, sy: 91, sw: 484, sh: 598, anchorX: 0.565 },
    flyUp: { sx: 29, sy: 125, sw: 424, sh: 495, anchorX: 0.54 },
    glideDown: { sx: 455, sy: 175, sw: 462, sh: 427, anchorX: 0.52 },
    failBroken: { sx: 940, sy: 186, sw: 357, sh: 474, anchorX: 0.5 },
  },
} as const satisfies {
  flowers: Record<FlowerType, SpriteCrop>;
  pampi: Record<'run0' | 'run1' | 'flyUp' | 'glideDown' | 'failBroken', SpriteCrop>;
  jonsi: Record<'run0' | 'run1' | 'flyUp' | 'glideDown' | 'failBroken', SpriteCrop>;
};

export const FLOWER_VALUES: Record<FlowerType, number> = {
  blue: 10,
  violet: 100,
  gold: 10000,
};

export const GAP_LENGTHS: Record<GapSize, number> = {
  short: 165,
  medium: 240,
  long: 320,
  void_long: 410,
};

export const REVIVE_CONFIG = {
  COSTS: [500] as const,
  MAX_REVIVES: 1,
  INVULN_DURATION: 1.45,
  WELCOME_DING_BANK: 200,
} as const;

export const AURA_CONFIG = {
  DURATION: 5.0,
  PICKUP_RADIUS: 34,
} as const;

export const WORLD = {
  WIDTH: 1280,
  HEIGHT: 720,
  GROUND_Y: 570,
  CEILING_Y: 42,
  PLAYER_X_RATIO: 0.30,
  PLAYER_X: Math.round(1280 * 0.30),
  PLAYER_WIDTH: 52,
  PLAYER_HEIGHT: 78,
  SCROLL_SPEED: 405, // Brisker base run speed while staying crisp & readable
  STRIDE_LENGTH_PX: 54,
  PIXELS_PER_METER: 42,
  PARALLAX_RATIO: 0.14,
} as const;

export const PHYSICS = {
  GRAVITY: 1080,
  LIFT_ACCEL: 2150,
  MAX_FLY_SPEED: -495,
  TERMINAL_FALL_SPEED: 575,
  FALL_CANCEL_RATIO: 0.08,
  FALL_INSTANT_LIFT: -145,
  ARROW_SPEED: 1060, // Faster high-luminance magic beams
  ARROW_WARNING_DURATION: 0.72, // Alarming pre-fire vibration/charge telegraph
  MIN_BEAM_CORRIDOR_PX: 118, // Guaranteed passable vertical gap between simultaneous beams
  GAP_DEATH_Y: WORLD.HEIGHT + 92,
  MAX_DT: 0.05,
} as const;

export type PlayerAnimState = 'run' | 'fly-up' | 'glide-down' | 'fail-broken';
export type FailReason = 'brazier' | 'watchtower' | 'archway' | 'gate' | 'arrow' | 'gap';

export interface PlayerState {
  x: number;
  y: number;
  vy: number;
  onGround: boolean;
  holding: boolean;
  prevHolding: boolean;
  animState: PlayerAnimState;
  runCycle: number;
  lastStepIndex: number;
  alive: boolean;
  scaleX: number;
  scaleY: number;
  tilt: number;
  invulnTimer: number;
  auraTimer: number;
  failReason: FailReason | null;
}

export interface GroundSegment {
  active: boolean;
  x: number;
  w: number;
  tileKind: GroundTileKind;
  styleSeed: number;
  ruinStyle: RuinStyle;
  isBridgeDeck: boolean;
}

export interface DecorElement {
  active: boolean;
  kind: DecorKind;
  x: number;
  y: number;
  w: number;
  h: number;
  layer: 'back' | 'both';
  seed: number;
}

export interface Obstacle {
  active: boolean;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hitbox: Rect; // Solid impassable base/body (never shielded by diamond aura)
  flameHitbox?: Rect; // Upper brazier flame hazard (shielded by 5s diamond aura)
  flameExtinguished?: boolean;
  solidForArrows: boolean;
  animPhase: number;
  mountHeight?: number;
  passedSoundPlayed?: boolean;
}

export interface ArrowWarning {
  active: boolean;
  y: number;
  angle: number; // Slight pitch angle in radians for less robotic salvos
  timer: number;
  duration: number;
  volleyId: number;
}

export interface ArrowRay {
  active: boolean;
  x: number; // Tip X (leftmost head)
  y: number;
  angle: number; // Pitch angle in radians (slope vy/vx = tan(angle))
  length: number;
  speed: number;
  phase: number;
}

export interface Flower {
  active: boolean;
  type: FlowerType;
  x: number;
  y: number;
  radius: number;
  bobPhase: number;
}

export interface AuraPortal {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  phase: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  alpha: number;
  gravity: number;
}

export interface ScorePopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface MultiplierBreakdown {
  base: number;
  distanceBonus: number;
  streakBonus: number;
  total: number;
}

export interface ScoreBreakdown {
  distanceMeters: number;
  distanceScore: number;
  blueCount: number;
  violetCount: number;
  goldCount: number;
  totalFlowers: number;
  blueScore: number;
  violetScore: number;
  goldScore: number;
  flowerScore: number;
  multiplier: MultiplierBreakdown;
  rawSubtotal: number;
  finalScore: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  distanceMeters: number;
  score: number;
  runDings: number;
  dingBank: number;
  flowerTotal: number;
  blueCount: number;
  violetCount: number;
  goldCount: number;
  multiplier: number;
  streak: number;
  runner: RunnerId;
  revivesUsed: number;
  tier: 1 | 2 | 3 | 4;
  tierLabel: string;
  auraTimeLeft: number;
  auraDuration: number;
}

export interface RunSummary extends ScoreBreakdown {
  runner: RunnerId;
  failReason: FailReason | null;
  bestScore: number;
  bestDistance: number;
  isNewBestScore: boolean;
  isNewBestDistance: boolean;
  elapsedSeconds: number;
  revivesUsed: number;
  maxRevives: number;
  nextReviveCost: number | null;
  dingBank: number;
  canAffordRevive: boolean;
}

export interface StoredProgress {
  bestScore: number;
  bestDistance: number;
  dingBank: number;
  runner: RunnerId;
  musicEnabled: boolean;
  locale: Locale;
}
