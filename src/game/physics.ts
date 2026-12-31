import type {
  ArenaId,
  ArenaMeta,
  ArenaObstacle,
  ArrowKind,
  BodyHitPart,
  Difficulty,
  FighterId,
  FighterState,
  HitResult,
  MatchTerrainPreset,
  PowerUpId,
  PowerUpStock,
  TrajectoryPoint,
  Vec2,
} from './types';

export const WORLD_WIDTH = 4600;
export const WORLD_HEIGHT = 900;
export const GRAVITY = 560; // px / s^2
export const WIND_ACCEL_FACTOR = 11.5; // px / s^2 per wind unit (-22..+22)
export const MIN_LAUNCH_SPEED = 240;
export const MAX_LAUNCH_SPEED = 2180;
export const MAX_WIND = 18;
export const FIXED_DT = 1 / 60;

export const JAGU_SPAWN_X = 300;
export const POONAM_SPAWN_X = 4300;
export const TITLE_JAGU_X = 1860;
export const TITLE_POONAM_X = 2740;
export const MAX_HP = 100;

// Bowmasters-style chibi/blocky full-body proportions (total height 232 world px, ~22-25% of game area height):
// - Head:   98px (42.2% of total height, nearly as wide as torso for rewarding headshot target)
// - Torso:  88px (37.9% of total height, blocky trapezoid/rectangle)
// - Limbs:  46px (19.8% of total height, short stubby legs & sandals flush on ground/platform at y = 0)
export const FIGHTER_SPRITE_HEIGHT = 232;
export const FIGHTER_LEG_HEIGHT = 46;
export const FIGHTER_TORSO_HEIGHT = 88;
export const FIGHTER_HEAD_HEIGHT = 98;
export const FIGHTER_HEAD_CENTER_Y = -182;
export const FIGHTER_HEAD_RADIUS = 48;
export const FIGHTER_TORSO_CENTER_Y = -90;
export const FIGHTER_TORSO_HALF_W = 46;
export const FIGHTER_TORSO_HALF_H = 44;
export const FIGHTER_SHOULDER_X = 34;
export const FIGHTER_SHOULDER_Y = -120;
export const FIGHTER_BOW_REACH = 80;
export const FIGHTER_PLATFORM_OFFSET_Y = 8;
export const FIGHTER_GRASS_OFFSET_Y = 2;

/**
 * Vertical lift (in world px above getTerrainHeight) so each fighter's sandals
 * sit cleanly ON TOP of the wooden archery platform (y - 8) at spawn, or on
 * top of the lush grass/water rim highlight (y - 2) when knocked onto terrain.
 */
let activeSpawnJaguX = JAGU_SPAWN_X;
let activeSpawnPoonamX = POONAM_SPAWN_X;
let activeTerrainPreset: MatchTerrainPreset = 'default';

export function setActiveSpawnPlatforms(jaguX: number, poonamX: number): void {
  activeSpawnJaguX = jaguX;
  activeSpawnPoonamX = poonamX;
}

export function setActiveMatchTerrain(
  jaguX: number,
  poonamX: number,
  preset: MatchTerrainPreset = 'default'
): void {
  activeSpawnJaguX = jaguX;
  activeSpawnPoonamX = poonamX;
  activeTerrainPreset = preset;
}

export function getActiveMatchTerrainPreset(): MatchTerrainPreset {
  return activeTerrainPreset;
}

export function getFighterFootOffsetY(x: number, id?: FighterId): number {
  const distJagu = Math.abs(x - activeSpawnJaguX);
  const distPoonam = Math.abs(x - activeSpawnPoonamX);
  const dist =
    id === 'jagu' ? distJagu : id === 'poonam' ? distPoonam : Math.min(distJagu, distPoonam);
  if (dist <= 50) return FIGHTER_PLATFORM_OFFSET_Y;
  if (dist >= 70) return FIGHTER_GRASS_OFFSET_Y;
  const t = (dist - 50) / 20;
  return FIGHTER_PLATFORM_OFFSET_Y + (FIGHTER_GRASS_OFFSET_Y - FIGHTER_PLATFORM_OFFSET_Y) * t;
}

export const POWERUP_ORDER: PowerUpId[] = ['triple', 'heavy', 'fire', 'eagle', 'heal'];
export const ARENA_ORDER: ArenaId[] = [
  'valley',
  'canyon',
  'fortress',
  'neon_volcano',
  'bowmasters_pits',
];

