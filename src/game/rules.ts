import {
  DIFFICULTY_TIERS,
  FLOWER_VALUES,
  MAP_CROPS,
  PHYSICS,
  REVIVE_CONFIG,
  WORLD,
  type ArrowRay,
  type DifficultyTierInfo,
  type GroundSegment,
  type MultiplierBreakdown,
  type Obstacle,
  type ObstacleKind,
  type PlayerState,
  type Rect,
  type ScoreBreakdown,
} from './types';

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return Math.min(rawDt, PHYSICS.MAX_DT);
}

export function overlapRect(a: Rect, b: Rect): boolean {
  return (
    a.w > 0 &&
    a.h > 0 &&
    b.w > 0 &&
    b.h > 0 &&
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/** Explicit distance-based difficulty tier crescendo */
export function getDifficultyTier(distanceMeters: number): DifficultyTierInfo {
  const d = Math.max(0, distanceMeters);
  let active = DIFFICULTY_TIERS[0];
  for (let i = 0; i < DIFFICULTY_TIERS.length; i++) {
    if (d >= DIFFICULTY_TIERS[i].minDistance) {
      active = DIFFICULTY_TIERS[i];
    }
  }
  return active;
}

/** Forgiving player hitbox inset cleanly inside character torso */
export function getPlayerHitbox(player: PlayerState): Rect {
  const w = 32;
  const h = 58;
  return {
    x: player.x - w / 2,
    y: player.y - h - 5,
    w,
    h,
  };
}

/** Thin luminous angled magic beam collision box centered on beam core tip */
export function getArrowRayHitbox(ray: ArrowRay): Rect {
  const len = Math.max(28, ray.length * 0.46);
  const dy = Math.sin(ray.angle) * len;
  return {
    x: ray.x + 2,
    y: ray.y + Math.min(0, dy) - 5,
    w: len,
    h: 10 + Math.abs(dy) * 0.38,
  };
}

export function isSupportedByGround(
  playerX: number,
  segments: GroundSegment[],
  tolerance = 14,
): boolean {
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg.active) continue;
    if (playerX + tolerance >= seg.x && playerX - tolerance <= seg.x + seg.w) {
      return true;
    }
  }
  return false;
}

export function isBrazierKind(kind: ObstacleKind): boolean {
  return (
    kind === 'brazier_low' ||
    kind === 'brazier_pedestal' ||
    kind === 'brazier_ground' ||
    kind === 'brazier_parapet' ||
    kind === 'brazier_rooftop'
  );
}

/** Returns the walkable rooftop Y surface if runner is positioned above a passable archway roof */
export function getWalkableArchRoofY(
  playerX: number,
  obstacles: Obstacle[],
): number | null {
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (!obs.active || obs.kind !== 'archway_passable') continue;
    const inset = MAP_CROPS.archway.rooftopInsetX;
    if (playerX >= obs.x + inset && playerX <= obs.x + obs.w - inset) {
      return WORLD.GROUND_Y + MAP_CROPS.archway.rooftopWalkOffsetY;
    }
  }
  return null;
}

/**
 * Returns the nearest safe one-way walkable roof deck Y surface under playerX across:
 * - archway_passable (tiled roof ridge)
 * - house_solid (long tiled pavilion roof)
 * - watchtower_solid (summit roof deck)
 * When prevY is supplied, prefers the highest surface the runner is actually at or descending onto.
 */
export function getWalkableRoofY(
  playerX: number,
  obstacles: Obstacle[],
  prevY?: number,
): number | null {
  let bestY: number | null = null;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (!obs.active) continue;
    let roofY: number | null = null;
    let inset = 0;
    if (obs.kind === 'archway_passable') {
      roofY = WORLD.GROUND_Y + MAP_CROPS.archway.rooftopWalkOffsetY;
      inset = MAP_CROPS.archway.rooftopInsetX;
    } else if (obs.kind === 'house_solid') {
      roofY = WORLD.GROUND_Y + MAP_CROPS.house.rooftopWalkOffsetY;
      inset = MAP_CROPS.house.rooftopInsetX;
    } else if (obs.kind === 'watchtower_solid') {
      roofY = WORLD.GROUND_Y + MAP_CROPS.tower.rooftopWalkOffsetY;
      inset = MAP_CROPS.tower.rooftopInsetX;
    }
    if (roofY === null) continue;
    if (playerX >= obs.x + inset && playerX <= obs.x + obs.w - inset) {
      if (prevY !== undefined && prevY > roofY + 28) continue;
      if (bestY === null || roofY < bestY) {
        bestY = roofY;
      }
    }
  }
  return bestY;
}

