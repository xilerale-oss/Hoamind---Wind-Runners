import {
  COMPOSITION_BUDGET,
  getObstacleVisualWeight,
  isMajorStructure,
  isSolidHeavyStructure,
} from './catalog';
import {
  MIN_LANDING_APRON,
  MIN_STRUCTURE_CLEARANCE,
  filterFlowersOffArrowLines,
  type IslandFlowerPlan,
  type IslandObstaclePlan,
  type IslandPlan,
} from './director';
import { buildBeamSalvo, buildObstacleGeometry, isBrazierKind } from './rules';
import {
  GAP_LENGTHS,
  GROUND_ART,
  PHYSICS,
  WORLD,
} from './types';

export interface ValidationResult<T> {
  value: T;
  violations: string[];
  sanitized: boolean;
}

export const SAFE_GOLD_MIN_Y = -390; // Relative to GROUND_Y (sky bound reachable comfortably below ceiling)
export const SAFE_GOLD_MAX_Y = -36; // Above ground deck
export const SAFE_FLOWER_MIN_Y = -410; // Reachable ceiling clearance for all lotus flowers
export const SAFE_FLOWER_MAX_Y = -34; // Cleanly above ground deck
export const MIN_FLOWER_SPACING_PX = 38; // Prevent unreadable stacked/overlapping flower clusters
export const FLOWER_SOLID_MARGIN_PX = 14; // Clearance margin outside solid impassable hitboxes
export const MIN_GRACE_SECONDS = 4.8;

/**
 * Computes a conservative physics-derived maximum reachable open gap width (px)
 * assuming a comfortable apex flight arc within sky bounds.
 */
export function maxReachableOpenGapPx(scrollSpeed: number = WORLD.SCROLL_SPEED): number {
  const usableHeight = Math.max(120, WORLD.GROUND_Y - WORLD.CEILING_Y - WORLD.PLAYER_HEIGHT - 28);
  const peakVy = Math.abs(PHYSICS.MAX_FLY_SPEED);
  const airTimeSec = (peakVy / PHYSICS.GRAVITY) + Math.sqrt((2 * usableHeight) / PHYSICS.GRAVITY);
  return Math.max(GAP_LENGTHS.void_long, Math.round(scrollSpeed * airTimeSec * 0.85));
}

/**
 * Guaranteed playable emergency fallback island plan if any upstream corruption leaves
 * a chunk without ground support or with unrecoverable geometry.
 */
export function buildSafeFallbackIslandPlan(id = 'FALLBACK_SAFE'): IslandPlan {
  const startW = GROUND_ART.HALF_W;
  const midW = GROUND_ART.FULL_W;
  const endW = GROUND_ART.HALF_W;
  const solidLen = startW + midW + endW;
  const bridgeW = GROUND_ART.BRIDGE_DEFAULT_W;
  return {
    id,
    groupId: 'BREATHER_SANCTUARY',
    variantId: 'wave_bridge',
    intensity: 'calm',
    totalVisualWeight: 0,
    tier: 1,
    isSafeGrace: false,
    gapKindAfter: 'bridge',
    gapWidthAfter: bridgeW,
    flowerLayoutId: 'sine_wave',
    groundTiles: [
      { tileKind: 'ground_start_left_gap', dx: 0, w: startW, isBridgeDeck: false },
      { tileKind: 'ground_mid_ruins', dx: startW, w: midW, isBridgeDeck: false },
      { tileKind: 'ground_end_right_gap', dx: startW + midW, w: endW, isBridgeDeck: false },
      { tileKind: 'bridge', dx: solidLen, w: bridgeW, isBridgeDeck: true },
    ],
    obstacles: [],
    flowers: [
      { type: 'blue', dx: 420, yOffset: -90 },
      { type: 'blue', dx: 580, yOffset: -124 },
      { type: 'violet', dx: 740, yOffset: -136 },
      { type: 'blue', dx: 900, yOffset: -124 },
      { type: 'blue', dx: 1060, yOffset: -90 },
      { type: 'blue', dx: solidLen - 78, yOffset: -96 },
      { type: 'blue', dx: solidLen + 34, yOffset: -54 },
      { type: 'blue', dx: solidLen + 83, yOffset: -78 },
      { type: 'violet', dx: solidLen + 132, yOffset: -88 },
      { type: 'blue', dx: solidLen + 181, yOffset: -78 },
      { type: 'blue', dx: solidLen + 230, yOffset: -54 },
    ],
    auraPortals: [],
    arrows: [],
    totalSpan: solidLen + bridgeW,
  };
}