export const ARENA_META: Record<ArenaId, ArenaMeta> = {
  valley: {
    id: 'valley',
    name: 'Bright Rooftop',
    shortDesc: 'Neon skyline · rolling city hills',
    maxWind: 16,
    accent: '#EC4899',
    skyTop: '#4A0E4E',
    skyMid: '#9333EA',
    skyLow: '#EC4899',
    skyBottom: '#F472B6',
    farHill: '#312E81',
    midHill: '#4338CA',
    grassTop: '#06B6D4',
    grassMid: '#0891B2',
    earthTop: '#374151',
    earthMid: '#1F2937',
    earthDeep: '#111827',
  },
  canyon: {
    id: 'canyon',
    name: 'Sunny Park',
    shortDesc: 'Meadow hills · deep green valley',
    maxWind: 20,
    accent: '#10B981',
    skyTop: '#0284C7',
    skyMid: '#38BDF8',
    skyLow: '#BAE6FD',
    skyBottom: '#E0F2FE',
    farHill: '#0D9488',
    midHill: '#14B8A6',
    grassTop: '#22C55E',
    grassMid: '#16A34A',
    earthTop: '#EA580C',
    earthMid: '#C2410C',
    earthDeep: '#7C2D12',
  },
  fortress: {
    id: 'fortress',
    name: 'Twilight Arena',
    shortDesc: 'Night mood · moat & ridge hills',
    maxWind: 18,
    accent: '#8B5CF6',
    skyTop: '#0F172A',
    skyMid: '#1E1B4B',
    skyLow: '#312E81',
    skyBottom: '#4C1D95',
    farHill: '#312E81',
    midHill: '#3730A3',
    grassTop: '#6366F1',
    grassMid: '#4F46E5',
    earthTop: '#581C87',
    earthMid: '#3B0764',
    earthDeep: '#2E1065',
  },
  neon_volcano: {
    id: 'neon_volcano',
    name: 'Neon Volcano',
    shortDesc: 'Volcano ridges · sci-fi basin',
    maxWind: 18,
    accent: '#EC4899',
    skyTop: '#7E1853',
    skyMid: '#BD1B7B',
    skyLow: '#EC4899',
    skyBottom: '#F472B6',
    farHill: '#312E81',
    midHill: '#4338CA',
    grassTop: '#10B981',
    grassMid: '#059669',
    earthTop: '#042F2E',
    earthMid: '#064E3B',
    earthDeep: '#022C22',
  },
  bowmasters_pits: {
    id: 'bowmasters_pits',
    name: 'Valley Pits',
    shortDesc: 'Twin mounds · deep central pit',
    maxWind: 19,
    accent: '#22C55E',
    skyTop: '#0284C7',
    skyMid: '#38BDF8',
    skyLow: '#BAE6FD',
    skyBottom: '#E0F2FE',
    farHill: '#0E7490',
    midHill: '#0D9488',
    grassTop: '#4ADE80',
    grassMid: '#16A34A',
    earthTop: '#B45309',
    earthMid: '#7C2D12',
    earthDeep: '#451A03',
  },
  mountain_road: {
    id: 'mountain_road',
    name: 'Mountain Road',
    shortDesc: 'Steep pass · high canyon ridge',
    maxWind: 21,
    accent: '#F59E0B',
    skyTop: '#1E3A5F',
    skyMid: '#3B6EA5',
    skyLow: '#9EC5E5',
    skyBottom: '#FDE68A',
    farHill: '#475569',
    midHill: '#64748B',
    grassTop: '#94A3B8',
    grassMid: '#475569',
    earthTop: '#7C5840',
    earthMid: '#593A27',
    earthDeep: '#332015',
  },
  desert_dunes: {
    id: 'desert_dunes',
    name: 'Desert Dunes',
    shortDesc: 'Golden dunes · steep sand waves',
    maxWind: 22,
    accent: '#D97706',
    skyTop: '#0E7490',
    skyMid: '#38A3A5',
    skyLow: '#FCD34D',
    skyBottom: '#FDBA74',
    farHill: '#D97706',
    midHill: '#B45309',
    grassTop: '#FDE68A',
    grassMid: '#F59E0B',
    earthTop: '#D97706',
    earthMid: '#9A3412',
    earthDeep: '#5C220A',
  },
};

export function getArenaMeta(arena: ArenaId): ArenaMeta {
  return ARENA_META[arena] ?? ARENA_META.valley;
}

export interface PowerUpMeta {
  id: PowerUpId;
  label: string;
  shortDesc: string;
  keyHint: string;
  accent: string;
  instant?: boolean;
}

export const POWERUP_META: Record<PowerUpId, PowerUpMeta> = {
  triple: {
    id: 'triple',
    label: 'Triple',
    shortDesc: '3 fanned arrows',
    keyHint: '1',
    accent: '#0ea5e9',
  },
  heavy: {
    id: 'heavy',
    label: 'Heavy',
    shortDesc: 'Big damage · steady in wind',
    keyHint: '2',
    accent: '#a855f7',
  },
  fire: {
    id: 'fire',
    label: 'Fire',
    shortDesc: 'Burn bonus · sparks',
    keyHint: '3',
    accent: '#f97316',
  },
  eagle: {
    id: 'eagle',
    label: 'Eagle',
    shortDesc: 'Full trajectory guide',
    keyHint: '4',
    accent: '#eab308',
  },
  heal: {
    id: 'heal',
    label: 'Ladoo',
    shortDesc: 'Restore +26 HP',
    keyHint: '5',
    accent: '#ec4899',
    instant: true,
  },
};

export function createInitialStock(): PowerUpStock {
  return {
    triple: 2,
    heavy: 2,
    fire: 2,
    eagle: 2,
    heal: 2,
  };
}

