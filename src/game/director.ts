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
    auraCooldown: 2,
    goldCooldown: 0,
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

// ---------------------------------------------------------------------------
// Curated Mixed-Color Endless-Runner Pattern Library
// Inspired by classic arcade runners (Jetpack Joyride / Alto / Cookie Run):
//   - Blue (10 DING, ~60%): leading guide rails, ramps, landing trails & low beats
//   - Violet (100 DING, ~33%): apex rewards, wave crests, roof peaks & combo end-caps
//   - Gold (10 000 DING, ~6%): exciting, reachable jackpot crowns (max 1 per island)
// ZERO random color flipping, ZERO sterile monochrome walls, ZERO lethal overlaps!
// ---------------------------------------------------------------------------

/** Place a curated, explicit color-sequenced horizontal row (e.g. B-B-V-B, B-V-G-V-B). */
function addPatternRow(
  out: IslandFlowerPlan[],
  startX: number,
  spacing: number,
  yOffset: number,
  seq: readonly FlowerType[],
): void {
  for (let i = 0; i < seq.length; i++) {
    out.push({
      type: seq[i],
      dx: Math.round(startX + i * spacing),
      yOffset: Math.round(yOffset),
    });
  }
}

/**
 * Height-synced sine glide wave:
 * Blue marks valleys/glide flow while Violet automatically highlights the wave crests!
 */
function addPatternWave(
  out: IslandFlowerPlan[],
  startX: number,
  count: number,
  spacing: number,
  baseY: number,
  ampY: number,
  phase = 0,
  crestGoldIdx = -1,
): void {
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    const wave = Math.sin(t * Math.PI * 2 + phase);
    const yOffset = Math.round(baseY - wave * ampY);
    let type: FlowerType = wave >= 0.45 ? 'violet' : 'blue';
    if (i === crestGoldIdx) type = 'gold';
    out.push({
      type,
      dx: Math.round(startX + i * spacing),
      yOffset,
    });
  }
}

/** Directional entry/exit ramp with explicit color rhythm (e.g. B-B-V up, V-B-B down). */
function addPatternRamp(
  out: IslandFlowerPlan[],
  startX: number,
  endX: number,
  startY: number,
  endY: number,
  seq: readonly FlowerType[],
): void {
  const count = seq.length;
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    out.push({
      type: seq[i],
      dx: Math.round(startX + (endX - startX) * t),
      yOffset: Math.round(startY + (endY - startY) * t),
    });
  }
}

/** Symmetric parabolic jump arc following an explicit color sequence (e.g. B-V-B, B-V-G-V-B). */
function addPatternArc(
  out: IslandFlowerPlan[],
  centerX: number,
  spanW: number,
  baseY: number,
  peakY: number,
  seq: readonly FlowerType[],
): void {
  const count = seq.length;
  const half = spanW * 0.5;
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    const arc = Math.sin(t * Math.PI);
    out.push({
      type: seq[i],
      dx: Math.round(centerX - half + t * spanW),
      yOffset: Math.round(baseY + (peakY - baseY) * arc),
    });
  }
}

/**
 * Safe parabolic vault arc strictly ABOVE a brazier's stone base AND flame!
 * Uses crisp mixed-color guidance (B-V-B, V-G-V, or B-G-B) — never inside lethal flame.
 */
function addBrazierVaultArc(
  out: IslandFlowerPlan[],
  brazierX: number,
  kind: 'brazier_low' | 'brazier_pedestal',
  seq: readonly FlowerType[],
): void {
  if (kind === 'brazier_low') {
    const cx = brazierX + MAP_CROPS.low_brazier.renderedW * 0.5; // +38
    // Flame ends at yOffset=-64; excluded band with 28px margin is -92..-9.
    // Peak at -154 (62px above exclusion!), flanking points well outside X bounds!
    addPatternArc(out, cx, 188, -106, -154, seq);
  } else {
    const cx = brazierX + MAP_CROPS.pedestal_brazier.renderedW * 0.5; // +41
    // Flame ends at yOffset=-144; excluded band with 28px margin is -172..-87.
    // Peak at -242 (70px above exclusion!), flanking points well outside X bounds!
    addPatternArc(out, cx, 224, -172, -242, seq);
  }
}

