import type { CharacterPhotoConfig, CharacterPhotos, FighterId } from './types';

export const CHARACTER_PHOTOS_KEY = 'jagu_poonam_character_photos_v5';
export const DEFAULT_JAGU_PHOTO_URL = '/assets/aistudio/jagu_sprite.png?v=5';
export const DEFAULT_POONAM_PHOTO_URL = '/assets/aistudio/poonam_sprite.png?v=5';
export const MAX_PHOTO_UPLOAD_BYTES = 12 * 1024 * 1024;
export const NORMALIZED_PHOTO_SIZE = 320;
export const MIN_PHOTO_ZOOM = 1;
export const MAX_PHOTO_ZOOM = 2.8;
export const MAX_PHOTO_OFFSET = 0.5;

export function createDefaultCharacterPhotos(): CharacterPhotos {
  return {
    jagu: {
      dataUrl: DEFAULT_JAGU_PHOTO_URL,
      zoom: 1.75,
      offsetX: 0.14,
      offsetY: 0.5,
      flipX: false,
    },
    poonam: {
      dataUrl: DEFAULT_POONAM_PHOTO_URL,
      zoom: 1.75,
      offsetX: -0.14,
      offsetY: 0.5,
      flipX: false,
    },
  };
}

export function createEmptyCharacterPhotos(): CharacterPhotos {
  return { jagu: null, poonam: null };
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function isValidPhotoDataUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return (
    /^\/src\/assets\/images\/[a-z0-9_-]+\.(png|jpe?g|webp|gif)(\?v=\d+)?$/i.test(trimmed) ||
    /^\/assets\/aistudio\/[a-z0-9_-]+\.(png|jpe?g|webp|gif)(\?v=\d+)?$/i.test(trimmed)
  );
}

function isLegacySwappedOrUnversionedDefault(url: string, id: FighterId): boolean {
  const normalized = url.trim().toLowerCase();
  if (
    normalized.includes('/assets/aistudio/jagu_left_') ||
    normalized.includes('/assets/aistudio/poonam_right_')
  ) {
    return true;
  }
  if (id === 'jagu' && (normalized === '/assets/aistudio/jagu.png' || normalized.includes('jagu.png?v='))) {
    return true;
  }
  if (id === 'poonam' && (normalized === '/assets/aistudio/poonam.png' || normalized.includes('poonam.png?v='))) {
    return true;
  }
  return false;
}

export function clampPhotoConfig(raw: Partial<CharacterPhotoConfig>): CharacterPhotoConfig | null {
  if (!isValidPhotoDataUrl(raw.dataUrl)) return null;
  return {
    dataUrl: raw.dataUrl.trim(),
    zoom: clamp(typeof raw.zoom === 'number' ? raw.zoom : 1.15, MIN_PHOTO_ZOOM, MAX_PHOTO_ZOOM),
    offsetX: clamp(typeof raw.offsetX === 'number' ? raw.offsetX : 0, -MAX_PHOTO_OFFSET, MAX_PHOTO_OFFSET),
    offsetY: clamp(typeof raw.offsetY === 'number' ? raw.offsetY : 0, -MAX_PHOTO_OFFSET, MAX_PHOTO_OFFSET),
    flipX: Boolean(raw.flipX),
  };
}

export function parseStoredPhotos(rawJson: string | null): CharacterPhotos {
  const defaults = createDefaultCharacterPhotos();
  if (!rawJson) return defaults;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    const result: CharacterPhotos = {
      jagu: null,
      poonam: null,
    };
    (['jagu', 'poonam'] as FighterId[]).forEach((id) => {
      const entry = parsed[id];
      if (entry && typeof entry === 'object') {
        const clamped = clampPhotoConfig(entry as Partial<CharacterPhotoConfig>);
        if (clamped && isLegacySwappedOrUnversionedDefault(clamped.dataUrl, id)) {
          result[id] = defaults[id];
        } else {
          result[id] = clamped;
        }
      }
    });
    return result;
  } catch {
    return defaults;
  }
}