/**
 * Bowmasters-style undulating hilly terrain profile adapted per arena.
 * Distinct ridges, slopes, dips, and valleys sit between Jagu and Poonam while
 * spawn pads remain smoothly flattened for sturdy platform footing.
 */
export function getTerrainHeight(x: number, arena: ArenaId = 'valley'): number {
  const clampedX = Math.max(-750, Math.min(WORLD_WIDTH + 750, x));
  const norm = clampedX / WORLD_WIDTH; // can extend slightly outside 0..1 on heavy knockback

  const centerDist = Math.abs(norm - 0.5) * 2; // 0 at center, 1 at edges
  const leftPad = Math.exp(-Math.pow((clampedX - activeSpawnJaguX) / 135, 2));
  const rightPad = Math.exp(-Math.pow((clampedX - activeSpawnPoonamX) / 135, 2));
  const padBlend = Math.max(leftPad, rightPad);

  // Smooth fade so outer edges settle safely on knockback
  const innerEnv = Math.min(1, Math.max(0, 1 - Math.max(0, centerDist - 0.92) * 2.5));

  // Per-match Bowmasters central obstacles (Deep Pit / gaddha or Twin Hills / teele)
  // between randomized flat spawn platforms (900px-1500px apart)
  if (activeTerrainPreset === 'deep_pit' || activeTerrainPreset === 'twin_hills') {
    const midX = (activeSpawnJaguX + activeSpawnPoonamX) * 0.5;
    const span = Math.max(600, Math.abs(activeSpawnPoonamX - activeSpawnJaguX));
    const spawnPlatformY = 598;
    const u = (clampedX - midX) / (span * 0.5); // -1 at Jagu, 0 center, +1 at Poonam

    let featureOffset = 0;
    if (activeTerrainPreset === 'deep_pit') {
      // Dramatic V-shaped central pit/valley (gaddha) flanked by slight rim shoulders
      const pit = Math.exp(-Math.pow(u / 0.36, 2)) * 178;
      const westRim = -Math.exp(-Math.pow((u + 0.52) / 0.18, 2)) * 34;
      const eastRim = -Math.exp(-Math.pow((u - 0.52) / 0.18, 2)) * 34;
      featureOffset = pit + westRim + eastRim;
    } else {
      // Bold Bowmasters Twin Hills (teele) with a valley trough right between them
      const westHill = -Math.exp(-Math.pow((u + 0.3) / 0.24, 2)) * 150;
      const eastHill = -Math.exp(-Math.pow((u - 0.3) / 0.24, 2)) * 150;
      const centerDip = Math.exp(-Math.pow(u / 0.16, 2)) * 78;
      featureOffset = westHill + eastHill + centerDip;
    }

    // Force perfectly flat spawn footing around both active archers
    const flatLeft = Math.abs(clampedX - activeSpawnJaguX) <= 88 ? 1 : Math.exp(-Math.pow((Math.abs(clampedX - activeSpawnJaguX) - 88) / 72, 2));
    const flatRight = Math.abs(clampedX - activeSpawnPoonamX) <= 88 ? 1 : Math.exp(-Math.pow((Math.abs(clampedX - activeSpawnPoonamX) - 88) / 72, 2));
    const spawnFlat = Math.max(flatLeft, flatRight);
    const outerRoll = Math.sin(clampedX * 0.0065) * 14 * (1 - spawnFlat);

    return spawnPlatformY + (featureOffset + outerRoll) * (1 - spawnFlat);
  }

  if (arena === 'bowmasters_pits') {
    // Classic Bowmasters-style twin high mounds (teele) flanking a deep V-shaped central pit (gaddha)
    const centerPit = Math.exp(-Math.pow((clampedX - 2300) / 340, 2)) * 168;
    const westMound = -Math.exp(-Math.pow((clampedX - 1650) / 310, 2)) * 138;
    const eastMound = -Math.exp(-Math.pow((clampedX - 2950) / 310, 2)) * 138;
    const ripples = Math.sin(clampedX * 0.0082) * 18;
    const base = 608 + (centerPit + westMound + eastMound + ripples) * (1 - padBlend * 0.92) * innerEnv;
    const targetPadY = 598;
    return base * (1 - padBlend * 0.92) + targetPadY * (padBlend * 0.92);
  }

  if (arena === 'mountain_road') {
    // Dramatic asymmetric mountain pass: deep ravines, towering central ridge crest, cliff perch on right!
    const centerRidge = -Math.exp(-Math.pow((clampedX - 2240) / 480, 2)) * 165;
    const westRavine = Math.exp(-Math.pow((clampedX - 1220) / 420, 2)) * 112;
    const eastRavine = Math.exp(-Math.pow((clampedX - 3280) / 420, 2)) * 102;
    const secondaryHump =
      Math.sin((clampedX - 450) * 0.0052) * 38 + Math.cos(clampedX * 0.011) * 18;
    const base = 612 + (centerRidge + westRavine + eastRavine + secondaryHump) * (0.45 + 0.55 * innerEnv);
    const leftTargetY = 594;
    const rightTargetY = 574;
    return base * (1 - padBlend * 0.88) + (leftPad >= rightPad ? leftTargetY : rightTargetY) * (padBlend * 0.88);
  }

  if (arena === 'desert_dunes') {
    // Sweeping Bowmasters-style golden sand dunes with bold S-curve crests and deep troughs
    const duneBig =
      Math.sin((clampedX - 260) * 0.0046) * 84 +
      Math.sin((clampedX - 80) * 0.0098 + 1.1) * 34;
    const centerCrest = -Math.exp(-Math.pow((clampedX - 2520) / 430, 2)) * 78;
    const dipWave = Math.exp(-Math.pow((clampedX - 1480) / 360, 2)) * 62;
    const base = 626 + (duneBig + centerCrest + dipWave) * (0.5 + 0.5 * innerEnv);
    const leftTargetY = 602;
    const rightTargetY = 588;
    return base * (1 - padBlend * 0.86) + (leftPad >= rightPad ? leftTargetY : rightTargetY) * (padBlend * 0.86);
  }

  if (arena === 'canyon') {
    // Bold meadow hills flanking a deep sunlit central valley
    const valleyDip = Math.cos(centerDist * Math.PI * 0.5) * 92;
    const hills =
      -Math.exp(-Math.pow((clampedX - 1200) / 390, 2)) * 98 -
      Math.exp(-Math.pow((clampedX - 3400) / 390, 2)) * 90 +
      Math.sin(clampedX * 0.0075) * 34 +
      Math.cos(clampedX * 0.0155) * 12;
    const base = 608 + valleyDip + hills * (1 - 0.88 * padBlend) * innerEnv;
    const targetPadY = 600;
    return base * (1 - padBlend * 0.86) + targetPadY * (padBlend * 0.86);
  }

  if (arena === 'fortress') {
    // Castle flanks stepping down into rolling courtyard humps & moat dip
    const moatDip = Math.cos(centerDist * Math.PI * 0.5) * 86;
    const courtyard =
      -Math.exp(-Math.pow((clampedX - 1480) / 360, 2)) * 68 -
      Math.exp(-Math.pow((clampedX - 3120) / 360, 2)) * 72 +
      Math.sin(clampedX * 0.0068) * 30;
    const base = 624 + moatDip + courtyard * (1 - 0.88 * padBlend) * innerEnv;
    const targetPadY = 606;
    return base * (1 - padBlend * 0.86) + targetPadY * (padBlend * 0.86);
  }

  if (arena === 'neon_volcano') {
    // Twin glowing volcanic ridges rising above a central crater basin
    const basinDip = Math.cos(centerDist * Math.PI * 0.5) * 92;
    const twinRidges =
      -Math.exp(-Math.pow((clampedX - 1350) / 360, 2)) * 124 -
      Math.exp(-Math.pow((clampedX - 3250) / 360, 2)) * 120 +
      Math.sin(clampedX * 0.0095) * 28;
    const base = 622 + basinDip + twinRidges * (1 - 0.86 * padBlend) * innerEnv;
    const targetPadY = 608;
    return base * (1 - padBlend * 0.84) + targetPadY * (padBlend * 0.84);
  }

  // Bright Rooftop (valley) — rolling skyline hills & deep center dip (center > spawn Y)
  const valleyDip = Math.cos(centerDist * Math.PI * 0.5) * 98;
  const rolling =
    -Math.exp(-Math.pow((clampedX - 1280) / 370, 2)) * 88 -
    Math.exp(-Math.pow((clampedX - 3320) / 370, 2)) * 84 +
    Math.sin(clampedX * 0.0072) * 34 +
    Math.sin(clampedX * 0.014 + 1.1) * 14;
  const base = 624 + valleyDip + rolling * (1 - 0.86 * padBlend) * innerEnv;
  const targetPadY = 608;
  return base * (1 - padBlend * 0.84) + targetPadY * (padBlend * 0.84);
}

