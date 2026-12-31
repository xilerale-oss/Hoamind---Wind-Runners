import {
  GROUND_ART,
  MAP_CROPS,
  type ChunkGroupId,
  type ChunkIntensity,
  type GroundTileKind,
  type ObstacleKind,
} from './types';

export type AssetRole =
  | 'ground_support'
  | 'breather_support'
  | 'light_hazard'
  | 'vertical_landmark'
  | 'light_structure'
  | 'heavy_structure'
  | 'aerial_threat'
  | 'reward'
  | 'utility_pickup';

/** Visual weight scale used by the director & validator to prevent crowded/stacked compositions */
export type VisualWeight = 0 | 1 | 2 | 3;

export interface AssetCatalogEntry {
  id: string;
  assetKey: string;
  role: AssetRole;
  visualWeight: VisualWeight;
  solidBody: boolean;
  hasWalkableRoof: boolean;
  shieldableByAura: boolean;
  widthPx: number;
  heightPx: number;
  notes: string;
}

/**
 * Complete inventory of active gameplay assets classified by role & visual weight:
 *   - 0 (ground_support / breather_support / reward): foundational lanes, bridges, lotuses
 *   - 1 (light_hazard / utility_pickup): animated braziers, diamond aura shield pickup
 *   - 2 (light_structure / aerial_threat): passable archway, neon violet magic beams
 *   - 3 (heavy_structure / vertical_landmark): solid house pavilion, watchtower summit
 */
export const ASSET_CATALOG = {
  // --- Ground & Support (weight 0) ---
  ground_start_gate: {
    id: 'ground_start_gate',
    assetKey: 'ground_start_gate',
    role: 'ground_support',
    visualWeight: 0,
    solidBody: true,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: GROUND_ART.FULL_W,
    heightPx: 0,
    notes: 'Opening gate corridor (~5.14s grace window when paired with mid + end).',
  },
  ground_start_left_gap: {
    id: 'ground_start_left_gap',
    assetKey: 'ground_start_left_gap',
    role: 'ground_support',
    visualWeight: 0,
    solidBody: true,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: GROUND_ART.HALF_W,
    heightPx: 0,
    notes: 'Safe landing edge starting every island after the opening grace.',
  },
  ground_mid_ruins: {
    id: 'ground_mid_ruins',
    assetKey: 'ground_mid_ruins',
    role: 'ground_support',
    visualWeight: 0,
    solidBody: true,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: GROUND_ART.FULL_W,
    heightPx: 0,
    notes: 'Repeatable main sandstone rampart deck.',
  },
  ground_end_right_gap: {
    id: 'ground_end_right_gap',
    assetKey: 'ground_end_right_gap',
    role: 'ground_support',
    visualWeight: 0,
    solidBody: true,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: GROUND_ART.HALF_W,
    heightPx: 0,
    notes: 'Takeoff lip closing every island before a gap or timber bridge.',
  },
  bridge: {
    id: 'bridge',
    assetKey: 'sheet_archway_tower_bridge',
    role: 'breather_support',
    visualWeight: 0,
    solidBody: true,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: GROUND_ART.BRIDGE_DEFAULT_W,
    heightPx: 0,
    notes: 'Walkable timber deck spanning gaps (264px default / 396px long span).',
  },

  // --- Light Hazards (weight 1, animated flame shieldable / stone base lethal) ---
  brazier_low: {
    id: 'brazier_low',
    assetKey: 'sheet_low_brazier_pedestal_brazier',
    role: 'light_hazard',
    visualWeight: 1,
    solidBody: true,
    hasWalkableRoof: false,
    shieldableByAura: true,
    widthPx: MAP_CROPS.low_brazier.renderedW,
    heightPx: MAP_CROPS.low_brazier.renderedH,
    notes: 'Animated low flame above solid stone bowl; invites short jump rhythm.',
  },
  brazier_pedestal: {
    id: 'brazier_pedestal',
    assetKey: 'sheet_low_brazier_pedestal_brazier',
    role: 'light_hazard',
    visualWeight: 1,
    solidBody: true,
    hasWalkableRoof: false,
    shieldableByAura: true,
    widthPx: MAP_CROPS.pedestal_brazier.renderedW,
    heightPx: MAP_CROPS.pedestal_brazier.renderedH,
    notes: 'Tall animated flame pillar above narrow stone pedestal; forces higher lift.',
  },

  // --- Light Structure / Dual-Lane Landmark (weight 2) ---
  archway_passable: {
    id: 'archway_passable',
    assetKey: 'sheet_archway_tower_bridge',
    role: 'light_structure',
    visualWeight: 2,
    solidBody: false,
    hasWalkableRoof: true,
    shieldableByAura: false,
    widthPx: MAP_CROPS.archway.renderedW,
    heightPx: MAP_CROPS.archway.renderedH,
    notes: 'Passable lower opening (117px clearance) + non-lethal walkable tiled roof.',
  },

  // --- Heavy Solid Structures / Vertical Landmarks (weight 3) ---
  house_solid: {
    id: 'house_solid',
    assetKey: 'sheet_house',
    role: 'heavy_structure',
    visualWeight: 3,
    solidBody: true,
    hasWalkableRoof: true,
    shieldableByAura: false,
    widthPx: MAP_CROPS.house.renderedW,
    heightPx: MAP_CROPS.house.renderedH,
    notes: 'Wide pavilion: impassable masonry walls, safe walkable tiled roof deck.',
  },
  watchtower_solid: {
    id: 'watchtower_solid',
    assetKey: 'sheet_archway_tower_bridge',
    role: 'vertical_landmark',
    visualWeight: 3,
    solidBody: true,
    hasWalkableRoof: true,
    shieldableByAura: false,
    widthPx: MAP_CROPS.tower.renderedW,
    heightPx: MAP_CROPS.tower.renderedH,
    notes: 'Vertical tower landmark: impassable shaft, safe summit landing deck.',
  },

  // --- Aerial Threat (weight 2) ---
  magic_beam: {
    id: 'magic_beam',
    assetKey: 'procedural_neon_beam',
    role: 'aerial_threat',
    visualWeight: 2,
    solidBody: false,
    hasWalkableRoof: false,
    shieldableByAura: true,
    widthPx: 166,
    heightPx: 10,
    notes: 'Neon violet beam salvo (1, 2, or 3 lanes) with guaranteed 118px clear gaps.',
  },

  // --- Rewards & Utility Pickups (weight 0–1) ---
  blue_lotus: {
    id: 'blue_lotus',
    assetKey: 'flowers',
    role: 'reward',
    visualWeight: 0,
    solidBody: false,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: 36,
    heightPx: 36,
    notes: 'Dominant guide lotus (10 DING).',
  },
  violet_lotus: {
    id: 'violet_lotus',
    assetKey: 'flowers',
    role: 'reward',
    visualWeight: 0,
    solidBody: false,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: 38,
    heightPx: 38,
    notes: 'Accent line/arc lotus (100 DING).',
  },
  gold_lotus: {
    id: 'gold_lotus',
    assetKey: 'flowers',
    role: 'reward',
    visualWeight: 1,
    solidBody: false,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: 44,
    heightPx: 44,
    notes: 'Rare high-risk apex lotus (10 000 DING), max 1 per island with cooldown.',
  },
  aura_portal: {
    id: 'aura_portal',
    assetKey: 'procedural_diamond_portal',
    role: 'utility_pickup',
    visualWeight: 1,
    solidBody: false,
    hasWalkableRoof: false,
    shieldableByAura: false,
    widthPx: 68,
    heightPx: 68,
    notes: '5s neon violet diamond shield pickup (protects beams + brazier flames only).',
  },
} as const satisfies Record<string, AssetCatalogEntry>;