/**
 * Built-in runtime gameplay-logic & fairness validator for every generated island chunk.
 * Checks:
 *   1. Opening grace window (~5s safe readable corridor)
 *   2. Solid floor continuity & gap reachability / groundY bridge snap
 *   3. Heavy-structure anti-stacking budgets (max 1 solid heavy, max 2 major structures)
 *   4. Landing apron, edge overhang, archway throat, and inter-structure clearances
 *   5. Flower reachability, obstacle/unshielded-flame overlap rejection, gold rarity, anti-clumping
 *   6. Scripted beam-to-flower clearance and non-empty rhythm guarantee (fallback safe)
 */
export function validateAndSanitizeIslandPlan(
  plan: IslandPlan,
  isFirstIsland: boolean,
  onViolation?: (msg: string) => void,
): ValidationResult<IslandPlan> {
  const violations: string[] = [];

  if (!plan || !Array.isArray(plan.groundTiles) || plan.groundTiles.length === 0) {
    const fallback = buildSafeFallbackIslandPlan(plan?.id ?? 'FALLBACK_EMPTY');
    const msg = `${fallback.id}: empty ground tiles -> replaced with safe fallback island`;
    if (onViolation) onViolation(msg);
    return { value: fallback, violations: [msg], sanitized: true };
  }

  let groundTiles = plan.groundTiles.map((t) => ({ ...t }));
  let obstacles: IslandObstaclePlan[] = plan.obstacles.map((o) => ({ ...o }));
  let flowers: IslandFlowerPlan[] = plan.flowers.map((f) => ({ ...f }));
  let arrows = plan.arrows.map((a) => ({ ...a }));
  let gapWidthAfter = plan.gapWidthAfter;

  const solidTiles = groundTiles.filter((t) => !t.isBridgeDeck);
  if (solidTiles.length === 0) {
    const fallback = buildSafeFallbackIslandPlan(plan.id);
    const msg = `${plan.id}: missing solid ground support -> replaced with safe fallback island`;
    if (onViolation) onViolation(msg);
    return { value: fallback, violations: [msg], sanitized: true };
  }
  const islandSolidLen = solidTiles.reduce((acc, t) => acc + t.w, 0);

  // 1. Opening grace window (~5s safe readable corridor: zero hazards/braziers/beams)
  if (isFirstIsland || plan.isSafeGrace) {
    if (obstacles.length > 0) {
      violations.push(`${plan.id}: opening grace had ${obstacles.length} obstacle(s) -> cleared`);
      obstacles = [];
    }
    if (arrows.length > 0) {
      violations.push(`${plan.id}: opening grace had ${arrows.length} beam(s) -> cleared`);
      arrows = [];
    }
    const minGracePx = Math.ceil(MIN_GRACE_SECONDS * WORLD.SCROLL_SPEED);
    if (islandSolidLen < minGracePx) {
      violations.push(`${plan.id}: opening grace length ${islandSolidLen}px < ${minGracePx}px -> extended`);
      const extraNeeded = minGracePx - islandSolidLen;
      const midCount = Math.ceil(extraNeeded / GROUND_ART.FULL_W);
      const endIdx = groundTiles.findIndex((t) => t.tileKind === 'ground_end_right_gap');
      const insertAt = endIdx >= 0 ? endIdx : groundTiles.length;
      const addedLen = midCount * GROUND_ART.FULL_W;
      const inserted = Array.from({ length: midCount }, (_, k) => ({
        tileKind: 'ground_mid_ruins' as const,
        dx: (endIdx >= 0 ? groundTiles[endIdx].dx : islandSolidLen) + k * GROUND_ART.FULL_W,
        w: GROUND_ART.FULL_W,
        isBridgeDeck: false,
      }));
      groundTiles.splice(insertAt, 0, ...inserted);
      for (let i = insertAt + midCount; i < groundTiles.length; i++) {
        groundTiles[i].dx += addedLen;
      }
    }
  }

  // 2. Gap reachability / groundY bridge deck snap check
  const maxGap = maxReachableOpenGapPx(WORLD.SCROLL_SPEED);
  const effectiveSolidLen = groundTiles
    .filter((t) => !t.isBridgeDeck)
    .reduce((acc, t) => acc + t.w, 0);

  if (plan.gapKindAfter === 'bridge') {
    const bridgeTile = groundTiles.find((t) => t.isBridgeDeck);
    if (!bridgeTile) {
      violations.push(`${plan.id}: bridged gap missing bridge deck tile -> inserted`);
      groundTiles.push({
        tileKind: 'bridge',
        dx: effectiveSolidLen,
        w: Math.max(GROUND_ART.BRIDGE_DEFAULT_W, gapWidthAfter),
        isBridgeDeck: true,
      });
    } else if (bridgeTile.w < gapWidthAfter || bridgeTile.dx !== effectiveSolidLen) {
      violations.push(`${plan.id}: bridge tile misaligned -> snapped flush to groundY span`);
      bridgeTile.dx = effectiveSolidLen;
      bridgeTile.w = Math.max(bridgeTile.w, gapWidthAfter);
      gapWidthAfter = bridgeTile.w;
    }
  } else {
    const maxSafeOpen = Math.min(GAP_LENGTHS.void_long, maxGap);
    if (gapWidthAfter > maxSafeOpen || gapWidthAfter < 100) {
      violations.push(`${plan.id}: open gap ${gapWidthAfter}px out of safe range -> clamped`);
      gapWidthAfter = Math.max(GAP_LENGTHS.short, Math.min(maxSafeOpen, gapWidthAfter));
    }
  }

  // 3. Landing apron, heavy-structure anti-stacking budget & inter-structure clearances
  if (!isFirstIsland && obstacles.length > 0) {
    obstacles.sort((a, b) => a.dx - b.dx);
    const kept: IslandObstaclePlan[] = [];
    const arches: Array<{ x0: number; x1: number }> = [];
    let solidHeavyCount = 0;
    let majorStructureCount = 0;

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const geo = buildObstacleGeometry(obs.kind, obs.dx, obs.yOffset);

      if (obs.dx < MIN_LANDING_APRON) {
        violations.push(`${plan.id}: obstacle ${obs.kind} violates landing apron (${obs.dx}px) -> removed`);
        continue;
      }

      if (obs.dx + geo.w > effectiveSolidLen - 120) {
        violations.push(`${plan.id}: obstacle ${obs.kind} overhangs island edge -> removed`);
        continue;
      }

      if (isSolidHeavyStructure(obs.kind) && solidHeavyCount >= COMPOSITION_BUDGET.MAX_SOLID_HEAVY_PER_ISLAND) {
        violations.push(`${plan.id}: extra heavy solid structure ${obs.kind} violates anti-stacking budget -> removed`);
        continue;
      }

      if (isMajorStructure(obs.kind) && majorStructureCount >= COMPOSITION_BUDGET.MAX_MAJOR_STRUCTURES_PER_ISLAND) {
        violations.push(`${plan.id}: extra major structure ${obs.kind} exceeds island budget -> removed`);
        continue;
      }

      if (isBrazierKind(obs.kind) && arches.some((a) => geo.x < a.x1 && geo.x + geo.w > a.x0)) {
        violations.push(`${plan.id}: brazier inside archway throat -> removed`);
        continue;
      }

      if (kept.length > 0) {
        const prev = kept[kept.length - 1];
        const prevGeo = buildObstacleGeometry(prev.kind, prev.dx, prev.yOffset);
        const clearance = obs.dx - (prev.dx + prevGeo.w);
        if (clearance < MIN_STRUCTURE_CLEARANCE - 1) {
          violations.push(
            `${plan.id}: insufficient clearance ${clearance}px between ${prev.kind} and ${obs.kind} -> removed`,
          );
          continue;
        }
      }

      kept.push(obs);
      if (isSolidHeavyStructure(obs.kind)) solidHeavyCount++;
      if (isMajorStructure(obs.kind)) majorStructureCount++;
      if (obs.kind === 'archway_passable') {
        arches.push({ x0: geo.x, x1: geo.x + geo.w });
      }
    }
    obstacles = kept;
  }

  // 4. Flower reachability, ZERO lethal-hitbox overlap (NO exceptions!), and anti-clumping
  const obsGeos = obstacles.map((o) => ({
    plan: o,
    geo: buildObstacleGeometry(o.kind, o.dx, o.yOffset),
  }));
  const flowerRank = { gold: 3, violet: 2, blue: 1 } as const;
  const isPointInRectWithMargin = (
    px: number,
    py: number,
    r: { x: number; y: number; w: number; h: number },
    margin: number,
  ): boolean =>
    r.w > 0 &&
    r.h > 0 &&
    px >= r.x - margin &&
    px <= r.x + r.w + margin &&
    py >= r.y - margin &&
    py <= r.y + r.h + margin;

  const solidMargin = Math.max(FLOWER_SOLID_MARGIN_PX, 24);
  const flameMargin = 28;
  const cleanedFlowers: IslandFlowerPlan[] = [];
  let goldCount = 0;

  for (let i = 0; i < flowers.length; i++) {
    let f = flowers[i];
    if (!Number.isFinite(f.dx) || !Number.isFinite(f.yOffset)) {
      violations.push(`${plan.id}: non-finite flower removed`);
      continue;
    }

    if (f.yOffset < SAFE_FLOWER_MIN_Y || f.yOffset > SAFE_FLOWER_MAX_Y) {
      const clampedY = Math.max(SAFE_FLOWER_MIN_Y, Math.min(SAFE_FLOWER_MAX_Y, f.yOffset));
      violations.push(`${plan.id}: flower yOffset ${f.yOffset} out of reachable band -> clamped to ${clampedY}`);
      f = { ...f, yOffset: clampedY };
    }

    const wy = WORLD.GROUND_Y + f.yOffset;
    const hitsSolid = obsGeos.some(({ geo }) =>
      isPointInRectWithMargin(f.dx, wy, geo.hitbox, solidMargin),
    );
    if (hitsSolid) {
      violations.push(`${plan.id}: flower at (${Math.round(f.dx)}, ${f.yOffset}) overlaps solid obstacle -> removed`);
      continue;
    }

    // STRICT: NEVER allow any flower inside or touching ANY brazier flame hitbox (even when an aura portal exists!)
    const hitsFlame = obsGeos.some(({ geo }) => {
      if (!geo.flameHitbox) return false;
      return isPointInRectWithMargin(f.dx, wy, geo.flameHitbox, flameMargin);
    });
    if (hitsFlame) {
      violations.push(`${plan.id}: flower at (${Math.round(f.dx)}, ${f.yOffset}) overlaps brazier flame -> removed`);
      continue;
    }

    if (f.type === 'gold') {
      goldCount++;
      if (goldCount > 1) {
        violations.push(`${plan.id}: extra gold lotus detected -> demoted to violet`);
        f = { ...f, type: 'violet' };
      } else if (f.yOffset < SAFE_GOLD_MIN_Y || f.yOffset > SAFE_GOLD_MAX_Y) {
        const clampedY = Math.max(SAFE_GOLD_MIN_Y, Math.min(SAFE_GOLD_MAX_Y, f.yOffset));
        violations.push(`${plan.id}: gold lotus yOffset ${f.yOffset} out of reachable band -> clamped to ${clampedY}`);
        f = { ...f, yOffset: clampedY };
      }
    }

    const overlapIdx = cleanedFlowers.findIndex(
      (existing) =>
        Math.hypot(existing.dx - f.dx, existing.yOffset - f.yOffset) < MIN_FLOWER_SPACING_PX,
    );
    if (overlapIdx >= 0) {
      violations.push(`${plan.id}: overlapping flower cluster resolved at dx=${Math.round(f.dx)}`);
      if (flowerRank[f.type] > flowerRank[cleanedFlowers[overlapIdx].type]) {
        cleanedFlowers[overlapIdx] = f;
      }
      continue;
    }

    cleanedFlowers.push(f);
  }

  // 4b. Validate Diamond Aura Portals (max 1, natural jump band, outside all solid & flame hitboxes)
  const cleanedPortals = [];
  for (let i = 0; i < plan.auraPortals.length; i++) {
    const ap = plan.auraPortals[i];
    if (cleanedPortals.length >= 1) {
      violations.push(`${plan.id}: duplicate aura portal removed`);
      continue;
    }
    if (!Number.isFinite(ap.dx) || !Number.isFinite(ap.yOffset)) {
      violations.push(`${plan.id}: non-finite aura portal removed`);
      continue;
    }
    if (!isFirstIsland && ap.dx < MIN_LANDING_APRON) {
      violations.push(`${plan.id}: aura portal too close to landing edge (${ap.dx}px) -> removed`);
      continue;
    }
    const ay = WORLD.GROUND_Y + ap.yOffset;
    const apHitsSolid = obsGeos.some(({ geo }) =>
      isPointInRectWithMargin(ap.dx, ay, geo.hitbox, 28),
    );
    const apHitsFlame = obsGeos.some(
      ({ geo }) => geo.flameHitbox && isPointInRectWithMargin(ap.dx, ay, geo.flameHitbox, 28),
    );
    if (apHitsSolid || apHitsFlame) {
      violations.push(`${plan.id}: aura portal at (${Math.round(ap.dx)}, ${ap.yOffset}) overlaps hazard -> removed`);
      continue;
    }
    cleanedPortals.push({
      dx: ap.dx,
      yOffset: Math.max(-220, Math.min(-76, ap.yOffset)),
    });
  }

  // 5. Filter any flower trapped on a scripted beam line
  flowers = filterFlowersOffArrowLines(cleanedFlowers, arrows);

  // 6. Anti-dead-zone rhythm guarantee: never emit a totally bare non-grace slab
  if (!isFirstIsland && obstacles.length === 0 && flowers.length === 0) {
    violations.push(`${plan.id}: empty dead zone chunk -> injected breathing ribbon`);
    for (let i = 0; i < 4; i++) {
      flowers.push({
        type: 'blue',
        dx: MIN_LANDING_APRON + 100 + i * 116,
        yOffset: -94 - Math.round(Math.sin(i * 0.9) * 30),
      });
    }
  }

  const totalVisualWeight = obstacles.reduce((acc, o) => acc + getObstacleVisualWeight(o.kind), 0);

  const sanitized = violations.length > 0;
  if (sanitized && onViolation) {
    for (let i = 0; i < violations.length; i++) {
      onViolation(violations[i]);
    }
  }

  return {
    value: {
      ...plan,
      totalVisualWeight,
      groundTiles,
      obstacles,
      flowers,
      auraPortals: cleanedPortals,
      arrows,
      gapWidthAfter,
      totalSpan: effectiveSolidLen + gapWidthAfter,
    },
    violations,
    sanitized,
  };
}