/**
 * Derivative dy/dx of the terrain height (canvas Y-down: positive = sloping downhill rightwards).
 */
export function getTerrainSlope(x: number, arena: ArenaId = 'valley'): number {
  const dx = 12;
  return (getTerrainHeight(x + dx, arena) - getTerrainHeight(x - dx, arena)) / (dx * 2);
}

/**
 * Clamped slope angle in radians for grounding contact shadows and knockback sliding tilt.
 */
export function getTerrainSlopeAngle(x: number, arena: ArenaId = 'valley'): number {
  return Math.max(-0.55, Math.min(0.55, Math.atan(getTerrainSlope(x, arena))));
}

/**
 * Returns solid mid-field obstacles for each arena (used by physics, preview dots, bot AI, and renderer).
 */
export function getArenaObstacles(arena: ArenaId = 'valley'): ArenaObstacle[] {
  const midX = WORLD_WIDTH * 0.5;
  if (arena === 'canyon') {
    const groundY = getTerrainHeight(midX, arena);
    const h = 290;
    const w = 96;
    return [
      {
        id: 'canyon_pillar',
        x: midX - w * 0.5,
        y: groundY - h + 16,
        w,
        h,
        kind: 'pillar',
        label: 'Sandstone Pillar',
      },
    ];
  }
  if (arena === 'fortress') {
    const groundY = getTerrainHeight(midX, arena);
    const h = 235;
    const w = 116;
    return [
      {
        id: 'fortress_wall',
        x: midX - w * 0.5,
        y: groundY - h + 16,
        w,
        h,
        kind: 'wall',
        label: 'Watch Wall',
      },
    ];
  }
  if (arena === 'neon_volcano') {
    const groundY = getTerrainHeight(midX, arena);
    const h = 180;
    const w = 120;
    return [
      {
        id: 'neon_dome',
        x: midX - w * 0.5,
        y: groundY - h + 14,
        w,
        h,
        kind: 'wall',
        label: 'Sci-Fi Dome',
      },
    ];
  }
  return [];
}

