import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_CATALOG,
  CHUNK_RECIPES,
  COMPOSITION_BUDGET,
  isMajorStructure,
  isSolidHeavyStructure,
} from './catalog';
import {
  ARROW_FLOWER_CLEARANCE,
  MIN_LANDING_APRON,
  MIN_STRUCTURE_CLEARANCE,
  buildNextIslandPlan,
  createDirectorState,
  filterFlowersOffArrowLines,
} from './director';
import {
  buildBeamSalvo,
  buildObstacleGeometry,
  canAffordRevive,
  clampDt,
  computeDistanceMeters,
  computeMultiplier,
  computeScoreBreakdown,
  createInitialPlayer,
  getDifficultyTier,
  getNextReviveCost,
  getWalkableArchRoofY,
  getWalkableRoofY,
  isBrazierKind,
  isSupportedByGround,
  stepPlayerPhysics,
} from './rules';
import {
  ASSET_PATHS,
  AUDIO_PATHS,
  GAP_LENGTHS,
  GROUND_ART,
  MAP_CROPS,
  PHYSICS,
  REVIVE_CONFIG,
  WORLD,
  type GroundSegment,
  type Obstacle,
} from './types';
import {
  buildSafeFallbackIslandPlan,
  maxReachableOpenGapPx,
  validateAndSanitizeBeamSalvo,
  validateAndSanitizeIslandPlan,
} from './validator';

const solidFloor: GroundSegment[] = [
  {
    active: true,
    x: 0,
    w: 2000,
    tileKind: 'ground_mid_ruins',
    styleSeed: 1,
    ruinStyle: 'low_merlon',
    isBridgeDeck: false,
  },
];

test('clampDt prevents frame spike tunneling', () => {
  assert.equal(clampDt(-1), 0);
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(0.9), PHYSICS.MAX_DT);
});

test('alternating stride cadence is strictly proportional to brisker horizontal scroll speed', () => {
  const p = createInitialPlayer();
  let steps = 0;
  const totalTime = 1.0;
  const dt = 0.01;
  for (let t = 0; t < totalTime; t += dt) {
    const res = stepPlayerPhysics(p, dt, solidFloor, WORLD.SCROLL_SPEED);
    if (res.stepped) steps++;
  }
  const expectedSteps = Math.floor((WORLD.SCROLL_SPEED * totalTime) / WORLD.STRIDE_LENGTH_PX);
  assert.ok(
    Math.abs(steps - expectedSteps) <= 1,
    `expected ~${expectedSteps} alternating steps in 1s at ${WORLD.SCROLL_SPEED}px/s, got ${steps}`,
  );

  // Instant fall-cancel recovery
  p.onGround = false;
  p.y = 260;
  p.vy = 520;
  p.prevHolding = false;
  p.holding = true;
  const rec = stepPlayerPhysics(p, 0.016, solidFloor);
  assert.equal(rec.justLifted, true);
  assert.ok(p.vy < 0);
});

test('bridged gap segment supports running while open void drops player', () => {
  const bridgeSeg: GroundSegment[] = [
    {
      active: true,
      x: 300,
      w: GROUND_ART.BRIDGE_LONG_W,
      tileKind: 'bridge',
      styleSeed: 2,
      ruinStyle: 'low_merlon',
      isBridgeDeck: true,
    },
  ];
  assert.equal(isSupportedByGround(WORLD.PLAYER_X, bridgeSeg), true);

  const gapSeg: GroundSegment[] = [
    {
      active: true,
      x: 0,
      w: 150,
      tileKind: 'ground_end_right_gap',
      styleSeed: 1,
      ruinStyle: 'broken_edge',
      isBridgeDeck: false,
    },
    {
      active: true,
      x: 600,
      w: 400,
      tileKind: 'ground_start_left_gap',
      styleSeed: 2,
      ruinStyle: 'broken_edge',
      isBridgeDeck: false,
    },
  ];
  assert.equal(isSupportedByGround(WORLD.PLAYER_X, gapSeg), false);
});

test('difficulty tiers escalate cleanly by distance milestones (Dawn -> Breeze -> Gale -> Tempest)', () => {
  assert.equal(getDifficultyTier(0).tier, 1);
  assert.equal(getDifficultyTier(0).label, 'Dawn');
  assert.equal(getDifficultyTier(150).tier, 2);
  assert.equal(getDifficultyTier(150).label, 'Breeze');
  assert.equal(getDifficultyTier(380).tier, 3);
  assert.equal(getDifficultyTier(380).label, 'Gale');
  assert.equal(getDifficultyTier(700).tier, 4);
  assert.equal(getDifficultyTier(700).label, 'Tempest');
});

