import {
  MIN_LANDING_APRON,
  MIN_STRUCTURE_CLEARANCE,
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
export const MIN_GRACE_SECONDS = 4.8;

/**
 * Computes a conservative physics-derived maximum reachable open gap width (px)
 * assuming a comfortable apex flight arc within sky bounds.
 */
export function maxReachableOpenGapPx(scrollSpeed: number = WORLD.SCROLL_SPEED): number {
  const usableHeight = Math.max(120, WORLD.GROUND_Y - WORLD.CEILING_Y - WORLD.PLAYER_HEIGHT - 28);
  const peakVy = Math.abs(PHYSICS.MAX_FLY_SPEED);
  // Minimum air time from ground takeoff up at comfortable burst then gliding down under gravity
  const airTimeSec = (peakVy / PHYSICS.GRAVITY) + Math.sqrt((2 * usableHeight) / PHYSICS.GRAVITY);
  return Math.max(GAP_LENGTHS.void_long, Math.round(scrollSpeed * airTimeSec * 0.85));
}

/**
 * Built-in runtime gameplay-logic & fairness validator for every generated island chunk.
 * Checks opening grace window, gap reachability/bridge snap, structure aprons & clearances,
 * archway throat safety, and gold lotus reachability/anti-clumping.
 * Auto-sanitizes to a safe verified state if any violation is detected.
 */
export function validateAndSanitizeIslandPlan(
  plan: IslandPlan,
  isFirstIsland: boolean,
  onViolation?: (msg: string) => void,
): ValidationResult<IslandPlan> {
  const violations: string[] = [];
  let groundTiles = plan.groundTiles.map((t) => ({ ...t }));
  let obstacles: IslandObstaclePlan[] = plan.obstacles.map((o) => ({ ...o }));
  let flowers: IslandFlowerPlan[] = plan.flowers.map((f) => ({ ...f }));
  let arrows = plan.arrows.map((a) => ({ ...a }));
  let gapWidthAfter = plan.gapWidthAfter;

  const solidTiles = groundTiles.filter((t) => !t.isBridgeDeck);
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
      // Shift trailing end tile & bridge flush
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

  // 3. Landing apron & inter-structure clearances (no trap on landing edge, no brazier in archway throat)
  if (!isFirstIsland && obstacles.length > 0) {
    obstacles.sort((a, b) => a.dx - b.dx);
    const kept: IslandObstaclePlan[] = [];
    const arches: Array<{ x0: number; x1: number }> = [];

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
      if (obs.kind === 'archway_passable') {
        arches.push({ x0: geo.x, x1: geo.x + geo.w });
      }
    }
    obstacles = kept;
  }

  // 4. Gold lotus reachability & anti-clumping guard
  let goldCount = 0;
  flowers = flowers.map((f) => {
    if (f.type !== 'gold') return f;
    goldCount++;
    if (goldCount > 1) {
      violations.push(`${plan.id}: extra gold lotus detected -> demoted to violet`);
      return { ...f, type: 'violet' };
    }
    if (f.yOffset < SAFE_GOLD_MIN_Y || f.yOffset > SAFE_GOLD_MAX_Y) {
      const clampedY = Math.max(SAFE_GOLD_MIN_Y, Math.min(SAFE_GOLD_MAX_Y, f.yOffset));
      violations.push(`${plan.id}: gold lotus yOffset ${f.yOffset} out of reachable band -> clamped to ${clampedY}`);
      return { ...f, yOffset: clampedY };
    }
    return f;
  });

  const sanitized = violations.length > 0;
  if (sanitized && onViolation) {
    for (let i = 0; i < violations.length; i++) {
      onViolation(violations[i]);
    }
  }

  return {
    value: {
      ...plan,
      groundTiles,
      obstacles,
      flowers,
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