/**
 * Segment-vs-AABB intersection check so high-speed arrows never tunnel through arena pillars/walls.
 */
export function checkArrowHitObstacle(
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  obstacles: readonly ArenaObstacle[]
): { hit: boolean; obstacle: ArenaObstacle | null; impactX: number; impactY: number } {
  for (const obs of obstacles) {
    const minX = obs.x;
    const maxX = obs.x + obs.w;
    const minY = obs.y;
    const maxY = obs.y + obs.h;

    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = prevX + (currX - prevX) * t;
      const sy = prevY + (currY - prevY) * t;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
        return { hit: true, obstacle: obs, impactX: sx, impactY: sy };
      }
    }
  }
  return { hit: false, obstacle: null, impactX: currX, impactY: currY };
}

/**
 * Character anatomical centers for both drawing and collision checks.
 */
export function getFighterBowOrigin(
  f: Pick<FighterState, 'x' | 'y' | 'facing' | 'aimAngle' | 'knockOffset'> & Partial<Pick<FighterState, 'id'>>
): Vec2 {
  const cx = f.x + f.knockOffset;
  const footY = f.y - getFighterFootOffsetY(cx, f.id);
  const shoulderX = cx + f.facing * FIGHTER_SHOULDER_X;
  const shoulderY = footY + FIGHTER_SHOULDER_Y;
  return {
    x: shoulderX + Math.cos(f.aimAngle) * FIGHTER_BOW_REACH * f.facing,
    y: shoulderY - Math.sin(f.aimAngle) * FIGHTER_BOW_REACH,
  };
}

export function getFighterHitboxes(
  f: Pick<FighterState, 'x' | 'y' | 'knockOffset'> & Partial<Pick<FighterState, 'id'>>
) {
  const cx = f.x + f.knockOffset;
  const footY = f.y - getFighterFootOffsetY(cx, f.id);
  return {
    head: { x: cx, y: footY + FIGHTER_HEAD_CENTER_Y, r: FIGHTER_HEAD_RADIUS },
    body: {
      x: cx,
      y: footY + FIGHTER_TORSO_CENTER_Y,
      rx: FIGHTER_TORSO_HALF_W,
      ry: FIGHTER_TORSO_HALF_H,
    },
  };
}

export function getLaunchSpeed(power: number): number {
  const clamped = Math.max(0.15, Math.min(1, power));
  return MIN_LAUNCH_SPEED + (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED) * clamped;
}

export function getLaunchVelocity(facing: 1 | -1, angleRad: number, power: number): Vec2 {
  const speed = getLaunchSpeed(power);
  return {
    x: Math.cos(angleRad) * speed * facing,
    y: -Math.sin(angleRad) * speed,
  };
}

export function getWindMultiplier(kind: ArrowKind): number {
  switch (kind) {
    case 'heavy':
      return 0.35;
    case 'eagle':
      return 0.9;
    default:
      return 1;
  }
}

export interface StepArrowState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

/**
 * Single deterministic physics step shared identically by live arrow flight
 * AND the aiming trajectory preview so the dotted line always matches reality.
 */
export function stepArrowPhysics(
  state: StepArrowState,
  wind: number,
  kind: ArrowKind,
  dt: number
): StepArrowState {
  const windMult = getWindMultiplier(kind);
  const ax = wind * WIND_ACCEL_FACTOR * windMult;
  const ay = GRAVITY;

  const nvx = state.vx + ax * dt;
  const nvy = state.vy + ay * dt;
  const nx = state.x + (state.vx + nvx) * 0.5 * dt;
  const ny = state.y + (state.vy + nvy) * 0.5 * dt;
  const angle = Math.atan2(nvy, nvx);

  return { x: nx, y: ny, vx: nvx, vy: nvy, angle };
}

/**
 * Generate physics-accurate preview dots using the exact same integrator & obstacle stopping.
 */