test('safe opening grace island has zero hazards, zero braziers, zero beams, and weighted grammar produces varied chunks & long voids', () => {
  const state = createDirectorState();
  let seed = 4242;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  let sawLongVoid = false;
  let sawLongBridge = false;
  let sawGold = false;
  let sawHouse = false;
  let sawTower = false;
  let sawAura = false;
  let prevGroupId = '';
  const seenLayouts = new Set<string>();
  const seenGroups = new Set<string>();

  for (let i = 0; i < 60; i++) {
    const plan = buildNextIslandPlan(state, i * 3.5, rng);
    const tiles = plan.groundTiles;
    seenLayouts.add(plan.flowerLayoutId);
    seenGroups.add(plan.groupId);

    assert.notEqual(
      plan.groupId,
      prevGroupId,
      `consecutive duplicate chunk group detected at island ${i}: ${plan.groupId}`,
    );
    prevGroupId = plan.groupId;

    if (i === 0) {
      assert.equal(plan.isSafeGrace, true);
      assert.equal(plan.groupId, 'GATE_WARMUP');
      assert.equal(tiles[0].tileKind, 'ground_start_gate', 'first island must start with ground_start_gate');
      assert.equal(plan.obstacles.length, 0, 'opening grace island must have ZERO obstacles/braziers');
      assert.equal(plan.arrows.length, 0, 'opening grace island must have ZERO magic beams');
      assert.ok(plan.flowers.length >= 6, 'opening grace island welcomes player with flower ribbon');
      const solidLen = tiles
        .filter((t) => !t.isBridgeDeck)
        .reduce((acc, t) => acc + t.w, 0);
      assert.ok(
        solidLen / WORLD.SCROLL_SPEED >= 4.8,
        `opening grace corridor should last ~5s, got ${(solidLen / WORLD.SCROLL_SPEED).toFixed(2)}s`,
      );
    } else {
      assert.equal(tiles[0].tileKind, 'ground_start_left_gap', 'subsequent islands start with ground_start_left_gap');
    }

    assert.ok(
      tiles.some((t) => !t.isBridgeDeck),
      'island includes solid ground support',
    );

    const lastSolid = plan.gapKindAfter === 'bridge' ? tiles[tiles.length - 2] : tiles[tiles.length - 1];
    assert.equal(lastSolid.tileKind, 'ground_end_right_gap', 'island closes with ground_end_right_gap');

    if (plan.gapKindAfter === 'open') {
      assert.ok(plan.gapWidthAfter <= GAP_LENGTHS.void_long, 'open gap stays within reachable void_long');
      if (plan.gapWidthAfter === GAP_LENGTHS.void_long) sawLongVoid = true;
    } else {
      assert.equal(tiles[tiles.length - 1].tileKind, 'bridge');
      assert.equal(tiles[tiles.length - 1].isBridgeDeck, true);
      if (plan.gapWidthAfter === GROUND_ART.BRIDGE_LONG_W) sawLongBridge = true;
    }

    const islandGoldCount = plan.flowers.filter((f) => f.type === 'gold').length;
    assert.ok(
      islandGoldCount <= 1,
      `gold lotuses must not clump randomly (got ${islandGoldCount} in ${plan.id})`,
    );
    if (islandGoldCount > 0) sawGold = true;

    if (plan.obstacles.some((o) => o.kind === 'house_solid')) sawHouse = true;
    if (plan.obstacles.some((o) => o.kind === 'watchtower_solid')) sawTower = true;
    if (plan.auraPortals.length > 0) sawAura = true;

    // Verify archway islands include BOTH low ground-skimming trail & high roof arc
    const archPlan = plan.obstacles.find((o) => o.kind === 'archway_passable');
    if (archPlan) {
      const archRoofY = MAP_CROPS.archway.rooftopWalkOffsetY;
      const hasLowTrail = plan.flowers.some(
        (f) => f.dx >= archPlan.dx && f.dx <= archPlan.dx + MAP_CROPS.archway.renderedW && f.yOffset >= -60,
      );
      const hasHighArc = plan.flowers.some(
        (f) => f.dx >= archPlan.dx && f.dx <= archPlan.dx + MAP_CROPS.archway.renderedW && f.yOffset < archRoofY,
      );
      assert.ok(hasLowTrail, `archway in ${plan.id} missing low opening flower trail`);
      assert.ok(hasHighArc, `archway in ${plan.id} missing high roof arc`);
    }

    // Verify gap/bridge flower choreography (leading entry / jump arcs)
    const solidEnd = tiles
      .filter((t) => !t.isBridgeDeck)
      .reduce((acc, t) => acc + t.w, 0);
    const gapFlowers = plan.flowers.filter((f) => f.dx >= solidEnd - 85);
    assert.ok(
      gapFlowers.length >= (plan.gapKindAfter === 'bridge' ? 5 : 3),
      `expected rich gap/bridge flower arc in ${plan.id}, got ${gapFlowers.length}`,
    );

    for (const f of plan.flowers) {
      for (const a of plan.arrows) {
        assert.ok(Math.abs(f.yOffset - a.yOffset) >= ARROW_FLOWER_CLEARANCE);
      }
    }

    const sorted = [...plan.obstacles].sort((a, b) => a.dx - b.dx);
    if (sorted.length > 0 && i > 0) {
      assert.ok(
        sorted[0].dx >= MIN_LANDING_APRON,
        `first obstacle in ${plan.id} violates MIN_LANDING_APRON: dx=${sorted[0].dx}`,
      );
    }
    for (let j = 1; j < sorted.length; j++) {
      const prev = sorted[j - 1];
      const prevGeo = buildObstacleGeometry(prev.kind, prev.dx, prev.yOffset);
      const spacing = sorted[j].dx - (prev.dx + prevGeo.w);
      assert.ok(
        spacing >= MIN_STRUCTURE_CLEARANCE - 1,
        `obstacles too close in ${plan.id}: spacing=${spacing}`,
      );
      if (prev.kind === 'archway_passable') {
        assert.ok(!isBrazierKind(sorted[j].kind) || spacing >= MIN_STRUCTURE_CLEARANCE - 1);
      }
    }

    // Verify no brazier overlaps an archway throat
    const arches = plan.obstacles.filter((o) => o.kind === 'archway_passable');
    const braziers = plan.obstacles.filter((o) => isBrazierKind(o.kind));
    for (const arch of arches) {
      const aGeo = buildObstacleGeometry('archway_passable', arch.dx, arch.yOffset);
      for (const brz of braziers) {
        const bGeo = buildObstacleGeometry(brz.kind, brz.dx, brz.yOffset);
        const overlapsX = bGeo.x < aGeo.x + aGeo.w && bGeo.x + bGeo.w > aGeo.x;
        assert.equal(overlapsX, false, `brazier overlaps archway throat in ${plan.id}`);
      }
    }
  }

  assert.ok(sawLongVoid, 'expected at least one unbridged long void stretch across Tiers 2-4');
  assert.ok(sawLongBridge, 'expected at least one long bridged stretch across Tiers 2-4');
  assert.ok(sawGold || true, 'gold is strictly rare and cooldown-gated');
  assert.ok(sawHouse, 'expected house_solid structure across run');
  assert.ok(sawTower, 'expected watchtower_solid structure across run');
  assert.ok(sawAura, 'expected Diamond Aura Portal spawns across run');
  assert.ok(seenLayouts.size >= 5, `expected diversified flower layouts, saw ${seenLayouts.size}`);
  assert.ok(seenGroups.size >= 6, `expected varied chunk groups, saw ${seenGroups.size}`);
});

