import { DEFAULT_JAGU_PHOTO_URL, DEFAULT_POONAM_PHOTO_URL } from './photos';
import type { CharacterRosterEntry } from './roster';
import { DEFAULT_JAGU_HIT_LINE, DEFAULT_POONAM_HIT_LINE } from './voice';
import { deleteVoiceClipsForCharacterFromDb } from './voiceStore';

export const CUSTOM_ASSETS_DB_NAME = 'jagu_poonam_custom_assets_v1';
export const CUSTOM_CHARS_STORE = 'characters';
export const CUSTOM_WEAPONS_STORE = 'weapons';
export const CUSTOM_SELECTION_STORAGE_KEY = 'jagu_poonam_custom_selection_v1';

export const DEFAULT_P1_CHAR_ID = 'jagu';
export const DEFAULT_P2_CHAR_ID = 'poonam';
export const DEFAULT_WEAPON_ID = 'default_bow';
export const MAX_CUSTOM_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB per sprite/weapon PNG

export const CUSTOM_CHAR_ACCENTS = [
  '#D946EF',
  '#F59E0B',
  '#10B981',
  '#6366F1',
  '#EF4444',
  '#06B6D4',
] as const;

export interface CustomCharacterRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  accent: string;
  createdAt: number;
  blob: Blob;
}

export interface CustomWeaponRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  damageMultiplier: number;
  knockbackMultiplier: number;
  createdAt: number;
  blob: Blob;
}

export interface WeaponOption {
  id: string;
  name: string;
  isDefault: boolean;
  imageUrl: string | null;
  damageMultiplier: number;
  knockbackMultiplier: number;
}

export interface CustomLoadoutSelection {
  p1CharacterId: string;
  p2CharacterId: string;
  weaponId: string;
}

export const DEFAULT_SELECTION: CustomLoadoutSelection = {
  p1CharacterId: DEFAULT_P1_CHAR_ID,
  p2CharacterId: DEFAULT_P2_CHAR_ID,
  weaponId: DEFAULT_WEAPON_ID,
};

export const DEFAULT_WEAPON_OPTION: WeaponOption = {
  id: DEFAULT_WEAPON_ID,
  name: 'Classic Bow & Arrows',
  isDefault: true,
  imageUrl: null,
  damageMultiplier: 1,
  knockbackMultiplier: 1,
};

export function createDefaultLoadoutSelection(): CustomLoadoutSelection {
  return { ...DEFAULT_SELECTION };
}

export function swapLoadoutSides(selection: CustomLoadoutSelection): CustomLoadoutSelection {
  return {
    ...selection,
    p1CharacterId: selection.p2CharacterId,
    p2CharacterId: selection.p1CharacterId,
  };
}

/**
 * Native horizontal direction each sprite faces inside its PNG asset.
 * - Default Jagu faces RIGHT (+1).
 * - Default Poonam faces LEFT (-1), keeping "CANADA" readable on P2.
 * - Custom uploaded sprites default to RIGHT (+1) so they flip to face left on P2.
 */
export function getSpriteNativeFacing(spriteId: string, isCustom: boolean): 1 | -1 {
  if (!isCustom && spriteId === DEFAULT_P2_CHAR_ID) {
    return -1;
  }
  return 1;
}

export function shouldFlipFighterSprite(
  spriteId: string,
  isCustom: boolean,
  slotFacing: 1 | -1
): boolean {
  return getSpriteNativeFacing(spriteId, isCustom) !== slotFacing;
}