/**
 * Generates a salvo of 1, 2, or 3 simultaneous magic beams with guaranteed
 * passable vertical corridors (>= MIN_BEAM_CORRIDOR_PX) and subtle angle variance.
 */
export function buildBeamSalvo(
  requestedCount: 1 | 2 | 3,
  rng: () => number,
): Array<{ yOffset: number; angle: number }> {
  // Valid altitude band in pixels relative to WORLD.GROUND_Y (negative = up in sky)
  const lanes = [-365, -242, -120];
  const minGap = PHYSICS.MIN_BEAM_CORRIDOR_PX;

  if (requestedCount === 1) {
    const yOffset = Math.round(-75 - rng() * 290);
    const angle = (rng() - 0.5) * 0.11; // subtle ±3.1° dynamic pitch
    return [{ yOffset, angle }];
  }

  if (requestedCount === 2) {
    // Pick 2 distinct lanes with at least minGap clearance, leaving at least 1 corridor wide open
    const combos: [number, number][] = [
      [lanes[0], lanes[1]], // leaves lower corridor open!
      [lanes[1], lanes[2]], // leaves upper corridor open!
      [lanes[0], lanes[2]], // leaves middle corridor open!
    ];
    const [baseA, baseB] = combos[Math.floor(rng() * combos.length)];
    const jitterA = Math.round((rng() - 0.5) * 28);
    const jitterB = Math.round((rng() - 0.5) * 28);
    const yA = Math.min(baseA + jitterA, baseB + jitterB - minGap);
    const yB = Math.max(baseB + jitterB, yA + minGap);
    return [
      { yOffset: Math.max(-410, yA), angle: (rng() - 0.5) * 0.08 },
      { yOffset: Math.min(-58, yB), angle: (rng() - 0.5) * 0.08 },
    ];
  }

  // 3 simultaneous beams: guaranteed >= 118px clear gap between EVERY consecutive beam!
  const topY = Math.round(-415 + (rng() - 0.5) * 20);
  const midY = Math.max(topY + minGap + 12, -268 + Math.round((rng() - 0.5) * 18));
  const lowY = Math.max(midY + minGap + 12, -118 + Math.round((rng() - 0.5) * 14));
  const pitch = (rng() - 0.5) * 0.06; // subtle parallel-ish salvo tilt
  return [
    { yOffset: topY, angle: pitch },
    { yOffset: midY, angle: pitch },
    { yOffset: lowY, angle: pitch },
  ];
}

/**
 * Snappy 1-button touch flight physics with non-lethal walkable archway rooftops
 * and speed-locked alternating left/right stride cycle (zero skating).
 */
