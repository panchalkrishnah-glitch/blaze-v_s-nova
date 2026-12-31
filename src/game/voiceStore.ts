export type VoiceEventType = 'aim' | 'hit';

export const VOICE_EVENTS: readonly VoiceEventType[] = ['aim', 'hit'];
export const VOICE_DB_NAME = 'jagu_poonam_voice_clips_v2';
export const VOICE_STORE_NAME = 'clips';
export const MAX_VOICE_CLIP_BYTES = 12 * 1024 * 1024; // 12 MB per clip
export const DEFAULT_AIM_VOICE_COOLDOWN_MS = 3200;

export const SUPPORTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'] as const;

export interface VoiceClipMeta {
  id: string;
  characterId: string;
  eventType: VoiceEventType;
  fileName: string;
  mimeType: string;
  size: number;
  updatedAt: number;
}

export interface StoredVoiceClip extends VoiceClipMeta {
  blob: Blob;
}

export function makeVoiceClipSlotKey(characterId: string, eventType: VoiceEventType): string {
  return `${characterId.trim().toLowerCase()}::${eventType}`;
}

export function isSupportedAudioFile(fileName: string, mimeType: string): boolean {
  const lowerName = (fileName || '').trim().toLowerCase();
  const hasExt = SUPPORTED_AUDIO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const lowerMime = (mimeType || '').trim().toLowerCase();
  if (lowerMime.startsWith('audio/')) {
    return (
      lowerMime.includes('mpeg') ||
      lowerMime.includes('mp3') ||
      lowerMime.includes('wav') ||
      lowerMime.includes('ogg') ||
      lowerMime.includes('mp4') ||
      lowerMime.includes('m4a') ||
      lowerMime.includes('aac') ||
      hasExt
    );
  }
  return hasExt;
}

export function formatAudioFileName(name: string, maxLen = 22): string {
  const cleaned = (name || 'clip').trim();
  if (cleaned.length <= maxLen) return cleaned;
  const dotIdx = cleaned.lastIndexOf('.');
  if (dotIdx > 0 && cleaned.length - dotIdx <= 6) {
    const ext = cleaned.slice(dotIdx);
    const keep = Math.max(5, maxLen - ext.length - 1);
    return `${cleaned.slice(0, keep)}…${ext}`;
  }
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

export interface AimCooldownTracker {
  shouldTrigger: (characterId: string, nowMs: number) => boolean;
  reset: (characterId?: string) => void;
}

export function createAimCooldownTracker(
  cooldownMs: number = DEFAULT_AIM_VOICE_COOLDOWN_MS
): AimCooldownTracker {
  const lastPlayed = new Map<string, number>();
  return {
    shouldTrigger(characterId: string, nowMs: number): boolean {
      const prev = lastPlayed.get(characterId);
      if (prev !== undefined && nowMs - prev < cooldownMs) {
        return false;
      }
      lastPlayed.set(characterId, nowMs);
      return true;
    },
    reset(characterId?: string): void {
      if (characterId) {
        lastPlayed.delete(characterId);
      } else {
        lastPlayed.clear();
      }
    },
  };
}

function openVoiceDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(VOICE_DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VOICE_STORE_NAME)) {
          db.createObjectStore(VOICE_STORE_NAME, { keyPath: 'id' });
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

function txSafeClose(db: IDBDatabase): void {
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

export async function saveVoiceClipToDb(
  characterId: string,
  eventType: VoiceEventType,
  file: File
): Promise<StoredVoiceClip> {
  if (!isSupportedAudioFile(file.name, file.type)) {
    throw new Error('Please choose an .mp3, .wav, .ogg, or .m4a audio file.');
  }
  if (file.size <= 0) {
    throw new Error('That audio file appears to be empty.');
  }
  if (file.size > MAX_VOICE_CLIP_BYTES) {
    throw new Error('Audio clip must be under 12 MB.');
  }

  const cleanCharId = characterId.trim().toLowerCase();
  const clipId = `clip_${cleanCharId}_${eventType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const record: StoredVoiceClip = {
    id: clipId,
    characterId: cleanCharId,
    eventType,
    fileName: file.name,
    mimeType: file.type || 'audio/mpeg',
    size: file.size,
    updatedAt: Date.now(),
    blob: file.slice(0, file.size, file.type || 'audio/mpeg'),
  };

  const db = await openVoiceDb();
  if (!db) {
    throw new Error('Audio storage (IndexedDB) is unavailable in this browser.');
  }

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(VOICE_STORE_NAME, 'readwrite');
      tx.objectStore(VOICE_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not save audio clip.'));
      tx.onabort = () => reject(tx.error ?? new Error('Audio save was cancelled.'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Could not save audio clip.'));
    } finally {
      txSafeClose(db);
    }
  });

  return record;
}

export async function loadAllVoiceClipsFromDb(): Promise<StoredVoiceClip[]> {
  const db = await openVoiceDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VOICE_STORE_NAME, 'readonly');
      const req = tx.objectStore(VOICE_STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : [];
        const valid: StoredVoiceClip[] = [];
        for (const item of items) {
          if (
            item &&
            typeof item.id === 'string' &&
            typeof item.characterId === 'string' &&
            (item.eventType === 'aim' || item.eventType === 'hit') &&
            item.blob instanceof Blob
          ) {
            valid.push(item as StoredVoiceClip);
          }
        }
        valid.sort((a, b) => a.updatedAt - b.updatedAt);
        resolve(valid);
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => {
        try {
          db.close();
        } catch {
          // ignore
        }
      };
    } catch {
      resolve([]);
    }
  });
}

export async function deleteVoiceClipFromDb(clipId: string): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VOICE_STORE_NAME, 'readwrite');
      tx.objectStore(VOICE_STORE_NAME).delete(clipId);
      tx.oncomplete = () => {
        txSafeClose(db);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteVoiceClipsForCharacterFromDb(characterId: string): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  const cleanCharId = characterId.trim().toLowerCase();
  const allClips = await loadAllVoiceClipsFromDb();
  const toDelete = allClips.filter((c) => c.characterId === cleanCharId);
  if (toDelete.length === 0) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VOICE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VOICE_STORE_NAME);
      for (const clip of toDelete) {
        store.delete(clip.id);
      }
      tx.oncomplete = () => {
        txSafeClose(db);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllVoiceClipsFromDb(): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VOICE_STORE_NAME, 'readwrite');
      tx.objectStore(VOICE_STORE_NAME).clear();
      tx.oncomplete = () => {
        txSafeClose(db);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