export function sanitizeCustomName(raw: string, fallback: string, maxLen = 22): string {
  const cleaned = (raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

export function clampWeaponMultiplier(value: number, min = 0.4, max = 3.0): number {
  if (!Number.isFinite(value)) return 1;
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(clamped * 10) / 10;
}

export function isValidImageFile(fileName: string, mimeType: string): boolean {
  const lowerMime = (mimeType || '').toLowerCase();
  const lowerName = (fileName || '').toLowerCase();
  if (lowerMime.startsWith('image/')) {
    return (
      lowerMime.includes('png') ||
      lowerMime.includes('webp') ||
      lowerMime.includes('jpeg') ||
      lowerMime.includes('jpg') ||
      lowerMime.includes('gif')
    );
  }
  return (
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.webp') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg')
  );
}

export function applyWeaponDamageMultiplier(baseDamage: number, multiplier: number): number {
  const safeMult = clampWeaponMultiplier(multiplier);
  return Math.max(1, Math.round(baseDamage * safeMult));
}

export function applyWeaponKnockbackMultiplier(
  baseVx: number,
  baseVy: number,
  multiplier: number
): { vx: number; vy: number } {
  const safeMult = clampWeaponMultiplier(multiplier);
  return {
    vx: baseVx * safeMult,
    vy: baseVy * (0.75 + 0.25 * safeMult),
  };
}

export function resolveSelection(
  raw: Partial<CustomLoadoutSelection> | null | undefined,
  availableCharacterIds: Iterable<string>,
  availableWeaponIds: Iterable<string>
): CustomLoadoutSelection {
  const charSet = new Set(availableCharacterIds);
  charSet.add(DEFAULT_P1_CHAR_ID);
  charSet.add(DEFAULT_P2_CHAR_ID);

  const weaponSet = new Set(availableWeaponIds);
  weaponSet.add(DEFAULT_WEAPON_ID);

  const p1 =
    raw?.p1CharacterId && charSet.has(raw.p1CharacterId)
      ? raw.p1CharacterId
      : DEFAULT_P1_CHAR_ID;
  const p2 =
    raw?.p2CharacterId && charSet.has(raw.p2CharacterId)
      ? raw.p2CharacterId
      : DEFAULT_P2_CHAR_ID;
  const weapon =
    raw?.weaponId && weaponSet.has(raw.weaponId) ? raw.weaponId : DEFAULT_WEAPON_ID;

  return { p1CharacterId: p1, p2CharacterId: p2, weaponId: weapon };
}

export function parseStoredSelection(raw: string | null): CustomLoadoutSelection {
  if (!raw) return createDefaultLoadoutSelection();
  try {
    const parsed = JSON.parse(raw) as Partial<CustomLoadoutSelection>;
    if (!parsed || typeof parsed !== 'object') return createDefaultLoadoutSelection();
    return {
      p1CharacterId:
        typeof parsed.p1CharacterId === 'string' && parsed.p1CharacterId.trim()
          ? parsed.p1CharacterId
          : DEFAULT_P1_CHAR_ID,
      p2CharacterId:
        typeof parsed.p2CharacterId === 'string' && parsed.p2CharacterId.trim()
          ? parsed.p2CharacterId
          : DEFAULT_P2_CHAR_ID,
      weaponId:
        typeof parsed.weaponId === 'string' && parsed.weaponId.trim()
          ? parsed.weaponId
          : DEFAULT_WEAPON_ID,
    };
  } catch {
    return createDefaultLoadoutSelection();
  }
}

export function loadStoredSelection(): CustomLoadoutSelection {
  if (typeof window === 'undefined') return createDefaultLoadoutSelection();
  try {
    return parseStoredSelection(window.localStorage.getItem(CUSTOM_SELECTION_STORAGE_KEY));
  } catch {
    return createDefaultLoadoutSelection();
  }
}

export function saveStoredSelection(selection: CustomLoadoutSelection): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_SELECTION_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // ignore storage quota errors safely
  }
}

export function buildUnifiedRoster(
  customChars: readonly CustomCharacterRecord[],
  customCharUrls: Record<string, string>
): CharacterRosterEntry[] {
  const defaults: CharacterRosterEntry[] = [
    {
      id: DEFAULT_P1_CHAR_ID,
      name: 'Blaze',
      roleLabel: 'Default · Left',
      accent: '#E8436A',
      accentSoftBg: '#FFF1F4',
      avatarUrl: DEFAULT_JAGU_PHOTO_URL,
      avatarOffsetX: '38%',
      defaultAimLine: 'Ready!',
      defaultHitLine: DEFAULT_JAGU_HIT_LINE,
      isCustom: false,
    },
    {
      id: DEFAULT_P2_CHAR_ID,
      name: 'Nova',
      roleLabel: 'Default · Right',
      accent: '#1D8FA6',
      accentSoftBg: '#EFF9FC',
      avatarUrl: DEFAULT_POONAM_PHOTO_URL,
      avatarOffsetX: '62%',
      defaultAimLine: 'Watch this!',
      defaultHitLine: DEFAULT_POONAM_HIT_LINE,
      isCustom: false,
    },
  ];

  const customs: CharacterRosterEntry[] = customChars.map((c) => ({
    id: c.id,
    name: c.name,
    roleLabel: 'Custom Fighter',
    accent: c.accent || '#D946EF',
    accentSoftBg: '#FAF5FF',
    avatarUrl: customCharUrls[c.id] || DEFAULT_JAGU_PHOTO_URL,
    avatarOffsetX: '50%',
    defaultAimLine: `${c.name} ready!`,
    defaultHitLine: 'Ouch!',
    isCustom: true,
  }));

  return [...defaults, ...customs];
}

export function buildWeaponOptions(
  customWeapons: readonly CustomWeaponRecord[],
  customWeaponUrls: Record<string, string>
): WeaponOption[] {
  const customs: WeaponOption[] = customWeapons.map((w) => ({
    id: w.id,
    name: w.name,
    isDefault: false,
    imageUrl: customWeaponUrls[w.id] || null,
    damageMultiplier: clampWeaponMultiplier(w.damageMultiplier),
    knockbackMultiplier: clampWeaponMultiplier(w.knockbackMultiplier),
  }));
  return [DEFAULT_WEAPON_OPTION, ...customs];
}