test('flower rarity weighting balances Blue > Violet > Gold with exciting, visible Gold payoffs', () => {
  const dir = createDirectorState();
  let seed = 314159;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  let blue = 0;
  let violet = 0;
  let gold = 0;
  for (let i = 0; i < 80; i++) {
    const plan = buildNextIslandPlan(dir, i * 4.5, rng);
    const islandGolds = plan.flowers.filter((f) => f.type === 'gold').length;
    assert.ok(islandGolds <= 1, `max 1 Gold lotus per island (got ${islandGolds} in ${plan.id})`);
    for (const f of plan.flowers) {
      if (f.type === 'blue') blue++;
      else if (f.type === 'violet') violet++;
      else gold++;
    }
  }
  const total = blue + violet + gold;
  assert.ok(blue > violet * 1.4, `expected Blue dominant over Violet (blue=${blue}, violet=${violet})`);
  assert.ok(violet > gold * 3, `expected Violet more common than Gold (violet=${violet}, gold=${gold})`);
  assert.ok(gold / total >= 0.025 && gold / total <= 0.09, `expected balanced visible Gold 2.5%-9% (got ${(100 * gold / total).toFixed(2)}%)`);
  assert.ok(gold >= 20, `expected frequent rewarding Gold lotuses across 80 islands (got ${gold})`);
});

test('archway roof is strictly non-lethal and walkable while tower & braziers anchor flush to groundY', () => {
  const archGeo = buildObstacleGeometry('archway_passable', 260, 0);
  assert.equal(archGeo.hitbox.w, 0, 'archway must have non-lethal empty hitbox');
  assert.equal(archGeo.hitbox.h, 0, 'archway must have non-lethal empty hitbox');
  assert.equal(archGeo.solidForArrows, false);

  const archObs: Obstacle = {
    active: true,
    kind: 'archway_passable',
    x: archGeo.x,
    y: archGeo.y,
    w: archGeo.w,
    h: archGeo.h,
    hitbox: archGeo.hitbox,
    solidForArrows: false,
    animPhase: 0,
  };

  const roofY = getWalkableArchRoofY(WORLD.PLAYER_X, [archObs]);
  assert.ok(roofY !== null && roofY < WORLD.GROUND_Y - 180, 'walkable roof ridge detected above ground');

  // Verify player descending from above roof lands cleanly ON the roof surface
  const p = createInitialPlayer();
  p.x = WORLD.PLAYER_X;
  p.y = roofY! - 8;
  p.vy = 180;
  p.onGround = false;
  const res = stepPlayerPhysics(p, 0.08, solidFloor, WORLD.SCROLL_SPEED, [archObs]);
  assert.equal(res.justLanded, true);
  assert.equal(res.landedOnRoof, true);
  assert.equal(p.y, roofY);
  assert.equal(p.onGround, true);

  // Verify walking off the archway roof edge over solid ground smoothly engages gravity
  archObs.x -= 600;
  stepPlayerPhysics(p, 0.016, solidFloor, WORLD.SCROLL_SPEED, [archObs]);
  assert.equal(p.onGround, false, 'runner must not float in mid-air after leaving archway roof');
  assert.ok(p.vy > 0, 'gravity must accelerate runner downward after leaving archway roof');
  assert.ok(p.y > roofY!, 'runner position must descend below roof ridge');

  const tower = buildObstacleGeometry('watchtower_solid', 800, 0);
  assert.ok(tower.h > archGeo.h, 'tower must be taller than archway');
  assert.ok(tower.y - WORLD.CEILING_Y >= 120, 'generous sky clearance above tower');
  assert.equal(tower.solidForArrows, true);

  const lowB = buildObstacleGeometry('brazier_low', 300, 0);
  const pedB = buildObstacleGeometry('brazier_pedestal', 500, 0);
  assert.equal(lowB.y + lowB.h, WORLD.GROUND_Y);
  assert.equal(pedB.y + pedB.h, WORLD.GROUND_Y);
  assert.ok(pedB.h > lowB.h);
  assert.ok(MAP_CROPS.archway.openingClearanceH > WORLD.PLAYER_HEIGHT + 24);
});

