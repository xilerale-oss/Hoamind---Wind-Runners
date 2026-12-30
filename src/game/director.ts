import { getDifficultyTier } from './rules';
import {
  GAP_LENGTHS,
  GROUND_ART,
  MAP_CROPS,
  WORLD,
  type ChunkGroupId,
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

export interface IslandAuraPortalPlan {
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
  groupId: ChunkGroupId;
  tier: 1 | 2 | 3 | 4;
  isSafeGrace: boolean;
  gapKindAfter: 'open' | 'bridge';
  gapWidthAfter: number;
  flowerLayoutId: FlowerLayoutId;
  groundTiles: IslandGroundPlan[];
  obstacles: IslandObstaclePlan[];
  flowers: IslandFlowerPlan[];
  auraPortals: IslandAuraPortalPlan[];
  arrows: IslandArrowPlan[];
  totalSpan: number; // Including gapWidthAfter so next island snaps flush!
}

export interface IslandDirectorState {
  islandsSpawned: number;
  lastMidCount: number;
  lastGroupId: ChunkGroupId | '';
  recentGroups: ChunkGroupId[];
  lastFlowerLayoutId: FlowerLayoutId | '';
  lastGapKind: 'open' | 'bridge';
  sameGapStreak: number;
  longVoidCooldown: number;
  auraCooldown: number;
}

/** Minimum horizontal clearance between structures/obstacles so sightlines stay crisp & fair */
export const MIN_STRUCTURE_CLEARANCE = 240;
/** Minimum landing apron from left edge of any island so no tower/house blocks a bridge landing */
export const MIN_LANDING_APRON = 280;
/** Vertical beam-to-flower clearance band so coins never bait players into unavoidable rays */
export const ARROW_FLOWER_CLEARANCE = 34;

export function createDirectorState(): IslandDirectorState {
  return {
    islandsSpawned: 0,
    lastMidCount: 0,
    lastGroupId: '',
    recentGroups: [],
    lastFlowerLayoutId: '',
    lastGapKind: 'bridge',
    sameGapStreak: 0,
    longVoidCooldown: 2,
    auraCooldown: 1,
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

/** Pick a weighted chunk group while strictly avoiding immediate repeat & recent history */
function pickGroup(
  candidates: ReadonlyArray<{ id: ChunkGroupId; weight: number }>,
  lastGroupId: ChunkGroupId | '',
  recentGroups: ChunkGroupId[],
  rng: () => number,
): ChunkGroupId {
  // First try excluding the last 2 recent groups for maximum run freshness
  let pool = candidates.filter((c) => !recentGroups.slice(-2).includes(c.id));
  if (pool.length === 0) {
    pool = candidates.filter((c) => c.id !== lastGroupId);
  }
  if (pool.length === 0) {
    pool = [...candidates];
  }
  const total = pool.reduce((acc, item) => acc + item.weight, 0);
  let roll = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= pool[i].weight;
    if (roll <= 0) return pool[i].id;
  }
  return pool[pool.length - 1].id;
}

/**
 * Generates diverse, non-repeating authored chunk groups:
 *   - Island 0 (GATE_WARMUP): ~5.14s safe opening corridor at 405px/s
 *     (ground_start_gate -> ground_mid_ruins -> ground_end_right_gap -> safe timber bridge)
 *     ZERO hazards, ZERO braziers, ZERO beams, gentle flower lead-in!
 *   - Subsequent islands: anti-repeating weighted grammar across:
 *     RUIN_CHAIN_DUP, BRIDGE_CROSSING, LONG_VOID_GLIDE, HOUSE_ROOF_ROUTE,
 *     TOWER_DETOUR, ARCH_GAUNTLET, BRAZIER_RHYTHM, AURA_RUSH, RECOMBINED_MIX.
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

  // Choose macro chunk group with anti-repeat history
  let groupId: ChunkGroupId;
  if (isFirst) {
    groupId = 'GATE_WARMUP';
  } else if (tier === 1) {
    groupId = pickGroup(
      [
        { id: 'HOUSE_ROOF_ROUTE', weight: 22 },
        { id: 'ARCH_GAUNTLET', weight: 18 },
        { id: 'BRAZIER_RHYTHM', weight: 16 },
        { id: 'RUIN_CHAIN_DUP', weight: 14 },
        { id: 'BRIDGE_CROSSING', weight: 14 },
        { id: 'AURA_RUSH', weight: state.auraCooldown <= 0 ? 18 : 4 },
      ],
      state.lastGroupId,
      state.recentGroups,
      rng,
    );
  } else if (tier === 2) {
    groupId = pickGroup(
      [
        { id: 'HOUSE_ROOF_ROUTE', weight: 18 },
        { id: 'TOWER_DETOUR', weight: 18 },
        { id: 'ARCH_GAUNTLET', weight: 14 },
        { id: 'BRAZIER_RHYTHM', weight: 14 },
        { id: 'BRIDGE_CROSSING', weight: 10 },
        { id: 'LONG_VOID_GLIDE', weight: state.longVoidCooldown <= 0 ? 14 : 4 },
        { id: 'AURA_RUSH', weight: state.auraCooldown <= 0 ? 18 : 4 },
        { id: 'RECOMBINED_MIX', weight: 14 },
      ],
      state.lastGroupId,
      state.recentGroups,
      rng,
    );
  } else {
    groupId = pickGroup(
      [
        { id: 'RECOMBINED_MIX', weight: 20 },
        { id: 'HOUSE_ROOF_ROUTE', weight: 16 },
        { id: 'TOWER_DETOUR', weight: 16 },
        { id: 'ARCH_GAUNTLET', weight: 14 },
        { id: 'BRAZIER_RHYTHM', weight: 12 },
        { id: 'LONG_VOID_GLIDE', weight: state.longVoidCooldown <= 0 ? 16 : 4 },
        { id: 'AURA_RUSH', weight: state.auraCooldown <= 0 ? 20 : 4 },
        { id: 'BRIDGE_CROSSING', weight: 10 },
        { id: 'RUIN_CHAIN_DUP', weight: 8 },
      ],
      state.lastGroupId,
      state.recentGroups,
      rng,
    );
  }

  const startTile: GroundTileKind = isFirst ? 'ground_start_gate' : 'ground_start_left_gap';
  const startW = isFirst ? GROUND_ART.FULL_W : GROUND_ART.HALF_W;

  // Determine duplicated mid-ruins length strictly to fit the chosen macro group comfortably
  let midCount = 1;
  if (groupId === 'GATE_WARMUP') {
    midCount = 1; // 833 + 833 + 417 = 2083px ≈ 5.14s clean opening corridor!
  } else if (groupId === 'RUIN_CHAIN_DUP') {
    midCount = rng() < 0.55 ? 2 : 3;
  } else if (groupId === 'HOUSE_ROOF_ROUTE' || groupId === 'RECOMBINED_MIX' || groupId === 'AURA_RUSH') {
    midCount = rng() < 0.45 ? 2 : 3;
  } else if (groupId === 'LONG_VOID_GLIDE') {
    midCount = rng() < 0.7 ? 1 : 2;
  } else {
    midCount = tier === 1 ? (rng() < 0.7 ? 1 : 2) : rng() < 0.48 ? 1 : 2;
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

  // Choose gap type after this island respecting macro group identity and capping monotonous streaks
  let gapKindAfter: 'open' | 'bridge';
  if (groupId === 'GATE_WARMUP' || groupId === 'BRIDGE_CROSSING') {
    gapKindAfter = 'bridge';
  } else if (groupId === 'LONG_VOID_GLIDE') {
    gapKindAfter = 'open';
  } else if (state.sameGapStreak >= 2) {
    gapKindAfter = state.lastGapKind === 'open' ? 'bridge' : 'open';
  } else {
    gapKindAfter =
      rng() < 0.65 ? (state.lastGapKind === 'open' ? 'bridge' : 'open') : state.lastGapKind;
  }

  let isLongVoid = false;
  let gapWidthAfter: number;
  if (gapKindAfter === 'bridge') {
    if (
      !isFirst &&
      (groupId === 'BRIDGE_CROSSING' || tier >= 2) &&
      state.longVoidCooldown <= 0 &&
      rng() < (groupId === 'BRIDGE_CROSSING' ? 0.65 : tierInfo.longVoidChance * 0.85)
    ) {
      gapWidthAfter = GROUND_ART.BRIDGE_LONG_W;
      isLongVoid = true;
      state.longVoidCooldown = 2;
    } else {
      gapWidthAfter = GROUND_ART.BRIDGE_DEFAULT_W;
    }
  } else {
    if (
      groupId === 'LONG_VOID_GLIDE' ||
      (tier >= 2 && state.longVoidCooldown <= 0 && rng() < tierInfo.longVoidChance)
    ) {
      gapWidthAfter = GAP_LENGTHS.void_long;
      isLongVoid = true;
      state.longVoidCooldown = 3;
    } else if (tier === 1) {
      gapWidthAfter = rng() < 0.68 ? GAP_LENGTHS.short : GAP_LENGTHS.medium;
    } else if (tier === 2) {
      gapWidthAfter =
        rng() < 0.4 ? GAP_LENGTHS.short : rng() < 0.8 ? GAP_LENGTHS.medium : GAP_LENGTHS.long;
    } else {
      gapWidthAfter =
        rng() < 0.25 ? GAP_LENGTHS.short : rng() < 0.62 ? GAP_LENGTHS.medium : GAP_LENGTHS.long;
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

  const obstacles: IslandObstaclePlan[] = [];
  const flowers: IslandFlowerPlan[] = [];
  const auraPortals: IslandAuraPortalPlan[] = [];
  const arrows: IslandArrowPlan[] = [];
  let flowerLayoutId: FlowerLayoutId = 'calm_stream';

  // Enforce safe landing apron so no tower/house/brazier EVER blocks a bridge landing!
  const safeStartX = isFirst ? 560 : MIN_LANDING_APRON;
  const safeEndX = islandSolidLen - 220;

  const lowW = MAP_CROPS.low_brazier.renderedW;
  const pedW = MAP_CROPS.pedestal_brazier.renderedW;
  const archW = MAP_CROPS.archway.renderedW;
  const towerW = MAP_CROPS.tower.renderedW;
  const houseW = MAP_CROPS.house.renderedW;
  const archRoofY = MAP_CROPS.archway.rooftopWalkOffsetY;
  const houseRoofY = MAP_CROPS.house.rooftopWalkOffsetY;
  const towerRoofY = MAP_CROPS.tower.rooftopWalkOffsetY;

  let spawnedAuraThisIsland = false;
  let goldPlacedOnIsland = false;
  const placeGold = (dx: number, yOffset: number): void => {
    if (goldPlacedOnIsland) {
      flowers.push({ type: 'violet', dx, yOffset });
      return;
    }
    goldPlacedOnIsland = true;
    flowers.push({ type: 'gold', dx, yOffset });
  };

  if (groupId === 'GATE_WARMUP') {
    // 100% SAFE ~5-SECOND OPENING CORRIDOR: gentle rhythmic ribbon teaching flight height cues
    for (let i = 0; i < 10; i++) {
      const x = safeStartX + 40 + i * 124;
      if (x > islandSolidLen - 140) break;
      const wave = Math.sin(i * 0.72) * 34;
      flowers.push({
        type: i === 4 || i === 9 ? 'violet' : 'blue',
        dx: x,
        yOffset: Math.round(-68 - wave),
      });
    }
    flowerLayoutId = 'sine_wave';
  } else if (groupId === 'HOUSE_ROOF_ROUTE') {
    // Iconic temple house route: solid walls, clean linear or slight crest trail across walkable roof!
    const hx = safeStartX + Math.max(120, Math.round((safeEndX - safeStartX - houseW) * 0.36));
    obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });

    const useCrest = rng() < 0.52;
    // Inviting entry lift guiding runner smoothly onto tiled roof
    flowers.push({ type: 'blue', dx: hx - 128, yOffset: houseRoofY + 26 });
    flowers.push({ type: 'blue', dx: hx - 60, yOffset: houseRoofY - 18 });
    // Rooftop line (linear or gentle crest)
    for (let i = 0; i < 6; i++) {
      const progress = i / 5;
      const crestLift = useCrest ? Math.round(Math.sin(progress * Math.PI) * 28) : 0;
      flowers.push({
        type: i === 2 || i === 4 ? 'violet' : 'blue',
        dx: hx + 58 + i * 88,
        yOffset: houseRoofY - 46 - crestLift,
      });
    }

    // Optional trailing low brazier spaced safely past house exit
    const bx = hx + houseW + MIN_STRUCTURE_CLEARANCE;
    if (bx + lowW < safeEndX) {
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      flowers.push({ type: 'blue', dx: hx + houseW + 105, yOffset: -94 });
      placeGold(bx + lowW * 0.5, -172);
    } else {
      // Smooth exit descent beat
      flowers.push({ type: 'blue', dx: hx + houseW + 84, yOffset: houseRoofY + 18 });
    }
    flowerLayoutId = useCrest ? 'sine_wave' : 'high_low_alt';
  } else if (groupId === 'TOWER_DETOUR') {
    // Solid tower sides, safe walkable summit deck with gentle crest landing line & exit drop!
    const tx = Math.round((safeStartX + safeEndX - towerW) * 0.48);
    obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });

    // Clean ascending flight curve guiding onto summit
    flowers.push({ type: 'blue', dx: tx - 185, yOffset: -158 });
    flowers.push({ type: 'blue', dx: tx - 102, yOffset: -268 });
    flowers.push({ type: 'blue', dx: tx - 22, yOffset: towerRoofY - 26 });
    // Summit deck horizontal landing line
    flowers.push({ type: 'violet', dx: tx + Math.round(towerW * 0.25), yOffset: towerRoofY - 44 });
    flowers.push({ type: 'violet', dx: tx + Math.round(towerW * 0.75), yOffset: towerRoofY - 44 });
    // Contextual gold apex floating safely off summit leap (inside comfortable sky reachability band)
    placeGold(tx + towerW + 46, towerRoofY - 45);
    // Smooth descending arc
    flowers.push({ type: 'blue', dx: tx + towerW + 124, yOffset: -262 });
    flowers.push({ type: 'blue', dx: tx + towerW + 196, yOffset: -152 });
    flowerLayoutId = 'tower_vault';
  } else if (groupId === 'ARCH_GAUNTLET') {
    const ax = Math.round((safeStartX + safeEndX - archW) * 0.46);
    obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });

    // NEVER place a brazier inside the narrow archway throat — only well before or after!
    const bx = ax - MIN_STRUCTURE_CLEARANCE - lowW;
    if (bx >= safeStartX) {
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -158 });
    }
    const bxAfter = ax + archW + MIN_STRUCTURE_CLEARANCE;
    if (bxAfter + pedW < safeEndX) {
      obstacles.push({ kind: 'brazier_pedestal', dx: bxAfter, yOffset: 0 });
      flowers.push({ type: 'blue', dx: bxAfter + pedW * 0.5, yOffset: -236 });
    }

    // Lower path: ground-skimming trail cleanly inside passable archway opening
    for (let i = 0; i < 4; i++) {
      flowers.push({ type: 'blue', dx: ax + 48 + i * 76, yOffset: -46 });
    }
    // Upper path: optional graceful high arc curving over the tiled roof
    flowers.push({ type: 'blue', dx: ax + Math.round(archW * 0.16), yOffset: archRoofY - 26 });
    flowers.push({ type: 'violet', dx: ax + Math.round(archW * 0.40), yOffset: archRoofY - 64 });
    flowers.push({ type: 'violet', dx: ax + Math.round(archW * 0.64), yOffset: archRoofY - 64 });
    flowers.push({ type: 'blue', dx: ax + Math.round(archW * 0.86), yOffset: archRoofY - 26 });
    // Contextual Gold Lotus right at the post-archway exit reward zone!
    placeGold(ax + archW + 96, -124);
    flowerLayoutId = 'arch_dual';
  } else if (groupId === 'BRAZIER_RHYTHM') {
    // Staggered high/low rhythm beats encouraging intentional flight or tight low runs!
    const bx1 = safeStartX + 40;
    const bx2 = bx1 + MIN_STRUCTURE_CLEARANCE + lowW;
    obstacles.push({ kind: 'brazier_low', dx: bx1, yOffset: 0 });
    flowers.push({ type: 'violet', dx: bx1 + lowW * 0.5, yOffset: -154 });
    flowers.push({ type: 'blue', dx: bx1 + lowW + 108, yOffset: -58 });

    if (bx2 + pedW < safeEndX) {
      obstacles.push({ kind: 'brazier_pedestal', dx: bx2, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx2 + pedW * 0.5, yOffset: -236 });
      flowers.push({ type: 'blue', dx: bx2 + pedW + 112, yOffset: -64 });
    }
    const bx3 = bx2 + MIN_STRUCTURE_CLEARANCE + pedW + 40;
    if (bx3 + lowW < safeEndX) {
      obstacles.push({ kind: 'brazier_low', dx: bx3, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx3 + lowW * 0.5, yOffset: -162 });
      // Rhythm capstone high beat after alternating wave
      flowers.push({ type: 'blue', dx: bx3 + lowW + 110, yOffset: -206 });
    }
    flowerLayoutId = 'high_low_alt';
  } else if (groupId === 'AURA_RUSH') {
    // Shield-assisted run: Diamond Aura Portal clearly ahead of a dense flame-skimming brazier line!
    const portalX = safeStartX + 90;
    auraPortals.push({ dx: portalX, yOffset: -136 });
    spawnedAuraThisIsland = true;

    let ox = portalX + 260;
    const seq: ObstacleKind[] = ['brazier_low', 'brazier_pedestal', 'brazier_low', 'brazier_pedestal'];
    let lastPlacedX = ox;
    for (let i = 0; i < seq.length; i++) {
      const k = seq[i];
      const ow = k === 'brazier_pedestal' ? pedW : lowW;
      if (ox + ow > safeEndX) break;
      obstacles.push({ kind: k, dx: ox, yOffset: 0 });
      // Rewarding beats right along upper FLAME skim lane (safe ONLY when shielded!)
      const flameSkimY = k === 'brazier_pedestal' ? -136 : -64;
      flowers.push({
        type: i % 2 === 1 ? 'violet' : 'blue',
        dx: ox + ow * 0.5,
        yOffset: flameSkimY,
      });
      // Safe alternating sky beat above each brazier for unshielded runners too
      flowers.push({
        type: 'blue',
        dx: ox + ow * 0.5,
        yOffset: k === 'brazier_pedestal' ? -238 : -168,
      });
      lastPlacedX = ox + ow;
      ox += ow + MIN_STRUCTURE_CLEARANCE;
    }
    // Contextual gold reward capping the shield-assisted gauntlet
    placeGold(Math.min(safeEndX - 24, lastPlacedX + 104), -138);
    flowerLayoutId = 'risk_reward_run';
  } else if (groupId === 'RECOMBINED_MIX') {
    // Authored recombination pairing house roof + archway OR archway + tower with clean reward flow!
    const useHouseFirst = rng() < 0.6;
    if (useHouseFirst) {
      const hx = safeStartX + 60;
      obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });
      // Slight crest line guiding across house roof
      for (let i = 0; i < 4; i++) {
        const crest = Math.round(Math.sin((i / 3) * Math.PI) * 20);
        flowers.push({
          type: i === 1 || i === 2 ? 'violet' : 'blue',
          dx: hx + 86 + i * 126,
          yOffset: houseRoofY - 46 - crest,
        });
      }

      const ax = hx + houseW + MIN_STRUCTURE_CLEARANCE;
      if (ax + archW < safeEndX) {
        obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
        // Low opening trail + high roof crest
        flowers.push({ type: 'blue', dx: ax + 78, yOffset: -46 });
        flowers.push({ type: 'blue', dx: ax + archW - 78, yOffset: -46 });
        flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: archRoofY - 56 });
        // Contextual post-archway gold reward
        placeGold(ax + archW + 96, -118);
      }
    } else {
      const ax = safeStartX + 20;
      const tx = ax + archW + MIN_STRUCTURE_CLEARANCE + 20;
      obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
      flowers.push({ type: 'blue', dx: ax + 72, yOffset: -46 });
      flowers.push({ type: 'blue', dx: ax + archW - 72, yOffset: -46 });
      flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: archRoofY - 54 });
      if (tx + towerW < safeEndX) {
        obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });
        flowers.push({ type: 'blue', dx: ax + archW + 128, yOffset: -242 });
        flowers.push({ type: 'violet', dx: tx + towerW * 0.5, yOffset: towerRoofY - 46 });
        placeGold(tx + towerW + 84, towerRoofY - 38);
      }
    }
    flowerLayoutId = 'risk_reward_run';
  } else if (groupId === 'BRIDGE_CROSSING' || groupId === 'RUIN_CHAIN_DUP') {
    const bx = safeStartX + 120;
    obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
    const useStagger = rng() < 0.5;
    if (useStagger) {
      // Staggered high/low wave encouraging playful rhythmic taps
      flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -158 });
      for (let i = 0; i < 6; i++) {
        const fx = bx + lowW + 108 + i * 114;
        if (fx > safeEndX) break;
        const isHigh = i % 2 === 1;
        flowers.push({
          type: isHigh ? 'violet' : 'blue',
          dx: fx,
          yOffset: isHigh ? -194 : -64,
        });
      }
      flowerLayoutId = 'high_low_alt';
    } else {
      // Sweeping sinusoidal glide ribbon
      for (let i = 0; i < 7; i++) {
        const fx = safeStartX + i * 116;
        if (fx > safeEndX) break;
        if (Math.abs(fx - (bx + lowW * 0.5)) < 80) {
          flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -162 });
          continue;
        }
        flowers.push({
          type: i === 5 ? 'violet' : 'blue',
          dx: fx,
          yOffset: -72 - Math.round(Math.sin(i * 0.85) * 44),
        });
      }
      flowerLayoutId = 'sine_wave';
    }
  } else {
    // LONG_VOID_GLIDE lead-in: clean launch runway escalating toward the edge lip!
    const bx = safeStartX + 60;
    if (bx + lowW + 260 < safeEndX) {
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -160 });
    }
    for (let i = 0; i < 4; i++) {
      flowers.push({
        type: i === 3 ? 'violet' : 'blue',
        dx: safeStartX + 200 + i * 112,
        yOffset: -64 - i * 24,
      });
    }
    flowerLayoutId = 'calm_stream';
  }

  // Occasional bonus Diamond Aura Portal inside clear flight lanes when cooldown allows
  if (
    !isFirst &&
    !spawnedAuraThisIsland &&
    state.auraCooldown <= 0 &&
    tier >= 2 &&
    rng() < 0.28
  ) {
    auraPortals.push({ dx: safeStartX + 60, yOffset: -195 });
    spawnedAuraThisIsland = true;
  }

  if (spawnedAuraThisIsland) {
    state.auraCooldown = 3;
  } else if (state.auraCooldown > 0) {
    state.auraCooldown--;
  }

  // Gap & bridge flower choreography: leading entry arcs, mid-span pacing beats, void apex curves!
  if (gapKindAfter === 'bridge') {
    const count = isLongVoid ? 7 : 5;
    const step = (gapWidthAfter - 68) / Math.max(1, count - 1);
    // Leading entry arc dipping gracefully onto wooden bridge deck
    flowers.push({ type: 'blue', dx: islandSolidLen - 78, yOffset: -96 });
    for (let i = 0; i < count; i++) {
      const ratio = i / Math.max(1, count - 1);
      const midLift = Math.round(Math.sin(ratio * Math.PI) * (isLongVoid ? 92 : 34));
      const isCenter = i === Math.floor(count / 2);
      if (isLongVoid && isCenter) {
        placeGold(islandSolidLen + 34 + Math.round(i * step), -62 - midLift);
      } else {
        flowers.push({
          type: isCenter ? 'violet' : 'blue',
          dx: islandSolidLen + 34 + Math.round(i * step),
          yOffset: -54 - midLift,
        });
      }
    }
    if (isLongVoid) {
      flowerLayoutId = 'long_void_gold';
    } else if (flowerLayoutId === 'calm_stream') {
      flowerLayoutId = 'bridge_lead';
    }
  } else if (isLongVoid) {
    // High-skill soaring apex parabola over long void with guaranteed contextual gold apex!
    flowers.push({ type: 'blue', dx: islandSolidLen - 40, yOffset: -102 });
    flowers.push({ type: 'blue', dx: islandSolidLen + 52, yOffset: -158 });
    flowers.push({ type: 'violet', dx: islandSolidLen + Math.round(gapWidthAfter * 0.28), yOffset: -222 });
    placeGold(islandSolidLen + Math.round(gapWidthAfter * 0.5), -262);
    flowers.push({ type: 'violet', dx: islandSolidLen + Math.round(gapWidthAfter * 0.72), yOffset: -222 });
    flowers.push({ type: 'blue', dx: islandSolidLen + gapWidthAfter - 52, yOffset: -158 });
    flowers.push({ type: 'blue', dx: islandSolidLen + gapWidthAfter + 40, yOffset: -102 });
    flowerLayoutId = 'long_void_gold';
  } else {
    // Clean jump arc across short/medium/long open gaps (entry -> apex -> landing!)
    const apexLift = gapWidthAfter >= GAP_LENGTHS.long ? -196 : gapWidthAfter >= GAP_LENGTHS.medium ? -168 : -144;
    flowers.push({ type: 'blue', dx: islandSolidLen + 26, yOffset: Math.round(apexLift * 0.72) });
    flowers.push({
      type: 'violet',
      dx: islandSolidLen + Math.round(gapWidthAfter * 0.5),
      yOffset: apexLift,
    });
    flowers.push({
      type: 'blue',
      dx: islandSolidLen + gapWidthAfter - 26,
      yOffset: Math.round(apexLift * 0.72),
    });
  }

  const safeFlowers = filterFlowersOffArrowLines(flowers, arrows);

  // Advance anti-repeat grammar history
  state.islandsSpawned++;
  state.lastMidCount = midCount;
  state.lastGroupId = groupId;
  state.recentGroups.push(groupId);
  if (state.recentGroups.length > 3) {
    state.recentGroups.shift();
  }
  state.lastFlowerLayoutId = flowerLayoutId;
  if (gapKindAfter === state.lastGapKind) {
    state.sameGapStreak++;
  } else {
    state.lastGapKind = gapKindAfter;
    state.sameGapStreak = 1;
  }

  return {
    id: `${groupId}_${state.islandsSpawned}`,
    groupId,
    tier,
    isSafeGrace: isFirst,
    gapKindAfter,
    gapWidthAfter,
    flowerLayoutId,
    groundTiles,
    obstacles,
    flowers: safeFlowers,
    auraPortals,
    arrows,
    totalSpan: islandSolidLen + gapWidthAfter,
  };
}
