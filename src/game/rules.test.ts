import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARROW_FLOWER_CLEARANCE,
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
  isSupportedByGround,
  stepPlayerPhysics,
} from './rules';
import {
  GAP_LENGTHS,
  GROUND_ART,
  MAP_CROPS,
  PHYSICS,
  REVIVE_CONFIG,
  WORLD,
  type GroundSegment,
  type Obstacle,
} from './types';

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
  const seenLayouts = new Set<string>();

  for (let i = 0; i < 48; i++) {
    const plan = buildNextIslandPlan(state, i * 3.5, rng);
    const tiles = plan.groundTiles;
    seenLayouts.add(plan.flowerLayoutId);

    if (i === 0) {
      assert.equal(plan.isSafeGrace, true);
      assert.equal(tiles[0].tileKind, 'ground_start_gate', 'first island must start with ground_start_gate');
      assert.equal(plan.obstacles.length, 0, 'opening grace island must have ZERO obstacles/braziers');
      assert.equal(plan.arrows.length, 0, 'opening grace island must have ZERO magic beams');
      assert.ok(plan.flowers.length >= 6, 'opening grace island welcomes player with flower ribbon');
    } else {
      assert.equal(tiles[0].tileKind, 'ground_start_left_gap', 'subsequent islands start with ground_start_left_gap');
    }

    assert.ok(tiles.some((t) => t.tileKind === 'ground_mid_ruins'), 'island includes ground_mid_ruins');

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

    if (plan.flowers.some((f) => f.type === 'gold')) sawGold = true;

    for (const f of plan.flowers) {
      for (const a of plan.arrows) {
        assert.ok(Math.abs(f.yOffset - a.yOffset) >= ARROW_FLOWER_CLEARANCE);
      }
    }

    const sorted = [...plan.obstacles].sort((a, b) => a.dx - b.dx);
    for (let j = 1; j < sorted.length; j++) {
      const prev = sorted[j - 1];
      const prevGeo = buildObstacleGeometry(prev.kind, prev.dx, prev.yOffset);
      const spacing = sorted[j].dx - (prev.dx + prevGeo.w);
      assert.ok(
        spacing >= MIN_STRUCTURE_CLEARANCE - 1,
        `obstacles too close in ${plan.id}: spacing=${spacing}`,
      );
    }
  }

  assert.ok(sawLongVoid, 'expected at least one unbridged long void stretch across Tiers 2-4');
  assert.ok(sawLongBridge, 'expected at least one long bridged stretch across Tiers 2-4');
  assert.ok(sawGold, 'expected deliberate Gold Lotus placements across run');
  assert.ok(seenLayouts.size >= 5, `expected diversified flower layouts, saw ${seenLayouts.size}`);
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

test('scoring, multiplier math, and Ding revive economy (150 / 350, max 2 revives)', () => {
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

  assert.equal(getNextReviveCost(0), REVIVE_CONFIG.COSTS[0]);
  assert.equal(getNextReviveCost(1), REVIVE_CONFIG.COSTS[1]);
  assert.equal(getNextReviveCost(2), null);
  assert.equal(canAffordRevive(149, 0), false);
  assert.equal(canAffordRevive(150, 0), true);
  assert.equal(canAffordRevive(349, 1), false);
  assert.equal(canAffordRevive(350, 1), true);
  assert.equal(canAffordRevive(99999, 2), false);
});
