import { useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Mountain,
  RotateCcw,
  Settings,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Users,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { BOT_DIFFICULTY_META, DIFFICULTY_ORDER } from '../game/bot';
import { ARENA_META } from '../game/physics';
import { WEATHER_MODES, WEATHER_ORDER, type WeatherMode } from '../game/weather';
import type { ArenaId, Difficulty, MatchMode } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  matchMode: MatchMode;
  arena: ArenaId;
  availableArenas: ArenaId[];
  deletedMapCount: number;
  difficulty: Difficulty;
  weather: WeatherMode;
  onSelectMatchMode: (mode: MatchMode) => void;
  onSelectArena: (arena: ArenaId) => void;
  onDeleteArena: (arena: ArenaId) => void;
  onResetArenas: () => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onSelectWeather: (weather: WeatherMode) => void;
  onStart: () => void;
  onOpenPhotos: () => void;
  onOpenVoices: () => void;
  onOpenCustomize: () => void;
  onOpenReview: () => void;
  onOpenCustomMapModal: () => void;
  customPhotoCount: number;
  hasCustomLoadout?: boolean;
}

export function TitleOverlay({
  matchMode,
  arena,
  availableArenas,
  deletedMapCount,
  difficulty,
  weather,
  onSelectMatchMode,
  onSelectArena,
  onDeleteArena,
  onResetArenas,
  onSelectDifficulty,
  onSelectWeather,
  onStart,
  onOpenPhotos,
  onOpenVoices,
  onOpenCustomize,
  onOpenReview,
  onOpenCustomMapModal,
  customPhotoCount,
  hasCustomLoadout = false,
}: TitleOverlayProps) {
  const MAPS_PER_PAGE = 4;
  const [activeSlide, setActiveSlide] = useState<'main' | 'setup'>('main');
  const [manageMaps, setManageMaps] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<ArenaId | null>(null);
  const [mapPage, setMapPage] = useState(0);
  const canDeleteAny = availableArenas.length > 1;
  const isSetupSlide = activeSlide === 'setup';
  const totalMapPages = Math.max(1, Math.ceil(availableArenas.length / MAPS_PER_PAGE));
  const safeMapPage = Math.min(mapPage, totalMapPages - 1);
  const visibleArenas = availableArenas.slice(
    safeMapPage * MAPS_PER_PAGE,
    safeMapPage * MAPS_PER_PAGE + MAPS_PER_PAGE,
  );

  return (
    <>
      <div className="safe-title-pad pointer-events-none fixed inset-0 flex flex-col items-center justify-between overflow-hidden !pt-[max(0.25rem,env(safe-area-inset-top))]">
      {/* Two-Slide Horizontal Viewport Track */}
      <div className="relative flex w-full flex-1 items-start overflow-hidden">
        <div
          className={`flex w-[200%] shrink-0 transition-transform duration-300 ease-out will-change-transform ${
            isSetupSlide ? '-translate-x-1/2' : 'translate-x-0'
          }`}
        >
          {/* SLIDE 1: Main Home Screen */}
          <div
            aria-hidden={isSetupSlide}
            className={`flex w-1/2 shrink-0 flex-col items-center gap-1.5 pt-0 transition-opacity duration-200 sm:gap-2 [@media(max-height:500px)]:gap-1 ${
              isSetupSlide ? 'pointer-events-none opacity-0' : 'opacity-100'
            }`}
          >
            {/* Title Emblem */}
            <svg
              viewBox="0 16 640 160"
              className="w-[248px] max-w-[88vw] sm:w-[355px] md:w-[405px] [@media(max-height:500px)]:w-[220px] drop-shadow-[0_6px_0_rgba(59,35,22,0.28)]"
              role="img"
              aria-label="Bow Bashers"
            >
              {/* Crossed decorative wooden arrows behind emblem */}
              <g stroke="#3B2316" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
                <line x1="125" y1="158" x2="515" y2="34" stroke="#8C5A34" strokeWidth="10" />
                <line x1="125" y1="158" x2="515" y2="34" stroke="#3B2316" strokeWidth="15" opacity="0.25" />
                <polygon points="528,30 496,24 506,52" fill="#FBBF24" />
                <polygon points="116,162 146,166 136,142" fill="#E8436A" />

                <line x1="515" y1="158" x2="125" y2="34" stroke="#8C5A34" strokeWidth="10" />
                <polygon points="112,30 144,24 134,52" fill="#F59E0B" />
                <polygon points="524,162 494,166 504,142" fill="#1D8FA6" />
              </g>

              {/* Parchment Crest Banner */}
              <path
                d="M36 58 C140 36, 500 36, 604 58 L590 144 C486 162, 154 162, 50 144 Z"
                fill="#FFF8EB"
                stroke="#3B2316"
                strokeWidth="7"
                strokeLinejoin="round"
              />
              <path
                d="M54 70 C152 50, 488 50, 586 70 L574 132 C478 148, 162 148, 66 132 Z"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="3.5"
                strokeDasharray="10 7"
                opacity="0.7"
              />

              <text
                x="320"
                y="114"
                textAnchor="middle"
                fontFamily="'Baloo 2', system-ui, sans-serif"
                fontWeight="800"
                fontSize="52"
                fill="#E8436A"
                stroke="#3B2316"
                strokeWidth="9"
                style={{ paintOrder: 'stroke fill' }}
              >
                Bow Bashers
              </text>
            </svg>

            {/* Primary Menu Controls */}
            <div className="pointer-events-auto flex w-full max-w-[920px] flex-col items-center gap-1.5 px-10 sm:gap-2 sm:px-14 [@media(max-height:500px)]:gap-1">
              {/* Centered Solo Primary Action */}
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  data-start="true"
                  tabIndex={isSetupSlide ? -1 : 0}
                  onClick={onStart}
                  className="arcade-gloss font-display min-h-[48px] cursor-pointer rounded-2xl border-[3.5px] border-[#3B2316] bg-gradient-to-b from-[#FF6187] via-[#E8436A] to-[#CE2D54] px-11 py-2 text-xl font-extrabold tracking-wide text-[#FFF8EB] shadow-[0_5px_0_#3B2316,0_12px_20px_-8px_rgba(36,16,10,0.5)] transition-transform duration-100 hover:-translate-y-0.5 active:translate-y-1 active:shadow-[0_2px_0_#3B2316] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FBBF24] sm:px-14 sm:py-2.5 sm:text-2xl [@media(max-height:500px)]:min-h-[40px] [@media(max-height:500px)]:px-9 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-lg"
                >
                  <span className="relative z-10">{matchMode === 'online' ? 'Create / Join' : 'Start Duel'}</span>
                </button>
              </div>

              {/* Match Mode + Bot Difficulty + Wind/Weather */}
              <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                <div
                  className="arcade-glass flex flex-wrap items-center justify-center gap-0.5 rounded-xl border-[2px] border-[#3B2316] p-0.5 [@media(max-height:500px)]:p-0.5"
                  role="group"
                  aria-label="Game Mode"
                >
                  <button
                    type="button"
                    tabIndex={isSetupSlide ? -1 : 0}
                    aria-pressed={matchMode === 'vs_ai'}
                    onClick={() => onSelectMatchMode('vs_ai')}
                    className={`flex min-h-[30px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-extrabold transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-xs [@media(max-height:500px)]:min-h-[26px] [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 ${
                      matchMode === 'vs_ai'
                        ? 'bg-[#E8436A] text-[#FFF8EB]'
                        : 'text-[#6B4A35] hover:bg-[#F7EBD5]'
                    }`}
                  >
                    <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>vs Bot</span>
                  </button>
                  <button
                    type="button"
                    tabIndex={isSetupSlide ? -1 : 0}
                    aria-pressed={matchMode === 'local_2p'}
                    onClick={() => onSelectMatchMode('local_2p')}
                    className={`flex min-h-[30px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-extrabold transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-xs [@media(max-height:500px)]:min-h-[26px] [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 ${
                      matchMode === 'local_2p'
                        ? 'bg-[#1D8FA6] text-[#FFF8EB]'
                        : 'text-[#6B4A35] hover:bg-[#F7EBD5]'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>2 Players</span>
                  </button>
                  <button
                    type="button"
                    tabIndex={isSetupSlide ? -1 : 0}
                    aria-pressed={matchMode === 'online'}
                    onClick={() => onSelectMatchMode('online')}
                    className={`flex min-h-[30px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-extrabold transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-xs [@media(max-height:500px)]:min-h-[26px] [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 ${
                      matchMode === 'online'
                        ? 'bg-[#10B981] text-[#FFF8EB]'
                        : 'text-[#6B4A35] hover:bg-[#F7EBD5]'
                    }`}
                  >
                    <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Online</span>
                  </button>
                </div>

                {matchMode === 'vs_ai' && (
                  <div
                    className="arcade-glass flex items-center gap-0.5 rounded-xl border-[2px] border-[#3B2316] p-0.5 [@media(max-height:500px)]:p-0.5"
                    role="group"
                    aria-label="Opponent Difficulty"
                  >
                    {DIFFICULTY_ORDER.map((diffId) => {
                      const meta = BOT_DIFFICULTY_META[diffId];
                      const active = difficulty === diffId;
                      return (
                        <button
                          key={diffId}
                          type="button"
                          tabIndex={isSetupSlide ? -1 : 0}
                          onClick={() => onSelectDifficulty(diffId)}
                          title={meta.shortDesc}
                          className={`min-h-[30px] cursor-pointer whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-extrabold transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-xs [@media(max-height:500px)]:min-h-[26px] [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 ${
                            active ? '' : 'text-[#6B4A35] hover:bg-[#F7EBD5]'
                          }`}
                          style={
                            active
                              ? { backgroundColor: meta.accent, color: meta.textColor }
                              : undefined
                          }
                          aria-pressed={active}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div
                  className="arcade-glass flex items-center gap-0.5 rounded-xl border-[2px] border-[#3B2316] p-0.5 [@media(max-height:500px)]:p-0.5"
                  role="group"
                  aria-label="Weather & Wind Hazards"
                >
                  {WEATHER_ORDER.map((weatherId) => {
                    const meta = WEATHER_MODES[weatherId];
                    const active = weather === weatherId;
                    return (
                      <button
                        key={weatherId}
                        type="button"
                        tabIndex={isSetupSlide ? -1 : 0}
                        onClick={() => onSelectWeather(weatherId)}
                        title={meta.description}
                        className={`min-h-[30px] cursor-pointer whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-extrabold transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-xs [@media(max-height:500px)]:min-h-[26px] [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 ${
                          active
                            ? 'bg-[#0284C7] text-white shadow-[0_1px_0_#3B2316]'
                            : 'text-[#6B4A35] hover:bg-[#F7EBD5]'
                        }`}
                        aria-pressed={active}
                      >
                        {meta.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Arena Selector (4 maps per row with < / > cycle arrows) */}
              <div className="flex max-w-full flex-col items-center gap-1">
                <div
                  className="arcade-glass flex max-w-full flex-nowrap items-center justify-center gap-0.5 rounded-xl border-[2px] border-[#3B2316] p-0.5 sm:gap-1 [@media(max-height:500px)]:p-0.5"
                  role="group"
                  aria-label="Battle Arena"
                >
                  {totalMapPages > 1 && (
                    <button
                      type="button"
                      tabIndex={isSetupSlide ? -1 : 0}
                      data-testid="map-prev-btn"
                      aria-label="Previous maps"
                      title="Previous maps"
                      onClick={() => {
                        setMapPage((prev) => (prev - 1 + totalMapPages) % totalMapPages);
                        setConfirmDeleteId(null);
                      }}
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#3B2316] transition-colors hover:bg-[#F7EBD5] active:bg-[#EAD8B8] sm:h-8 sm:w-8"
                    >
                      <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  )}

                  <div className="flex min-w-0 flex-nowrap items-center gap-0.5 overflow-x-auto no-scrollbar sm:gap-1">
                    {visibleArenas.map((id) => {
                      const meta = ARENA_META[id];
                      const active = arena === id;
                      const isLast = !canDeleteAny;
                      const pendingDelete = confirmDeleteId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          tabIndex={isSetupSlide ? -1 : 0}
                          aria-pressed={!manageMaps ? active : undefined}
                          data-testid={`arena-btn-${id}`}
                          disabled={manageMaps && isLast}
                          onClick={() => {
                            if (manageMaps) {
                              if (!isLast) setConfirmDeleteId(id);
                            } else {
                              onSelectArena(id);
                            }
                          }}
                          title={
                            manageMaps
                              ? isLast
                                ? 'Keep at least 1 map'
                                : `Delete ${meta.name}`
                              : meta.shortDesc
                          }
                          className={`flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-xs [@media(max-height:500px)]:min-h-[26px] [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 ${
                            pendingDelete
                              ? 'bg-[#B91C1C] text-[#FFF8EB]'
                              : manageMaps && !isLast
                              ? 'bg-[#FEE2E2] text-[#991B1B] hover:bg-[#FCA5A5]'
                              : active
                              ? 'bg-[#3B2316] text-[#FFF8EB]'
                              : 'text-[#6B4A35] hover:bg-[#F7EBD5]'
                          }`}
                        >
                          {manageMaps ? (
                            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Mountain
                              className="h-3.5 w-3.5 shrink-0"
                              style={{ color: active ? '#FBBF24' : meta.accent }}
                              aria-hidden="true"
                            />
                          )}
                          <span>{meta.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {totalMapPages > 1 && (
                    <button
                      type="button"
                      tabIndex={isSetupSlide ? -1 : 0}
                      data-testid="map-next-btn"
                      aria-label="Next maps"
                      title="Next maps"
                      onClick={() => {
                        setMapPage((prev) => (prev + 1) % totalMapPages);
                        setConfirmDeleteId(null);
                      }}
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#3B2316] transition-colors hover:bg-[#F7EBD5] active:bg-[#EAD8B8] sm:h-8 sm:w-8"
                    >
                      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Tidy Map Actions Row */}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={isSetupSlide ? -1 : 0}
                    data-testid="sketch-map-btn"
                    onClick={onOpenCustomMapModal}
                    title="Sketch a new custom map"
                    className="flex min-h-[26px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border-[1.5px] border-[#3B2316] bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-extrabold text-[#137333] shadow-[0_2px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 sm:text-[11px]"
                  >
                    <Sparkles className="h-3 w-3 shrink-0 text-[#137333]" aria-hidden="true" />
                    <span>+ Sketch Map</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={isSetupSlide ? -1 : 0}
                    data-testid="manage-maps-btn"
                    aria-pressed={manageMaps}
                    onClick={() => {
                      setManageMaps((prev) => !prev);
                      setConfirmDeleteId(null);
                    }}
                    title={manageMaps ? 'Done removing maps' : 'Remove unwanted maps'}
                    className={`flex min-h-[26px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border-[1.5px] border-[#3B2316] px-2.5 py-0.5 text-[10px] font-extrabold shadow-[0_2px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 sm:text-[11px] ${
                      manageMaps
                        ? 'bg-[#3B2316] text-[#FFF8EB]'
                        : 'bg-[#FFF8EB]/95 text-[#7A563C] hover:bg-[#FEE2E2] hover:text-[#B91C1C]'
                    }`}
                  >
                    {manageMaps ? (
                      <>
                        <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Done</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Delete</span>
                      </>
                    )}
                  </button>

                  {deletedMapCount > 0 && (
                    <button
                      type="button"
                      tabIndex={isSetupSlide ? -1 : 0}
                      data-testid="reset-maps-btn"
                      onClick={() => {
                        onResetArenas();
                        setConfirmDeleteId(null);
                        setManageMaps(false);
                        setMapPage(0);
                      }}
                      title="Restore all deleted maps"
                      className="flex min-h-[26px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border-[1.5px] border-[#3B2316] bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-extrabold text-[#92400E] shadow-[0_2px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 sm:text-[11px]"
                    >
                      <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Reset Maps</span>
                    </button>
                  )}

                  {totalMapPages > 1 && (
                    <span
                      aria-label={`Map page ${safeMapPage + 1} of ${totalMapPages}`}
                      className="rounded-md bg-[#3B2316]/75 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#FFF8EB]"
                    >
                      {safeMapPage + 1}/{totalMapPages}
                    </span>
                  )}
                </div>

                {/* Inline Delete Confirmation Step */}
                {confirmDeleteId && (
                  <div
                    role="alertdialog"
                    aria-label={`Confirm delete ${ARENA_META[confirmDeleteId].name}`}
                    data-testid="delete-map-confirm"
                    className="flex flex-wrap items-center justify-center gap-2 rounded-xl border-[2.5px] border-[#3B2316] bg-[#FFF8EB] px-3 py-1.5 text-xs font-extrabold text-[#3B2316] shadow-[0_4px_0_#3B2316]"
                  >
                    <span>Delete &ldquo;{ARENA_META[confirmDeleteId].name}&rdquo;?</span>
                    <button
                      type="button"
                      tabIndex={isSetupSlide ? -1 : 0}
                      data-testid="cancel-delete-map-btn"
                      onClick={() => setConfirmDeleteId(null)}
                      className="cursor-pointer rounded-lg border-2 border-[#3B2316] bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#6B4A35] hover:bg-[#F7EBD5]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      tabIndex={isSetupSlide ? -1 : 0}
                      data-testid="confirm-delete-map-btn"
                      onClick={() => {
                        onDeleteArena(confirmDeleteId);
                        setConfirmDeleteId(null);
                        if (availableArenas.length <= 2) {
                          setManageMaps(false);
                        }
                      }}
                      className="cursor-pointer rounded-lg border-2 border-[#3B2316] bg-[#DC2626] px-2.5 py-0.5 text-[11px] font-extrabold text-[#FFF8EB] hover:bg-[#B91C1C]"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* SLIDE 2: Customize & Audio Screen */}
          <div
            aria-hidden={!isSetupSlide}
            className={`flex w-1/2 shrink-0 flex-col items-center gap-3 px-3 pt-2 transition-opacity duration-200 sm:gap-4 sm:pt-4 [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:pt-1 ${
              isSetupSlide ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            {/* Centered Section Title */}
            <div className="pointer-events-auto flex w-full max-w-[520px] items-center justify-center px-12">
              <span className="arcade-glass font-display rounded-2xl border-[3px] border-[#3B2316] bg-[#FFF8EB]/95 px-5 py-1.5 text-sm font-extrabold tracking-wide text-[#3B2316] shadow-[0_3px_0_#3B2316] sm:text-base">
                Customize &amp; Audio
              </span>
            </div>

            {/* Dedicated Setup Panel */}
            <div className="arcade-glass-modal pointer-events-auto flex w-full max-w-[520px] flex-col items-center gap-3 rounded-3xl border-[3.5px] border-[#3B2316] bg-[#FFF8EB]/95 p-4 shadow-[0_8px_0_rgba(59,35,22,0.28)] sm:gap-4 sm:p-6">
              <p className="text-center text-xs font-bold text-[#7A563C] sm:text-sm">
                Personalize fighter photos, hit voice lines, and custom characters &amp; weapons.
              </p>

              <div className="grid w-full grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  tabIndex={isSetupSlide ? 0 : -1}
                  onClick={onOpenPhotos}
                  className="arcade-gloss flex min-h-[68px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FCE7F3] to-[#FBCFE8] px-3 py-3 text-sm font-extrabold text-[#9D174D] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:min-h-[82px] sm:text-base"
                >
                  <Camera className="h-6 w-6 text-[#BE185D]" aria-hidden="true" />
                  <span>Photos{customPhotoCount > 0 ? ` (${customPhotoCount})` : ''}</span>
                </button>

                <button
                  type="button"
                  tabIndex={isSetupSlide ? 0 : -1}
                  onClick={onOpenVoices}
                  className="arcade-gloss flex min-h-[68px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#CFFAFE] to-[#A5F3FC] px-3 py-3 text-sm font-extrabold text-[#155E75] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:min-h-[82px] sm:text-base"
                >
                  <Volume2 className="h-6 w-6 text-[#0E7490]" aria-hidden="true" />
                  <span>Voices</span>
                </button>
              </div>

              <button
                type="button"
                data-testid="open-customize-btn"
                tabIndex={isSetupSlide ? 0 : -1}
                onClick={onOpenCustomize}
                className="arcade-gloss font-display flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FFE17D] via-[#FBBF24] to-[#B45309] px-6 py-3 text-base font-extrabold tracking-wide text-[#27150C] shadow-[0_4px_0_#3B2316,0_10px_20px_-6px_rgba(245,158,11,0.55)] transition-transform duration-100 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 active:shadow-[0_2px_0_#3B2316] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFF8EB] sm:min-h-[60px] sm:text-lg"
              >
                <Sparkles className="relative z-10 h-5 w-5 shrink-0 text-[#27150C]" aria-hidden="true" />
                <span className="relative z-10">Customize Characters &amp; Weapons</span>
                {hasCustomLoadout && (
                  <span
                    aria-label="Custom loadout active"
                    className="relative z-10 h-3 w-3 rounded-full border-[1.5px] border-[#3B2316] bg-[#10B981] shadow-[0_2px_0_rgba(0,0,0,0.2)]"
                  />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Safe Margin Links & Hint */}
      <div className="pointer-events-auto flex flex-col items-center gap-1 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            data-testid="open-review-btn"
            onClick={onOpenReview}
            className="arcade-glass flex cursor-pointer items-center gap-1.5 rounded-xl border-[2px] border-[#3B2316] bg-[#FFF8EB] px-3 py-1 text-xs font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
          >
            <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
            <span>Rate / Review</span>
          </button>
        </div>
        <p className="font-display text-xs font-extrabold tracking-wide text-[#FFF8EB] sm:text-sm [@media(max-height:500px)]:text-[11px] hud-text-stroke-sm">
          Developed by Krishna Panchal
        </p>
        <a
          href="https://instagram.com/the_krishna_panchal_182"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="instagram-badge-link"
          aria-label="Follow Krishna Panchal on Instagram (@the_krishna_panchal_182)"
          className="arcade-gloss inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#3B2316] bg-gradient-to-r from-[#C13584] via-[#E1306C] to-[#F77737] px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-[#FFF8EB] shadow-[0_2px_0_#3B2316] transition-transform duration-100 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBBF24] sm:px-3 sm:text-xs [@media(max-height:500px)]:text-[10px]"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
            <circle cx="12" cy="12" r="4.2" />
            <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
          </svg>
          <span>@the_krishna_panchal_182</span>
        </a>
        <p className="text-[10px] font-bold tracking-wide text-[#FFF8EB] sm:text-xs [@media(max-height:500px)]:hidden hud-text-stroke-sm">
          Drag to aim &amp; release · 1–5 Power-ups · Arrows + Space · P Pause
        </p>
      </div>
      </div>

      {/* Pinned Middle-Right Floating SETUP Edge Tab (Home -> Customize & Audio) */}
      <div
        aria-hidden={isSetupSlide}
        className={`fixed right-0 top-1/2 z-50 -translate-y-1/2 transition-all duration-200 ${
          isSetupSlide
            ? 'pointer-events-none translate-x-full opacity-0'
            : 'pointer-events-auto translate-x-0 opacity-100'
        }`}
      >
        <button
          type="button"
          data-testid="open-setup-slide-btn"
          aria-label="Open Customize & Audio screen"
          tabIndex={isSetupSlide ? -1 : 0}
          onClick={() => setActiveSlide('setup')}
          className="arcade-gloss flex cursor-pointer flex-col items-center justify-center gap-1 rounded-l-2xl rounded-r-none border-[2.5px] border-r-0 border-[#3B2316] bg-gradient-to-b from-[#FFE17D] via-[#FBBF24] to-[#E59819] py-2.5 pl-2.5 pr-[max(0.625rem,env(safe-area-inset-right))] text-[#27150C] shadow-[-3px_4px_0_#3B2316,0_10px_20px_-6px_rgba(36,16,10,0.48)] transition-all duration-100 hover:pl-3.5 hover:brightness-105 active:translate-y-0.5 active:shadow-[-1px_2px_0_#3B2316] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFF8EB] sm:py-3 sm:pl-3 sm:pr-[max(0.75rem,env(safe-area-inset-right))]"
        >
          {(hasCustomLoadout || customPhotoCount > 0) && (
            <span
              aria-label="Custom setup active"
              className="absolute left-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-[1.5px] border-[#3B2316] bg-[#10B981]"
            />
          )}
          <Settings className="relative z-10 h-5 w-5 shrink-0 text-[#27150C]" aria-hidden="true" />
          <span className="font-display relative z-10 text-[10px] font-extrabold uppercase leading-none tracking-wider text-[#27150C] sm:text-[11px]">
            Setup
          </span>
          <ChevronRight className="relative z-10 h-3.5 w-3.5 shrink-0 text-[#27150C]" aria-hidden="true" />
        </button>
      </div>

      {/* Pinned Top-Left Floating BACK Button (Customize & Audio -> Home) */}
      <div
        aria-hidden={!isSetupSlide}
        className={`fixed left-[max(12px,env(safe-area-inset-left))] top-[max(12px,env(safe-area-inset-top))] z-50 transition-all duration-200 sm:left-4 sm:top-4 ${
          isSetupSlide
            ? 'pointer-events-auto translate-x-0 opacity-100'
            : 'pointer-events-none -translate-x-4 opacity-0'
        }`}
      >
        <button
          type="button"
          data-testid="setup-back-btn"
          aria-label="Back to main menu"
          tabIndex={isSetupSlide ? 0 : -1}
          onClick={() => setActiveSlide('main')}
          className="arcade-gloss font-display flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FFF8EB] via-[#FCEFD6] to-[#F3DCBA] px-3.5 py-1.5 text-sm font-extrabold uppercase tracking-wide text-[#3B2316] shadow-[0_3px_0_#3B2316,0_8px_16px_-6px_rgba(36,16,10,0.42)] transition-transform duration-100 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FBBF24] sm:px-4 sm:py-2 sm:text-base"
        >
          <ArrowLeft className="relative z-10 h-4 w-4 shrink-0 text-[#3B2316] sm:h-5 sm:w-5" aria-hidden="true" />
          <span className="relative z-10">Back</span>
        </button>
      </div>
    </>
  );
}
