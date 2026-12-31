import { useState } from 'react';
import { Mountain, Sparkles, X } from 'lucide-react';
import type { ArenaId } from '../game/types';
import { ARENA_ORDER, ARENA_META } from '../game/physics';
import { addCustomMap } from '../game/customMaps';

interface CustomMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMapCreated: (arenaId: ArenaId) => void;
}

export function CustomMapModal({ isOpen, onClose, onMapCreated }: CustomMapModalProps) {
  const [mapName, setMapName] = useState('Custom Ridge');
  const [baseArena, setBaseArena] = useState<ArenaId>('bowmasters_pits');
  const [hillIntensity, setHillIntensity] = useState<number>(1.2);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = mapName.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a name for your custom map.');
      return;
    }

    const meta = ARENA_META[baseArena];
    addCustomMap({
      name: trimmed,
      shortDesc: `${meta.name} style · ${Math.round(hillIntensity * 100)}% hills`,
      baseArena,
      hillMultiplier: hillIntensity,
    });

    onMapCreated(baseArena);
    onClose();
  };

  return (
    <div
      className="arcade-scrim safe-modal-pad fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-map-title"
        className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[460px] flex-col gap-4 overflow-hidden rounded-3xl border-[4px] border-[#3B2316] p-5 shadow-[0_12px_32px_rgba(36,16,10,0.45)] bg-[#FFF8EB] sm:p-6"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="custom-map-title"
              className="font-display flex items-center gap-2 text-2xl font-extrabold text-[#3B2316] sm:text-3xl"
            >
              <Mountain className="h-7 w-7 shrink-0 text-[#10B981]" aria-hidden="true" />
              Sketch Custom Map
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-[#7A563C]">
              Design your own undulating Bowmasters arena with custom hills &amp; theme!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-white text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-colors hover:bg-[#F7EBD5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 overflow-y-auto pr-0.5">
          {errorMsg && (
            <div className="rounded-xl border-2 border-[#B91C1C] bg-[#FEE2E2] p-2.5 text-xs font-extrabold text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="map-name-input" className="text-xs font-extrabold text-[#6B4A35]">
              Map Name:
            </label>
            <input
              id="map-name-input"
              type="text"
              maxLength={28}
              value={mapName}
              onChange={(e) => {
                setMapName(e.target.value);
                setErrorMsg(null);
              }}
              className="w-full rounded-xl border-2 border-[#3B2316] bg-white p-2.5 text-sm font-bold text-[#3B2316] focus:outline-none focus:ring-2 focus:ring-[#10B981]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-extrabold text-[#6B4A35]">
              Theme &amp; Physics Style:
            </label>
            <div className="grid grid-cols-2 gap-2">
              {ARENA_ORDER.map((id: ArenaId) => {
                const meta = ARENA_META[id];
                const selected = baseArena === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBaseArena(id)}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 p-2.5 text-left transition-all ${
                      selected
                        ? 'border-[#3B2316] bg-[#3B2316] text-white shadow-[0_2px_0_#3B2316]'
                        : 'border-[#3B2316]/30 bg-white text-[#3B2316] hover:bg-[#FFF4DC]'
                    }`}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-black/25"
                      style={{ backgroundColor: meta.accent }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold">{meta.name}</p>
                      <p className={`truncate text-[10px] font-semibold ${selected ? 'text-[#E5E7EB]' : 'text-[#7A563C]'}`}>
                        {meta.shortDesc.split('·')[0]}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="hill-intensity-slider" className="text-xs font-extrabold text-[#6B4A35]">
                Terrain Hillyness:
              </label>
              <span className="text-xs font-extrabold text-[#10B981]">
                {Math.round(hillIntensity * 100)}%
              </span>
            </div>
            <input
              id="hill-intensity-slider"
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={hillIntensity}
              onChange={(e) => setHillIntensity(parseFloat(e.target.value))}
              className="accent-[#10B981] cursor-pointer"
            />
            <p className="text-[10px] font-medium text-[#7A563C]">
              Higher intensity creates steeper ridges, deeper valleys, and more challenging arc shots!
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-4 py-2 text-xs font-extrabold text-[#6B4A35] shadow-[0_2px_0_#3B2316] hover:bg-[#F3E4CC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="arcade-gloss font-display cursor-pointer rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#10B981] to-[#059669] px-5 py-2 text-sm font-extrabold text-white shadow-[0_3px_0_#3B2316] hover:brightness-105"
            >
              Save &amp; Play Map
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
