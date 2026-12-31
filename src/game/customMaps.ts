import type { ArenaId } from './types';
import { ARENA_ORDER } from './physics';

export const CUSTOM_MAPS_STORAGE_KEY = 'bow_bashers_custom_maps_v1';

export interface CustomMapDefinition {
  id: string;
  name: string;
  shortDesc: string;
  baseArena: ArenaId;
  hillMultiplier: number;
  createdAt: number;
}

// Fallback in-memory store for Node test environments
let memoryCustomMaps: CustomMapDefinition[] = [];

export function loadCustomMaps(): CustomMapDefinition[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...memoryCustomMaps];
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_MAPS_STORAGE_KEY);
    if (!raw) return [...memoryCustomMaps];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...memoryCustomMaps];
    const valid: CustomMapDefinition[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.baseArena === 'string'
      ) {
        valid.push({
          id: item.id.trim(),
          name: item.name.trim().slice(0, 32),
          shortDesc: typeof item.shortDesc === 'string' ? item.shortDesc.trim().slice(0, 48) : 'Custom drawn map',
          baseArena: ARENA_ORDER.includes(item.baseArena as ArenaId) ? (item.baseArena as ArenaId) : 'valley',
          hillMultiplier: typeof item.hillMultiplier === 'number' ? Math.max(0.3, Math.min(2.5, item.hillMultiplier)) : 1.0,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        });
      }
    }
    return valid;
  } catch {
    return [...memoryCustomMaps];
  }
}

export function saveCustomMaps(maps: readonly CustomMapDefinition[]): void {
  memoryCustomMaps = [...maps];
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_MAPS_STORAGE_KEY, JSON.stringify(maps));
  } catch {
    // ignore
  }
}

export function addCustomMap(definition: Omit<CustomMapDefinition, 'id' | 'createdAt'>): CustomMapDefinition {
  const existing = loadCustomMaps();
  const id = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const newItem: CustomMapDefinition = {
    ...definition,
    id,
    createdAt: Date.now(),
  };
  const updated = [...existing, newItem];
  saveCustomMaps(updated);
  return newItem;
}

export function deleteCustomMap(id: string): CustomMapDefinition[] {
  const existing = loadCustomMaps();
  const updated = existing.filter((m) => m.id !== id);
  saveCustomMaps(updated);
  return updated;
}
