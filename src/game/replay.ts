import type { ArrowKind, BodyHitPart, FighterId, Vec2 } from './types';

export interface ReplayCameraSample {
  t: number;
  x: number;
  y: number;
  zoom: number;
}

export interface BestShotRecord {
  shooterId: FighterId;
  targetId: FighterId;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  facing: 1 | -1;
  aimAngle: number;
  aimPower: number;
  wind: number;
  kind: ArrowKind;
  weaponName: string;
  arrowOrigin: Vec2;
  vx: number;
  vy: number;
  impactX: number;
  impactY: number;
  zone: 'head' | 'body';
  bodyPart: BodyHitPart;
  damage: number;
  isKo: boolean;
  isHeadshot: boolean;
  cameraPath: ReplayCameraSample[];
  flightDuration: number;
}

export const REPLAY_MAX_CAMERA_SAMPLES = 80;
export const REPLAY_CAMERA_SAMPLE_INTERVAL = 0.06;
export const REPLAY_FLIGHT_TIME_SCALE = 0.44;
export const REPLAY_APPROACH_TIME_SCALE = 0.26;
export const REPLAY_POST_IMPACT_SEC = 1.45;
export const REPLAY_HITSTOP_SEC = 0.11;

/**
 * Decides whether a newly landed hit should replace the currently recorded Best Shot.
 * Final KO shots always take priority, followed by highest damage, then headshots on ties.
 */
export function shouldReplaceBestShot(
  current: BestShotRecord | null,
  candidate: BestShotRecord
): boolean {
  if (candidate.damage <= 0) return false;
  if (!current) return true;
  if (candidate.isKo !== current.isKo) {
    return candidate.isKo;
  }
  if (candidate.damage !== current.damage) {
    return candidate.damage > current.damage;
  }
  if (candidate.isHeadshot !== current.isHeadshot) {
    return candidate.isHeadshot;
  }
  return false;
}

/**
 * Smoothly interpolates the recorded camera path at replay timestamp `t`.
 * Falls back cleanly to a framing point if no camera samples exist.
 */
export function sampleReplayCameraPath(
  path: readonly ReplayCameraSample[],
  t: number,
  fallback: { x: number; y: number; zoom: number }
): { x: number; y: number; zoom: number } {
  if (path.length === 0) return { ...fallback };
  if (t <= path[0].t || path.length === 1) {
    return { x: path[0].x, y: path[0].y, zoom: path[0].zoom };
  }
  const last = path[path.length - 1];
  if (t >= last.t) {
    return { x: last.x, y: last.y, zoom: last.zoom };
  }
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = Math.max(0.0001, b.t - a.t);
      const frac = Math.max(0, Math.min(1, (t - a.t) / span));
      const smooth = frac * frac * (3 - 2 * frac);
      return {
        x: a.x + (b.x - a.x) * smooth,
        y: a.y + (b.y - a.y) * smooth,
        zoom: a.zoom + (b.zoom - a.zoom) * smooth,
      };
    }
  }
  return { x: last.x, y: last.y, zoom: last.zoom };
}

export function formatBestShotSummary(shot: BestShotRecord | null): string {
  if (!shot) return '';
  const tag = shot.isKo ? 'KO Shot' : shot.isHeadshot ? 'Headshot' : 'Best Hit';
  return `${tag} · ${shot.damage} DMG`;
}