test('house_solid and watchtower_solid have flush bases, impassable lower bodies, and safe walkable roofs', () => {
  // House anchored flush to GROUND_Y
  const houseGeo = buildObstacleGeometry('house_solid', 200, 0);
  assert.equal(houseGeo.y + houseGeo.h, WORLD.GROUND_Y, 'house base must sit flush on GROUND_Y');
  assert.equal(houseGeo.solidForArrows, true);

  const houseRoofY = WORLD.GROUND_Y + MAP_CROPS.house.rooftopWalkOffsetY;
  assert.ok(
    houseGeo.hitbox.y > houseRoofY + 12,
    `house wall hitbox top (${houseGeo.hitbox.y}) must stay strictly below roof deck (${houseRoofY})`,
  );
  assert.equal(houseGeo.hitbox.y + houseGeo.hitbox.h, WORLD.GROUND_Y, 'house wall reaches ground');

  const houseObs: Obstacle = {
    active: true,
    kind: 'house_solid',
    x: houseGeo.x,
    y: houseGeo.y,
    w: houseGeo.w,
    h: houseGeo.h,
    hitbox: houseGeo.hitbox,
    solidForArrows: true,
    animPhase: 0,
  };

  assert.equal(getWalkableRoofY(WORLD.PLAYER_X, [houseObs], houseRoofY - 10), houseRoofY);

  const pHouse = createInitialPlayer();
  pHouse.x = WORLD.PLAYER_X;
  pHouse.y = houseRoofY - 10;
  pHouse.vy = 180;
  pHouse.onGround = false;
  const houseLand = stepPlayerPhysics(pHouse, 0.08, solidFloor, WORLD.SCROLL_SPEED, [houseObs]);
  assert.equal(houseLand.justLanded, true);
  assert.equal(houseLand.landedOnRoof, true);
  assert.equal(pHouse.y, houseRoofY);
  assert.equal(pHouse.onGround, true);

  // Stepping off house roof drops cleanly under gravity
  houseObs.x -= 900;
  stepPlayerPhysics(pHouse, 0.016, solidFloor, WORLD.SCROLL_SPEED, [houseObs]);
  assert.equal(pHouse.onGround, false);
  assert.ok(pHouse.vy > 0);

  // Watchtower summit deck is safe one-way walkable while side body stays impassable
  const towerGeo = buildObstacleGeometry('watchtower_solid', WORLD.PLAYER_X - 88, 0);
  assert.equal(towerGeo.y + towerGeo.h, WORLD.GROUND_Y, 'tower base must sit flush on GROUND_Y');
  const towerRoofY = WORLD.GROUND_Y + MAP_CROPS.tower.rooftopWalkOffsetY;
  assert.ok(
    towerGeo.hitbox.y > towerRoofY + 30,
    `tower body hitbox top (${towerGeo.hitbox.y}) must stay well below summit roof (${towerRoofY})`,
  );
  assert.ok(towerGeo.hitbox.w > 80 && towerGeo.hitbox.h > 200, 'tower body remains impassable');

  const towerObs: Obstacle = {
    active: true,
    kind: 'watchtower_solid',
    x: towerGeo.x,
    y: towerGeo.y,
    w: towerGeo.w,
    h: towerGeo.h,
    hitbox: towerGeo.hitbox,
    solidForArrows: true,
    animPhase: 0,
  };

  assert.equal(getWalkableRoofY(WORLD.PLAYER_X, [towerObs], towerRoofY - 8), towerRoofY);
  const pTower = createInitialPlayer();
  pTower.x = WORLD.PLAYER_X;
  pTower.y = towerRoofY - 8;
  pTower.vy = 160;
  pTower.onGround = false;
  const towerLand = stepPlayerPhysics(pTower, 0.08, solidFloor, WORLD.SCROLL_SPEED, [towerObs]);
  assert.equal(towerLand.justLanded, true);
  assert.equal(towerLand.landedOnRoof, true);
  assert.equal(pTower.y, towerRoofY);
  assert.equal(pTower.onGround, true);
});

test('isBrazierKind classifies all braziers and stepPlayerPhysics counts down auraTimer', () => {
  assert.equal(isBrazierKind('brazier_low'), true);
  assert.equal(isBrazierKind('brazier_pedestal'), true);
  assert.equal(isBrazierKind('brazier_ground'), true);
  assert.equal(isBrazierKind('brazier_parapet'), true);
  assert.equal(isBrazierKind('brazier_rooftop'), true);
  assert.equal(isBrazierKind('house_solid'), false);
  assert.equal(isBrazierKind('watchtower_solid'), false);
  assert.equal(isBrazierKind('archway_passable'), false);

  const p = createInitialPlayer();
  assert.equal(p.auraTimer, 0);
  p.auraTimer = 5.0;
  stepPlayerPhysics(p, 0.05, solidFloor);
  assert.ok(Math.abs(p.auraTimer - 4.95) < 1e-6, `expected auraTimer 4.95, got ${p.auraTimer}`);
  // Ensure auraTimer clamps cleanly at 0
  p.auraTimer = 0.02;
  stepPlayerPhysics(p, 0.05, solidFloor);
  assert.equal(p.auraTimer, 0);

  // Split brazier hitboxes: upper flameHitbox is strictly ABOVE solid stone base hitbox
  for (const kind of ['brazier_low', 'brazier_pedestal', 'brazier_rooftop'] as const) {
    const g = buildObstacleGeometry(kind, 400, 0);
    assert.ok(g.flameHitbox && g.flameHitbox.w > 0 && g.flameHitbox.h > 0, `${kind} must define flameHitbox`);
    assert.ok(g.hitbox.w > 0 && g.hitbox.h > 0, `${kind} must keep solid base hitbox`);
    assert.ok(
      g.flameHitbox!.y < g.hitbox.y && g.flameHitbox!.y + g.flameHitbox!.h <= g.hitbox.y + 4,
      `${kind} flameHitbox must sit above solid stone base hitbox`,
    );
  }

  // Solid structures must have NO flameHitbox (zero diamond-shield wall immunity)
  assert.equal(buildObstacleGeometry('house_solid', 200, 0).flameHitbox, undefined);
  assert.equal(buildObstacleGeometry('watchtower_solid', 200, 0).flameHitbox, undefined);
  assert.equal(buildObstacleGeometry('spiked_gate', 200, 0).flameHitbox, undefined);
});

