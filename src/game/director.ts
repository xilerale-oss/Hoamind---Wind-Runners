import {
  CHUNK_RECIPES,
  COMPOSITION_BUDGET,
  getObstacleVisualWeight,
  isSolidHeavyStructure,
} from './catalog';
import { getDifficultyTier } from './rules';
import {
  GAP_LENGTHS,
  GROUND_ART,
  MAP_CROPS,
  WORLD,
  type ChunkGroupId,
  type ChunkIntensity,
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
  variantId: string;
  intensity: ChunkIntensity;
  totalVisualWeight: number;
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
  sameGroundLenStreak: number;
  lastGroupId: ChunkGroupId | '';
  recentGroups: ChunkGroupId[];
  lastVariantByGroup: Partial<Record<ChunkGroupId, string>>;
  lastFlowerLayoutId: FlowerLayoutId | '';
  lastGapKind: 'open' | 'bridge';
  lastIntensity: ChunkIntensity;
  sameGapStreak: number;
  peaksSinceBreather: number;
  heavyStreak: number;
  longVoidCooldown: number;
  auraCooldown: number;
  goldCooldown: number;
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
    lastMidCount: 1,
    sameGroundLenStreak: 0,
    lastGroupId: '',
    recentGroups: [],
    lastVariantByGroup: {},
    lastFlowerLayoutId: '',
    lastGapKind: 'bridge',
    lastIntensity: 'grace',
    sameGapStreak: 0,
    peaksSinceBreather: 0,
    heavyStreak: 0,
    longVoidCooldown: 1,
    auraCooldown: 1,
    goldCooldown: 3,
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
  const positive = candidates.filter((c) => c.weight > 0);
  const window = COMPOSITION_BUDGET.RECENT_GROUP_WINDOW;
  let pool = positive.filter((c) => !recentGroups.slice(-window).includes(c.id));
  if (pool.length === 0) {
    pool = positive.filter((c) => c.id !== lastGroupId);
  }
  if (pool.length === 0) {
    pool = [...positive];
  }
  const total = pool.reduce((acc, item) => acc + item.weight, 0);
  let roll = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= pool[i].weight;
    if (roll <= 0) return pool[i].id;
  }
  return pool[pool.length - 1].id;
}

/** Pick a fresh variant for the chosen group so returning chunks recombine via inversion/offset */
function pickVariant(
  groupId: ChunkGroupId,
  state: IslandDirectorState,
  rng: () => number,
): string {
  const variants = CHUNK_RECIPES[groupId].variants;
  if (variants.length <= 1) return variants[0];
  const prev = state.lastVariantByGroup[groupId];
  const pool = prev ? variants.filter((v) => v !== prev) : variants;
  return pool[Math.floor(rng() * pool.length)];
}