export function stepPlayerPhysics(
  player: PlayerState,
  dt: number,
  segments: GroundSegment[],
  scrollSpeed: number = WORLD.SCROLL_SPEED,
  obstacles: Obstacle[] = [],
): {
  justLifted: boolean;
  justLanded: boolean;
  landedOnRoof: boolean;
  stepped: boolean;
  fellInGap: boolean;
} {
  const safeDt = clampDt(dt);
  if (!player.alive || safeDt === 0) {
    return {
      justLifted: false,
      justLanded: false,
      landedOnRoof: false,
      stepped: false,
      fellInGap: false,
    };
  }

  let justLifted = false;
  let justLanded = false;
  let landedOnRoof = false;
  let stepped = false;

  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - safeDt);
  }
  if (player.auraTimer > 0) {
    player.auraTimer = Math.max(0, player.auraTimer - safeDt);
  }

  const justPressed = player.holding && !player.prevHolding;
  const roofY = getWalkableRoofY(player.x, obstacles, player.y);
  const onRoofNow = roofY !== null && Math.abs(player.y - roofY) <= 4;
  const onGroundNow =
    isSupportedByGround(player.x, segments, 12) && Math.abs(player.y - WORLD.GROUND_Y) <= 4;
  const supported = onRoofNow || onGroundNow;

  if (player.holding) {
    if (justPressed && player.vy > 0) {
      player.vy = Math.min(player.vy * PHYSICS.FALL_CANCEL_RATIO, 0);
      player.vy += PHYSICS.FALL_INSTANT_LIFT;
      justLifted = true;
    } else if (player.vy > 80) {
      player.vy *= 0.78;
    }

    if (player.onGround) {
      player.onGround = false;
      player.vy = Math.min(player.vy, PHYSICS.FALL_INSTANT_LIFT * 1.45);
      player.scaleX = 0.88;
      player.scaleY = 1.14;
      justLifted = true;
    }

    player.vy -= PHYSICS.LIFT_ACCEL * safeDt;
    if (player.vy < PHYSICS.MAX_FLY_SPEED) {
      player.vy = PHYSICS.MAX_FLY_SPEED;
    }
  } else {
    if (!player.onGround || !supported) {
      player.onGround = false;
      player.vy += PHYSICS.GRAVITY * safeDt;
      if (player.vy > PHYSICS.TERMINAL_FALL_SPEED) {
        player.vy = PHYSICS.TERMINAL_FALL_SPEED;
      }
    }
  }

  const prevY = player.y;
  player.y += player.vy * safeDt;

  // Ceiling clamp
  if (player.y - WORLD.PLAYER_HEIGHT < WORLD.CEILING_Y) {
    player.y = WORLD.CEILING_Y + WORLD.PLAYER_HEIGHT;
    if (player.vy < 0) player.vy = 0;
  }

  // 1. Check NON-LETHAL walkable one-way rooftop landing (archway, house, or watchtower summit!)
  const landRoofY = getWalkableRoofY(player.x, obstacles, prevY);
  if (
    landRoofY !== null &&
    player.vy >= 0 &&
    prevY <= landRoofY + 28 &&
    player.y >= landRoofY
  ) {
    if (!player.onGround) {
      justLanded = true;
      landedOnRoof = true;
      player.scaleX = 1.14;
      player.scaleY = 0.88;
    }
    player.y = landRoofY;
    player.vy = 0;
    player.onGround = true;
  } else {
    // 2. Check main stone deck / wooden bridge surface
    const nowSupported = isSupportedByGround(player.x, segments, 12);
    if (
      nowSupported &&
      player.vy >= 0 &&
      prevY <= WORLD.GROUND_Y + 20 &&
      player.y >= WORLD.GROUND_Y
    ) {
      if (!player.onGround) {
        justLanded = true;
        player.scaleX = 1.16;
        player.scaleY = 0.86;
      }
      player.y = WORLD.GROUND_Y;
      player.vy = 0;
      player.onGround = true;
    } else if (player.onGround && !onRoofNow && (!nowSupported || player.y < WORLD.GROUND_Y - 4)) {
      player.onGround = false;
    }
  }

  // True alternating left/right stride cycle strictly proportional to scrollSpeed
  if (player.onGround) {
    player.animState = 'run';
    const fullStridePx = WORLD.STRIDE_LENGTH_PX * 2;
    player.runCycle += (scrollSpeed * safeDt) / fullStridePx;
    const stepIndex = Math.floor(player.runCycle * 2);
    if (stepIndex !== player.lastStepIndex) {
      player.lastStepIndex = stepIndex;
      stepped = true;
    }
    const targetTilt = 0.05 + Math.sin(player.runCycle * Math.PI * 2) * 0.018;
    player.tilt += (targetTilt - player.tilt) * Math.min(1, safeDt * 18);
  } else if (player.holding) {
    player.animState = 'fly-up';
    const targetTilt = Math.max(-0.20, Math.min(0.08, player.vy * 0.00038));
    player.tilt += (targetTilt - player.tilt) * Math.min(1, safeDt * 12);
  } else {
    player.animState = 'glide-down';
    const targetTilt = Math.max(-0.08, Math.min(0.22, player.vy * 0.0004));
    player.tilt += (targetTilt - player.tilt) * Math.min(1, safeDt * 10);
  }

  const damp = Math.min(1, safeDt * 14);
  player.scaleX += (1 - player.scaleX) * damp;
  player.scaleY += (1 - player.scaleY) * damp;
  player.prevHolding = player.holding;

  if (player.y > PHYSICS.GAP_DEATH_Y) {
    return { justLifted, justLanded, landedOnRoof, stepped, fellInGap: true };
  }

  return { justLifted, justLanded, landedOnRoof, stepped, fellInGap: false };
}