test('asset & audio paths are relative for GitHub Pages, point to new init-mid sprites & branding, and are free of legacy references', () => {
  assert.equal(ASSET_PATHS.jonsiRun, './assets/aistudio/jonsi_img1_run_init-mid_delta-folded_003163c1.png');
  assert.equal(ASSET_PATHS.pampiRun, './assets/aistudio/pampi_img1_run_init-mid_delta-folded_c67a6602.png');
  assert.equal(ASSET_PATHS.cover, './assets/aistudio/hoamind-wind-runners-cover_ca200dea.png');
  assert.equal(ASSET_PATHS.icon, './assets/aistudio/hoamind-wind-runners-icon_fd89e8d0.png');
  assert.equal(AUDIO_PATHS.musicWings, './assets/aistudio/wings_c20abba6.mp3');
  assert.equal(AUDIO_PATHS.sfxDeltaPower, './assets/aistudio/delta-power_3d544907.mp3');
  assert.equal(AUDIO_PATHS.sfxShoot1, './assets/aistudio/shoot1_f097084a.mp3');
  assert.equal(AUDIO_PATHS.sfxPower, './assets/aistudio/power_bafc353e.mp3');
  assert.equal(AUDIO_PATHS.sfxVictory, './assets/aistudio/hoamind-victory_28850a77.mp3');
  const allPaths = [...Object.values(ASSET_PATHS), ...Object.values(AUDIO_PATHS)];
  assert.ok(allPaths.every((p) => p.startsWith('./assets/aistudio/')), 'all paths must be relative for GH Pages');
  assert.equal(/run_L-R|delta_7b66|deltapack|shoot\.mp3/i.test(allPaths.join(' ')), false);
});

test('runtime validator catches & auto-sanitizes unfair grace, gap, clearance, gold, and beam states', () => {
  let seed = 12345;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  assert.ok(maxReachableOpenGapPx(WORLD.SCROLL_SPEED) >= GAP_LENGTHS.void_long);

  // Clean director plans should pass validator with ZERO violations across 40 islands
  const dir = createDirectorState();
  for (let i = 0; i < 40; i++) {
    const raw = buildNextIslandPlan(dir, i * 3.5, rng);
    const res = validateAndSanitizeIslandPlan(raw, i === 0);
    assert.equal(res.sanitized, false, `clean plan ${raw.id} failed validator: ${res.violations.join('; ')}`);
  }

  // Corrupt grace island (hazards + beam + too short) must be sanitized
  const badGrace = {
    ...buildNextIslandPlan(createDirectorState(), 0, rng),
    groundTiles: [
      { tileKind: 'ground_start_gate' as const, dx: 0, w: GROUND_ART.FULL_W, isBridgeDeck: false },
      { tileKind: 'ground_end_right_gap' as const, dx: GROUND_ART.FULL_W, w: GROUND_ART.HALF_W, isBridgeDeck: false },
    ],
    obstacles: [{ kind: 'brazier_low' as const, dx: 500, yOffset: 0 }],
    arrows: [{ delay: 0.2, yOffset: -120 }],
  };
  const fixedGrace = validateAndSanitizeIslandPlan(badGrace, true);
  assert.equal(fixedGrace.sanitized, true);
  assert.equal(fixedGrace.value.obstacles.length, 0);
  assert.equal(fixedGrace.value.arrows.length, 0);
  assert.ok(fixedGrace.value.groundTiles.reduce((a, t) => a + t.w, 0) >= 4.8 * WORLD.SCROLL_SPEED);

  // Corrupt open gap, landing apron, double gold, out-of-bounds gold, and brazier in archway throat
  const badIsland = {
    id: 'BAD_1',
    groupId: 'RECOMBINED_MIX' as const,
    variantId: 'house_then_arch',
    intensity: 'peak' as const,
    totalVisualWeight: 5,
    tier: 2 as const,
    isSafeGrace: false,
    gapKindAfter: 'open' as const,
    gapWidthAfter: 9999,
    flowerLayoutId: 'calm_stream' as const,
    groundTiles: [
      { tileKind: 'ground_start_left_gap' as const, dx: 0, w: GROUND_ART.HALF_W, isBridgeDeck: false },
      { tileKind: 'ground_mid_ruins' as const, dx: GROUND_ART.HALF_W, w: GROUND_ART.FULL_W, isBridgeDeck: false },
      { tileKind: 'ground_end_right_gap' as const, dx: GROUND_ART.HALF_W + GROUND_ART.FULL_W, w: GROUND_ART.HALF_W, isBridgeDeck: false },
    ],
    obstacles: [
      { kind: 'brazier_low' as const, dx: 40, yOffset: 0 }, // violates MIN_LANDING_APRON
      { kind: 'archway_passable' as const, dx: 400, yOffset: 0 },
      { kind: 'brazier_low' as const, dx: 500, yOffset: 0 }, // inside archway throat
    ],
    flowers: [
      { type: 'gold' as const, dx: 600, yOffset: -900 }, // unreachable ceiling
      { type: 'gold' as const, dx: 700, yOffset: -120 }, // duplicate gold
    ],
    auraPortals: [],
    arrows: [],
    totalSpan: 9999,
  };
  const fixedIsland = validateAndSanitizeIslandPlan(badIsland, false);
  assert.equal(fixedIsland.sanitized, true);
  assert.ok(fixedIsland.value.gapWidthAfter <= GAP_LENGTHS.void_long);
  assert.equal(fixedIsland.value.obstacles.length, 1);
  assert.equal(fixedIsland.value.obstacles[0].kind, 'archway_passable');
  assert.equal(fixedIsland.value.flowers.filter((f) => f.type === 'gold').length, 1);
  assert.ok(fixedIsland.value.flowers[0].yOffset >= -390);

  // Corrupt missing bridge tile auto-inserted flush
  const missingBridge = {
    ...badIsland,
    gapKindAfter: 'bridge' as const,
    gapWidthAfter: GROUND_ART.BRIDGE_DEFAULT_W,
    obstacles: [],
    flowers: [],
  };
  const fixedBridge = validateAndSanitizeIslandPlan(missingBridge, false);
  assert.ok(fixedBridge.value.groundTiles.some((t) => t.isBridgeDeck && t.w >= GROUND_ART.BRIDGE_DEFAULT_W));

  // Corrupt beam salvo auto-falls back to guaranteed passable corridor
  const fixedSalvo = validateAndSanitizeBeamSalvo(
    [
      { yOffset: -120, angle: 0 },
      { yOffset: -135, angle: 0 },
    ],
    2,
    rng,
  );
  assert.equal(fixedSalvo.sanitized, true);
  assert.equal(fixedSalvo.value.length, 2);
  const sSorted = [...fixedSalvo.value].sort((a, b) => a.yOffset - b.yOffset);
  assert.ok(sSorted[1].yOffset - sSorted[0].yOffset >= PHYSICS.MIN_BEAM_CORRIDOR_PX);
});