export function predictTrajectory(
  origin: Vec2,
  facing: 1 | -1,
  angleRad: number,
  power: number,
  wind: number,
  kind: ArrowKind,
  maxSteps: number,
  arena: ArenaId = 'valley'
): TrajectoryPoint[] {
  const vel = getLaunchVelocity(facing, angleRad, power);
  const obstacles = getArenaObstacles(arena);
  let state: StepArrowState = {
    x: origin.x,
    y: origin.y,
    vx: vel.x,
    vy: vel.y,
    angle: Math.atan2(vel.y, vel.x),
  };

  const points: TrajectoryPoint[] = [{ x: state.x, y: state.y, t: 0 }];
  const subSteps = 2;
  const stepDt = FIXED_DT / subSteps;
  const dotInterval = 3;

  for (let i = 1; i <= maxSteps * dotInterval; i++) {
    const prevX = state.x;
    const prevY = state.y;
    for (let s = 0; s < subSteps; s++) {
      state = stepArrowPhysics(state, wind, kind, stepDt);
    }
    if (obstacles.length && checkArrowHitObstacle(prevX, prevY, state.x, state.y, obstacles).hit) {
      points.push({ x: state.x, y: state.y, t: i * FIXED_DT });
      break;
    }
    if (i % dotInterval === 0) {
      points.push({ x: state.x, y: state.y, t: i * FIXED_DT });
    }
    if (state.x < -80 || state.x > WORLD_WIDTH + 80 || state.y > getTerrainHeight(state.x, arena) + 4) {
      break;
    }
  }
  return points;
}

export const BODY_PART_DAMAGE_MULTIPLIERS: Record<BodyHitPart, number> = {
  head: 2.0,
  torso: 1.0,
  arm: 0.75,
  leg: 0.75,
};

export function calculateArrowDamage(
  kind: ArrowKind,
  zone: 'head' | 'body',
  bodyPart?: BodyHitPart
): { damage: number; burnBonus: number } {
  const part: BodyHitPart = bodyPart ?? (zone === 'head' ? 'head' : 'torso');
  const mult = BODY_PART_DAMAGE_MULTIPLIERS[part];
  let base = 23;
  let baseBurn = 0;
  switch (kind) {
    case 'triple':
      base = 14;
      break;
    case 'heavy':
      base = 35;
      break;
    case 'fire':
      base = 26;
      baseBurn = part === 'head' ? 14 : 11;
      break;
    case 'eagle':
      base = 29;
      break;
    case 'normal':
    default:
      base = 23;
      break;
  }
  const burnBonus = baseBurn > 0 ? Math.max(1, Math.round(baseBurn * (part === 'head' ? 1 : mult))) : 0;
  return {
    damage: Math.max(1, Math.round(base * mult)),
    burnBonus,
  };
}

function distSqToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export function checkArrowHitFighter(
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  fighter: Pick<FighterState, 'x' | 'y' | 'knockOffset'> & Partial<Pick<FighterState, 'facing'>>,
  kind: ArrowKind
): HitResult {
  const boxes = getFighterHitboxes(fighter);
  const arrowPad = kind === 'heavy' ? 10 : 5;
  const facing = fighter.facing ?? 1;

  // 1. Head circle (2x headshot multiplier)
  const headR = boxes.head.r + arrowPad;
  if (distSqToSegment(boxes.head.x, boxes.head.y, prevX, prevY, currX, currY) <= headR * headR) {
    const { damage, burnBonus } = calculateArrowDamage(kind, 'head', 'head');
    return {
      hit: true,
      zone: 'head',
      bodyPart: 'head',
      damage,
      burnBonus,
      impactX: currX,
      impactY: currY,
    };
  }

  // 2. Blocky torso / upper-corner arm / stubby leg swept checks matched to exact chibi proportions
  const footY = fighter.y - getFighterFootOffsetY(boxes.body.x);
  const torsoTopY = -FIGHTER_LEG_HEIGHT - FIGHTER_TORSO_HEIGHT;
  const torsoBotY = -FIGHTER_LEG_HEIGHT;

  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const sx = prevX + (currX - prevX) * t;
    const sy = prevY + (currY - prevY) * t;
    const relX = (sx - boxes.body.x) * facing;
    const relY = sy - footY;

    // Extended bow arm region anchored at upper torso corner (0.75x limb multiplier)
    const armCenterX = boxes.body.x + facing * (FIGHTER_SHOULDER_X + 20);
    const armCenterY = footY + FIGHTER_SHOULDER_Y;
    if (Math.abs(sx - armCenterX) <= 28 + arrowPad && Math.abs(sy - armCenterY) <= 18 + arrowPad) {
      const { damage, burnBonus } = calculateArrowDamage(kind, 'body', 'arm');
      return {
        hit: true,
        zone: 'body',
        bodyPart: 'arm',
        damage,
        burnBonus,
        impactX: sx,
        impactY: sy,
      };
    }

    // Blocky trapezoid/rectangle torso hitbox (1x torso, 0.75x outer shoulder/arm)
    if (
      Math.abs(sx - boxes.body.x) <= boxes.body.rx + arrowPad &&
      relY >= torsoTopY - arrowPad &&
      relY <= torsoBotY + arrowPad
    ) {
      const bodyPart = relX >= 22 && relY >= torsoTopY && relY < torsoTopY + 52 ? 'arm' : 'torso';
      const { damage, burnBonus } = calculateArrowDamage(kind, 'body', bodyPart);
      return {
        hit: true,
        zone: 'body',
        bodyPart,
        damage,
        burnBonus,
        impactX: sx,
        impactY: sy,
      };
    }

    // Stubby legs & sandals hitbox (0.75x limb multiplier)
    if (Math.abs(relX) <= 38 + arrowPad && relY > torsoBotY && relY <= 2) {
      const { damage, burnBonus } = calculateArrowDamage(kind, 'body', 'leg');
      return {
        hit: true,
        zone: 'body',
        bodyPart: 'leg',
        damage,
        burnBonus,
        impactX: sx,
        impactY: sy,
      };
    }
  }

  return {
    hit: false,
    zone: 'none',
    damage: 0,
    burnBonus: 0,
    impactX: currX,
    impactY: currY,
  };
}

