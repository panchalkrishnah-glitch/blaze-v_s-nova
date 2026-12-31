import { ARENA_ORDER } from './physics';
import type { ArenaId } from './types';

export const DELETED_MAPS_STORAGE_KEY = 'jagu_poonam_deleted_maps_v1';

const VALID_ARENA_SET = new Set<string>(ARENA_ORDER);

/**
 * Parses a raw JSON array of deleted map IDs, ignoring unknown IDs
 * and guaranteeing at least one playable arena always remains.
 */
export function parseDeletedMaps(raw: string | null): ArenaId[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<ArenaId>();
    for (const item of parsed) {
      if (typeof item === 'string' && VALID_ARENA_SET.has(item)) {
        seen.add(item as ArenaId);
      }
    }
    const list = Array.from(seen);
    // Never allow stored corruption to hide all maps
    if (list.length >= ARENA_ORDER.length) {
      return [];
    }
    return list;
  } catch {
    return [];
  }
}

export function getVisibleArenas(deleted: readonly ArenaId[]): ArenaId[] {
  const deletedSet = new Set(deleted);
  const visible = ARENA_ORDER.filter((id) => !deletedSet.has(id));
  return visible.length > 0 ? visible : [...ARENA_ORDER];
}

export function canDeleteMap(deleted: readonly ArenaId[], id: ArenaId): boolean {
  const visible = getVisibleArenas(deleted);
  return visible.length > 1 && visible.includes(id);
}

export function deleteMapId(deleted: readonly ArenaId[], id: ArenaId): ArenaId[] {
  if (!canDeleteMap(deleted, id)) {
    return [...deleted];
  }
  const next = new Set(deleted);
  next.add(id);
  return ARENA_ORDER.filter((arenaId) => next.has(arenaId));
}

export function resolveActiveArena(current: ArenaId, deleted: readonly ArenaId[]): ArenaId {
  const visible = getVisibleArenas(deleted);
  if (visible.includes(current)) return current;
  return visible[0];
}

export function loadDeletedMaps(): ArenaId[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseDeletedMaps(window.localStorage.getItem(DELETED_MAPS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveDeletedMaps(deleted: readonly ArenaId[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (deleted.length === 0) {
      window.localStorage.removeItem(DELETED_MAPS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DELETED_MAPS_STORAGE_KEY, JSON.stringify(deleted));
    }
  } catch {
    // ignore storage quota/privacy mode errors
  }
}
