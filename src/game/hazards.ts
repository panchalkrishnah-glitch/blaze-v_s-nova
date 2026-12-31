import { getTerrainHeight, WORLD_WIDTH } from './physics';
import type { ArenaId, ArrowEntity } from './types';

export type GeyserPhaseState = 'dormant' | 'warning' | 'erupting';

export interface LavaGeyser {
  id: string;
  x: number;
  baseY: number;
  width: number;
  maxHeight: number;
  cycleDuration: number;
  warningStart: number;
  eruptStart: number;
  eruptEnd: number;
  phase: number;
  state: GeyserPhaseState;
  currentHeight: number;
  intensity: number; // 0..1 visual intensity (warning glow or eruption strength)
}

export interface SandTornado {
  x: number;
  y: number;
  baseX: number;
  driftRange: number;
  driftSpeed: number;
  phase: number;
  height: number;
  baseWidth: number;
  topWidth: number;
  swirlDir: 1 | -1;
}

export interface WoodCrate {
  id: string;
  x: number; // left x
  y: number; // top y
  w: number;
  h: number;
  intact: boolean;
  variant: 0 | 1 | 2;
}

export interface CrateDebris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  w: number;
  h: number;
  color: string;
  shade: string;
  life: number;
  maxLife: number;
}

export interface RooftopGust {
  timer: number;
  maxTimer: number;
  dir: 1 | -1;
  strength: number;
}

export interface ArenaHazardState {
  arena: ArenaId;
  geysers: LavaGeyser[];
  tornado: SandTornado | null;
  crates: WoodCrate[];
  crateDebris: CrateDebris[];
  gust: RooftopGust | null;
  turnCounter: number;
}

export const GEYSER_IGNITE_BONUS_DAMAGE = 12;
export const GEYSER_UPWARD_DEFLECT_VY = 148;
export const TORNADO_LIFT_ACCEL_Y = 420;
export const TORNADO_SWIRL_ACCEL_X = 240;
export const TORNADO_MAX_LIFT_DELTA = 175;
export const ROOFTOP_GUST_INTERVAL_TURNS = 2;

export function createArenaHazards(arena: ArenaId): ArenaHazardState {
  const state: ArenaHazardState = {
    arena,
    geysers: [],
    tornado: null,
    crates: [],
    crateDebris: [],
    gust: null,
    turnCounter: 0,
  };

  if (arena === 'neon_volcano') {
    const positions: Array<{ id: string; x: number; phase: number }> = [
      { id: 'volcano_geyser_w', x: 1760, phase: 4.5 }, // starts near warning/erupt so visible right away
      { id: 'volcano_geyser_e', x: 2840, phase: 0.4 },
    ];
    state.geysers = positions.map((p) => {
      const g: LavaGeyser = {
        id: p.id,
        x: p.x,
        baseY: getTerrainHeight(p.x, 'neon_volcano') + 6,
        width: 78,
        maxHeight: 380,
        cycleDuration: 8.2,
        warningStart: 3.1,
        eruptStart: 4.8,
        eruptEnd: 7.3,
        phase: p.phase,
        state: 'dormant',
        currentHeight: 0,
        intensity: 0,
      };
      syncGeyserDerivedState(g);
      return g;
    });
  } else if (arena === 'desert_dunes') {
    const baseX = WORLD_WIDTH * 0.5;
    state.tornado = {
      x: baseX,
      y: getTerrainHeight(baseX, 'desert_dunes') + 4,
      baseX,
      driftRange: 620,
      driftSpeed: 0.24,
      phase: 0.35,
      height: 365,
      baseWidth: 62,
      topWidth: 144,
      swirlDir: 1,
    };
  } else if (arena === 'valley') {
    state.crates = createRooftopCrates();
  }

  return state;
}

function createRooftopCrates(): WoodCrate[] {
  const midX = WORLD_WIDTH * 0.5;
  const w = 68;
  const h = 64;
  const gap = 6;
  const baseXs = [midX - w - gap - w * 0.5, midX - w * 0.5, midX + w * 0.5 + gap];

  const baseCrates: WoodCrate[] = baseXs.map((x, idx) => {
    const cx = x + w * 0.5;
    const groundY = getTerrainHeight(cx, 'valley');
    return {
      id: `crate_b_${idx}`,
      x,
      y: groundY - h + 6,
      w,
      h,
      intact: true,
      variant: (idx % 3) as 0 | 1 | 2,
    };
  });

  const topCrates: WoodCrate[] = [0, 1].map((idx) => {
    const left = baseCrates[idx];
    const right = baseCrates[idx + 1];
    const x = (left.x + right.x) * 0.5;
    const supportY = Math.min(left.y, right.y);
    return {
      id: `crate_t_${idx}`,
      x,
      y: supportY - h + 1,
      w,
      h,
      intact: true,
      variant: ((idx + 1) % 3) as 0 | 1 | 2,
    };
  });

  return [...baseCrates, ...topCrates];
}

