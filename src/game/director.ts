import { getDifficultyTier } from './rules';
import {
  GAP_LENGTHS,
  GROUND_ART,
  MAP_CROPS,
  WORLD,
  type FlowerLayoutId,
  type FlowerType,
  type GroundTileKind,
  type ObstacleKind,
} from './types';

export interface IslandGroundPlan {
  tileKind: GroundTileKind;
  dx: number;
  w: number;
  isBridgeDeck: boolean;
}

export interface IslandObstaclePlan {
  kind: ObstacleKind;
  dx: number;
  yOffset: number;
}

export interface IslandFlowerPlan {
  type: FlowerType;
  dx: number;
  yOffset: number;
}

export interface IslandArrowPlan {
  delay: number;
  yOffset: number;
  salvoCount?: 1 | 2 | 3;
}

export interface IslandPlan {
  id: string;
  tier: 1 | 2 | 3 | 4;
  isSafeGrace: boolean;
  gapKindAfter: 'open' | 'bridge';
  gapWidthAfter: number;
  flowerLayoutId: FlowerLayoutId;
  groundTiles: IslandGroundPlan[];
  obstacles: IslandObstaclePlan[];
  flowers: IslandFlowerPlan[];
  arrows: IslandArrowPlan[];
  totalSpan: number; // Including gapWidthAfter so next island snaps flush!
}

export interface IslandDirectorState {
  islandsSpawned: number;
  lastMidCount: number;
  lastBeatId: string;
  lastFlowerLayoutId: FlowerLayoutId | '';
  lastGapKind: 'open' | 'bridge';
  sameGapStreak: number;
  longVoidCooldown: number;
  patternChainRemaining: number;
  activeGrammarSeries: 'none' | 'bridge_run' | 'open_sprint' | 'ruin_gauntlet';
}

/** Minimum horizontal clearance between structures/obstacles so sightlines stay crisp & fair */
export const MIN_STRUCTURE_CLEARANCE = 240;
/** Vertical beam-to-flower clearance band so coins never bait players into unavoidable rays */
export const ARROW_FLOWER_CLEARANCE = 34;

export function createDirectorState(): IslandDirectorState {
  return {
    islandsSpawned: 0,
    lastMidCount: 0,
    lastBeatId: '',
    lastFlowerLayoutId: '',
    lastGapKind: 'bridge',
    sameGapStreak: 0,
    longVoidCooldown: 2,
    patternChainRemaining: 0,
    activeGrammarSeries: 'none',
  };
}

export function filterFlowersOffArrowLines(
  flowers: IslandFlowerPlan[],
  arrows: IslandArrowPlan[],
): IslandFlowerPlan[] {
  if (arrows.length === 0) return flowers;
  return flowers.filter((f) =>
    arrows.every((a) => Math.abs(f.yOffset - a.yOffset) >= ARROW_FLOWER_CLEARANCE),
  );
}

/** Compatibility export kept clean for existing test imports */
export function getRestInterval(elapsedSeconds: number, rng: () => number): number {
  const base = elapsedSeconds < 24 ? 260 : 220;
  return base + Math.round(rng() * 40);
}

type MidBeatId =
  | 'safe_opening'
  | 'archway_cruise'
  | 'tower_vault'
  | 'brazier_rhythm'
  | 'arch_and_brazier'
  | 'tower_and_arch'
  | 'double_brazier_low'
  | 'calm_lotus'
  | 'sky_sprint';

/** Weighted pick helper without repeating immediate previous id */
function pickWeighted<T extends string>(
  items: ReadonlyArray<{ id: T; weight: number }>,
  lastId: string,
  rng: () => number,
): T {
  const pool = items.filter((item) => item.id !== lastId);
  const effective = pool.length > 0 ? pool : items;
  const total = effective.reduce((acc, item) => acc + item.weight, 0);
  let roll = rng() * total;
  for (let i = 0; i < effective.length; i++) {
    roll -= effective[i].weight;
    if (roll <= 0) return effective[i].id;
  }
  return effective[effective.length - 1].id;
}

/**
 * Generates diverse, weighted, non-repetitive island grammar sequences:
 *   - Island 0 (Safe Grace Opening): ground_start_gate -> ground_mid_ruins -> ground_end_right_gap
 *     with ZERO hazards, ZERO braziers, ZERO towers, ZERO beams, welcoming flower trail!
 *   - Subsequent islands: weighted duplications/runs of ground_mid_ruins (1–3 segments),
 *     recombined obstacle phrases, varied bridge & open gap series including occasional
 *     long voids (void_long = 410px unbridged, bridge_long = 396px double-span bridge).
 */