export function buildObstacleGeometry(
  kind: ObstacleKind,
  x: number,
  yOffset = 0,
  mountHeight = 0,
): {
  x: number;
  y: number;
  w: number;
  h: number;
  hitbox: Rect;
  flameHitbox?: Rect;
  solidForArrows: boolean;
  mountHeight: number;
} {
  const baseY = WORLD.GROUND_Y + yOffset;

  if (kind === 'brazier_low' || kind === 'brazier_ground') {
    const w = MAP_CROPS.low_brazier.renderedW;
    const h = MAP_CROPS.low_brazier.renderedH;
    const y = baseY - h;
    // Measured alpha split: upper 0.00..0.46 is animated flame (aura-shieldable), lower 0.49..0.96 is solid stone bowl (always lethal!)
    return {
      x,
      y,
      w,
      h,
      hitbox: {
        x: x + Math.round(w * 0.12),
        y: y + Math.round(h * 0.49),
        w: Math.round(w * 0.76),
        h: Math.round(h * 0.47),
      },
      flameHitbox: {
        x: x + Math.round(w * 0.30),
        y: y + Math.round(h * 0.10),
        w: Math.round(w * 0.40),
        h: Math.round(h * 0.38),
      },
      solidForArrows: true,
      mountHeight: 0,
    };
  }

  if (kind === 'brazier_pedestal' || kind === 'brazier_parapet') {
    const w = MAP_CROPS.pedestal_brazier.renderedW;
    const h = MAP_CROPS.pedestal_brazier.renderedH;
    const y = WORLD.GROUND_Y - h;
    // Measured alpha split: upper 0.00..0.23 is animated flame (aura-shieldable), lower 0.25..0.98 is solid stone pedestal (always lethal!)
    return {
      x,
      y,
      w,
      h,
      hitbox: {
        x: x + Math.round(w * 0.24),
        y: y + Math.round(h * 0.25),
        w: Math.round(w * 0.52),
        h: Math.round(h * 0.73),
      },
      flameHitbox: {
        x: x + Math.round(w * 0.31),
        y: y + Math.round(h * 0.05),
        w: Math.round(w * 0.38),
        h: Math.round(h * 0.19),
      },
      solidForArrows: true,
      mountHeight: mountHeight || 0,
    };
  }

  if (kind === 'brazier_rooftop') {
    const w = 52;
    const h = 48;
    const y = baseY - h;
    return {
      x,
      y,
      w,
      h,
      hitbox: { x: x + 9, y: y + 24, w: w - 18, h: 23 },
      flameHitbox: { x: x + 10, y: y + 4, w: w - 20, h: 20 },
      solidForArrows: true,
      mountHeight: 0,
    };
  }

  if (kind === 'archway_passable') {
    const w = MAP_CROPS.archway.renderedW;
    const h = MAP_CROPS.archway.renderedH;
    const y = WORLD.GROUND_Y - h;
    // NON-LETHAL ROOFTOP: archway hitbox is intentionally empty for the player!
    // Players can run smoothly underneath through the opening OR land & walk safely atop the tiled roof!
    return {
      x,
      y,
      w,
      h,
      hitbox: { x: 0, y: 0, w: 0, h: 0 },
      solidForArrows: false,
      mountHeight: MAP_CROPS.archway.openingClearanceH,
    };
  }

  if (kind === 'spiked_gate') {
    const w = 46;
    const h = 152;
    const y = WORLD.GROUND_Y - h;
    return {
      x,
      y,
      w,
      h,
      hitbox: { x: x + 7, y: y + 12, w: w - 14, h: h - 14 },
      solidForArrows: true,
      mountHeight: 0,
    };
  }

  if (kind === 'house_solid') {
    const w = MAP_CROPS.house.renderedW;
    const h = MAP_CROPS.house.renderedH;
    const y = WORLD.GROUND_Y - h;
    // Front/side walls & body are strictly impassable; top tiled roof deck is a safe walkable one-way platform!
    return {
      x,
      y,
      w,
      h,
      hitbox: {
        x: x + MAP_CROPS.house.wallOffsetX,
        y: y + MAP_CROPS.house.wallTopOffsetFromTop,
        w: MAP_CROPS.house.wallW,
        h: WORLD.GROUND_Y - (y + MAP_CROPS.house.wallTopOffsetFromTop),
      },
      solidForArrows: true,
      mountHeight: 0,
    };
  }

  // watchtower_solid: body impassable from sides, top summit roof deck is a safe walkable one-way surface
  const w = MAP_CROPS.tower.renderedW;
  const h = MAP_CROPS.tower.renderedH;
  const y = WORLD.GROUND_Y - h;
  return {
    x,
    y,
    w,
    h,
    hitbox: {
      x: x + Math.round(w * 0.19),
      y: y + Math.round(h * 0.24),
      w: Math.round(w * 0.62),
      h: Math.round(h * 0.74),
    },
    solidForArrows: true,
    mountHeight: 0,
  };
}