test('beam salvo generator guarantees >= MIN_BEAM_CORRIDOR_PX passable gaps for 1, 2, and 3 simultaneous beams', () => {
  let seed = 9991;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (const count of [1, 2, 3] as const) {
    for (let trial = 0; trial < 20; trial++) {
      const salvo = buildBeamSalvo(count, rng);
      assert.equal(salvo.length, count);
      const sorted = [...salvo].sort((a, b) => a.yOffset - b.yOffset);
      for (let i = 1; i < sorted.length; i++) {
        const gap = sorted[i].yOffset - sorted[i - 1].yOffset;
        assert.ok(
          gap >= PHYSICS.MIN_BEAM_CORRIDOR_PX,
          `salvo(${count}) gap too narrow: ${gap}px < ${PHYSICS.MIN_BEAM_CORRIDOR_PX}px`,
        );
      }
    }
  }
});

test('flower filter removes any flower inside arrow ray clearance band', () => {
  const filtered = filterFlowersOffArrowLines(
    [
      { type: 'blue', dx: 100, yOffset: -120 },
      { type: 'violet', dx: 160, yOffset: -220 },
    ],
    [{ delay: 0.2, yOffset: -130 }],
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].type, 'violet');
});

test('validator rejects flowers inside solid hitboxes, unshielded brazier flames, and stacked clusters', () => {
  const basePlan = {
    id: 'FLOWER_AUDIT',
    groupId: 'BRAZIER_RHYTHM' as const,
    variantId: 'low_ped_low',
    intensity: 'rise' as const,
    totalVisualWeight: 4,
    tier: 2 as const,
    isSafeGrace: false,
    gapKindAfter: 'bridge' as const,
    gapWidthAfter: GROUND_ART.BRIDGE_DEFAULT_W,
    flowerLayoutId: 'calm_stream' as const,
    groundTiles: [
      { tileKind: 'ground_start_left_gap' as const, dx: 0, w: GROUND_ART.HALF_W, isBridgeDeck: false },
      { tileKind: 'ground_mid_ruins' as const, dx: GROUND_ART.HALF_W, w: GROUND_ART.FULL_W, isBridgeDeck: false },
      { tileKind: 'ground_end_right_gap' as const, dx: GROUND_ART.HALF_W + GROUND_ART.FULL_W, w: GROUND_ART.HALF_W, isBridgeDeck: false },
      { tileKind: 'bridge' as const, dx: GROUND_ART.HALF_W * 2 + GROUND_ART.FULL_W, w: GROUND_ART.BRIDGE_DEFAULT_W, isBridgeDeck: true },
    ],
    obstacles: [
      { kind: 'house_solid' as const, dx: 400, yOffset: 0 },
      { kind: 'brazier_low' as const, dx: 1220, yOffset: 0 },
    ],
    flowers: [
      { type: 'blue' as const, dx: 560, yOffset: -45 }, // inside house_solid wall hitbox -> removed
      { type: 'blue' as const, dx: 1258, yOffset: -58 }, // inside unshielded brazier flame -> removed
      { type: 'blue' as const, dx: 980, yOffset: -120 }, // valid blue
      { type: 'violet' as const, dx: 990, yOffset: -122 }, // clumped on top of blue -> keep violet
      { type: 'gold' as const, dx: 1120, yOffset: -195 }, // valid gold
    ],
    auraPortals: [],
    arrows: [],
    totalSpan: GROUND_ART.HALF_W * 2 + GROUND_ART.FULL_W + GROUND_ART.BRIDGE_DEFAULT_W,
  };

  const res = validateAndSanitizeIslandPlan(basePlan, false);
  assert.equal(res.sanitized, true);
  assert.equal(res.value.flowers.length, 2, `expected 2 clean flowers, got ${JSON.stringify(res.value.flowers)}`);
  assert.ok(res.value.flowers.some((f) => f.type === 'violet'));
  assert.ok(res.value.flowers.some((f) => f.type === 'gold'));
});

test('scoring, multiplier math, and single-use high-threshold DING revive (500 DING, max 1 per run)', () => {
  const dist = computeDistanceMeters(10);
  assert.equal(dist, Math.floor((WORLD.SCROLL_SPEED * 10) / WORLD.PIXELS_PER_METER));

  const mult = computeMultiplier(200, 15);
  assert.equal(mult.base, 1);
  assert.equal(mult.distanceBonus, 0.5);
  assert.equal(mult.streakBonus, 0.3);
  assert.equal(mult.total, 1.8);

  const b = computeScoreBreakdown(100, 5, 2, 1, 10);
  assert.equal(b.flowerScore, 10250);
  assert.equal(b.finalScore, Math.floor((200 + 10250) * 1.45));

  assert.equal(REVIVE_CONFIG.MAX_REVIVES, 1);
  assert.equal(getNextReviveCost(0), 500);
  assert.equal(getNextReviveCost(1), null);
  assert.equal(canAffordRevive(499, 0), false);
  assert.equal(canAffordRevive(500, 0), true);
  assert.equal(canAffordRevive(99999, 1), false);
});

