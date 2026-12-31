import type { ArenaId, ArrowKind, FighterId, PowerUpId, PowerUpStock, TurnPhase } from './types';

export type OnlineRole = 'host' | 'guest';

export type OnlineStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'disconnected';

export interface OnlineSnapshot {
  status: OnlineStatus;
  role: OnlineRole | null;
  roomCode: string;
  error: string;
}

export interface BalloonSpawnData {
  id: number;
  x: number;
  y: number;
  baseY: number;
  reward: PowerUpId;
}

export interface MatchStartPayload {
  matchId: number;
  arena: ArenaId;
  wind: number;
  round: number;
  balloons: BalloonSpawnData[];
}

export interface TurnSyncPayload {
  syncId: number;
  round: number;
  wind: number;
  turnPhase: TurnPhase;
  jaguHp: number;
  poonamHp: number;
  jaguX: number;
  jaguY: number;
  poonamX: number;
  poonamY: number;
  jaguStock: PowerUpStock;
  poonamStock: PowerUpStock;
  winner: FighterId | null;
}

export type NetMessage =
  | { type: 'hello'; sender: OnlineRole; name?: string }
  | { type: 'match_start'; payload: MatchStartPayload }
  | { type: 'aim'; shooter: FighterId; angleRad: number; power: number }
  | { type: 'select_arrow'; shooter: FighterId; kind: ArrowKind }
  | { type: 'heal'; shooter: FighterId; newHp: number; stockRemaining: number; gained: number }
  | {
      type: 'fire';
      shotId: number;
      shooter: FighterId;
      x: number;
      y: number;
      targetX?: number;
      targetY?: number;
      jaguHp?: number;
      poonamHp?: number;
      angleRad: number;
      power: number;
      kind: ArrowKind;
      wind: number;
    }
  | { type: 'turn_sync'; payload: TurnSyncPayload }
  | { type: 'balloon_spawn'; balloon: BalloonSpawnData }
  | { type: 'chat'; sender: FighterId; text: string; timestamp: number }
  | { type: 'rematch_request'; sender: OnlineRole }
  | { type: 'leave'; sender: OnlineRole };

export const PEER_ID_PREFIX = 'jp-duel-v1-';

export function generateRoomCode(rng: () => number = Math.random): string {
  const value = Math.floor(1000 + Math.max(0, Math.min(0.999999, rng())) * 9000);
  return String(value);
}

export function normalizeRoomCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

export function isValidRoomCode(code: string): boolean {
  return /^\d{4}$/.test(code);
}

export function roomCodeToPeerId(code: string): string {
  return `${PEER_ID_PREFIX}${normalizeRoomCode(code)}`;
}

export function createThrottleGate(intervalMs: number): (nowMs: number) => boolean {
  let last = -Infinity;
  return (nowMs: number) => {
    if (nowMs - last >= intervalMs) {
      last = nowMs;
      return true;
    }
    return false;
  };
}

/**
 * Idempotency helper so duplicate/retransmitted WebRTC shot or sync events are ignored safely.
 */
export function claimUniqueEventId(seen: Set<number>, id: number, maxSize = 64): boolean {
  if (!Number.isFinite(id) || seen.has(id)) return false;
  seen.add(id);
  if (seen.size > maxSize) {
    const oldest = seen.values().next().value;
    if (oldest !== undefined) seen.delete(oldest);
  }
  return true;
}

const VALID_ARENAS = new Set<ArenaId>(['valley', 'canyon', 'fortress']);
const VALID_ARROWS = new Set<ArrowKind>(['normal', 'triple', 'heavy', 'fire', 'eagle']);
const VALID_FIGHTERS = new Set<FighterId>(['jagu', 'poonam']);
const VALID_ROLES = new Set<OnlineRole>(['host', 'guest']);
const VALID_PHASES = new Set<TurnPhase>([
  'jagu_aim',
  'flight',
  'impact_pause',
  'switch_turn',
  'poonam_think',
  'poonam_aim',
  'ko_outro',
]);
const VALID_POWERUPS = new Set<PowerUpId>(['triple', 'heavy', 'fire', 'eagle', 'heal']);

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStock(v: unknown): v is PowerUpStock {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    isFiniteNum(o.triple) &&
    isFiniteNum(o.heavy) &&
    isFiniteNum(o.fire) &&
    isFiniteNum(o.eagle) &&
    isFiniteNum(o.heal)
  );
}

function isBalloon(v: unknown): v is BalloonSpawnData {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    isFiniteNum(o.id) &&
    isFiniteNum(o.x) &&
    isFiniteNum(o.y) &&
    isFiniteNum(o.baseY) &&
    typeof o.reward === 'string' &&
    VALID_POWERUPS.has(o.reward as PowerUpId)
  );
}

/**
 * Validates untrusted WebRTC DataChannel JSON before passing it to the game engine.
 */