export function checkArrowHitBalloon(
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  bx: number,
  by: number,
  radius: number
): boolean {
  const r = radius + 10;
  return distSqToSegment(bx, by, prevX, prevY, currX, currY) <= r * r;
}

export function rollWind(
  previousWind?: number,
  rng: () => number = Math.random,
  maxWind: number = MAX_WIND
): number {
  const limit = Math.max(4, Math.min(24, maxWind));
  let wind = Math.round((rng() * 2 - 1) * limit);
  if (previousWind !== undefined && Math.abs(wind - previousWind) < 3) {
    wind = wind >= 0 ? Math.min(limit, wind + 5) : Math.max(-limit, wind - 5);
  }
  return Math.max(-limit, Math.min(limit, wind));
}

export function applyHeal(currentHp: number, maxHp: number, amount = 26): number {
  return Math.min(maxHp, currentHp + amount);
}

export function applyDamage(currentHp: number, amount: number): number {
  return Math.max(0, Math.round(currentHp - amount));
}

export function checkWinner(jaguHp: number, poonamHp: number): FighterId | null {
  if (jaguHp <= 0 && poonamHp <= 0) return 'jagu';
  if (poonamHp <= 0) return 'jagu';
  if (jaguHp <= 0) return 'poonam';
  return null;
}

export function createFighter(id: FighterId, arena: ArenaId = 'valley'): FighterState {
  const isJagu = id === 'jagu';
  const x = isJagu ? JAGU_SPAWN_X : POONAM_SPAWN_X;
  return {
    id,
    name: isJagu ? 'Blaze' : 'Nova',
    x,
    y: getTerrainHeight(x, arena),
    facing: isJagu ? 1 : -1,
    hp: MAX_HP,
    maxHp: MAX_HP,
    ghostHp: MAX_HP,
    ghostHoldTimer: 0,
    aimAngle: 0.62,
    aimPower: 0.68,
    expression: 'idle',
    expressionTimer: 0,
    hitFlash: 0,
    squashX: 1,
    squashY: 1,
    recoil: 0,
    hitCount: 0,
    headshotCount: 0,
    burnFlash: 0,
    breathPhase: isJagu ? 0 : Math.PI * 0.7,
    knockOffset: 0,
    knockVel: 0,
    koAngle: 0,
    koVel: 0,
    emote: '',
    emoteTimer: 0,
  };
}

export interface BotShotSolution {
  angleRad: number;
  power: number;
  predictedError: number;
}

/**
 * Deterministic ballistic solver for smart bots (Easy / Hard / Pro).
 * Accurately integrates gravity, wind, arrow wind-resistance, arena obstacles,
 * and permanent knockback positions so shots always launch from the real spot.
 */
