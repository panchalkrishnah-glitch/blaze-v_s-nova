import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { FlipHorizontal2, RotateCcw, Upload, X } from 'lucide-react';
import {
  computePhotoDrawRect,
  createDefaultCharacterPhotos,
  MAX_PHOTO_OFFSET,
  MAX_PHOTO_ZOOM,
  MIN_PHOTO_ZOOM,
  processImageFileToDataUrl,
} from '../game/photos';
import type { CharacterPhotoConfig, CharacterPhotos, FighterId } from '../game/types';

interface DefaultAvatarSvgProps {
  id: FighterId;
  className?: string;
}

export function DefaultAvatarSvg({ id, className }: DefaultAvatarSvgProps) {
  const isJagu = id === 'jagu';
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <rect width="80" height="80" fill={isJagu ? '#FFE5EC' : '#DFF4F8'} />
      {isJagu ? (
        <>
          {/* Pink salwar torso peek */}
          <rect x="18" y="56" width="44" height="28" rx="8" fill="#E11D62" stroke="#3B2316" strokeWidth="3" />
          {/* Rear hair bun & jasmine gajra */}
          <circle cx="19" cy="40" r="10" fill="#241B18" stroke="#3B2316" strokeWidth="2.5" />
          <circle cx="24" cy="33" r="3" fill="#FEFCE8" stroke="#92400E" strokeWidth="1" />
          <circle cx="25" cy="40" r="3" fill="#FEFCE8" stroke="#92400E" strokeWidth="1" />
          <circle cx="24" cy="47" r="3" fill="#FEFCE8" stroke="#92400E" strokeWidth="1" />
          {/* Chibi Head */}
          <rect x="20" y="16" width="44" height="44" rx="20" fill="#EAA878" stroke="#3B2316" strokeWidth="3" />
          {/* Hair dome */}
          <path d="M20 34 Q22 14 44 15 Q62 16 64 31 Q52 24 40 26 Q28 26 20 34 Z" fill="#241B18" stroke="#3B2316" strokeWidth="2.5" />
          {/* Bindi */}
          <circle cx="45" cy="29" r="2.2" fill="#DC2626" />
          {/* Glasses & Eyes */}
          <rect x="30" y="32" width="12" height="9" rx="2" fill="rgba(255,255,255,0.2)" stroke="#1F1B18" strokeWidth="2" />
          <rect x="46" y="32" width="12" height="9" rx="2" fill="rgba(255,255,255,0.2)" stroke="#1F1B18" strokeWidth="2" />
          <line x1="42" y1="36" x2="46" y2="36" stroke="#1F1B18" strokeWidth="2" />
          <circle cx="37" cy="36.5" r="2" fill="#2B1B14" />
          <circle cx="53" cy="36.5" r="2" fill="#2B1B14" />
          {/* Smile */}
          <path d="M39 48 Q45 53 51 48" fill="none" stroke="#3B2316" strokeWidth="2.4" strokeLinecap="round" />
        </>
      ) : (
        <>
          {/* Blue striped kurta torso peek */}
          <rect x="18" y="56" width="44" height="28" rx="8" fill="#2C3C57" stroke="#3B2316" strokeWidth="3" />
          <line x1="28" y1="57" x2="28" y2="80" stroke="#5E78A3" strokeWidth="2" />
          <line x1="40" y1="57" x2="40" y2="80" stroke="#5E78A3" strokeWidth="2" />
          <line x1="52" y1="57" x2="52" y2="80" stroke="#5E78A3" strokeWidth="2" />
          {/* Chibi Head */}
          <rect x="16" y="18" width="44" height="42" rx="20" fill="#E3A170" stroke="#3B2316" strokeWidth="3" />
          {/* CANADA Cap */}
          <path d="M15 30 Q18 10 40 11 Q60 11 61 30 Z" fill="#525964" stroke="#3B2316" strokeWidth="2.6" />
          <path d="M30 27 Q16 24 6 33 Q16 36 30 30 Z" fill="#3C424B" stroke="#3B2316" strokeWidth="2.2" />
          <rect x="24" y="17" width="24" height="9" rx="2" fill="#CBD5E1" stroke="#3B2316" strokeWidth="1.5" />
          <text x="36" y="23.8" textAnchor="middle" fontSize="5.4" fontWeight="900" fill="#1E293B" fontFamily="sans-serif">
            CANADA
          </text>
          {/* Glasses & Eyes */}
          <rect x="21" y="33" width="12" height="9" rx="2" fill="rgba(255,255,255,0.2)" stroke="#1F1B18" strokeWidth="2" />
          <rect x="37" y="33" width="12" height="9" rx="2" fill="rgba(255,255,255,0.2)" stroke="#1F1B18" strokeWidth="2" />
          <line x1="33" y1="37" x2="37" y2="37" stroke="#1F1B18" strokeWidth="2" />
          <circle cx="26" cy="37.5" r="2" fill="#2B1B14" />
          <circle cx="42" cy="37.5" r="2" fill="#2B1B14" />
          {/* Smile */}
          <path d="M29 48 Q35 53 41 48" fill="none" stroke="#3B2316" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

interface PortraitCanvasProps {
  id: FighterId;
  photo: CharacterPhotoConfig;
  size: number;
  className?: string;
}

/**
 * Draws a cropped circular character photo using the exact same cover-fit math
 * as the battlefield renderer so HUD badges and modal previews match gameplay 1:1.
 */
export function PortraitCanvas({ id, photo, size, className }: PortraitCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const draw = (img: HTMLImageElement) => {
      const r = size * 0.5;
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(r, r, r, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      ctx.fillStyle = id === 'jagu' ? '#FFE5EC' : '#DFF4F8';
      ctx.fillRect(0, 0, size, size);

      ctx.translate(r, r);
      if (photo.flipX) ctx.scale(-1, 1);

      const rect = computePhotoDrawRect(img.naturalWidth, img.naturalHeight, r, r, photo);
      ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    };

    const existing = imgRef.current;
    if (existing && existing.src === photo.dataUrl && existing.complete && existing.naturalWidth > 0) {
      draw(existing);
      return;
    }

    const img = new Image();
    imgRef.current = img;
    let cancelled = false;
    img.onload = () => {
      if (!cancelled) draw(img);
    };
    img.src = photo.dataUrl;

    return () => {
      cancelled = true;
    };
  }, [id, photo, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={className}
      aria-hidden="true"
    />
  );
}

interface CharacterCardProps {
  id: FighterId;
  label: string;
  accentClass: string;
  ringBorder: string;
  photo: CharacterPhotoConfig | null;
  onChange: (next: CharacterPhotoConfig | null) => void;
}

function CharacterCard({ id, label, accentClass, ringBorder, photo, onChange }: CharacterCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setError('');
    try {
      const dataUrl = await processImageFileToDataUrl(file);
      onChange({
        dataUrl,
        zoom: 1.12,
        offsetX: 0,
        offsetY: 0,
        flipX: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load that image.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={`${label} character photo`}
      className="flex flex-col items-center gap-3 rounded-2xl border-[3px] border-[#3B2316] bg-[#FFF4DC] p-3.5 shadow-[0_4px_0_#3B2316]"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <h3 className={`font-display text-2xl font-extrabold leading-none ${accentClass}`}>{label}</h3>
        {photo && (
          <button
            type="button"
            onClick={() => {
              setError('');
              onChange(null);
            }}
            aria-label={`Reset ${label} photo to default`}
            className="flex cursor-pointer items-center gap-1 rounded-lg border-2 border-[#3B2316] bg-white px-2 py-1 text-[11px] font-bold text-[#6B4A35] hover:bg-[#F7EBD5]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Default
          </button>
        )}
      </div>

      {/* Circular Portrait Preview */}
      <div
        className={`relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-[4px] border-[#3B2316] bg-white shadow-[0_4px_0_#3B2316] ring-4 ${ringBorder}`}
      >
        {photo ? (
          <PortraitCanvas id={id} photo={photo} size={104} className="block h-full w-full" />
        ) : (
          <DefaultAvatarSvg id={id} className="h-full w-full" />
        )}
      </div>

      {/* Upload Trigger */}
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        aria-label={`Upload ${label} photo`}
        className="sr-only"
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="font-display flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[2.5px] border-[#3B2316] bg-[#FFF8EB] px-3 py-2 text-sm font-extrabold text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 hover:bg-[#FBBF24] active:translate-y-0.5 disabled:cursor-wait disabled:opacity-60"
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        {busy ? 'Loading...' : photo ? `Change ${label}` : `Upload ${label}`}
      </button>

      {error && (
        <p role="alert" className="w-full rounded-xl border-2 border-[#DC2626] bg-[#FEE2E2] px-2.5 py-1.5 text-center text-[11px] font-bold text-[#991B1B]">
          {error}
        </p>
      )}

      {/* Framing Sliders when Custom Photo is Active */}
      {photo ? (
        <div className="flex w-full flex-col gap-2 pt-0.5">
          <label className="flex flex-col gap-0.5 text-[11px] font-extrabold text-[#5A3A24]">
            <span className="flex justify-between">
              <span>Zoom</span>
              <span className="tabular-nums">{Math.round(photo.zoom * 100)}%</span>
            </span>
            <input
              type="range"
              min={MIN_PHOTO_ZOOM}
              max={MAX_PHOTO_ZOOM}
              step={0.02}
              value={photo.zoom}
              onChange={(e) => onChange({ ...photo, zoom: Number(e.target.value) })}
              aria-label={`${label} photo zoom`}
              className="h-2 w-full cursor-pointer accent-[#E8436A]"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-extrabold text-[#5A3A24]">
            <span className="flex justify-between">
              <span>Left / Right</span>
              <span className="tabular-nums">{Math.round(photo.offsetX * 100)}%</span>
            </span>
            <input
              type="range"
              min={-MAX_PHOTO_OFFSET}
              max={MAX_PHOTO_OFFSET}
              step={0.01}
              value={photo.offsetX}
              onChange={(e) => onChange({ ...photo, offsetX: Number(e.target.value) })}
              aria-label={`${label} photo horizontal position`}
              className="h-2 w-full cursor-pointer accent-[#1D8FA6]"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-extrabold text-[#5A3A24]">
            <span className="flex justify-between">
              <span>Up / Down</span>
              <span className="tabular-nums">{Math.round(photo.offsetY * 100)}%</span>
            </span>
            <input
              type="range"
              min={-MAX_PHOTO_OFFSET}
              max={MAX_PHOTO_OFFSET}
              step={0.01}
              value={photo.offsetY}
              onChange={(e) => onChange({ ...photo, offsetY: Number(e.target.value) })}
              aria-label={`${label} photo vertical position`}
              className="h-2 w-full cursor-pointer accent-[#1D8FA6]"
            />
          </label>
          <button
            type="button"
            aria-pressed={photo.flipX}
            onClick={() => onChange({ ...photo, flipX: !photo.flipX })}
            className={`mt-0.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 border-[#3B2316] px-2.5 py-1 text-xs font-extrabold transition-colors ${
              photo.flipX ? 'bg-[#1D8FA6] text-white' : 'bg-white text-[#3B2316] hover:bg-[#F7EBD5]'
            }`}
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
            Flip Horizontal
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <p className="text-center text-[11px] font-semibold leading-snug text-[#7A563C]">
            Using animated cartoon face. Upload a photo or restore the character cutout!
          </p>
          <button
            type="button"
            onClick={() => onChange(createDefaultCharacterPhotos()[id])}
            className={`cursor-pointer rounded-lg border-2 border-[#3B2316] px-2.5 py-1 text-[11px] font-extrabold ${
              id === 'jagu'
                ? 'bg-[#FFE5EC] text-[#E8436A] hover:bg-[#FFD0DC]'
                : 'bg-[#DFF4F8] text-[#1D8FA6] hover:bg-[#C6EAF2]'
            }`}
          >
            Use {id === 'jagu' ? 'Blaze' : 'Nova'} Cutout
          </button>
        </div>
      )}
    </section>
  );
}

interface PhotoModalProps {
  photos: CharacterPhotos;
  onUpdatePhoto: (id: FighterId, next: CharacterPhotoConfig | null) => void;
  onClose: () => void;
  storageWarning?: string;
}

export function PhotoModal({ photos, onUpdatePhoto, onClose, storageWarning }: PhotoModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div
      className="arcade-scrim safe-modal-pad fixed inset-0 z-40 flex items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photos-modal-title"
        className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[560px] flex-col gap-4 overflow-y-auto rounded-3xl border-[4px] border-[#3B2316] p-4 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="photos-modal-title" className="font-display text-3xl font-extrabold leading-tight text-[#3B2316]">
              Character Photos
            </h2>
            <p className="text-xs font-semibold text-[#7A563C] sm:text-sm">
              Pick photos for Blaze and Nova. Saved right in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close character photos"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-white text-[#3B2316] shadow-[0_3px_0_#3B2316] hover:bg-[#F7EBD5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <CharacterCard
            id="jagu"
            label="Blaze"
            accentClass="text-[#E8436A]"
            ringBorder="ring-[#E8436A]/35"
            photo={photos.jagu}
            onChange={(next) => onUpdatePhoto('jagu', next)}
          />
          <CharacterCard
            id="poonam"
            label="Nova"
            accentClass="text-[#1D8FA6]"
            ringBorder="ring-[#1D8FA6]/35"
            photo={photos.poonam}
            onChange={(next) => onUpdatePhoto('poonam', next)}
          />
        </div>

        {storageWarning && (
          <p role="status" className="rounded-xl border-2 border-[#D97706] bg-[#FEF3C7] px-3 py-2 text-center text-xs font-bold text-[#92400E]">
            {storageWarning}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="arcade-gloss font-display cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FF6187] to-[#D63258] px-7 py-2 text-lg font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]"
          >
            <span className="relative z-10">Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