/**
 * Validates any 1/2/3 simultaneous magic beam salvo for guaranteed passable vertical corridor
 * (>= PHYSICS.MIN_BEAM_CORRIDOR_PX) and valid sky altitude bounds.
 * Auto-falls back to a safe generated salvo if any beam overlaps or clips bounds.
 */
export function validateAndSanitizeBeamSalvo(
  salvo: Array<{ yOffset: number; angle: number }>,
  requestedCount: 1 | 2 | 3,
  rng: () => number,
  onViolation?: (msg: string) => void,
): ValidationResult<Array<{ yOffset: number; angle: number }>> {
  const violations: string[] = [];
  const validBounds = salvo.every(
    (b) => Number.isFinite(b.yOffset) && b.yOffset >= -430 && b.yOffset <= -52 && Number.isFinite(b.angle),
  );
  if (salvo.length !== requestedCount || !validBounds) {
    violations.push(`salvo(${requestedCount}) failed count/bounds check -> regenerated safe salvo`);
  } else {
    const sorted = [...salvo].sort((a, b) => a.yOffset - b.yOffset);
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].yOffset - sorted[i - 1].yOffset;
      if (gap < PHYSICS.MIN_BEAM_CORRIDOR_PX) {
        violations.push(
          `salvo(${requestedCount}) corridor too narrow (${gap}px < ${PHYSICS.MIN_BEAM_CORRIDOR_PX}px) -> regenerated`,
        );
        break;
      }
    }
  }

  if (violations.length > 0) {
    if (onViolation) {
      for (let i = 0; i < violations.length; i++) onViolation(violations[i]);
    }
    return {
      value: buildBeamSalvo(requestedCount, rng),
      violations,
      sanitized: true,
    };
  }

  return {
    value: salvo,
    violations: [],
    sanitized: false,
  };
}