export function buildNextIslandPlan(
  state: IslandDirectorState,
  elapsedSeconds: number,
  rng: () => number,
): IslandPlan {
  const isFirst = state.islandsSpawned === 0;
  const approxDistMeters = Math.floor(
    (WORLD.SCROLL_SPEED * Math.max(0, elapsedSeconds)) / WORLD.PIXELS_PER_METER,
  );
  const tierInfo = getDifficultyTier(approxDistMeters);
  const tier = tierInfo.tier;

  // Choose grammar series runs occasionally after the opening so runs feel authored & varied
  if (!isFirst && state.patternChainRemaining <= 0) {
    const seriesRoll = rng();
    if (tier >= 2 && seriesRoll < 0.24) {
      state.activeGrammarSeries = 'bridge_run';
      state.patternChainRemaining = 2;
    } else if (tier >= 2 && seriesRoll < 0.44) {
      state.activeGrammarSeries = 'open_sprint';
      state.patternChainRemaining = 2;
    } else if (tier >= 3 && seriesRoll < 0.62) {
      state.activeGrammarSeries = 'ruin_gauntlet';
      state.patternChainRemaining = 2;
    } else {
      state.activeGrammarSeries = 'none';
      state.patternChainRemaining = 0;
    }
  } else if (state.patternChainRemaining > 0) {
    state.patternChainRemaining--;
  }

  const startTile: GroundTileKind = isFirst ? 'ground_start_gate' : 'ground_start_left_gap';
  const startW = isFirst ? GROUND_ART.FULL_W : GROUND_ART.HALF_W;

  // Weighted mid-ruins duplication count (1, 2, or occasional 3 on long gauntlet runs)
  let midCount = 1;
  if (isFirst) {
    midCount = 1;
  } else if (state.activeGrammarSeries === 'open_sprint') {
    midCount = rng() < 0.72 ? 1 : 2;
  } else if (state.activeGrammarSeries === 'ruin_gauntlet') {
    midCount = rng() < 0.65 ? 2 : 3;
  } else {
    const r = rng();
    if (tier === 1) {
      midCount = r < 0.72 ? 1 : 2;
    } else if (tier === 2) {
      midCount = r < 0.5 ? 1 : r < 0.9 ? 2 : 3;
    } else {
      midCount = r < 0.36 ? 1 : r < 0.78 ? 2 : 3;
    }
    if (midCount === state.lastMidCount && rng() < 0.6) {
      midCount = midCount === 1 ? 2 : 1;
    }
  }

  const groundTiles: IslandGroundPlan[] = [];
  let cursor = 0;

  groundTiles.push({
    tileKind: startTile,
    dx: cursor,
    w: startW,
    isBridgeDeck: false,
  });
  cursor += startW;

  for (let i = 0; i < midCount; i++) {
    groundTiles.push({
      tileKind: 'ground_mid_ruins',
      dx: cursor,
      w: GROUND_ART.FULL_W,
      isBridgeDeck: false,
    });
    cursor += GROUND_ART.FULL_W;
  }

  groundTiles.push({
    tileKind: 'ground_end_right_gap',
    dx: cursor,
    w: GROUND_ART.HALF_W,
    isBridgeDeck: false,
  });
  cursor += GROUND_ART.HALF_W;

  const islandSolidLen = cursor;

  // Gap selection with weighted recombination (prevents robotic exact alternation forever, caps streak at 2)
  let gapKindAfter: 'open' | 'bridge';
  if (isFirst) {
    // Gentle safe opening exit: timber bridge so player glides safely off the grace island!
    gapKindAfter = 'bridge';
  } else if (state.activeGrammarSeries === 'bridge_run') {
    gapKindAfter = 'bridge';
  } else if (state.activeGrammarSeries === 'open_sprint') {
    gapKindAfter = 'open';
  } else if (state.sameGapStreak >= 2) {
    gapKindAfter = state.lastGapKind === 'open' ? 'bridge' : 'open';
  } else {
    const flipChance = 0.68;
    gapKindAfter = rng() < flipChance ? (state.lastGapKind === 'open' ? 'bridge' : 'open') : state.lastGapKind;
  }

  // Decide gap width — introduce occasional dramatic long voids (reachable!) at Tiers 2–4
  let isLongVoid = false;
  let gapWidthAfter: number;
  if (gapKindAfter === 'bridge') {
    if (!isFirst && tier >= 2 && state.longVoidCooldown <= 0 && rng() < tierInfo.longVoidChance * 0.9) {
      gapWidthAfter = GROUND_ART.BRIDGE_LONG_W;
      isLongVoid = true;
      state.longVoidCooldown = 2;
    } else {
      gapWidthAfter = GROUND_ART.BRIDGE_DEFAULT_W;
    }
  } else {
    if (tier >= 2 && state.longVoidCooldown <= 0 && rng() < tierInfo.longVoidChance) {
      gapWidthAfter = GAP_LENGTHS.void_long;
      isLongVoid = true;
      state.longVoidCooldown = 3;
    } else if (tier === 1) {
      gapWidthAfter = rng() < 0.68 ? GAP_LENGTHS.short : GAP_LENGTHS.medium;
    } else if (tier === 2) {
      gapWidthAfter = rng() < 0.4 ? GAP_LENGTHS.short : rng() < 0.8 ? GAP_LENGTHS.medium : GAP_LENGTHS.long;
    } else {
      gapWidthAfter = rng() < 0.25 ? GAP_LENGTHS.short : rng() < 0.62 ? GAP_LENGTHS.medium : GAP_LENGTHS.long;
    }
  }

  if (state.longVoidCooldown > 0 && !isLongVoid) {
    state.longVoidCooldown--;
  }

  if (gapKindAfter === 'bridge') {
    groundTiles.push({
      tileKind: 'bridge',
      dx: islandSolidLen,
      w: gapWidthAfter,
      isBridgeDeck: true,
    });
  }

  // Pick a distinct weighted mid-island beat (opening island is strictly safe grace!)
  let beat: MidBeatId;
  if (isFirst) {
    beat = 'safe_opening';
  } else if (tier === 1) {
    beat = pickWeighted<MidBeatId>(
      [
        { id: 'archway_cruise', weight: 30 },
        { id: 'brazier_rhythm', weight: 25 },
        { id: 'calm_lotus', weight: 25 },
        { id: 'double_brazier_low', weight: 20 },
      ],
      state.lastBeatId,
      rng,
    );
  } else if (tier === 2) {
    beat = pickWeighted<MidBeatId>(
      [
        { id: 'archway_cruise', weight: 20 },
        { id: 'tower_vault', weight: 20 },
        { id: 'brazier_rhythm', weight: 18 },
        { id: 'arch_and_brazier', weight: 18 },
        { id: 'double_brazier_low', weight: 12 },
        { id: 'calm_lotus', weight: 12 },
      ],
      state.lastBeatId,
      rng,
    );
  } else {
    beat = pickWeighted<MidBeatId>(
      [
        { id: 'tower_vault', weight: 22 },
        { id: 'arch_and_brazier', weight: 20 },
        { id: 'tower_and_arch', weight: 22 },
        { id: 'brazier_rhythm', weight: 16 },
        { id: 'sky_sprint', weight: 12 },
        { id: 'archway_cruise', weight: 8 },
      ],
      state.lastBeatId,
      rng,
    );
  }

  const obstacles: IslandObstaclePlan[] = [];
  const flowers: IslandFlowerPlan[] = [];
  const arrows: IslandArrowPlan[] = [];
  let flowerLayoutId: FlowerLayoutId = 'calm_stream';

  const safeStartX = isFirst ? 560 : 280;
  const safeEndX = islandSolidLen - 220;

  const lowW = MAP_CROPS.low_brazier.renderedW;
  const pedW = MAP_CROPS.pedestal_brazier.renderedW;
  const archW = MAP_CROPS.archway.renderedW;
  const towerW = MAP_CROPS.tower.renderedW;
  const roofWalkY = MAP_CROPS.archway.rooftopWalkOffsetY;

  if (beat === 'safe_opening') {
    // 100% SAFE OPENING GRACE WINDOW: zero obstacles, zero braziers, zero beams!
    // Welcoming sine ribbon of Blue Lotuses + pair of encouraging Violet Lotuses to invite rhythm.
    for (let i = 0; i < 9; i++) {
      const x = safeStartX + 40 + i * 118;
      if (x > islandSolidLen - 120) break;
      const wave = Math.sin(i * 0.72) * 38;
      flowers.push({
        type: i === 4 || i === 8 ? 'violet' : 'blue',
        dx: x,
        yOffset: Math.round(-68 - wave),
      });
    }
    flowerLayoutId = 'sine_wave';
  } else if (beat === 'archway_cruise') {
    const ax = Math.round((safeStartX + safeEndX - archW) * 0.48);
    obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
    const bx = ax - MIN_STRUCTURE_CLEARANCE - lowW;
    if (bx >= safeStartX) {
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
    }
    // Dual risk/reward path: smooth lower blue corridor + golden reward perched atop the walkable roof!
    for (let i = 0; i < 4; i++) {
      flowers.push({ type: 'blue', dx: ax + 46 + i * 74, yOffset: -52 });
    }
    flowers.push({ type: 'violet', dx: ax + archW * 0.34, yOffset: roofWalkY - 46 });
    flowers.push({ type: 'gold', dx: ax + archW * 0.62, yOffset: roofWalkY - 52 });
    flowerLayoutId = 'arch_dual';
  } else if (beat === 'tower_vault') {
    const tx = Math.round((safeStartX + safeEndX - towerW) * 0.5);
    obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });
    // Soaring vault curve guiding player gracefully over the solid watchtower roof
    flowers.push({ type: 'blue', dx: tx - 160, yOffset: -155 });
    flowers.push({ type: 'blue', dx: tx - 82, yOffset: -275 });
    flowers.push({ type: 'violet', dx: tx + towerW * 0.5, yOffset: -402 });
    flowers.push({ type: 'blue', dx: tx + towerW + 84, yOffset: -275 });
    flowers.push({ type: 'blue', dx: tx + towerW + 162, yOffset: -155 });
    if (tier >= 3 && rng() < 0.45) {
      flowers.push({ type: 'gold', dx: tx + towerW + 240, yOffset: -240 });
    }
    flowerLayoutId = 'tower_vault';
  } else if (beat === 'brazier_rhythm') {
    const bx1 = safeStartX + 40;
    const bx2 = bx1 + MIN_STRUCTURE_CLEARANCE + lowW;
    obstacles.push({ kind: 'brazier_low', dx: bx1, yOffset: 0 });
    if (bx2 + pedW < safeEndX) {
      obstacles.push({ kind: 'brazier_pedestal', dx: bx2, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx2 + pedW * 0.5, yOffset: -232 });
    }
    const bx3 = bx2 + MIN_STRUCTURE_CLEARANCE + pedW + 40;
    if (bx3 + lowW < safeEndX) {
      obstacles.push({ kind: 'brazier_low', dx: bx3, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx3 + lowW * 0.5, yOffset: -154 });
    }
    flowers.push({ type: 'blue', dx: bx1 + lowW * 0.5, yOffset: -148 });
    flowers.push({ type: 'blue', dx: bx1 + lowW + 120, yOffset: -86 });
    flowerLayoutId = 'high_low_alt';
  } else if (beat === 'double_brazier_low') {
    const bx1 = safeStartX + 80;
    const bx2 = bx1 + MIN_STRUCTURE_CLEARANCE + lowW + 40;
    obstacles.push({ kind: 'brazier_low', dx: bx1, yOffset: 0 });
    if (bx2 + lowW < safeEndX) {
      obstacles.push({ kind: 'brazier_low', dx: bx2, yOffset: 0 });
      for (let i = 0; i < 4; i++) {
        flowers.push({
          type: i === 2 ? 'violet' : 'blue',
          dx: bx1 + lowW * 0.5 + i * 95,
          yOffset: i % 2 === 0 ? -156 : -78,
        });
      }
    }
    flowerLayoutId = 'sine_wave';
  } else if (beat === 'arch_and_brazier') {
    const ax = safeStartX + 40;
    obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
    const bx = ax + archW + MIN_STRUCTURE_CLEARANCE;
    if (bx + pedW < safeEndX) {
      obstacles.push({ kind: 'brazier_pedestal', dx: bx, yOffset: 0 });
      flowers.push({ type: 'gold', dx: bx + pedW * 0.5, yOffset: -262 });
    }
    for (let i = 0; i < 3; i++) {
      flowers.push({ type: 'blue', dx: ax + 68 + i * 90, yOffset: -52 });
    }
    flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: roofWalkY - 46 });
    flowerLayoutId = 'risk_reward_run';
  } else if (beat === 'tower_and_arch') {
    const ax = safeStartX + 20;
    const tx = ax + archW + MIN_STRUCTURE_CLEARANCE + 20;
    if (tx + towerW < safeEndX) {
      obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
      obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });
      flowers.push({ type: 'blue', dx: ax + archW * 0.5, yOffset: -52 });
      flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: roofWalkY - 48 });
      flowers.push({ type: 'violet', dx: ax + archW + 120, yOffset: -210 });
      flowers.push({ type: 'gold', dx: tx + towerW * 0.5, yOffset: -406 });
      flowerLayoutId = 'risk_reward_run';
    } else {
      obstacles.push({ kind: 'watchtower_solid', dx: Math.round((safeStartX + safeEndX - towerW) * 0.5), yOffset: 0 });
      flowers.push({ type: 'violet', dx: (safeStartX + safeEndX) * 0.5, yOffset: -396 });
      flowerLayoutId = 'tower_vault';
    }
  } else if (beat === 'sky_sprint') {
    // High-altitude fast-tempo ribbon with pedestal braziers below & gold lotus payoff
    const bx1 = safeStartX + 60;
    const bx2 = bx1 + MIN_STRUCTURE_CLEARANCE + pedW + 30;
    obstacles.push({ kind: 'brazier_pedestal', dx: bx1, yOffset: 0 });
    if (bx2 + lowW < safeEndX) {
      obstacles.push({ kind: 'brazier_low', dx: bx2, yOffset: 0 });
    }
    for (let i = 0; i < 6; i++) {
      const dx = safeStartX + 40 + i * 105;
      if (dx > safeEndX) break;
      flowers.push({
        type: i === 5 ? 'gold' : i % 2 === 1 ? 'violet' : 'blue',
        dx,
        yOffset: -245 - Math.round(Math.sin(i * 0.85) * 48),
      });
    }
    flowerLayoutId = 'high_low_alt';
  } else {
    // calm_lotus recovery island with one low brazier far from gap lip
    const bx = Math.max(safeStartX + 260, safeEndX - 60);
    obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
    for (let i = 0; i < 5; i++) {
      flowers.push({
        type: 'blue',
        dx: safeStartX + i * 76,
        yOffset: -54 - (i % 2) * 32,
      });
    }
    flowers.push({ type: 'violet', dx: safeStartX + 200, yOffset: -148 });
    flowerLayoutId = 'calm_stream';
  }

  // Gap & bridge flower choreography (deliberate Gold Lotuses on dramatic long voids!)
  if (gapKindAfter === 'bridge') {
    const count = isLongVoid ? 5 : 3;
    const step = (gapWidthAfter - 76) / Math.max(1, count - 1);
    for (let i = 0; i < count; i++) {
      flowers.push({
        type: isLongVoid && i === 2 ? 'gold' : i === Math.floor(count / 2) ? 'violet' : 'blue',
        dx: islandSolidLen + 38 + Math.round(i * step),
        yOffset: isLongVoid && i === 2 ? -136 : -58,
      });
    }
    if (isLongVoid) {
      flowerLayoutId = 'long_void_gold';
    } else if (flowerLayoutId === 'calm_stream') {
      flowerLayoutId = 'bridge_lead';
    }
  } else if (isLongVoid) {
    // Signature dramatic long void arc crowned with a gleaming Gold Lotus (10,000 Dings!)
    flowers.push({ type: 'blue', dx: islandSolidLen + 55, yOffset: -125 });
    flowers.push({ type: 'violet', dx: islandSolidLen + gapWidthAfter * 0.28, yOffset: -205 });
    flowers.push({ type: 'gold', dx: islandSolidLen + gapWidthAfter * 0.5, yOffset: -252 });
    flowers.push({ type: 'violet', dx: islandSolidLen + gapWidthAfter * 0.72, yOffset: -205 });
    flowers.push({ type: 'blue', dx: islandSolidLen + gapWidthAfter - 55, yOffset: -125 });
    flowerLayoutId = 'long_void_gold';
  } else {
    flowers.push({
      type: 'violet',
      dx: islandSolidLen + gapWidthAfter * 0.5,
      yOffset: -146,
    });
  }

  // Guarantee zero flowers directly on active beam trajectories
  const safeFlowers = filterFlowersOffArrowLines(flowers, arrows);

  // Advance director state
  state.islandsSpawned++;
  state.lastMidCount = midCount;
  state.lastBeatId = beat;
  state.lastFlowerLayoutId = flowerLayoutId;
  if (gapKindAfter === state.lastGapKind) {
    state.sameGapStreak++;
  } else {
    state.lastGapKind = gapKindAfter;
    state.sameGapStreak = 1;
  }

  return {
    id: `${beat}_${state.islandsSpawned}`,
    tier,
    isSafeGrace: isFirst,
    gapKindAfter,
    gapWidthAfter,
    flowerLayoutId,
    groundTiles,
    obstacles,
    flowers: safeFlowers,
    arrows,
    totalSpan: islandSolidLen + gapWidthAfter,
  };
}