function makeCustomId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function openCustomDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(CUSTOM_ASSETS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CUSTOM_CHARS_STORE)) {
          db.createObjectStore(CUSTOM_CHARS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(CUSTOM_WEAPONS_STORE)) {
          db.createObjectStore(CUSTOM_WEAPONS_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function safeCloseDb(db: IDBDatabase): void {
  try {
    setTimeout(() => {
      try {
        db.close();
      } catch {
        // ignore
      }
    }, 50);
  } catch {
    // ignore
  }
}

function validateImageFileOrThrow(file: File): void {
  if (!isValidImageFile(file.name, file.type)) {
    throw new Error('Please upload a transparent PNG (or WebP/JPG) image.');
  }
  if (file.size <= 0) {
    throw new Error('That image file appears to be empty.');
  }
  if (file.size > MAX_CUSTOM_IMAGE_BYTES) {
    throw new Error('Image must be under 8 MB.');
  }
}

export async function saveCustomCharacterToDb(
  name: string,
  file: File,
  existingCount: number
): Promise<CustomCharacterRecord> {
  validateImageFileOrThrow(file);
  const cleanName = sanitizeCustomName(name, 'Archer');
  const accent = CUSTOM_CHAR_ACCENTS[existingCount % CUSTOM_CHAR_ACCENTS.length];
  const record: CustomCharacterRecord = {
    id: makeCustomId('char'),
    name: cleanName,
    mimeType: file.type || 'image/png',
    size: file.size,
    accent,
    createdAt: Date.now(),
    blob: file.slice(0, file.size, file.type || 'image/png'),
  };

  const db = await openCustomDb();
  if (!db) {
    throw new Error('Browser storage (IndexedDB) is unavailable right now.');
  }
  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(CUSTOM_CHARS_STORE, 'readwrite');
      tx.objectStore(CUSTOM_CHARS_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not save character.'));
      tx.onabort = () => reject(tx.error ?? new Error('Character save was cancelled.'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Could not save character.'));
    } finally {
      safeCloseDb(db);
    }
  });
  return record;
}

export async function loadCustomCharactersFromDb(): Promise<CustomCharacterRecord[]> {
  const db = await openCustomDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_CHARS_STORE, 'readonly');
      const req = tx.objectStore(CUSTOM_CHARS_STORE).getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : [];
        const valid = items.filter(
          (item): item is CustomCharacterRecord =>
            Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.blob instanceof Blob)
        );
        valid.sort((a, b) => a.createdAt - b.createdAt);
        resolve(valid);
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => safeCloseDb(db);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteCustomCharacterFromDb(id: string): Promise<void> {
  if (id === DEFAULT_P1_CHAR_ID || id === DEFAULT_P2_CHAR_ID) return;
  try {
    await deleteVoiceClipsForCharacterFromDb(id);
  } catch {
    // ignore
  }
  const db = await openCustomDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_CHARS_STORE, 'readwrite');
      tx.objectStore(CUSTOM_CHARS_STORE).delete(id);
      tx.oncomplete = () => {
        safeCloseDb(db);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveCustomWeaponToDb(
  name: string,
  file: File,
  damageMultiplier: number,
  knockbackMultiplier: number
): Promise<CustomWeaponRecord> {
  validateImageFileOrThrow(file);
  const cleanName = sanitizeCustomName(name, 'Custom Arrow');
  const record: CustomWeaponRecord = {
    id: makeCustomId('wpn'),
    name: cleanName,
    mimeType: file.type || 'image/png',
    size: file.size,
    damageMultiplier: clampWeaponMultiplier(damageMultiplier),
    knockbackMultiplier: clampWeaponMultiplier(knockbackMultiplier),
    createdAt: Date.now(),
    blob: file.slice(0, file.size, file.type || 'image/png'),
  };

  const db = await openCustomDb();
  if (!db) {
    throw new Error('Browser storage (IndexedDB) is unavailable right now.');
  }
  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(CUSTOM_WEAPONS_STORE, 'readwrite');
      tx.objectStore(CUSTOM_WEAPONS_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not save weapon.'));
      tx.onabort = () => reject(tx.error ?? new Error('Weapon save was cancelled.'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Could not save weapon.'));
    } finally {
      safeCloseDb(db);
    }
  });
  return record;
}

export async function loadCustomWeaponsFromDb(): Promise<CustomWeaponRecord[]> {
  const db = await openCustomDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_WEAPONS_STORE, 'readonly');
      const req = tx.objectStore(CUSTOM_WEAPONS_STORE).getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : [];
        const valid = items.filter(
          (item): item is CustomWeaponRecord =>
            Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.blob instanceof Blob)
        );
        valid.sort((a, b) => a.createdAt - b.createdAt);
        resolve(valid);
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => safeCloseDb(db);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteCustomWeaponFromDb(id: string): Promise<void> {
  if (id === DEFAULT_WEAPON_ID) return;
  const db = await openCustomDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_WEAPONS_STORE, 'readwrite');
      tx.objectStore(CUSTOM_WEAPONS_STORE).delete(id);
      tx.oncomplete = () => {
        safeCloseDb(db);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