export function solveBotShot(
  shooter: Pick<FighterState, 'x' | 'y' | 'facing' | 'knockOffset'>,
  target: Pick<FighterState, 'x' | 'y' | 'knockOffset'>,
  wind: number,
  difficulty: Difficulty,
  round: number,
  kind: ArrowKind = 'normal',
  rng: () => number = Math.random,
  arena: ArenaId = 'valley',
  aimForHead?: boolean
): BotShotSolution {
  const targetHead =
    aimForHead ?? (difficulty === 'pro' ? true : difficulty === 'hard' ? round >= 2 : false);
  const targetCenterX = target.x + target.knockOffset;
  const targetFootY = target.y - getFighterFootOffsetY(targetCenterX);
  const targetCenterY = targetHead
    ? targetFootY + FIGHTER_HEAD_CENTER_Y
    : targetFootY + FIGHTER_TORSO_CENTER_Y;
  const obstacles = getArenaObstacles(arena);
  const shooterX = shooter.x + shooter.knockOffset;
  const dist = Math.abs(targetCenterX - shooterX);

  let bestAngle = 0.82;
  let bestPower = 0.78;
  let bestError = Infinity;

  const evalShot = (angleRad: number, p: number, dt: number, maxSteps: number) => {
    const origin = getFighterBowOrigin({ ...shooter, aimAngle: angleRad });
    const vel = getLaunchVelocity(shooter.facing, angleRad, p);
    let state: StepArrowState = {
      x: origin.x,
      y: origin.y,
      vx: vel.x,
      vy: vel.y,
      angle: Math.atan2(vel.y, vel.x),
    };
    let closest = Infinity;
    for (let i = 0; i < maxSteps; i++) {
      const prevX = state.x;
      const prevY = state.y;
      state = stepArrowPhysics(state, wind, kind, dt);
      if (obstacles.length && checkArrowHitObstacle(prevX, prevY, state.x, state.y, obstacles).hit) {
        return Infinity;
      }
      const d = Math.hypot(state.x - targetCenterX, state.y - targetCenterY);
      if (d < closest) closest = d;
      if (state.y > getTerrainHeight(state.x, arena) + 12 || state.x < -820 || state.x > WORLD_WIDTH + 820) {
        break;
      }
    }
    return closest;
  };

  // Coarse sweep covering close knocked-in targets through max-range knocked-back duels + high lobs
  const minAngleDeg = obstacles.length ? 36 : dist < 1200 ? 18 : 26;
  const maxAngleDeg = 76;
  for (let deg = minAngleDeg; deg <= maxAngleDeg; deg += difficulty === 'pro' ? 2 : 3) {
    const angleRad = (deg * Math.PI) / 180;
    for (let p = 0.3; p <= 1.0; p += difficulty === 'pro' ? 0.025 : 0.03) {
      const closest = evalShot(angleRad, p, 0.026, 380);
      if (closest < bestError) {
        bestError = closest;
        bestAngle = angleRad;
        bestPower = p;
      }
    }
  }

  // Fine ballistic refinement around best candidate
  const angleRange = difficulty === 'pro' ? 0.055 : 0.05;
  const angleStep = difficulty === 'pro' ? 0.005 : 0.009;
  const powerRange = difficulty === 'pro' ? 0.036 : 0.032;
  const powerStep = difficulty === 'pro' ? 0.004 : 0.007;

  for (let da = -angleRange; da <= angleRange; da += angleStep) {
    const angleRad = Math.max(0.18, Math.min(1.36, bestAngle + da));
    for (let dp = -powerRange; dp <= powerRange; dp += powerStep) {
      const p = Math.max(0.2, Math.min(1.0, bestPower + dp));
      const closest = evalShot(angleRad, p, 0.018, 480);
      if (closest < bestError) {
        bestError = closest;
        bestAngle = angleRad;
        bestPower = p;
      }
    }
  }

  // Eagle eye arrow sharpens bot lock-on precision even further
  const eagleFactor = kind === 'eagle' ? 0.55 : 1.0;
  const rampFactor =
    difficulty === 'pro'
      ? Math.max(0.55, 1 - (round - 1) * 0.1)
      : difficulty === 'hard'
      ? Math.max(0.45, 1 - (round - 1) * 0.12)
      : Math.max(0.52, 1 - (round - 1) * 0.08);

  const baseAngleNoise =
    difficulty === 'pro' || difficulty === 'hard'
      ? 0.015
      : 0.18;
  const basePowerNoise =
    difficulty === 'pro' || difficulty === 'hard'
      ? 0.01
      : 0.12;

  const angleJitter = (rng() * 2 - 1) * baseAngleNoise * rampFactor * eagleFactor;
  const powerJitter = (rng() * 2 - 1) * basePowerNoise * rampFactor * eagleFactor;

  return {
    angleRad: Math.max(0.18, Math.min(1.36, bestAngle + angleJitter)),
    power: Math.max(0.22, Math.min(1.0, bestPower + powerJitter)),
    predictedError: bestError,
  };
}

export function computeSlingshotAim(
  dragStart: Vec2,
  dragCurrent: Vec2,
  facing: 1 | -1,
  maxDragPx = 185
): { angleRad: number; power: number } | null {
  const pullX = dragStart.x - dragCurrent.x;
  const pullY = dragStart.y - dragCurrent.y;
  const dist = Math.hypot(pullX, pullY);
  if (dist < 14) return null;

  const horizontal = pullX * facing;
  const safeH = Math.max(12, horizontal);
  const vertical = -pullY;

  const rawAngle = Math.atan2(vertical, safeH);
  const angleRad = Math.max(-0.08, Math.min(1.35, rawAngle));
  const denom = Math.max(80, maxDragPx);
  const power = Math.max(0.18, Math.min(1.0, dist / denom));

  return { angleRad, power };
}

export function computeFinalScore(params: {
  winner: FighterId | null;
  damageDealt: number;
  headshots: number;
  balloonsPopped: number;
  hpRemaining: number;
  rounds: number;
}): number {
  const winBonus = params.winner === 'jagu' ? 400 : 0;
  const roundBonus = params.winner === 'jagu' ? Math.max(0, 10 - params.rounds) * 35 : 0;
  return Math.round(
    winBonus +
      roundBonus +
      params.damageDealt * 4 +
      params.headshots * 120 +
      params.balloonsPopped * 75 +
      params.hpRemaining * 5
  );
}