export const GROUND_TILE_WEIGHT: Record<GroundTileKind, VisualWeight> = {
  ground_start_gate: ASSET_CATALOG.ground_start_gate.visualWeight,
  ground_start_left_gap: ASSET_CATALOG.ground_start_left_gap.visualWeight,
  ground_mid_ruins: ASSET_CATALOG.ground_mid_ruins.visualWeight,
  ground_end_right_gap: ASSET_CATALOG.ground_end_right_gap.visualWeight,
  bridge: ASSET_CATALOG.bridge.visualWeight,
};

export function getObstacleVisualWeight(kind: ObstacleKind): VisualWeight {
  switch (kind) {
    case 'house_solid':
      return ASSET_CATALOG.house_solid.visualWeight;
    case 'watchtower_solid':
      return ASSET_CATALOG.watchtower_solid.visualWeight;
    case 'archway_passable':
      return ASSET_CATALOG.archway_passable.visualWeight;
    case 'brazier_low':
    case 'brazier_ground':
    case 'brazier_pedestal':
    case 'brazier_parapet':
    case 'brazier_rooftop':
      return 1;
    case 'spiked_gate':
      return 2;
  }
}

export function isSolidHeavyStructure(kind: ObstacleKind): boolean {
  return kind === 'house_solid' || kind === 'watchtower_solid';
}

export function isMajorStructure(kind: ObstacleKind): boolean {
  return kind === 'house_solid' || kind === 'watchtower_solid' || kind === 'archway_passable';
}

export interface ChunkRecipeSpec {
  id: ChunkGroupId;
  intensity: ChunkIntensity;
  minTier: 1 | 2 | 3 | 4;
  maxHeavySolids: number;
  maxMajorStructures: number;
  variants: readonly string[];
  allowGapAfter: 'bridge' | 'open' | 'either';
  roleSummary: string;
}

/**
 * Authoritative library of chunk group recipes governing composition,
 * intensity pacing, structure budgets, and controlled variant recombination.
 */