export function computeDistanceMeters(elapsedSeconds: number): number {
  return Math.max(
    0,
    Math.floor((WORLD.SCROLL_SPEED * Math.max(0, elapsedSeconds)) / WORLD.PIXELS_PER_METER),
  );
}

export function computeMultiplier(distanceMeters: number, flowerStreak: number): MultiplierBreakdown {
  const base = 1.0;
  const distanceBonus =
    Math.round(Math.min(2.0, Math.floor(Math.max(0, distanceMeters) / 100) * 0.25) * 100) / 100;
  const streakBonus =
    Math.round(Math.min(1.0, Math.floor(Math.max(0, flowerStreak) / 5) * 0.1) * 100) / 100;
  const total = Math.round((base + distanceBonus + streakBonus) * 100) / 100;
  return { base, distanceBonus, streakBonus, total };
}

export function computeScoreBreakdown(
  distanceMeters: number,
  blueCount: number,
  violetCount: number,
  goldCount: number,
  streak: number,
): ScoreBreakdown {
  const safeDist = Math.max(0, Math.floor(distanceMeters));
  const safeBlue = Math.max(0, Math.floor(blueCount));
  const safeViolet = Math.max(0, Math.floor(violetCount));
  const safeGold = Math.max(0, Math.floor(goldCount));

  const distanceScore = safeDist * 2;
  const blueScore = safeBlue * FLOWER_VALUES.blue;
  const violetScore = safeViolet * FLOWER_VALUES.violet;
  const goldScore = safeGold * FLOWER_VALUES.gold;
  const flowerScore = blueScore + violetScore + goldScore;
  const multiplier = computeMultiplier(safeDist, streak);
  const rawSubtotal = distanceScore + flowerScore;
  const finalScore = Math.floor(rawSubtotal * multiplier.total);

  return {
    distanceMeters: safeDist,
    distanceScore,
    blueCount: safeBlue,
    violetCount: safeViolet,
    goldCount: safeGold,
    totalFlowers: safeBlue + safeViolet + safeGold,
    blueScore,
    violetScore,
    goldScore,
    flowerScore,
    multiplier,
    rawSubtotal,
    finalScore,
  };
}

/** Revive DING economy: single use per run at elevated threshold (500 DING) */
export function getNextReviveCost(revivesUsed: number): number | null {
  if (revivesUsed < 0 || revivesUsed >= REVIVE_CONFIG.MAX_REVIVES) return null;
  return REVIVE_CONFIG.COSTS[revivesUsed];
}

export function canAffordRevive(dingBank: number, revivesUsed: number): boolean {
  const cost = getNextReviveCost(revivesUsed);
  if (cost === null) return false;
  return dingBank >= cost;
}

export function createInitialPlayer(): PlayerState {
  return {
    x: WORLD.PLAYER_X,
    y: WORLD.GROUND_Y,
    vy: 0,
    onGround: true,
    holding: false,
    prevHolding: false,
    animState: 'run',
    runCycle: 0,
    lastStepIndex: 0,
    alive: true,
    scaleX: 1,
    scaleY: 1,
    tilt: 0.05,
    invulnTimer: 0,
    auraTimer: 0,
    failReason: null,
  };
}