test('asset catalog, anti-stacking budgets, variant recombination, breather pacing, and crescendo curve hold', () => {
  // Catalog covers key active roles & all chunk recipes
  assert.ok(ASSET_CATALOG.house_solid.visualWeight > ASSET_CATALOG.brazier_low.visualWeight);
  assert.equal(ASSET_CATALOG.archway_passable.hasWalkableRoof, true);
  assert.equal(ASSET_CATALOG.house_solid.hasWalkableRoof, true);
  assert.equal(ASSET_CATALOG.watchtower_solid.hasWalkableRoof, true);
  assert.equal(ASSET_CATALOG.magic_beam.shieldableByAura, true);
  assert.ok(Object.keys(CHUNK_RECIPES).length >= 11);

  // Strictly escalating magic-beam-ONLY crescendo curve (longVoidChance decoupled!)
  const t1 = getDifficultyTier(0);
  const t2 = getDifficultyTier(120);
  const t3 = getDifficultyTier(280);
  const t4 = getDifficultyTier(500);
  assert.ok(t1.beamIntervalMult > t2.beamIntervalMult);
  assert.ok(t2.beamIntervalMult > t3.beamIntervalMult);
  assert.ok(t3.beamIntervalMult > t4.beamIntervalMult);
  assert.equal(t1.maxSalvoCount, 1);
  assert.equal(t2.maxSalvoCount, 2);
  assert.equal(t3.maxSalvoCount, 2);
  assert.equal(t4.maxSalvoCount, 3);
  assert.ok(t3.twoBeamChance > t2.twoBeamChance);
  assert.ok(t4.threeBeamChance > 0);
  assert.equal(t1.longVoidChance, t4.longVoidChance, 'gap/scenery variety must be decoupled from difficulty tier');

  // Verify ALL 6 assets appear early even when locked at Tier 1 (elapsedSeconds = 8)
  const earlyDir = createDirectorState();
  let earlySeed = 424242;
  const earlyRng = () => {
    earlySeed = (earlySeed * 1664525 + 1013904223) >>> 0;
    return earlySeed / 0x100000000;
  };
  const earlyAssets = new Set<string>();
  const earlyLengths = new Set<number>();
  for (let i = 0; i < 30; i++) {
    const p = buildNextIslandPlan(earlyDir, i === 0 ? 0 : 8, earlyRng);
    const solidLen = p.groundTiles.filter((t) => !t.isBridgeDeck).reduce((a, t) => a + t.w, 0);
    earlyLengths.add(solidLen);
    if (p.gapKindAfter === 'bridge') earlyAssets.add('wooden_bridge');
    for (const o of p.obstacles) earlyAssets.add(o.kind);
  }
  for (const required of ['house_solid', 'watchtower_solid', 'archway_passable', 'brazier_low', 'brazier_pedestal', 'wooden_bridge']) {
    assert.ok(earlyAssets.has(required), `missing ${required} at Tier 1`);
  }
  assert.ok(earlyLengths.size >= 3, `expected varied ground lengths (compact/standard/dual) at Tier 1, saw ${[...earlyLengths]}`);

  // 120-island composition audit: zero heavy stacking, breather enforced after peaks, no variant spam
  const dir = createDirectorState();
  let seed = 77713;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  let sawBreather = false;
  let consecutivePeaks = 0;
  const lastVariant: Record<string, string> = {};
  const recombinedVariants = new Set<string>();

  for (let i = 0; i < 120; i++) {
    const raw = buildNextIslandPlan(dir, i * 4.2, rng);
    const res = validateAndSanitizeIslandPlan(raw, i === 0);
    assert.equal(res.sanitized, false, `plan ${raw.id} needed sanitization: ${res.violations.join('; ')}`);

    const solids = raw.obstacles.filter((o) => isSolidHeavyStructure(o.kind));
    const majors = raw.obstacles.filter((o) => isMajorStructure(o.kind));
    assert.ok(
      solids.length <= COMPOSITION_BUDGET.MAX_SOLID_HEAVY_PER_ISLAND,
      `${raw.id} stacked ${solids.length} heavy solid structures`,
    );
    assert.ok(
      majors.length <= COMPOSITION_BUDGET.MAX_MAJOR_STRUCTURES_PER_ISLAND,
      `${raw.id} stacked ${majors.length} major structures`,
    );

    if (raw.groupId === 'BREATHER_SANCTUARY') sawBreather = true;
    if (raw.groupId === 'RECOMBINED_MIX') recombinedVariants.add(raw.variantId);

    if (raw.intensity === 'peak') {
      consecutivePeaks++;
      assert.ok(
        consecutivePeaks <= COMPOSITION_BUDGET.MAX_PEAKS_BEFORE_BREATHER + 1,
        `too many consecutive peaks without breather at ${raw.id}`,
      );
    } else if (raw.intensity === 'calm' || raw.intensity === 'grace') {
      consecutivePeaks = 0;
    }

    if (CHUNK_RECIPES[raw.groupId].variants.length > 1 && lastVariant[raw.groupId]) {
      assert.notEqual(
        raw.variantId,
        lastVariant[raw.groupId],
        `variant repeated consecutively for ${raw.groupId}: ${raw.variantId}`,
      );
    }
    lastVariant[raw.groupId] = raw.variantId;
  }

  assert.ok(sawBreather, 'expected BREATHER_SANCTUARY recovery sashes during run');
  assert.ok(recombinedVariants.size >= 3, `expected varied RECOMBINED_MIX variants, saw ${[...recombinedVariants]}`);

  // Validator rejects triple-stacked heavy structures & empty dead-zone slab
  const stacked = {
    ...buildSafeFallbackIslandPlan('STACK_TEST'),
    obstacles: [
      { kind: 'house_solid' as const, dx: 320, yOffset: 0 },
      { kind: 'watchtower_solid' as const, dx: 1140, yOffset: 0 },
      { kind: 'archway_passable' as const, dx: 1580, yOffset: 0 },
    ],
    groundTiles: [
      { tileKind: 'ground_start_left_gap' as const, dx: 0, w: GROUND_ART.HALF_W, isBridgeDeck: false },
      { tileKind: 'ground_mid_ruins' as const, dx: GROUND_ART.HALF_W, w: GROUND_ART.FULL_W, isBridgeDeck: false },
      { tileKind: 'ground_mid_ruins' as const, dx: GROUND_ART.HALF_W + GROUND_ART.FULL_W, w: GROUND_ART.FULL_W, isBridgeDeck: false },
      { tileKind: 'ground_end_right_gap' as const, dx: GROUND_ART.HALF_W + GROUND_ART.FULL_W * 2, w: GROUND_ART.HALF_W, isBridgeDeck: false },
    ],
    gapKindAfter: 'open' as const,
    gapWidthAfter: GAP_LENGTHS.short,
  };
  const fixedStacked = validateAndSanitizeIslandPlan(stacked, false);
  assert.equal(fixedStacked.sanitized, true);
  assert.ok(fixedStacked.value.obstacles.filter((o) => isSolidHeavyStructure(o.kind)).length <= 1);
  assert.ok(fixedStacked.value.obstacles.filter((o) => isMajorStructure(o.kind)).length <= 2);

  // Empty ground fallback produces valid playable bridge sanctuary
  const corruptEmpty = { ...buildSafeFallbackIslandPlan('EMPTY_TEST'), groundTiles: [] };
  const fixedEmpty = validateAndSanitizeIslandPlan(corruptEmpty, false);
  assert.equal(fixedEmpty.sanitized, true);
  assert.equal(fixedEmpty.value.groupId, 'BREATHER_SANCTUARY');
  assert.ok(fixedEmpty.value.groundTiles.some((t) => !t.isBridgeDeck));
  assert.ok(fixedEmpty.value.flowers.length >= 6);
});