/** Dual-lane archway rewards: safe lower lane (B-B-V-B) + thrilling upper roof arc (B-V-G-V-B or B-B-V-B-B). */
function addArchwayDualRoutes(
  out: IslandFlowerPlan[],
  ax: number,
  withGoldCrown = false,
): void {
  const archW = MAP_CROPS.archway.renderedW;
  const archRoofY = MAP_CROPS.archway.rooftopWalkOffsetY; // -239
  // Lower route: brisk, welcoming run under the lintel with a Violet beat
  addPatternRow(out, ax + 56, 82, -52, ['blue', 'blue', 'violet', 'blue']);
  // Upper roof route: high-road payoff arc rewarding players who climb
  const upperSeq: readonly FlowerType[] = withGoldCrown
    ? ['blue', 'violet', 'gold', 'violet', 'blue']
    : ['blue', 'blue', 'violet', 'blue', 'blue'];
  addPatternArc(out, ax + archW * 0.5, 272, archRoofY - 38, archRoofY - 76, upperSeq);
}

/** House rooftop sequence: symmetric crest arc or clean escalating row, optionally crowned in Gold. */
function addHouseRoofLine(
  out: IslandFlowerPlan[],
  hx: number,
  useCrest: boolean,
  withGoldCrown = false,
): void {
  const houseRoofY = MAP_CROPS.house.rooftopWalkOffsetY; // -140
  const seq: readonly FlowerType[] = withGoldCrown
    ? ['blue', 'violet', 'gold', 'violet', 'blue']
    : useCrest
      ? ['blue', 'blue', 'violet', 'blue', 'blue']
      : ['blue', 'blue', 'violet', 'blue', 'violet'];
  if (useCrest) {
    addPatternArc(out, hx + MAP_CROPS.house.renderedW * 0.5, 420, houseRoofY - 46, houseRoofY - 82, seq);
  } else {
    addPatternRow(out, hx + 68, 104, houseRoofY - 48, seq);
  }
}

/** Vertical watchtower summit sequence: climbing ramp -> crowned summit -> landing descent. */
function addTowerSummitRoute(
  out: IslandFlowerPlan[],
  tx: number,
  withEntryRamp: boolean,
  withExitDescent: boolean,
  withSummitGold = false,
): void {
  const towerW = MAP_CROPS.tower.renderedW; // 177
  const towerRoofY = MAP_CROPS.tower.rooftopWalkOffsetY; // -343
  if (withEntryRamp) {
    addPatternRamp(out, tx - 196, tx - 46, -124, -296, ['blue', 'blue', 'violet']);
  }
  const summitSeq: readonly FlowerType[] = withSummitGold
    ? ['violet', 'gold', 'violet']
    : ['blue', 'violet', 'blue'];
  addPatternRow(out, tx + 32, Math.round((towerW - 64) / 2), towerRoofY - 46, summitSeq);
  if (withExitDescent) {
    addPatternRamp(out, tx + towerW + 52, tx + towerW + 216, -304, -128, ['violet', 'blue', 'blue']);
  }
}