/**
 * Decoupled, high-variety chunk director:
 *   - Scenery, ground silhouettes (compact 834px / standard 1667px / dual 2500px), wooden_bridge
 *     spans, and ALL 6 assets across all 3 sprite sheets stay richly active from Island 1 onward
 *     with NO coupling to difficulty tier!
 *   - Difficulty progression is driven strictly by magic beams in engine.ts + DIFFICULTY_TIERS.
 *   - Short rest beats (compact bridge hops & landing aprons) are woven in naturally so runs
 *     never stall into long empty flat rest zones.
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

  // Constant lively pool across ALL tiers — zero difficulty gating of structures or ground variety!
  const forceShortBreather =
    !isFirst &&
    state.peaksSinceBreather >= COMPOSITION_BUDGET.MAX_PEAKS_BEFORE_BREATHER &&
    state.lastGroupId !== 'BREATHER_SANCTUARY';
  const blockHeavy = state.heavyStreak >= COMPOSITION_BUDGET.MAX_HEAVY_STREAK;
  // Bias gently toward compact 0-mid bridge/gap islands if the last 2 islands shared the same length
  const favorCompact = state.sameGroundLenStreak >= 2 && state.lastMidCount >= 1;

  let groupId: ChunkGroupId;
  if (isFirst) {
    groupId = 'GATE_WARMUP';
  } else if (forceShortBreather) {
    groupId = 'BREATHER_SANCTUARY';
  } else {
    groupId = pickGroup(
      [
        { id: 'HOUSE_ROOF_ROUTE', weight: blockHeavy ? 0 : 19 },
        { id: 'TOWER_DETOUR', weight: blockHeavy ? 0 : 18 },
        { id: 'ARCH_GAUNTLET', weight: 19 },
        { id: 'RECOMBINED_MIX', weight: blockHeavy ? 0 : 18 },
        { id: 'BRAZIER_RHYTHM', weight: 16 },
        { id: 'BRIDGE_CROSSING', weight: favorCompact ? 26 : 16 },
        { id: 'LONG_VOID_GLIDE', weight: state.longVoidCooldown <= 0 ? (favorCompact ? 22 : 14) : 4 },
        { id: 'AURA_RUSH', weight: state.auraCooldown <= 0 ? 15 : 4 },
        { id: 'RUIN_CHAIN_DUP', weight: 12 },
        { id: 'BREATHER_SANCTUARY', weight: state.lastIntensity === 'peak' ? 7 : 3 },
      ],
      state.lastGroupId,
      state.recentGroups,
      rng,
    );
  }

  const recipe = CHUNK_RECIPES[groupId];
  const variantId = pickVariant(groupId, state, rng);
  const startTile: GroundTileKind = isFirst ? 'ground_start_gate' : 'ground_start_left_gap';
  const startW = isFirst ? GROUND_ART.FULL_W : GROUND_ART.HALF_W;

  // Tightly matched ground profiles (ZERO 3333px empty marathon slabs!):
  //   - 0 mid (834px  = 2.06s): brisk compact hop strips paired with wooden_bridge or wide gap
  //   - 1 mid (1667px = 4.12s): dense showcase island (house, tower, arch, arch+tower, braziers)
  //   - 2 mid (2500px = 6.17s): strictly dual-feature house+arch or dense aura gauntlet
  let midCount = 1;
  if (groupId === 'GATE_WARMUP') {
    midCount = 1; // 833 + 833 + 417 = 2083px ≈ 5.14s opening grace corridor
  } else if (groupId === 'BREATHER_SANCTUARY') {
    midCount = 0; // Compact 834px recovery strip + wooden bridge (~2.7–3.0s total!)
  } else if (groupId === 'BRIDGE_CROSSING') {
    midCount = variantId === 'compact_hop' ? 0 : 1;
  } else if (groupId === 'LONG_VOID_GLIDE') {
    midCount = variantId === 'compact_launch' ? 0 : 1;
  } else if (groupId === 'RECOMBINED_MIX') {
    // arch+tower (778px) fits snugly in 1667px; house+arch (1161px) uses 2500px + flanking brazier
    midCount = variantId === 'house_then_arch' || variantId === 'arch_then_house' ? 2 : 1;
  } else if (groupId === 'AURA_RUSH') {
    midCount = variantId === 'dense_skim' ? 2 : 1;
  } else if (groupId === 'HOUSE_ROOF_ROUTE') {
    midCount = 1; // long_house (560) + flanking brazier (76) + clearances fits densely in 1667px!
  } else {
    midCount = 1; // TOWER_DETOUR, ARCH_GAUNTLET, BRAZIER_RHYTHM, RUIN_CHAIN_DUP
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

  // Constant gap & wooden_bridge variety decoupled from difficulty tier
  let gapKindAfter: 'open' | 'bridge';
  if (recipe.allowGapAfter === 'bridge' || variantId === 'bridge_exit') {
    gapKindAfter = 'bridge';
  } else if (recipe.allowGapAfter === 'open') {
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
      (groupId === 'BRIDGE_CROSSING' || groupId === 'BREATHER_SANCTUARY' || rng() < 0.42) &&
      state.longVoidCooldown <= 0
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
      (state.longVoidCooldown <= 0 && rng() < tierInfo.longVoidChance)
    ) {
      gapWidthAfter = GAP_LENGTHS.void_long;
      isLongVoid = true;
      state.longVoidCooldown = 2;
    } else {
      const gapRoll = rng();
      gapWidthAfter =
        gapRoll < 0.34 ? GAP_LENGTHS.short : gapRoll < 0.72 ? GAP_LENGTHS.medium : GAP_LENGTHS.long;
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

  // Enforce safe landing apron so no structure/brazier EVER blocks a bridge/gap landing!
  const safeStartX = isFirst ? 560 : MIN_LANDING_APRON;
  const safeEndX = islandSolidLen - (midCount === 0 ? 150 : 180);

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

  // Rarity & difficulty weighting preserved (Blue 10 DING dominant, Violet 100 DING moderate, Gold 10 000 DING rare high-risk)
  const placeGold = (dx: number, yOffset: number, highRiskWindow = false): void => {
    const chance = !highRiskWindow ? 0 : 0.18;
    if (goldPlacedOnIsland || state.goldCooldown > 0 || rng() >= chance) {
      flowers.push({ type: 'violet', dx, yOffset });
      return;
    }
    goldPlacedOnIsland = true;
    state.goldCooldown = 5;
    flowers.push({ type: 'gold', dx, yOffset });
  };

  if (groupId === 'GATE_WARMUP') {
    // ~5.14s safe opening corridor teaching lift/glide cadence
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
  } else if (groupId === 'BREATHER_SANCTUARY') {
    // Compact 834px brisk recovery strip opening directly onto a wooden_bridge!
    if (variantId === 'single_lantern') {
      const bx = 360;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      flowers.push({ type: 'blue', dx: bx - 84, yOffset: -84 });
      flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -162 });
      flowers.push({ type: 'blue', dx: bx + lowW + 102, yOffset: -94 });
      flowerLayoutId = 'calm_stream';
    } else if (variantId === 'aura_pause' && state.auraCooldown <= 0) {
      auraPortals.push({ dx: 340, yOffset: -148 });
      spawnedAuraThisIsland = true;
      for (let i = 0; i < 3; i++) {
        flowers.push({
          type: i === 1 ? 'violet' : 'blue',
          dx: 465 + i * 102,
          yOffset: -98 - Math.round(Math.sin(i * 1.1) * 28),
        });
      }
      flowerLayoutId = 'sine_wave';
    } else {
      // Sweeping short lotus ribbon lifting cleanly onto the wooden_bridge
      for (let i = 0; i < 4; i++) {
        flowers.push({
          type: i === 2 ? 'violet' : 'blue',
          dx: 310 + i * 124,
          yOffset: -88 - Math.round(Math.sin(i * 0.9) * 38),
        });
      }
      flowerLayoutId = 'sine_wave';
    }
  } else if (groupId === 'HOUSE_ROOF_ROUTE') {
    // Compact 1667px island tightly featuring long_house + flanking brazier!
    const useInverted = variantId === 'inverted';
    const useCrest = variantId === 'roof_crest';
    const hx = useInverted ? safeEndX - houseW - 18 : safeStartX + 42;
    obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });

    // Entry lift onto tiled roof
    flowers.push({ type: 'blue', dx: hx - 118, yOffset: houseRoofY + 26 });
    flowers.push({ type: 'blue', dx: hx - 54, yOffset: houseRoofY - 18 });

    // Rooftop trail
    for (let i = 0; i < 6; i++) {
      const progress = i / 5;
      const crestLift = useCrest ? Math.round(Math.sin(progress * Math.PI) * 30) : 0;
      flowers.push({
        type: i === 2 || i === 4 ? 'violet' : 'blue',
        dx: hx + 58 + i * 88,
        yOffset: houseRoofY - 46 - crestLift,
      });
    }

    if (useInverted) {
      const leadBx = hx - MIN_STRUCTURE_CLEARANCE - lowW;
      if (leadBx >= safeStartX) {
        obstacles.push({ kind: 'brazier_low', dx: leadBx, yOffset: 0 });
        flowers.push({ type: 'violet', dx: leadBx + lowW * 0.5, yOffset: -162 });
      }
    } else {
      const trailBx = hx + houseW + MIN_STRUCTURE_CLEARANCE;
      if (trailBx + lowW <= safeEndX + 40) {
        obstacles.push({ kind: 'brazier_low', dx: trailBx, yOffset: 0 });
        flowers.push({ type: 'blue', dx: hx + houseW + 110, yOffset: -96 });
        placeGold(trailBx + lowW * 0.5, -172, false);
      } else {
        flowers.push({ type: 'blue', dx: hx + houseW + 84, yOffset: houseRoofY + 18 });
      }
    }
    flowerLayoutId = useCrest ? 'sine_wave' : 'high_low_alt';
  } else if (groupId === 'TOWER_DETOUR') {
    // Crisp 1667px vertical watchtower showcase framed by well-spaced animated braziers
    const ratio = variantId === 'offset_early' ? 0.34 : variantId === 'inverted_approach' ? 0.62 : 0.48;
    const tx = Math.max(safeStartX + 40, Math.min(safeEndX - towerW - 40, Math.round((safeStartX + safeEndX - towerW) * ratio)));
    obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });

    const leadBx = tx - MIN_STRUCTURE_CLEARANCE - lowW;
    if (leadBx >= safeStartX) {
      obstacles.push({ kind: 'brazier_low', dx: leadBx, yOffset: 0 });
      flowers.push({ type: 'violet', dx: leadBx + lowW * 0.5, yOffset: -160 });
    } else {
      flowers.push({ type: 'blue', dx: tx - 180, yOffset: -158 });
    }

    const trailBx = tx + towerW + MIN_STRUCTURE_CLEARANCE;
    if (trailBx + pedW <= safeEndX + 30) {
      obstacles.push({ kind: 'brazier_pedestal', dx: trailBx, yOffset: 0 });
      flowers.push({ type: 'blue', dx: trailBx + pedW * 0.5, yOffset: -236 });
    } else {
      flowers.push({ type: 'blue', dx: tx + towerW + 196, yOffset: -152 });
    }

    flowers.push({ type: 'blue', dx: tx - 102, yOffset: -268 });
    flowers.push({ type: 'blue', dx: tx - 22, yOffset: towerRoofY - 26 });
    flowers.push({ type: 'violet', dx: tx + Math.round(towerW * 0.25), yOffset: towerRoofY - 44 });
    flowers.push({ type: 'violet', dx: tx + Math.round(towerW * 0.75), yOffset: towerRoofY - 44 });
    placeGold(tx + towerW + 46, towerRoofY - 45, true);
    flowers.push({ type: 'blue', dx: tx + towerW + 124, yOffset: -262 });
    flowerLayoutId = 'tower_vault';
  } else if (groupId === 'ARCH_GAUNTLET') {
    const inverted = variantId === 'inverted';
    const twinRoute = variantId === 'twin_route';
    const ax = Math.round((safeStartX + safeEndX - archW) * 0.48);
    obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });

    const preKind: ObstacleKind = inverted ? 'brazier_pedestal' : 'brazier_low';
    const postKind: ObstacleKind = inverted ? 'brazier_low' : 'brazier_pedestal';
    const preW = preKind === 'brazier_pedestal' ? pedW : lowW;
    const postW = postKind === 'brazier_pedestal' ? pedW : lowW;

    const bxPre = ax - MIN_STRUCTURE_CLEARANCE - preW;
    if (bxPre >= safeStartX) {
      obstacles.push({ kind: preKind, dx: bxPre, yOffset: 0 });
      flowers.push({
        type: 'violet',
        dx: bxPre + preW * 0.5,
        yOffset: preKind === 'brazier_pedestal' ? -236 : -158,
      });
    }
    if (!twinRoute) {
      const bxPost = ax + archW + MIN_STRUCTURE_CLEARANCE;
      if (bxPost + postW <= safeEndX + 30) {
        obstacles.push({ kind: postKind, dx: bxPost, yOffset: 0 });
        flowers.push({
          type: 'blue',
          dx: bxPost + postW * 0.5,
          yOffset: postKind === 'brazier_pedestal' ? -236 : -160,
        });
      }
    }

    // Lower path cleanly through passable archway throat
    for (let i = 0; i < 4; i++) {
      flowers.push({ type: 'blue', dx: ax + 48 + i * 76, yOffset: -46 });
    }
    // Upper path curving over tiled archway roof
    flowers.push({ type: 'blue', dx: ax + Math.round(archW * 0.16), yOffset: archRoofY - 26 });
    flowers.push({ type: 'violet', dx: ax + Math.round(archW * 0.40), yOffset: archRoofY - 64 });
    flowers.push({ type: 'violet', dx: ax + Math.round(archW * 0.64), yOffset: archRoofY - 64 });
    flowers.push({ type: 'blue', dx: ax + Math.round(archW * 0.86), yOffset: archRoofY - 26 });
    placeGold(ax + archW + 96, -124, true);
    flowerLayoutId = 'arch_dual';
  } else if (groupId === 'BRAZIER_RHYTHM') {
    const seq: ObstacleKind[] =
      variantId === 'ped_low_ped'
        ? ['brazier_pedestal', 'brazier_low', 'brazier_pedestal']
        : variantId === 'duo_shift'
          ? ['brazier_low', 'brazier_pedestal', 'brazier_low']
          : ['brazier_low', 'brazier_pedestal', 'brazier_low'];
    const gapShift = variantId === 'duo_shift' ? 86 : 36;
    let ox = safeStartX + (variantId === 'duo_shift' ? 50 : 32);
    for (let i = 0; i < seq.length; i++) {
      const k = seq[i];
      const ow = k === 'brazier_pedestal' ? pedW : lowW;
      if (ox + ow > safeEndX + 20) break;
      obstacles.push({ kind: k, dx: ox, yOffset: 0 });
      flowers.push({
        type: 'violet',
        dx: ox + ow * 0.5,
        yOffset: k === 'brazier_pedestal' ? -238 : -156,
      });
      if (ox + ow + 112 < safeEndX) {
        flowers.push({
          type: 'blue',
          dx: ox + ow + 112,
          yOffset: i === seq.length - 1 ? -198 : -64,
        });
      }
      ox += ow + MIN_STRUCTURE_CLEARANCE + gapShift;
    }
    flowerLayoutId = 'high_low_alt';
  } else if (groupId === 'AURA_RUSH') {
    const portalX = safeStartX + 40;
    auraPortals.push({ dx: portalX, yOffset: -136 });
    spawnedAuraThisIsland = true;

    const seq: ObstacleKind[] =
      variantId === 'inverted_rush'
        ? ['brazier_pedestal', 'brazier_low', 'brazier_pedestal']
        : ['brazier_low', 'brazier_pedestal', 'brazier_low', 'brazier_pedestal'];
    const extraStep = variantId === 'dense_skim' ? 6 : 24;
    let ox = portalX + 240;
    let lastPlacedX = ox;
    for (let i = 0; i < seq.length; i++) {
      const k = seq[i];
      const ow = k === 'brazier_pedestal' ? pedW : lowW;
      if (ox + ow > safeEndX + 20) break;
      obstacles.push({ kind: k, dx: ox, yOffset: 0 });
      const flameSkimY = k === 'brazier_pedestal' ? -136 : -64;
      flowers.push({
        type: i % 2 === 1 ? 'violet' : 'blue',
        dx: ox + ow * 0.5,
        yOffset: flameSkimY,
      });
      flowers.push({
        type: 'blue',
        dx: ox + ow * 0.5,
        yOffset: k === 'brazier_pedestal' ? -238 : -168,
      });
      lastPlacedX = ox + ow;
      ox += ow + MIN_STRUCTURE_CLEARANCE + extraStep;
    }
    placeGold(Math.min(safeEndX - 18, lastPlacedX + 98), -138, true);
    flowerLayoutId = 'risk_reward_run';
  } else if (groupId === 'RECOMBINED_MIX') {
    // Strictly pairs AT MOST 1 heavy solid (long_house OR watchtower) + 1 light passable archway!
    if (variantId === 'house_then_arch') {
      const hx = safeStartX + 40;
      obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });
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
        flowers.push({ type: 'blue', dx: ax + 78, yOffset: -46 });
        flowers.push({ type: 'blue', dx: ax + archW - 78, yOffset: -46 });
        flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: archRoofY - 56 });
        const trailBx = ax + archW + MIN_STRUCTURE_CLEARANCE;
        if (trailBx + lowW <= safeEndX + 30) {
          obstacles.push({ kind: 'brazier_low', dx: trailBx, yOffset: 0 });
          flowers.push({ type: 'violet', dx: trailBx + lowW * 0.5, yOffset: -162 });
        } else {
          placeGold(ax + archW + 96, -118, false);
        }
      }
    } else if (variantId === 'arch_then_house') {
      const ax = safeStartX + 20;
      obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
      flowers.push({ type: 'blue', dx: ax + 72, yOffset: -46 });
      flowers.push({ type: 'blue', dx: ax + archW - 72, yOffset: -46 });
      flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: archRoofY - 56 });
      const hx = ax + archW + MIN_STRUCTURE_CLEARANCE;
      if (hx + houseW < safeEndX) {
        obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });
        for (let i = 0; i < 4; i++) {
          flowers.push({
            type: i === 1 || i === 2 ? 'violet' : 'blue',
            dx: hx + 86 + i * 126,
            yOffset: houseRoofY - 48,
          });
        }
        const trailBx = hx + houseW + MIN_STRUCTURE_CLEARANCE;
        if (trailBx + pedW <= safeEndX + 30) {
          obstacles.push({ kind: 'brazier_pedestal', dx: trailBx, yOffset: 0 });
          flowers.push({ type: 'blue', dx: trailBx + pedW * 0.5, yOffset: -236 });
        }
      }
    } else if (variantId === 'tower_then_arch') {
      // Snug 1667px island: watchtower + archway + balanced reward trail
      const tx = safeStartX + 56;
      obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });
      flowers.push({ type: 'blue', dx: tx - 98, yOffset: -232 });
      flowers.push({ type: 'violet', dx: tx + towerW * 0.5, yOffset: towerRoofY - 44 });
      placeGold(tx + towerW + 84, towerRoofY - 38, true);
      const ax = tx + towerW + MIN_STRUCTURE_CLEARANCE + 24;
      if (ax + archW <= safeEndX + 30) {
        obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
        flowers.push({ type: 'blue', dx: ax + 72, yOffset: -46 });
        flowers.push({ type: 'blue', dx: ax + archW - 72, yOffset: -46 });
        flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: archRoofY - 54 });
      }
    } else {
      // arch_then_tower snugly on 1667px island
      const ax = safeStartX + 36;
      const tx = ax + archW + MIN_STRUCTURE_CLEARANCE + 24;
      obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
      flowers.push({ type: 'blue', dx: ax + 72, yOffset: -46 });
      flowers.push({ type: 'blue', dx: ax + archW - 72, yOffset: -46 });
      flowers.push({ type: 'violet', dx: ax + archW * 0.5, yOffset: archRoofY - 54 });
      if (tx + towerW <= safeEndX + 30) {
        obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });
        flowers.push({ type: 'blue', dx: ax + archW + 128, yOffset: -242 });
        flowers.push({ type: 'violet', dx: tx + towerW * 0.5, yOffset: towerRoofY - 46 });
        placeGold(tx + towerW + 84, towerRoofY - 38, true);
      }
    }
    flowerLayoutId = 'risk_reward_run';
  } else if (groupId === 'BRIDGE_CROSSING' || groupId === 'RUIN_CHAIN_DUP') {
    if (midCount === 0) {
      // Brisk 834px compact_hop strip straight onto a wooden_bridge!
      const bx = 356;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -160 });
      flowers.push({ type: 'blue', dx: bx + lowW + 114, yOffset: -96 });
      flowerLayoutId = 'bridge_lead';
    } else {
      const usePedestal = variantId === 'duo_beats' || variantId === 'dual_brazier_bridge';
      const bx = safeStartX + 64;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });

      if (usePedestal && bx + lowW + MIN_STRUCTURE_CLEARANCE + pedW < safeEndX) {
        const bx2 = bx + lowW + MIN_STRUCTURE_CLEARANCE + 40;
        obstacles.push({ kind: 'brazier_pedestal', dx: bx2, yOffset: 0 });
        flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -158 });
        flowers.push({ type: 'blue', dx: bx + lowW + 120, yOffset: -64 });
        flowers.push({ type: 'violet', dx: bx2 + pedW * 0.5, yOffset: -236 });
        const bx3 = bx2 + pedW + MIN_STRUCTURE_CLEARANCE + 30;
        if (bx3 + lowW <= safeEndX + 20) {
          obstacles.push({ kind: 'brazier_low', dx: bx3, yOffset: 0 });
          flowers.push({ type: 'violet', dx: bx3 + lowW * 0.5, yOffset: -160 });
        } else {
          flowers.push({ type: 'blue', dx: bx2 + pedW + 110, yOffset: -74 });
        }
        flowerLayoutId = 'high_low_alt';
      } else if (variantId === 'stagger_wave' || variantId === 'crest_bridge') {
        flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -158 });
        const bx2 = bx + lowW + MIN_STRUCTURE_CLEARANCE + 90;
        if (bx2 + lowW <= safeEndX) {
          obstacles.push({ kind: 'brazier_low', dx: bx2, yOffset: 0 });
          flowers.push({ type: 'blue', dx: bx + lowW + 130, yOffset: -64 });
          flowers.push({ type: 'violet', dx: bx2 + lowW * 0.5, yOffset: -162 });
          flowers.push({ type: 'blue', dx: bx2 + lowW + 120, yOffset: -96 });
        } else {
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
        }
        flowerLayoutId = 'high_low_alt';
      } else {
        // Sweeping sinusoidal glide ribbon + paired low/pedestal accent
        const bx2 = bx + lowW + MIN_STRUCTURE_CLEARANCE + 140;
        if (bx2 + pedW <= safeEndX + 20) {
          obstacles.push({ kind: 'brazier_pedestal', dx: bx2, yOffset: 0 });
        }
        let placedCap = false;
        for (let i = 0; i < 7; i++) {
          const fx = safeStartX + i * 116;
          if (fx > safeEndX) break;
          if (Math.abs(fx - (bx + lowW * 0.5)) < 80) {
            if (!placedCap) {
              placedCap = true;
              flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -162 });
            }
            continue;
          }
          if (bx2 + pedW <= safeEndX + 20 && Math.abs(fx - (bx2 + pedW * 0.5)) < 85) {
            flowers.push({ type: 'violet', dx: bx2 + pedW * 0.5, yOffset: -236 });
            continue;
          }
          flowers.push({
            type: i === 5 ? 'violet' : 'blue',
            dx: fx,
            yOffset: -84 - Math.round(Math.sin(i * 0.85) * 40),
          });
        }
        flowerLayoutId = 'sine_wave';
      }
    }
  } else {
    // LONG_VOID_GLIDE launch runway escalating cleanly into void_long (410px)
    if (midCount === 0) {
      const bx = 340;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -160 });
      flowers.push({ type: 'blue', dx: bx + lowW + 128, yOffset: -120 });
    } else {
      const bx = safeStartX + 60;
      if (variantId === 'ped_launch' && bx + pedW + 260 < safeEndX) {
        obstacles.push({ kind: 'brazier_pedestal', dx: bx, yOffset: 0 });
        flowers.push({ type: 'violet', dx: bx + pedW * 0.5, yOffset: -236 });
      } else if (bx + lowW + 260 < safeEndX) {
        obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
        flowers.push({ type: 'violet', dx: bx + lowW * 0.5, yOffset: -160 });
      }
      const bx2 = bx + 380;
      if (bx2 + lowW + 180 < safeEndX) {
        obstacles.push({ kind: 'brazier_low', dx: bx2, yOffset: 0 });
        flowers.push({ type: 'violet', dx: bx2 + lowW * 0.5, yOffset: -164 });
      } else {
        for (let i = 0; i < 4; i++) {
          flowers.push({
            type: i === 3 ? 'violet' : 'blue',
            dx: safeStartX + 200 + i * 112,
            yOffset: -64 - i * 24,
          });
        }
      }
    }
    flowerLayoutId = 'calm_stream';
  }

  // Occasional bonus Diamond Aura Portal inside clear flight lanes (decoupled from tier!)
  if (
    !isFirst &&
    !spawnedAuraThisIsland &&
    state.auraCooldown <= 0 &&
    rng() < 0.24
  ) {
    auraPortals.push({ dx: safeStartX + 48, yOffset: -195 });
    spawnedAuraThisIsland = true;
  }

  if (spawnedAuraThisIsland) {
    state.auraCooldown = 3;
  } else if (state.auraCooldown > 0) {
    state.auraCooldown--;
  }

  // Gap & wooden_bridge flower choreography
  if (gapKindAfter === 'bridge') {
    const count = isLongVoid ? 7 : 5;
    const step = (gapWidthAfter - 68) / Math.max(1, count - 1);
    flowers.push({ type: 'blue', dx: islandSolidLen - 78, yOffset: -96 });
    for (let i = 0; i < count; i++) {
      const ratio = i / Math.max(1, count - 1);
      const midLift = Math.round(Math.sin(ratio * Math.PI) * (isLongVoid ? 92 : 34));
      const isCenter = i === Math.floor(count / 2);
      if (isLongVoid && isCenter) {
        placeGold(islandSolidLen + 34 + Math.round(i * step), -62 - midLift, false);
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
    flowers.push({ type: 'blue', dx: islandSolidLen - 40, yOffset: -102 });
    flowers.push({ type: 'blue', dx: islandSolidLen + 52, yOffset: -158 });
    flowers.push({ type: 'violet', dx: islandSolidLen + Math.round(gapWidthAfter * 0.28), yOffset: -222 });
    placeGold(islandSolidLen + Math.round(gapWidthAfter * 0.5), -262, true);
    flowers.push({ type: 'violet', dx: islandSolidLen + Math.round(gapWidthAfter * 0.72), yOffset: -222 });
    flowers.push({ type: 'blue', dx: islandSolidLen + gapWidthAfter - 52, yOffset: -158 });
    flowers.push({ type: 'blue', dx: islandSolidLen + gapWidthAfter + 40, yOffset: -102 });
    flowerLayoutId = 'long_void_gold';
  } else {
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
  const totalVisualWeight = obstacles.reduce((acc, o) => acc + getObstacleVisualWeight(o.kind), 0);
  const hasHeavySolid = obstacles.some((o) => isSolidHeavyStructure(o.kind));

  // Advance cooldowns & anti-repeat history
  if (!goldPlacedOnIsland && state.goldCooldown > 0) {
    state.goldCooldown--;
  }
  state.islandsSpawned++;
  if (midCount === state.lastMidCount) {
    state.sameGroundLenStreak++;
  } else {
    state.lastMidCount = midCount;
    state.sameGroundLenStreak = 1;
  }
  state.lastGroupId = groupId;
  state.lastVariantByGroup[groupId] = variantId;
  state.recentGroups.push(groupId);
  if (state.recentGroups.length > COMPOSITION_BUDGET.RECENT_GROUP_WINDOW + 1) {
    state.recentGroups.shift();
  }
  state.lastFlowerLayoutId = flowerLayoutId;
  state.lastIntensity = recipe.intensity;
  if (recipe.intensity === 'calm' || recipe.intensity === 'grace') {
    state.peaksSinceBreather = 0;
  } else if (recipe.intensity === 'peak') {
    state.peaksSinceBreather++;
  }
  if (hasHeavySolid) {
    state.heavyStreak++;
  } else {
    state.heavyStreak = 0;
  }
  if (gapKindAfter === state.lastGapKind) {
    state.sameGapStreak++;
  } else {
    state.lastGapKind = gapKindAfter;
    state.sameGapStreak = 1;
  }

  return {
    id: `${groupId}_${state.islandsSpawned}`,
    groupId,
    variantId,
    intensity: recipe.intensity,
    totalVisualWeight,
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