export const CHUNK_RECIPES: Record<ChunkGroupId, ChunkRecipeSpec> = {
  GATE_WARMUP: {
    id: 'GATE_WARMUP',
    intensity: 'grace',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 0,
    variants: ['standard'],
    allowGapAfter: 'bridge',
    roleSummary: 'Opening ~5.14s safe corridor with gentle sine ribbon & wooden bridge.',
  },
  BREATHER_SANCTUARY: {
    id: 'BREATHER_SANCTUARY',
    intensity: 'calm',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 0,
    variants: ['wave_bridge', 'single_lantern', 'aura_pause'],
    allowGapAfter: 'bridge',
    roleSummary: 'Compact 834px recovery strip + wooden bridge woven sparingly into the flow.',
  },
  RUIN_CHAIN_DUP: {
    id: 'RUIN_CHAIN_DUP',
    intensity: 'rise',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 0,
    variants: ['stagger_wave', 'duo_beats', 'inverted_arc'],
    allowGapAfter: 'either',
    roleSummary: 'Tight 1667px rampart strip with staggered low/pedestal brazier beats.',
  },
  BRIDGE_CROSSING: {
    id: 'BRIDGE_CROSSING',
    intensity: 'rise',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 0,
    variants: ['compact_hop', 'crest_bridge', 'dual_brazier_bridge'],
    allowGapAfter: 'bridge',
    roleSummary: 'Brisk compact strip or brazier run-in opening onto a wooden_bridge span.',
  },
  BRAZIER_RHYTHM: {
    id: 'BRAZIER_RHYTHM',
    intensity: 'rise',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 0,
    variants: ['low_ped_low', 'ped_low_ped', 'duo_shift'],
    allowGapAfter: 'either',
    roleSummary: 'Alternating low_brazier & pedestal_brazier rhythm beats on crisp ground.',
  },
  ARCH_GAUNTLET: {
    id: 'ARCH_GAUNTLET',
    intensity: 'rise',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 1,
    variants: ['standard', 'inverted', 'twin_route'],
    allowGapAfter: 'either',
    roleSummary: 'Passable archway dual route framed by well-spaced braziers.',
  },
  HOUSE_ROOF_ROUTE: {
    id: 'HOUSE_ROOF_ROUTE',
    intensity: 'rise',
    minTier: 1,
    maxHeavySolids: 1,
    maxMajorStructures: 1,
    variants: ['standard', 'inverted', 'roof_crest', 'bridge_exit'],
    allowGapAfter: 'either',
    roleSummary: 'Single long_house with walkable tiled roof line & flanking brazier beat.',
  },
  TOWER_DETOUR: {
    id: 'TOWER_DETOUR',
    intensity: 'peak',
    minTier: 1,
    maxHeavySolids: 1,
    maxMajorStructures: 1,
    variants: ['center_vault', 'offset_early', 'inverted_approach'],
    allowGapAfter: 'either',
    roleSummary: 'Vertical watchtower summit leap with optional flanking brazier & Gold apex.',
  },
  LONG_VOID_GLIDE: {
    id: 'LONG_VOID_GLIDE',
    intensity: 'peak',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 0,
    variants: ['runway_low', 'ped_launch', 'compact_launch'],
    allowGapAfter: 'open',
    roleSummary: 'Punchy launch runway leaping across a wide void_long open gap.',
  },
  AURA_RUSH: {
    id: 'AURA_RUSH',
    intensity: 'peak',
    minTier: 1,
    maxHeavySolids: 0,
    maxMajorStructures: 0,
    variants: ['alternating', 'inverted_rush', 'dense_skim'],
    allowGapAfter: 'either',
    roleSummary: 'Diamond aura shield pickup ahead of a flame-skimming brazier gauntlet.',
  },
  RECOMBINED_MIX: {
    id: 'RECOMBINED_MIX',
    intensity: 'peak',
    minTier: 1,
    maxHeavySolids: 1,
    maxMajorStructures: 2,
    variants: ['house_then_arch', 'arch_then_house', 'arch_then_tower', 'tower_then_arch'],
    allowGapAfter: 'either',
    roleSummary: 'Controlled pair combining 1 archway + 1 heavy structure (long_house OR watchtower).',
  },
};

/** Hard composition invariants enforced by both director and runtime validator */
export const COMPOSITION_BUDGET = {
  MAX_SOLID_HEAVY_PER_ISLAND: 1, // Never long_house + watchtower on same island
  MAX_MAJOR_STRUCTURES_PER_ISLAND: 2, // Never long_house + archway + watchtower triple stack
  MAX_PEAKS_BEFORE_BREATHER: 5, // Keep runs lively; short bridge breather only after extended peak run
  MAX_HEAVY_STREAK: 2, // Prevent relentless back-to-back solid landmark islands
  RECENT_GROUP_WINDOW: 2, // Strict anti-repeat window for chunk group IDs
} as const;