export function serializePhotos(photos: CharacterPhotos): string {
  return JSON.stringify({
    jagu: photos.jagu ? clampPhotoConfig(photos.jagu) : null,
    poonam: photos.poonam ? clampPhotoConfig(photos.poonam) : null,
  });
}

export function loadCharacterPhotos(): CharacterPhotos {
  try {
    return parseStoredPhotos(window.localStorage.getItem(CHARACTER_PHOTOS_KEY));
  } catch {
    return createDefaultCharacterPhotos();
  }
}

export function saveCharacterPhotos(photos: CharacterPhotos): boolean {
  try {
    window.localStorage.setItem(CHARACTER_PHOTOS_KEY, serializePhotos(photos));
    return true;
  } catch {
    return false;
  }
}

export interface PhotoDrawRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Computes cover-fit draw rectangle centered at (0,0) for an ellipse/circle portrait
 * of radius (radiusX, radiusY), applying zoom and normalized pan offsets.
 */
export function computePhotoDrawRect(
  naturalWidth: number,
  naturalHeight: number,
  radiusX: number,
  radiusY: number,
  config: Pick<CharacterPhotoConfig, 'zoom' | 'offsetX' | 'offsetY'>
): PhotoDrawRect {
  const diameterX = radiusX * 2;
  const diameterY = radiusY * 2;
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const baseScale = Math.max(diameterX / safeW, diameterY / safeH);
  const zoom = clamp(config.zoom, MIN_PHOTO_ZOOM, MAX_PHOTO_ZOOM);
  const w = safeW * baseScale * zoom;
  const h = safeH * baseScale * zoom;
  const ox = clamp(config.offsetX, -MAX_PHOTO_OFFSET, MAX_PHOTO_OFFSET) * diameterX;
  const oy = clamp(config.offsetY, -MAX_PHOTO_OFFSET, MAX_PHOTO_OFFSET) * diameterY;

  return {
    x: -w * 0.5 + ox,
    y: -h * 0.5 + oy,
    w,
    h,
  };
}

export function isSupportedImageMime(mimeType: string): boolean {
  return ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(
    mimeType.toLowerCase()
  );
}

/**
 * Loads an uploaded File, center-resizes its longest/shortest edge to a crisp square-friendly
 * bitmap so it renders smoothly at 60fps and persists cleanly in localStorage.
 */
export async function processImageFileToDataUrl(file: File): Promise<string> {
  if (!isSupportedImageMime(file.type)) {
    throw new Error('Please choose a PNG, JPG, WebP, or GIF image.');
  }
  if (file.size > MAX_PHOTO_UPLOAD_BYTES) {
    throw new Error('That image is too large. Please pick a photo under 12 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read that image file.'));
    };
    reader.onerror = () => reject(new Error('Could not read that image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode that image.'));
    el.src = rawDataUrl;
  });

  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const shortSide = Math.min(natW, natH);
  const scale = Math.min(1, NORMALIZED_PHOTO_SIZE / shortSide);
  const maxDim = 640;
  const targetW = Math.min(maxDim, Math.max(1, Math.round(natW * scale)));
  const targetH = Math.min(maxDim, Math.max(1, Math.round(natH * scale)));
  const finalScale = Math.min(1, maxDim / Math.max(targetW, targetH));

  const outW = Math.max(1, Math.round(targetW * finalScale));
  const outH = Math.max(1, Math.round(targetH * finalScale));

  const offscreen = document.createElement('canvas');
  offscreen.width = outW;
  offscreen.height = outH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image processing.');
  }

  ctx.clearRect(0, 0, outW, outH);
  ctx.drawImage(img, 0, 0, outW, outH);

  // Preserve transparency for PNG/WebP, compress JPEGs smoothly
  const outputType = file.type === 'image/png' ? 'image/png' : 'image/webp';
  const compressed = offscreen.toDataURL(outputType, 0.88);
  if (isValidPhotoDataUrl(compressed)) {
    return compressed;
  }
  return offscreen.toDataURL('image/png');
}