function syncGeyserDerivedState(g: LavaGeyser): void {
  const t = ((g.phase % g.cycleDuration) + g.cycleDuration) % g.cycleDuration;
  if (t < g.warningStart) {
    g.state = 'dormant';
    g.currentHeight = 0;
    g.intensity = 0.12 + 0.08 * Math.sin(t * 3.1);
  } else if (t < g.eruptStart) {
    g.state = 'warning';
    const progress = (t - g.warningStart) / (g.eruptStart - g.warningStart);
    g.currentHeight = progress * 34;
    g.intensity = 0.35 + progress * 0.65;
  } else if (t < g.eruptEnd) {
    g.state = 'erupting';
    const progress = (t - g.eruptStart) / (g.eruptEnd - g.eruptStart);
    const rise = Math.min(1, progress / 0.16);
    const fall = Math.min(1, (1 - progress) / 0.18);
    const env = Math.min(rise, fall);
    const pulse = 0.92 + 0.08 * Math.sin(t * 22);
    g.currentHeight = g.maxHeight * env * pulse;
    g.intensity = env;
  } else {
    g.state = 'dormant';
    const cool = 1 - (t - g.eruptEnd) / (g.cycleDuration - g.eruptEnd);
    g.currentHeight = cool * 18;
    g.intensity = Math.max(0.1, cool * 0.32);
  }
}

export function stepArenaHazards(hazards: ArenaHazardState, dt: number): void {
  const safeDt = Math.max(0, Math.min(dt, 0.1));

  for (const g of hazards.geysers) {
    g.phase = (g.phase + safeDt) % g.cycleDuration;
    syncGeyserDerivedState(g);
  }

  if (hazards.tornado) {
    const t = hazards.tornado;
    t.phase += safeDt;
    const prevX = t.x;
    t.x = t.baseX + Math.sin(t.phase * t.driftSpeed) * t.driftRange;
    t.swirlDir = t.x >= prevX ? 1 : -1;
    t.y = getTerrainHeight(t.x, 'desert_dunes') + 4;
  }

  if (hazards.gust) {
    hazards.gust.timer -= safeDt;
    if (hazards.gust.timer <= 0) {
      hazards.gust = null;
    }
  }

  // Step flying wood crate debris pieces with gravity and fade
  for (let i = hazards.crateDebris.length - 1; i >= 0; i--) {
    const p = hazards.crateDebris[i];
    p.life -= safeDt;
    if (p.life <= 0) {
      hazards.crateDebris.splice(i, 1);
      continue;
    }
    p.vy += 640 * safeDt;
    p.x += p.vx * safeDt;
    p.y += p.vy * safeDt;
    p.angle += p.vAngle * safeDt;
    const gy = getTerrainHeight(p.x, hazards.arena);
    if (p.y > gy - 3) {
      p.y = gy - 3;
      p.vy *= -0.34;
      p.vx *= 0.68;
      p.vAngle *= 0.65;
    }
  }
}

/**
 * Checks if a moving arrow segment intersects an actively erupting lava geyser.
 * Returns the first erupting geyser that has not already ignited this arrow.
 */
export function checkArrowGeyserInteraction(
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  arrow: Pick<ArrowEntity, 'geyserHitIds'>,
  geysers: readonly LavaGeyser[]
): { hit: boolean; geyser: LavaGeyser | null; impactX: number; impactY: number } {
  for (const g of geysers) {
    if (g.state !== 'erupting' || g.currentHeight < 48) continue;
    if (arrow.geyserHitIds?.includes(g.id)) continue;

    const halfW = g.width * 0.56;
    const minX = g.x - halfW;
    const maxX = g.x + halfW;
    const maxY = g.baseY;
    const minY = g.baseY - g.currentHeight;

    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const s = i / steps;
      const sx = prevX + (currX - prevX) * s;
      const sy = prevY + (currY - prevY) * s;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
        return { hit: true, geyser: g, impactX: sx, impactY: sy };
      }
    }
  }
  return { hit: false, geyser: null, impactX: currX, impactY: currY };
}

/**
 * Applies geyser ignition & gentle upward deflection to an arrow.
 */
export function igniteArrowFromGeyser(arrow: ArrowEntity, geyserId: string): void {
  arrow.ignitedByGeyser = true;
  if (!arrow.geyserHitIds) {
    arrow.geyserHitIds = [];
  }
  arrow.geyserHitIds.push(geyserId);
  arrow.vy -= GEYSER_UPWARD_DEFLECT_VY;
  arrow.angle = Math.atan2(arrow.vy, arrow.vx);
}

/**
 * Tests if an arrow lies within the funnel cone of the Desert Dunes mini sand tornado
 * and applies smooth lift & horizontal swirl curvature.
 */