export function parseNetMessage(raw: unknown): NetMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.type !== 'string') return null;

  switch (o.type) {
    case 'hello':
      if (typeof o.sender !== 'string' || !VALID_ROLES.has(o.sender as OnlineRole)) return null;
      return {
        type: 'hello',
        sender: o.sender as OnlineRole,
        name: typeof o.name === 'string' ? o.name.slice(0, 24) : undefined,
      };

    case 'match_start': {
      const p = o.payload as Record<string, unknown> | undefined;
      if (!p || !isFiniteNum(p.matchId) || !isFiniteNum(p.wind) || !isFiniteNum(p.round)) return null;
      if (typeof p.arena !== 'string' || !VALID_ARENAS.has(p.arena as ArenaId)) return null;
      if (!Array.isArray(p.balloons) || !p.balloons.every(isBalloon)) return null;
      return {
        type: 'match_start',
        payload: {
          matchId: p.matchId,
          arena: p.arena as ArenaId,
          wind: p.wind,
          round: p.round,
          balloons: p.balloons,
        },
      };
    }

    case 'aim':
      if (typeof o.shooter !== 'string' || !VALID_FIGHTERS.has(o.shooter as FighterId)) return null;
      if (!isFiniteNum(o.angleRad) || !isFiniteNum(o.power)) return null;
      return {
        type: 'aim',
        shooter: o.shooter as FighterId,
        angleRad: Math.max(-0.2, Math.min(1.45, o.angleRad)),
        power: Math.max(0.15, Math.min(1.0, o.power)),
      };

    case 'select_arrow':
      if (typeof o.shooter !== 'string' || !VALID_FIGHTERS.has(o.shooter as FighterId)) return null;
      if (typeof o.kind !== 'string' || !VALID_ARROWS.has(o.kind as ArrowKind)) return null;
      return { type: 'select_arrow', shooter: o.shooter as FighterId, kind: o.kind as ArrowKind };

    case 'heal':
      if (typeof o.shooter !== 'string' || !VALID_FIGHTERS.has(o.shooter as FighterId)) return null;
      if (!isFiniteNum(o.newHp) || !isFiniteNum(o.stockRemaining) || !isFiniteNum(o.gained)) return null;
      return {
        type: 'heal',
        shooter: o.shooter as FighterId,
        newHp: o.newHp,
        stockRemaining: o.stockRemaining,
        gained: o.gained,
      };

    case 'fire':
      if (typeof o.shooter !== 'string' || !VALID_FIGHTERS.has(o.shooter as FighterId)) return null;
      if (typeof o.kind !== 'string' || !VALID_ARROWS.has(o.kind as ArrowKind)) return null;
      if (
        !isFiniteNum(o.shotId) ||
        !isFiniteNum(o.x) ||
        !isFiniteNum(o.y) ||
        !isFiniteNum(o.angleRad) ||
        !isFiniteNum(o.power) ||
        !isFiniteNum(o.wind)
      ) {
        return null;
      }
      return {
        type: 'fire',
        shotId: o.shotId,
        shooter: o.shooter as FighterId,
        x: o.x,
        y: o.y,
        targetX: isFiniteNum(o.targetX) ? o.targetX : undefined,
        targetY: isFiniteNum(o.targetY) ? o.targetY : undefined,
        jaguHp: isFiniteNum(o.jaguHp) ? o.jaguHp : undefined,
        poonamHp: isFiniteNum(o.poonamHp) ? o.poonamHp : undefined,
        angleRad: o.angleRad,
        power: o.power,
        kind: o.kind as ArrowKind,
        wind: o.wind,
      };

    case 'turn_sync': {
      const p = o.payload as Record<string, unknown> | undefined;
      if (!p) return null;
      if (
        !isFiniteNum(p.syncId) ||
        !isFiniteNum(p.round) ||
        !isFiniteNum(p.wind) ||
        typeof p.turnPhase !== 'string' ||
        !VALID_PHASES.has(p.turnPhase as TurnPhase) ||
        !isFiniteNum(p.jaguHp) ||
        !isFiniteNum(p.poonamHp) ||
        !isFiniteNum(p.jaguX) ||
        !isFiniteNum(p.jaguY) ||
        !isFiniteNum(p.poonamX) ||
        !isFiniteNum(p.poonamY) ||
        !isStock(p.jaguStock) ||
        !isStock(p.poonamStock)
      ) {
        return null;
      }
      const winner =
        p.winner === null
          ? null
          : typeof p.winner === 'string' && VALID_FIGHTERS.has(p.winner as FighterId)
          ? (p.winner as FighterId)
          : null;
      return {
        type: 'turn_sync',
        payload: {
          syncId: p.syncId,
          round: p.round,
          wind: p.wind,
          turnPhase: p.turnPhase as TurnPhase,
          jaguHp: p.jaguHp,
          poonamHp: p.poonamHp,
          jaguX: p.jaguX,
          jaguY: p.jaguY,
          poonamX: p.poonamX,
          poonamY: p.poonamY,
          jaguStock: p.jaguStock,
          poonamStock: p.poonamStock,
          winner,
        },
      };
    }

    case 'balloon_spawn':
      if (!isBalloon(o.balloon)) return null;
      return { type: 'balloon_spawn', balloon: o.balloon };

    case 'chat':
      if (typeof o.sender !== 'string' || !VALID_FIGHTERS.has(o.sender as FighterId)) return null;
      if (typeof o.text !== 'string' || !isFiniteNum(o.timestamp)) return null;
      const trimmed = o.text.trim().slice(0, 120);
      if (!trimmed) return null;
      return { type: 'chat', sender: o.sender as FighterId, text: trimmed, timestamp: o.timestamp };

    case 'rematch_request':
      if (typeof o.sender !== 'string' || !VALID_ROLES.has(o.sender as OnlineRole)) return null;
      return { type: 'rematch_request', sender: o.sender as OnlineRole };

    case 'leave':
      if (typeof o.sender !== 'string' || !VALID_ROLES.has(o.sender as OnlineRole)) return null;
      return { type: 'leave', sender: o.sender as OnlineRole };

    default:
      return null;
  }
}