/**
 * Decoupled, high-variety chunk director with clean geometric flower choreography
 * and natural Diamond Aura Portal placement (ZERO lethal overlaps, ZERO chaotic mixing).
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
        { id: 'AURA_RUSH', weight: state.auraCooldown <= 0 ? 22 : 0 },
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

  let midCount = 1;
  if (groupId === 'GATE_WARMUP') {
    midCount = 1;
  } else if (groupId === 'BREATHER_SANCTUARY') {
    midCount = 0;
  } else if (groupId === 'BRIDGE_CROSSING') {
    midCount = variantId === 'compact_hop' ? 0 : 1;
  } else if (groupId === 'LONG_VOID_GLIDE') {
    midCount = variantId === 'compact_launch' ? 0 : 1;
  } else if (groupId === 'RECOMBINED_MIX') {
    midCount = variantId === 'house_then_arch' || variantId === 'arch_then_house' ? 2 : 1;
  } else if (groupId === 'AURA_RUSH') {
    midCount = variantId === 'dense_skim' ? 2 : 1;
  } else {
    midCount = 1;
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

  const safeStartX = isFirst ? 560 : MIN_LANDING_APRON;
  const safeEndX = islandSolidLen - (midCount === 0 ? 150 : 180);

  const lowW = MAP_CROPS.low_brazier.renderedW;
  const pedW = MAP_CROPS.pedestal_brazier.renderedW;
  const archW = MAP_CROPS.archway.renderedW;
  const towerW = MAP_CROPS.tower.renderedW;
  const houseW = MAP_CROPS.house.renderedW;
  const houseRoofY = MAP_CROPS.house.rooftopWalkOffsetY;
  const towerRoofY = MAP_CROPS.tower.rooftopWalkOffsetY;

  let spawnedAuraThisIsland = false;
  let goldPlacedOnIsland = false;

  // Balanced, rewarding Gold slot: max 1 per island, naturally appearing every ~1.5-2 islands!
  const claimGoldSlot = (chance = 0.62): boolean => {
    if (goldPlacedOnIsland || state.goldCooldown > 0 || rng() >= chance) {
      return false;
    }
    goldPlacedOnIsland = true;
    state.goldCooldown = 1;
    return true;
  };

  if (groupId === 'GATE_WARMUP') {
    // Instant visual tutorial in the ~5s safe opening corridor:
    // Smooth wave (Blue valleys + Violet crests) leading into a welcoming B-G-B jump arc!
    addPatternWave(flowers, safeStartX + 40, 6, 108, -88, 30, 0);
    addPatternArc(flowers, safeStartX + 990, 320, -84, -148, ['blue', 'gold', 'blue']);
    goldPlacedOnIsland = true;
    state.goldCooldown = 1;
    flowerLayoutId = 'sine_wave';
  } else if (groupId === 'BREATHER_SANCTUARY') {
    // Compact 834px brisk recovery strip leading cleanly onto wooden_bridge
    if (variantId === 'single_lantern') {
      const bx = 368;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      addBrazierVaultArc(flowers, bx, 'brazier_low', ['blue', 'violet', 'blue']);
      flowerLayoutId = 'calm_stream';
    } else if (variantId === 'aura_pause' && state.auraCooldown <= 0) {
      // Natural jump-height diamond pickup in wide-open recovery space before next chunk!
      auraPortals.push({ dx: 416, yOffset: -108 });
      spawnedAuraThisIsland = true;
      addPatternRow(flowers, 540, 76, -86, ['blue', 'violet', 'blue']);
      flowerLayoutId = 'sine_wave';
    } else {
      // Crisp gliding wave inviting the bridge hop
      addPatternWave(flowers, 310, 4, 118, -94, 34, 0);
      flowerLayoutId = 'sine_wave';
    }
  } else if (groupId === 'HOUSE_ROOF_ROUTE') {
    const useInverted = variantId === 'inverted';
    const useCrest = variantId === 'roof_crest';
    const hx = useInverted ? safeEndX - houseW - 18 : safeStartX + 44;
    obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });

    const roofGold = claimGoldSlot(0.58);
    if (useInverted) {
      const leadBx = hx - MIN_STRUCTURE_CLEARANCE - lowW;
      if (leadBx >= safeStartX) {
        obstacles.push({ kind: 'brazier_low', dx: leadBx, yOffset: 0 });
        addBrazierVaultArc(flowers, leadBx, 'brazier_low', ['blue', 'violet', 'blue']);
      } else {
        addPatternRamp(flowers, hx - 160, hx - 20, -82, houseRoofY - 36, ['blue', 'blue', 'violet']);
      }
      addHouseRoofLine(flowers, hx, useCrest, roofGold);
    } else {
      addHouseRoofLine(flowers, hx, useCrest, roofGold);
      const trailBx = hx + houseW + MIN_STRUCTURE_CLEARANCE;
      if (trailBx + lowW <= safeEndX + 40) {
        obstacles.push({ kind: 'brazier_low', dx: trailBx, yOffset: 0 });
        addBrazierVaultArc(flowers, trailBx, 'brazier_low', ['blue', 'violet', 'blue']);
      } else {
        addPatternRamp(flowers, hx + houseW + 24, hx + houseW + 164, houseRoofY - 26, -74, ['violet', 'blue', 'blue']);
      }
    }
    flowerLayoutId = useCrest ? 'sine_wave' : 'high_low_alt';
  } else if (groupId === 'TOWER_DETOUR') {
    const ratio = variantId === 'offset_early' ? 0.34 : variantId === 'inverted_approach' ? 0.62 : 0.48;
    const tx = Math.max(
      safeStartX + 40,
      Math.min(safeEndX - towerW - 40, Math.round((safeStartX + safeEndX - towerW) * ratio)),
    );
    obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });

    const leadBx = tx - MIN_STRUCTURE_CLEARANCE - lowW;
    const hasLeadBrazier = leadBx >= safeStartX;
    if (hasLeadBrazier) {
      obstacles.push({ kind: 'brazier_low', dx: leadBx, yOffset: 0 });
      addBrazierVaultArc(flowers, leadBx, 'brazier_low', ['blue', 'violet', 'blue']);
    }

    const trailBx = tx + towerW + MIN_STRUCTURE_CLEARANCE;
    const hasTrailBrazier = trailBx + pedW <= safeEndX + 30;
    if (hasTrailBrazier) {
      obstacles.push({ kind: 'brazier_pedestal', dx: trailBx, yOffset: 0 });
      addBrazierVaultArc(flowers, trailBx, 'brazier_pedestal', ['blue', 'violet', 'blue']);
    }

    // Epic reward for conquering the watchtower summit!
    addTowerSummitRoute(flowers, tx, !hasLeadBrazier, !hasTrailBrazier, claimGoldSlot(0.72));
    flowerLayoutId = 'tower_vault';
  } else if (groupId === 'ARCH_GAUNTLET') {
    const inverted = variantId === 'inverted';
    const twinRoute = variantId === 'twin_route';
    const ax = Math.round((safeStartX + safeEndX - archW) * 0.48);
    obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });

    const preKind: 'brazier_low' | 'brazier_pedestal' = inverted ? 'brazier_pedestal' : 'brazier_low';
    const postKind: 'brazier_low' | 'brazier_pedestal' = inverted ? 'brazier_low' : 'brazier_pedestal';
    const preW = preKind === 'brazier_pedestal' ? pedW : lowW;
    const postW = postKind === 'brazier_pedestal' ? pedW : lowW;

    const bxPre = ax - MIN_STRUCTURE_CLEARANCE - preW;
    if (bxPre >= safeStartX) {
      obstacles.push({ kind: preKind, dx: bxPre, yOffset: 0 });
      addBrazierVaultArc(flowers, bxPre, preKind, ['blue', 'violet', 'blue']);
    }

    // Two crystal-clear routes: lower B-B-V-B + upper roof B-V-G-V-B (or B-B-V-B-B)
    addArchwayDualRoutes(flowers, ax, claimGoldSlot(0.62));

    if (!twinRoute) {
      const bxPost = ax + archW + MIN_STRUCTURE_CLEARANCE;
      if (bxPost + postW <= safeEndX + 30) {
        obstacles.push({ kind: postKind, dx: bxPost, yOffset: 0 });
        addBrazierVaultArc(flowers, bxPost, postKind, ['blue', 'violet', 'blue']);
      }
    } else if (state.auraCooldown <= 0) {
      auraPortals.push({ dx: Math.max(safeStartX + 40, ax - 130), yOffset: -108 });
      spawnedAuraThisIsland = true;
    }
    flowerLayoutId = 'arch_dual';
  } else if (groupId === 'BRAZIER_RHYTHM') {
    const seq: Array<'brazier_low' | 'brazier_pedestal'> =
      variantId === 'ped_low_ped'
        ? ['brazier_pedestal', 'brazier_low', 'brazier_pedestal']
        : ['brazier_low', 'brazier_pedestal', 'brazier_low'];
    const placeAuraAhead = !spawnedAuraThisIsland && state.auraCooldown <= 0;
    const gapShift = variantId === 'duo_shift' ? 86 : 36;
    let ox = placeAuraAhead ? safeStartX + 190 : safeStartX + (variantId === 'duo_shift' ? 50 : 32);
    if (placeAuraAhead) {
      auraPortals.push({ dx: safeStartX + 48, yOffset: -108 });
      spawnedAuraThisIsland = true;
    }
    const middleGoldIdx = 1;
    for (let i = 0; i < seq.length; i++) {
      const k = seq[i];
      const ow = k === 'brazier_pedestal' ? pedW : lowW;
      if (ox + ow > safeEndX + 20) break;
      obstacles.push({ kind: k, dx: ox, yOffset: 0 });
      const arcSeq: readonly FlowerType[] =
        i === middleGoldIdx && claimGoldSlot(0.55)
          ? ['violet', 'gold', 'violet']
          : k === 'brazier_pedestal'
            ? ['blue', 'violet', 'blue']
            : ['blue', 'blue', 'blue'];
      // Alternate clean blue hops and violet-capped vaults (with occasional gold middle peak!)
      addBrazierVaultArc(
        flowers,
        ox,
        k,
        i === 0 ? ['blue', 'violet', 'blue'] : arcSeq,
      );
      ox += ow + MIN_STRUCTURE_CLEARANCE + gapShift;
    }
    flowerLayoutId = 'high_low_alt';
  } else if (groupId === 'AURA_RUSH') {
    // Coherent shield rush: Diamond placed cleanly at natural jump height ahead of 1st brazier,
    // ZERO flowers inside ANY flame hitbox so skipping the shield NEVER baits a death!
    const portalX = safeStartX + 64;
    auraPortals.push({ dx: portalX, yOffset: -110 });
    spawnedAuraThisIsland = true;

    const seq: Array<'brazier_low' | 'brazier_pedestal'> =
      variantId === 'inverted_rush'
        ? ['brazier_pedestal', 'brazier_low', 'brazier_pedestal']
        : ['brazier_low', 'brazier_pedestal', 'brazier_low', 'brazier_pedestal'];
    const extraStep = variantId === 'dense_skim' ? 28 : 42;
    let ox = portalX + 260;
    const rushGold = claimGoldSlot(0.8);
    for (let i = 0; i < seq.length; i++) {
      const k = seq[i];
      const ow = k === 'brazier_pedestal' ? pedW : lowW;
      if (ox + ow > safeEndX + 20) break;
      obstacles.push({ kind: k, dx: ox, yOffset: 0 });
      const arcSeq: readonly FlowerType[] =
        rushGold && i === Math.min(1, seq.length - 1)
          ? ['violet', 'gold', 'violet']
          : ['blue', 'violet', 'blue'];
      addBrazierVaultArc(flowers, ox, k, arcSeq);
      ox += ow + MIN_STRUCTURE_CLEARANCE + extraStep;
    }
    flowerLayoutId = 'risk_reward_run';
  } else if (groupId === 'RECOMBINED_MIX') {
    if (variantId === 'house_then_arch') {
      const hx = safeStartX + 40;
      obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });
      addHouseRoofLine(flowers, hx, false, claimGoldSlot(0.55));

      const ax = hx + houseW + MIN_STRUCTURE_CLEARANCE;
      if (ax + archW < safeEndX) {
        obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
        addArchwayDualRoutes(flowers, ax, claimGoldSlot(0.45));

        const trailBx = ax + archW + MIN_STRUCTURE_CLEARANCE;
        if (trailBx + lowW <= safeEndX + 30) {
          obstacles.push({ kind: 'brazier_low', dx: trailBx, yOffset: 0 });
          addBrazierVaultArc(flowers, trailBx, 'brazier_low', ['blue', 'violet', 'blue']);
        }
      }
    } else if (variantId === 'arch_then_house') {
      const ax = safeStartX + 20;
      obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
      addArchwayDualRoutes(flowers, ax, false);

      const hx = ax + archW + MIN_STRUCTURE_CLEARANCE;
      if (hx + houseW < safeEndX) {
        obstacles.push({ kind: 'house_solid', dx: hx, yOffset: 0 });
        addHouseRoofLine(flowers, hx, true, claimGoldSlot(0.6));

        const trailBx = hx + houseW + MIN_STRUCTURE_CLEARANCE;
        if (trailBx + pedW <= safeEndX + 30) {
          obstacles.push({ kind: 'brazier_pedestal', dx: trailBx, yOffset: 0 });
          addBrazierVaultArc(flowers, trailBx, 'brazier_pedestal', ['blue', 'violet', 'blue']);
        }
      }
    } else if (variantId === 'tower_then_arch') {
      const tx = safeStartX + 56;
      obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });
      addTowerSummitRoute(flowers, tx, false, false, claimGoldSlot(0.7));

      const ax = tx + towerW + MIN_STRUCTURE_CLEARANCE + 24;
      if (ax + archW <= safeEndX + 30) {
        obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
        addArchwayDualRoutes(flowers, ax, false);
      }
    } else {
      const ax = safeStartX + 36;
      const tx = ax + archW + MIN_STRUCTURE_CLEARANCE + 24;
      obstacles.push({ kind: 'archway_passable', dx: ax, yOffset: 0 });
      addArchwayDualRoutes(flowers, ax, false);

      if (tx + towerW <= safeEndX + 30) {
        obstacles.push({ kind: 'watchtower_solid', dx: tx, yOffset: 0 });
        addTowerSummitRoute(flowers, tx, false, true, claimGoldSlot(0.7));
      }
    }
    flowerLayoutId = 'risk_reward_run';
  } else if (groupId === 'BRIDGE_CROSSING' || groupId === 'RUIN_CHAIN_DUP') {
    if (midCount === 0) {
      const bx = 356;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      addBrazierVaultArc(flowers, bx, 'brazier_low', claimGoldSlot(0.35) ? ['blue', 'gold', 'blue'] : ['blue', 'violet', 'blue']);
      flowerLayoutId = 'bridge_lead';
    } else {
      const usePedestal = variantId === 'duo_beats' || variantId === 'dual_brazier_bridge';
      const bx = safeStartX + 64;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      addBrazierVaultArc(flowers, bx, 'brazier_low', ['blue', 'violet', 'blue']);

      if (usePedestal && bx + lowW + MIN_STRUCTURE_CLEARANCE + pedW < safeEndX) {
        const bx2 = bx + lowW + MIN_STRUCTURE_CLEARANCE + 40;
        obstacles.push({ kind: 'brazier_pedestal', dx: bx2, yOffset: 0 });
        addBrazierVaultArc(
          flowers,
          bx2,
          'brazier_pedestal',
          claimGoldSlot(0.55) ? ['violet', 'gold', 'violet'] : ['blue', 'violet', 'blue'],
        );

        const bx3 = bx2 + pedW + MIN_STRUCTURE_CLEARANCE + 30;
        if (bx3 + lowW <= safeEndX + 20) {
          obstacles.push({ kind: 'brazier_low', dx: bx3, yOffset: 0 });
          addBrazierVaultArc(flowers, bx3, 'brazier_low', ['blue', 'violet', 'blue']);
        }
        flowerLayoutId = 'high_low_alt';
      } else {
        const bx2 = bx + lowW + MIN_STRUCTURE_CLEARANCE + 120;
        if (bx2 + lowW <= safeEndX) {
          obstacles.push({ kind: 'brazier_low', dx: bx2, yOffset: 0 });
          addBrazierVaultArc(
            flowers,
            bx2,
            'brazier_low',
            claimGoldSlot(0.42) ? ['blue', 'gold', 'blue'] : ['blue', 'violet', 'blue'],
          );
        } else {
          addPatternWave(flowers, bx + lowW + 110, 4, 114, -92, 34, 0);
        }
        flowerLayoutId = 'sine_wave';
      }
    }
  } else {
    // LONG_VOID_GLIDE launch runway escalating smoothly into void_long (410px)
    if (midCount === 0) {
      const bx = 340;
      obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
      addBrazierVaultArc(flowers, bx, 'brazier_low', ['blue', 'violet', 'blue']);
    } else {
      const bx = safeStartX + 60;
      if (variantId === 'ped_launch' && bx + pedW + 260 < safeEndX) {
        obstacles.push({ kind: 'brazier_pedestal', dx: bx, yOffset: 0 });
        addBrazierVaultArc(flowers, bx, 'brazier_pedestal', ['blue', 'violet', 'blue']);
      } else if (bx + lowW + 260 < safeEndX) {
        obstacles.push({ kind: 'brazier_low', dx: bx, yOffset: 0 });
        addBrazierVaultArc(flowers, bx, 'brazier_low', ['blue', 'violet', 'blue']);
      }
      const bx2 = bx + 380;
      if (bx2 + lowW + 180 < safeEndX) {
        obstacles.push({ kind: 'brazier_low', dx: bx2, yOffset: 0 });
        addBrazierVaultArc(flowers, bx2, 'brazier_low', ['blue', 'violet', 'blue']);
      } else {
        addPatternRamp(flowers, safeStartX + 260, safeEndX - 110, -76, -142, ['blue', 'blue', 'blue', 'violet']);
      }
    }
    flowerLayoutId = 'calm_stream';
  }

  // Steady, natural Diamond Aura cooldown (NO random mid-air portals above walls!)
  if (spawnedAuraThisIsland) {
    state.auraCooldown = 4;
  } else if (state.auraCooldown > 0) {
    state.auraCooldown--;
  }

  // ---------------------------------------------------------------------------
  // Gap & wooden_bridge flower choreography (joyful symmetric mixed-color arcs!)
  // ---------------------------------------------------------------------------
  if (gapKindAfter === 'bridge') {
    if (isLongVoid) {
      // Long wooden bridge: exhilarating symmetric arc across the entire span!
      const seq: readonly FlowerType[] = claimGoldSlot(0.55)
        ? ['blue', 'violet', 'gold', 'violet', 'blue']
        : ['blue', 'blue', 'violet', 'blue', 'blue'];
      addPatternArc(flowers, islandSolidLen + gapWidthAfter * 0.5, gapWidthAfter - 64, -56, -124, seq);
      flowerLayoutId = 'long_void_gold';
    } else {
      // Default wooden bridge: satisfying escalating combo line guiding across the deck!
      const seq: readonly FlowerType[] = ['blue', 'blue', 'violet', 'blue', 'blue'];
      addPatternRow(flowers, islandSolidLen + 14, Math.round((gapWidthAfter - 28) / 4), -58, seq);
      if (flowerLayoutId === 'calm_stream') {
        flowerLayoutId = 'bridge_lead';
      }
    }
  } else if (isLongVoid) {
    // Dramatic soaring open-void parabola: glorious Gold crown payoff when soaring the void!
    const midX = islandSolidLen + Math.round(gapWidthAfter * 0.5);
    const seq: readonly FlowerType[] = claimGoldSlot(0.75)
      ? ['blue', 'violet', 'gold', 'violet', 'blue']
      : ['blue', 'violet', 'violet', 'violet', 'blue'];
    addPatternArc(flowers, midX, gapWidthAfter - 44, -108, -242, seq);
    flowerLayoutId = 'long_void_gold';
  } else {
    // Short / Medium / Long open gap: classic crisp B-V-B jump arc (or rare B-G-B surprise!)
    const apexLift = gapWidthAfter >= GAP_LENGTHS.long ? -196 : gapWidthAfter >= GAP_LENGTHS.medium ? -168 : -144;
    const seq: readonly FlowerType[] =
      gapWidthAfter >= GAP_LENGTHS.medium && claimGoldSlot(0.32)
        ? ['blue', 'gold', 'blue']
        : ['blue', 'violet', 'blue'];
    addPatternArc(flowers, islandSolidLen + gapWidthAfter * 0.5, gapWidthAfter - 32, Math.round(apexLift * 0.68), apexLift, seq);
  }

  const safeFlowers = filterFlowersOffArrowLines(flowers, arrows);
  const totalVisualWeight = obstacles.reduce((acc, o) => acc + getObstacleVisualWeight(o.kind), 0);
  const hasHeavySolid = obstacles.some((o) => isSolidHeavyStructure(o.kind));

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