export function applyTornadoInfluence(
  arrow: ArrowEntity,
  tornado: SandTornado | null,
  dt: number
): { inside: boolean; justEntered: boolean } {
  if (!tornado) return { inside: false, justEntered: false };

  const relY = tornado.y - arrow.y; // height above ground
  if (relY < 0 || relY > tornado.height) return { inside: false, justEntered: false };

  const heightRatio = relY / tornado.height;
  const coneWidth = tornado.baseWidth + (tornado.topWidth - tornado.baseWidth) * heightRatio;
  const dx = arrow.x - tornado.x;
  if (Math.abs(dx) > coneWidth * 0.58) return { inside: false, justEntered: false };

  const justEntered = !arrow.tornadoTouched;
  arrow.tornadoTouched = true;

  const strength = 0.65 + 0.35 * (1 - Math.abs(dx) / (coneWidth * 0.58));
  const appliedLift = arrow.tornadoLiftApplied ?? 0;
  if (appliedLift < TORNADO_MAX_LIFT_DELTA) {
    const liftStep = Math.min(TORNADO_LIFT_ACCEL_Y * strength * dt, TORNADO_MAX_LIFT_DELTA - appliedLift);
    arrow.vy -= liftStep;
    arrow.tornadoLiftApplied = appliedLift + liftStep;
  }

  // Subtle horizontal swirl curve matching the visible funnel spin
  const swirlForce =
    tornado.swirlDir * TORNADO_SWIRL_ACCEL_X * 0.45 +
    Math.sin(tornado.phase * 4.2 + heightRatio * 3.1) * TORNADO_SWIRL_ACCEL_X * 0.55;
  arrow.vx += swirlForce * strength * dt;
  arrow.angle = Math.atan2(arrow.vy, arrow.vx);

  return { inside: true, justEntered };
}

/**
 * Segment-vs-AABB collision against intact Bright Rooftop wooden crates.
 */
export function checkArrowHitCrate(
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  crates: readonly WoodCrate[]
): { hit: boolean; crate: WoodCrate | null; impactX: number; impactY: number } {
  for (const c of crates) {
    if (!c.intact) continue;
    const minX = c.x;
    const maxX = c.x + c.w;
    const minY = c.y;
    const maxY = c.y + c.h;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const s = i / steps;
      const sx = prevX + (currX - prevX) * s;
      const sy = prevY + (currY - prevY) * s;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
        return { hit: true, crate: c, impactX: sx, impactY: sy };
      }
    }
  }
  return { hit: false, crate: null, impactX: currX, impactY: currY };
}

/**
 * Marks a crate broken and returns flying wooden plank/splinter debris particles.
 */
export function shatterWoodCrate(
  crate: WoodCrate,
  arrowVx: number,
  arrowVy: number,
  rng: () => number = Math.random
): CrateDebris[] {
  crate.intact = false;
  const cx = crate.x + crate.w * 0.5;
  const cy = crate.y + crate.h * 0.5;
  const dirX = Math.sign(arrowVx) || 1;
  const speedBias = Math.min(220, Math.abs(arrowVx) * 0.22);
  const colors = ['#D99A5B', '#C48141', '#E3AE73', '#B06E35'];
  const shades = ['#7C4A21', '#643916', '#8C5324', '#522E10'];
  const pieces: CrateDebris[] = [];

  for (let i = 0; i < 14; i++) {
    const isPlank = i < 7;
    const colorIdx = i % colors.length;
    const spreadX = (rng() - 0.38) * 340 + dirX * speedBias;
    const spreadY = -120 - rng() * 310 + Math.min(80, Math.abs(arrowVy) * 0.08);
    pieces.push({
      x: cx + (rng() - 0.5) * crate.w * 0.72,
      y: cy + (rng() - 0.5) * crate.h * 0.72,
      vx: spreadX,
      vy: spreadY,
      angle: rng() * Math.PI * 2,
      vAngle: (rng() - 0.5) * 14,
      w: isPlank ? 22 + rng() * 14 : 7 + rng() * 8,
      h: isPlank ? 7 + rng() * 4 : 4 + rng() * 4,
      color: colors[colorIdx],
      shade: shades[colorIdx],
      life: 1.05 + rng() * 0.45,
      maxLife: 1.5,
    });
  }
  return pieces;
}

/**
 * Reverses rooftop wind direction every 2 turns with a subtle strength shift
 * and returns a visible telegraph gust object.
 */
export function rollRooftopGustWind(
  currentWind: number,
  maxWind: number,
  rng: () => number = Math.random
): { wind: number; gust: RooftopGust } {
  const newDir: 1 | -1 = currentWind > 0 ? -1 : currentWind < 0 ? 1 : rng() < 0.5 ? 1 : -1;
  const baseMag = Math.max(4, Math.min(maxWind - 2, Math.abs(currentWind)));
  const shift = (rng() - 0.35) * 5;
  const mag = Math.max(4, Math.min(maxWind, Math.round(baseMag + shift)));
  const wind = newDir * mag;
  return {
    wind,
    gust: {
      timer: 2.4,
      maxTimer: 2.4,
      dir: newDir,
      strength: Math.min(1, mag / Math.max(1, maxWind)),
    },
  };
}