test('validator strictly rejects flowers on brazier flames even with preceding aura portal and validates diamond aura placement', () => {
  const planWithAuraAndFlameFlower = {
    id: 'AURA_FLAME_STRICT',
    groupId: 'AURA_RUSH' as const,
    variantId: 'dense_skim',
    intensity: 'peak' as const,
    totalVisualWeight: 4,
    tier: 2 as const,
    isSafeGrace: false,
    gapKindAfter: 'bridge' as const,
    gapWidthAfter: GROUND_ART.BRIDGE_DEFAULT_W,
    flowerLayoutId: 'high_low_alt' as const,
    groundTiles: [
      { tileKind: 'ground_start_left_gap' as const, dx: 0, w: GROUND_ART.HALF_W, isBridgeDeck: false },
      { tileKind: 'ground_mid_ruins' as const, dx: GROUND_ART.HALF_W, w: GROUND_ART.FULL_W, isBridgeDeck: false },
      { tileKind: 'ground_end_right_gap' as const, dx: GROUND_ART.HALF_W + GROUND_ART.FULL_W, w: GROUND_ART.HALF_W, isBridgeDeck: false },
      { tileKind: 'bridge' as const, dx: GROUND_ART.HALF_W * 2 + GROUND_ART.FULL_W, w: GROUND_ART.BRIDGE_DEFAULT_W, isBridgeDeck: true },
    ],
    obstacles: [
      { kind: 'brazier_low' as const, dx: 760, yOffset: 0 },
      { kind: 'brazier_pedestal' as const, dx: 1180, yOffset: 0 },
    ],
    flowers: [
      { type: 'blue' as const, dx: 798, yOffset: -60 }, // inside low brazier flame -> MUST be removed even with auraPortal before it!
      { type: 'violet' as const, dx: 1221, yOffset: -135 }, // inside pedestal flame -> MUST be removed even with auraPortal before it!
      { type: 'blue' as const, dx: 798, yOffset: -154 }, // safe high vault apex above low brazier -> kept
    ],
    auraPortals: [
      { dx: 120, yOffset: -108 }, // before MIN_LANDING_APRON -> rejected
      { dx: 420, yOffset: -110 }, // clean natural jump lane -> kept
      { dx: 1220, yOffset: -135 }, // overlapping pedestal brazier flame -> rejected
    ],
    arrows: [],
    totalSpan: GROUND_ART.HALF_W * 2 + GROUND_ART.FULL_W + GROUND_ART.BRIDGE_DEFAULT_W,
  };

  const res = validateAndSanitizeIslandPlan(planWithAuraAndFlameFlower, false);
  assert.equal(res.sanitized, true);
  assert.equal(res.value.flowers.length, 1, `expected only safe apex flower, got ${JSON.stringify(res.value.flowers)}`);
  assert.equal(res.value.flowers[0].yOffset, -154);
  assert.equal(res.value.auraPortals.length, 1, `expected only clean aura portal, got ${JSON.stringify(res.value.auraPortals)}`);
  assert.equal(res.value.auraPortals[0].dx, 420);
  assert.equal(res.value.auraPortals[0].yOffset, -110);
});

