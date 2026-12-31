import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Lock,
  LogOut,
  Maximize2,
  MessageCircle,
  Mic,
  Minimize2,
  Pause,
  RotateCcw,
  Send,
  Shield,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { BOT_DIFFICULTY_META } from '../game/bot';
import { ARENA_META, POWERUP_META, POWERUP_ORDER } from '../game/physics';
import type { CharacterPhotos, ChatLine, HudSnapshot, PowerUpId } from '../game/types';
import { DefaultAvatarSvg, PortraitCanvas } from './PhotoModal';

interface GameHudProps {
  hud: HudSnapshot;
  photos: CharacterPhotos;
  onOpenPhotos: () => void;
  onOpenVoices: () => void;
  onSelectPowerUp: (id: PowerUpId) => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onLeaveOnline?: () => void;
  onQuickFire: () => void;
  latestBanter: string;
  banterVisible: boolean;
  banterError: string;
  chatPending: boolean;
  chatHistory: ChatLine[];
  onSendChat: (text: string) => void;
}

function PowerUpIcon({ id }: { id: PowerUpId }) {
  switch (id) {
    case 'triple':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" aria-hidden="true">
          <path d="M5 18L11 5M12 19V4M19 18L13 5" stroke="#3B2316" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M5 18L11 5M12 19V4M19 18L13 5" stroke="#0EA5E9" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="12" cy="4.5" r="2" fill="#0EA5E9" stroke="#3B2316" strokeWidth="1.2" />
        </svg>
      );
    case 'heavy':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" aria-hidden="true">
          <polygon points="12,3 20,12 12,21 4,12" fill="#A855F7" stroke="#3B2316" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="12,6 16,12 12,12" fill="#E9D5FF" opacity="0.8" />
        </svg>
      );
    case 'fire':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" aria-hidden="true">
          <path
            d="M12 3C14 7 18 9.2 18 14a6 6 0 11-12 0c0-2.6 1.5-4.7 3-6.2.1 1.6 1 2.7 1.9 2.7-.2-2.6 1.1-5.6 1.1-7.5z"
            fill="#F97316"
            stroke="#3B2316"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M12 12c1.2 1.4 2.2 2.5 2.2 4a2.2 2.2 0 11-4.4 0c0-1.5 1-2.6 2.2-4z" fill="#FDE047" />
        </svg>
      );
    case 'eagle':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="#FEF08A" stroke="#3B2316" strokeWidth="2" />
          <circle cx="12" cy="12" r="4" fill="#EAB308" stroke="#3B2316" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="1.4" fill="#3B2316" />
        </svg>
      );
    case 'heal':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" aria-hidden="true">
          <path
            d="M12 20s-7-4.5-8.5-9A4.8 4.8 0 0112 6.8 4.8 4.8 0 0120.5 11C19 15.5 12 20 12 20z"
            fill="#EC4899"
            stroke="#3B2316"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="9" cy="10" r="1.4" fill="#FBCFE8" />
        </svg>
      );
  }
}

const POWERUP_HALO_CLASS: Record<PowerUpId, string> = {
  triple: 'bg-[#E0F2FE] border-[#7DD3FC]',
  heavy: 'bg-[#F3E8FF] border-[#D8B4FE]',
  fire: 'bg-[#FFEDD5] border-[#FDBA74]',
  eagle: 'bg-[#FEF9C3] border-[#FDE047]',
  heal: 'bg-[#FCE7F3] border-[#F9A8D4]',
};

export function GameHud({
  hud,
  photos,
  onOpenPhotos,
  onOpenVoices,
  onSelectPowerUp,
  onToggleMute,
  onTogglePause,
  onRestart,
  onLeaveOnline,
  onQuickFire,
  latestBanter,
  banterVisible,
  banterError,
  chatPending,
  chatHistory,
  onSendChat,
}: GameHudProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const supported = Boolean(
      typeof document !== 'undefined' &&
        typeof document.documentElement?.requestFullscreen === 'function' &&
        document.fullscreenEnabled
    );
    setCanFullscreen(supported);
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = () => {
    if (!canFullscreen) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const jaguPct = Math.max(0, Math.min(100, (hud.jaguHp / hud.jaguMaxHp) * 100));
  const jaguGhostPct = Math.max(jaguPct, Math.min(100, (hud.jaguGhostHp / hud.jaguMaxHp) * 100));
  const poonamPct = Math.max(0, Math.min(100, (hud.poonamHp / hud.poonamMaxHp) * 100));
  const poonamGhostPct = Math.max(poonamPct, Math.min(100, (hud.poonamGhostHp / hud.poonamMaxHp) * 100));

  const windSpeed = Math.abs(hud.wind);
  const windDir = hud.wind > 0 ? '→' : hud.wind < 0 ? '←' : '·';
  const arenaName = ARENA_META[hud.arena]?.name ?? 'Sunlit Valley';
  const isOnline = hud.matchMode === 'online';
  const myFighter = isOnline && hud.onlineRole === 'guest' ? 'poonam' : 'jagu';
  const opponentFighter = myFighter === 'jagu' ? 'poonam' : 'jagu';
  const opponentName = opponentFighter === 'jagu' ? 'Blaze' : 'Nova';
  const isHumanAiming = isOnline
    ? hud.turnPhase === (myFighter === 'jagu' ? 'jagu_aim' : 'poonam_aim')
    : hud.turnPhase === 'jagu_aim' || (hud.matchMode === 'local_2p' && hud.turnPhase === 'poonam_aim');
  const isOpponentTurn =
    isOnline &&
    hud.mode === 'playing' &&
    hud.turnPhase === (opponentFighter === 'jagu' ? 'jagu_aim' : 'poonam_aim');

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || chatPending) return;
    onSendChat(cleaned);
    setDraft('');
  };

  const utilityButtons = (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Voice settings"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenVoices();
        }}
        className="arcade-gloss flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#FBEED4] text-[#1D8FA6] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:h-9 sm:w-9 [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
      >
        <Mic className="relative z-10 h-3.5 w-3.5 sm:h-4 sm:w-4" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Edit character photos"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenPhotos();
        }}
        className="arcade-gloss hidden h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#FBEED4] text-[#E8436A] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] md:flex [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
      >
        <Camera className="relative z-10 h-4 w-4" />
      </button>
      {canFullscreen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          onClick={(e) => {
            e.currentTarget.blur();
            handleToggleFullscreen();
          }}
          className="arcade-gloss flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#FBEED4] text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:h-9 sm:w-9 [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
        >
          {isFullscreen ? <Minimize2 className="relative z-10 h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Maximize2 className="relative z-10 h-3.5 w-3.5 sm:h-4 sm:w-4" />}
        </button>
      )}
      <button
        type="button"
        tabIndex={-1}
        aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleMute();
        }}
        className="arcade-gloss flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#FBEED4] text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:h-9 sm:w-9 [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
      >
        {hud.muted ? <VolumeX className="relative z-10 h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Volume2 className="relative z-10 h-3.5 w-3.5 sm:h-4 sm:w-4" />}
      </button>
      {isOnline ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Leave online room"
          title="Leave room"
          onClick={(e) => {
            e.currentTarget.blur();
            onLeaveOnline?.();
          }}
          className="arcade-gloss flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FEE2E2] to-[#FECACA] text-[#B91C1C] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:h-9 sm:w-9 [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
        >
          <LogOut className="relative z-10 h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>
      ) : (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="arcade-gloss flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#FBEED4] text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:h-9 sm:w-9 [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
          >
            <Pause className="relative z-10 h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart duel"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="arcade-gloss hidden h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#FBEED4] text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] md:flex [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
          >
            <RotateCcw className="relative z-10 h-4 w-4" />
          </button>
        </>
      )}
    </>
  );

  return (
    <div className="safe-hud-pad pointer-events-none fixed inset-0 flex flex-col justify-between overflow-hidden">
      {/* Top Perimeter Status Wrapper */}
      <div className="flex w-full flex-col gap-1.5">
        <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1.5 sm:gap-3">
          {/* Blaze Health Cluster (Left) */}
          <div className="flex min-w-0 flex-col items-start justify-self-stretch gap-1">
            <div
              data-testid="blaze-health-card"
              className={`arcade-glass flex w-full max-w-[244px] flex-col gap-1 rounded-2xl border-[3px] border-[#3B2316] px-2 py-1.5 transition-all duration-150 sm:px-3.5 sm:py-1.5 [@media(max-height:500px)]:gap-0.5 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 ${
                hud.activePlayer === 'jagu' ? 'ring-2 ring-[#FBBF24] ring-offset-1 ring-offset-transparent' : 'opacity-92'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <div className="h-5 w-5 shrink-0 overflow-hidden rounded-full border-2 border-[#3B2316] bg-[#FFE5EC] shadow-[0_1.5px_0_#3B2316] sm:h-6 sm:w-6 [@media(max-height:500px)]:h-5 [@media(max-height:500px)]:w-5">
                    {hud.p1AvatarUrl ? (
                      <img src={hud.p1AvatarUrl} alt={hud.p1Name || 'Blaze'} className="block h-full w-full object-cover object-top" />
                    ) : photos.jagu ? (
                      <PortraitCanvas id="jagu" photo={photos.jagu} size={24} className="block h-full w-full" />
                    ) : (
                      <DefaultAvatarSvg id="jagu" className="block h-full w-full" />
                    )}
                  </div>
                  <span className="font-display truncate text-xs font-extrabold leading-none text-[#E8436A] sm:text-lg [@media(max-height:500px)]:text-sm">
                    {hud.p1Name || 'Blaze'}
                  </span>
                </div>
                <span className="shrink-0 text-[10px] font-extrabold tabular-nums text-[#3B2316] sm:text-xs" data-testid="jagu-hp">
                  {hud.jaguHp}/{hud.jaguMaxHp}
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full border-2 border-[#3B2316] bg-[#DEC7A3] shadow-[inset_0_2px_3px_rgba(59,35,22,0.3)] sm:h-3.5 [@media(max-height:500px)]:h-2.5">
                {/* Delayed white-to-gold damage drain ghost bar */}
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#FFFDF2] via-[#FEF08A] to-[#F59E0B] transition-[width] duration-200 ease-out"
                  style={{ width: `${jaguGhostPct}%` }}
                />
                {/* Glossy primary HP bar */}
                <div
                  className={`absolute inset-y-0 left-0 transition-[width] duration-100 ease-out ${
                    jaguPct <= 28
                      ? 'bg-gradient-to-b from-[#FF6B6B] via-[#EF4444] to-[#B91C1C]'
                      : 'bg-gradient-to-b from-[#FF7596] via-[#E8436A] to-[#C82E54]'
                  }`}
                  style={{ width: `${jaguPct}%` }}
                >
                  <div className="h-[44%] w-full bg-gradient-to-b from-white/55 to-transparent" />
                </div>
              </div>
            </div>
            {((hud.jaguStreak ?? 0) >= 2 || hud.jaguShield || hud.jaguDoubleDmg) && (
              <div className="flex flex-wrap items-center gap-1">
                {(hud.jaguStreak ?? 0) >= 2 && (
                  <div
                    data-testid="jagu-streak"
                    className="inline-flex items-center gap-1 rounded-full border-2 border-[#3B2316] bg-gradient-to-r from-[#FDE047] via-[#FB923C] to-[#F97316] px-2 py-0.5 text-[10px] font-black tracking-wide text-[#3B2316] shadow-[0_2px_0_#3B2316] sm:px-2.5 sm:text-xs"
                  >
                    <span aria-hidden="true">🔥</span>
                    <span className="tabular-nums">{hud.jaguStreak}x Streak</span>
                  </div>
                )}
                {hud.jaguShield && (
                  <div
                    data-testid="jagu-shield"
                    title="Shield active — 50% damage reduction on next hit"
                    className="inline-flex items-center gap-0.5 rounded-full border-2 border-[#3B2316] bg-gradient-to-b from-[#BAE6FD] to-[#38BDF8] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-[#0C4A6E] shadow-[0_2px_0_#3B2316] sm:px-2 sm:text-[11px]"
                  >
                    <Shield className="h-3 w-3 shrink-0 fill-white/70 stroke-[#0C4A6E]" aria-hidden="true" />
                    <span>SHIELD</span>
                  </div>
                )}
                {hud.jaguDoubleDmg && (
                  <div
                    data-testid="jagu-double-dmg"
                    title="2x Damage active on next shot"
                    className="inline-flex items-center gap-0.5 rounded-full border-2 border-[#3B2316] bg-gradient-to-b from-[#FEF08A] to-[#FACC15] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-[#3B2316] shadow-[0_2px_0_#3B2316] sm:px-2 sm:text-[11px]"
                  >
                    <Zap className="h-3 w-3 shrink-0 fill-[#EA580C] stroke-[#3B2316]" aria-hidden="true" />
                    <span>2X</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Center Wind, Round & Arena Medallion */}
          <div className="arcade-glass flex shrink-0 flex-col items-center justify-self-center gap-0.5 rounded-2xl border-[3px] border-[#3B2316] px-2.5 py-1 sm:px-4 sm:py-1.5">
            <div className="flex items-center gap-1 text-[9px] font-bold tracking-wide text-[#7A563C] sm:text-[11px]">
              <span>R{hud.round}</span>
              <span aria-hidden="true">·</span>
              {isOnline ? (
                <>
                  <span className="font-mono font-extrabold text-[#047857]">
                    #{hud.onlineRoomCode || '----'}
                  </span>
                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                  <span
                    className="hidden font-extrabold sm:inline"
                    style={{ color: myFighter === 'jagu' ? '#E8436A' : '#1D8FA6' }}
                  >
                    You: {myFighter === 'jagu' ? 'Blaze' : 'Nova'}
                  </span>
                </>
              ) : (
                <>
                  <span className="hidden md:inline">{arenaName}</span>
                  {hud.matchMode === 'vs_ai' ? (
                    <>
                      <span className="hidden md:inline" aria-hidden="true">·</span>
                      <span className="font-extrabold" style={{ color: hud.difficulty === 'pro' ? '#E8436A' : hud.difficulty === 'hard' ? '#1D8FA6' : '#B45309' }}>
                        {BOT_DIFFICULTY_META[hud.difficulty]?.label ?? 'Easy'}
                      </span>
                    </>
                  ) : (
                    <span className="md:hidden">2P</span>
                  )}
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="flex items-center gap-0.5 sm:gap-1" aria-label={`Wind ${windSpeed} kilometers per hour`}>
                <Wind className="h-3 w-3 text-[#1D8FA6] sm:h-4 sm:w-4" aria-hidden="true" />
                <span className="font-display text-xs font-extrabold leading-none text-[#3B2316] tabular-nums sm:text-lg [@media(max-height:500px)]:text-sm">
                  {windDir} {windSpeed}
                </span>
              </div>
              <span className="text-[10px] font-bold text-[#B38D69] sm:text-xs" aria-hidden="true">|</span>
              <span
                data-testid="distance-readout"
                aria-label={`Distance ${hud.distanceMeters ?? 0} meters`}
                className="font-display text-xs font-extrabold leading-none text-[#B45309] tabular-nums sm:text-base [@media(max-height:500px)]:text-xs"
              >
                {hud.distanceMeters ?? 0}m
              </span>
            </div>
          </div>

          {/* Nova Health Cluster (Right — exact symmetrical width with Blaze) */}
          <div className="flex min-w-0 flex-col items-end justify-self-stretch gap-1">
            <div
              data-testid="nova-health-card"
              className={`arcade-glass flex w-full max-w-[244px] flex-col gap-1 rounded-2xl border-[3px] border-[#3B2316] px-2 py-1.5 transition-all duration-150 sm:px-3.5 sm:py-1.5 [@media(max-height:500px)]:gap-0.5 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 ${
                hud.activePlayer === 'poonam' ? 'ring-2 ring-[#FBBF24] ring-offset-1 ring-offset-transparent' : 'opacity-92'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="shrink-0 text-[10px] font-extrabold tabular-nums text-[#3B2316] sm:text-xs" data-testid="poonam-hp">
                  {hud.poonamHp}/{hud.poonamMaxHp}
                </span>
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="font-display truncate text-xs font-extrabold leading-none text-[#1D8FA6] sm:text-lg [@media(max-height:500px)]:text-sm">
                    {hud.p2Name || 'Nova'}
                  </span>
                  <div className="h-5 w-5 shrink-0 overflow-hidden rounded-full border-2 border-[#3B2316] bg-[#DFF4F8] shadow-[0_1.5px_0_#3B2316] sm:h-6 sm:w-6 [@media(max-height:500px)]:h-5 [@media(max-height:500px)]:w-5">
                    {hud.p2AvatarUrl ? (
                      <img src={hud.p2AvatarUrl} alt={hud.p2Name || 'Nova'} className="block h-full w-full object-cover object-top" />
                    ) : photos.poonam ? (
                      <PortraitCanvas id="poonam" photo={photos.poonam} size={24} className="block h-full w-full" />
                    ) : (
                      <DefaultAvatarSvg id="poonam" className="block h-full w-full" />
                    )}
                  </div>
                </div>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full border-2 border-[#3B2316] bg-[#DEC7A3] shadow-[inset_0_2px_3px_rgba(59,35,22,0.3)] sm:h-3.5 [@media(max-height:500px)]:h-2.5">
                {/* Delayed white-to-gold damage drain ghost bar */}
                <div
                  className="absolute inset-y-0 right-0 bg-gradient-to-l from-[#FFFDF2] via-[#FEF08A] to-[#F59E0B] transition-[width] duration-200 ease-out"
                  style={{ width: `${poonamGhostPct}%` }}
                />
                {/* Glossy primary HP bar */}
                <div
                  className={`absolute inset-y-0 right-0 transition-[width] duration-100 ease-out ${
                    poonamPct <= 28
                      ? 'bg-gradient-to-b from-[#FF6B6B] via-[#EF4444] to-[#B91C1C]'
                      : 'bg-gradient-to-b from-[#3EC9E4] via-[#1D8FA6] to-[#116C80]'
                  }`}
                  style={{ width: `${poonamPct}%` }}
                >
                  <div className="h-[44%] w-full bg-gradient-to-b from-white/55 to-transparent" />
                </div>
              </div>
            </div>
            {((hud.poonamStreak ?? 0) >= 2 || hud.poonamShield || hud.poonamDoubleDmg) && (
              <div className="flex flex-wrap items-center justify-end gap-1">
                {hud.poonamShield && (
                  <div
                    data-testid="poonam-shield"
                    title="Shield active — 50% damage reduction on next hit"
                    className="inline-flex items-center gap-0.5 rounded-full border-2 border-[#3B2316] bg-gradient-to-b from-[#BAE6FD] to-[#38BDF8] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-[#0C4A6E] shadow-[0_2px_0_#3B2316] sm:px-2 sm:text-[11px]"
                  >
                    <Shield className="h-3 w-3 shrink-0 fill-white/70 stroke-[#0C4A6E]" aria-hidden="true" />
                    <span>SHIELD</span>
                  </div>
                )}
                {hud.poonamDoubleDmg && (
                  <div
                    data-testid="poonam-double-dmg"
                    title="2x Damage active on next shot"
                    className="inline-flex items-center gap-0.5 rounded-full border-2 border-[#3B2316] bg-gradient-to-b from-[#FEF08A] to-[#FACC15] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-[#3B2316] shadow-[0_2px_0_#3B2316] sm:px-2 sm:text-[11px]"
                  >
                    <Zap className="h-3 w-3 shrink-0 fill-[#EA580C] stroke-[#3B2316]" aria-hidden="true" />
                    <span>2X</span>
                  </div>
                )}
                {(hud.poonamStreak ?? 0) >= 2 && (
                  <div
                    data-testid="poonam-streak"
                    className="inline-flex items-center gap-1 rounded-full border-2 border-[#3B2316] bg-gradient-to-r from-[#FDE047] via-[#FB923C] to-[#F97316] px-2 py-0.5 text-[10px] font-black tracking-wide text-[#3B2316] shadow-[0_2px_0_#3B2316] sm:px-2.5 sm:text-xs"
                  >
                    <span aria-hidden="true">🔥</span>
                    <span className="tabular-nums">{hud.poonamStreak}x Streak</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Right-Aligned Utility Icons Row (keeps Blaze & Nova cards 100% symmetrical on desktop & mobile) */}
        <div className="pointer-events-auto flex w-full items-center justify-end gap-1 sm:gap-1.5">
          {utilityButtons}
        </div>
      </div>

      {/* Compact Floating Off-Screen Target Distance Badge (Bowmasters-style) */}
      {hud.mode === 'playing' &&
        hud.flowState === 'PlayerAiming' &&
        hud.opponentOffscreenSide && (
          (() => {
            const targetId = hud.activePlayer === 'jagu' ? 'poonam' : 'jagu';
            const isLeft = hud.opponentOffscreenSide === 'left';
            const targetPhoto = photos[targetId];
            const accentBg = targetId === 'jagu' ? 'bg-[#FFE5EC]' : 'bg-[#DFF4F8]';
            const accentText = targetId === 'jagu' ? 'text-[#E8436A]' : 'text-[#1D8FA6]';
            return (
              <div
                data-testid="target-distance-badge"
                aria-label={`${targetId === 'jagu' ? 'Blaze' : 'Nova'} ${hud.distanceMeters ?? 0} meters ${isLeft ? 'left' : 'right'}`}
                className={`pointer-events-none fixed top-[42%] z-20 -translate-y-1/2 ${
                  isLeft ? 'left-2.5 sm:left-4' : 'right-2.5 sm:right-4'
                }`}
              >
                <div className="arcade-glass flex items-center gap-1.5 rounded-2xl border-[3px] border-[#3B2316] px-2 py-1.5 shadow-[0_3px_0_#3B2316] sm:gap-2 sm:px-2.5 sm:py-2">
                  {isLeft && (
                    <ArrowLeft
                      className={`h-4 w-4 shrink-0 stroke-[3] sm:h-5 sm:w-5 ${accentText}`}
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={`h-8 w-8 shrink-0 overflow-hidden rounded-full border-2 border-[#3B2316] shadow-[0_1.5px_0_#3B2316] sm:h-9 sm:w-9 ${accentBg}`}
                  >
                    {(targetId === 'jagu' ? hud.p1AvatarUrl : hud.p2AvatarUrl) ? (
                      <img
                        src={targetId === 'jagu' ? hud.p1AvatarUrl : hud.p2AvatarUrl}
                        alt={targetId === 'jagu' ? hud.p1Name || 'Blaze' : hud.p2Name || 'Nova'}
                        className="block h-full w-full object-cover object-top"
                      />
                    ) : targetPhoto ? (
                      <PortraitCanvas
                        id={targetId}
                        photo={targetPhoto}
                        size={36}
                        className="block h-full w-full"
                      />
                    ) : (
                      <DefaultAvatarSvg id={targetId} className="block h-full w-full" />
                    )}
                  </div>
                  <span className="font-display whitespace-nowrap text-xs font-extrabold tabular-nums text-[#3B2316] sm:text-sm">
                    {hud.distanceMeters ?? 0} m
                  </span>
                  {!isLeft && (
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 stroke-[3] sm:h-5 sm:w-5 ${accentText}`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            );
          })()
        )}

      {/* Speech Bubble for Live Banter or Online Opponent Chat */}
      {banterVisible && latestBanter && (
        <div
          className={`pointer-events-none fixed top-24 z-10 max-w-[220px] sm:top-20 sm:max-w-[290px] [@media(max-height:500px)]:top-14 ${
            isOnline && opponentFighter === 'jagu' ? 'left-3 sm:left-5' : 'right-3 sm:right-5'
          }`}
        >
          <div className="arcade-glass rounded-2xl border-[3px] border-[#3B2316] px-3 py-1.5 sm:px-3.5 sm:py-2">
            <p
              className={`font-display text-xs font-extrabold ${
                opponentFighter === 'jagu' ? 'text-[#E8436A]' : 'text-[#1D8FA6]'
              }`}
            >
              {isOnline ? opponentName : 'Nova'}
            </p>
            <p className="text-[11px] font-bold leading-snug text-[#3B2316] sm:text-sm">{latestBanter}</p>
          </div>
        </div>
      )}

      {/* Optional Compact Chat Drawer */}
      {chatOpen && (
        <div className="arcade-glass-modal pointer-events-auto fixed bottom-20 right-3 z-20 flex w-[280px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border-[3px] border-[#3B2316] sm:bottom-24 sm:right-5 [@media(max-height:500px)]:bottom-16">
          <div className="flex items-center justify-between border-b-2 border-[#E6D3B3] bg-[#F7EBD5]/75 px-3 py-2">
            <span className="font-display text-sm font-extrabold text-[#1D8FA6]">
              {isOnline ? `Live Chat · #${hud.onlineRoomCode || '----'}` : 'Chat with Nova'}
            </span>
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setChatOpen(false)}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#3B2316] hover:bg-[#E8D5B7]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex max-h-[140px] flex-col gap-2 overflow-y-auto px-3 py-2 text-xs [@media(max-height:500px)]:max-h-[100px]">
            {chatHistory.length === 0 ? (
              <p className="font-medium text-[#7A563C]">
                {isOnline ? `Send a live message to ${opponentName}!` : 'Say hi or tease Nova about their aim!'}
              </p>
            ) : (
              chatHistory.map((m) => {
                const isMine = isOnline ? m.sender === myFighter : m.sender === 'jagu';
                return (
                  <div
                    key={m.id}
                    className={`max-w-[88%] rounded-xl border-2 border-[#3B2316] px-2.5 py-1.5 font-semibold leading-snug ${
                      isMine
                        ? 'self-end bg-[#FFE3EB] text-[#3B2316]'
                        : 'self-start bg-[#DFF4F8] text-[#3B2316]'
                    }`}
                  >
                    {m.text}
                  </div>
                );
              })
            )}
            {banterError && (
              <p className="rounded-lg bg-[#FEE2E2] px-2 py-1 text-[11px] font-bold text-[#991B1B]">
                {banterError}
              </p>
            )}
          </div>
          <form onSubmit={handleSubmitChat} className="flex items-center gap-1.5 border-t-2 border-[#E6D3B3] p-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={isOnline ? 'Message opponent...' : 'Write to Nova...'}
              maxLength={120}
              aria-label={isOnline ? 'Message opponent' : 'Message Nova'}
              className="min-w-0 flex-1 rounded-xl border-2 border-[#3B2316] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3B2316] placeholder:text-[#9C7A62] focus:outline-none focus:ring-2 focus:ring-[#1D8FA6]"
            />
            <button
              type="submit"
              disabled={chatPending || !draft.trim()}
              aria-label={isOnline ? 'Send message to opponent' : 'Send message to Nova'}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-[#3B2316] bg-[#1D8FA6] text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Bottom Perimeter Dock */}
      <div className="flex w-full flex-col items-center gap-1 [@media(max-height:500px)]:gap-0.5">
        {isOpponentTurn ? (
          <div
            className="flex items-center gap-1.5 rounded-full border-[2.5px] border-[#3B2316] bg-[#3B2316]/88 px-3.5 py-1 text-xs font-extrabold text-[#FFF8EB] shadow-[0_3px_0_rgba(59,35,22,0.45)] backdrop-blur-sm sm:text-sm"
            role="status"
            aria-live="polite"
            data-testid="opponent-turn-indicator"
          >
            <Lock className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
            <span>Opponent&apos;s Turn... ({opponentName})</span>
          </div>
        ) : (
          <div className="flex max-w-full items-center gap-1.5 truncate px-1 text-[11px] font-extrabold text-[#FFF8EB] sm:gap-2 sm:text-sm [@media(max-height:500px)]:text-[11px] hud-text-stroke-sm">
            <span className="truncate" data-testid="turn-label">{hud.lastBanner}</span>
            {isHumanAiming && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 tabular-nums" data-testid="aim-readout">
                  {hud.aimAngleDeg}° / {hud.aimPowerPct}%
                </span>
              </>
            )}
          </div>
        )}

        <div
          className={`arcade-glass no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border-[3px] border-[#3B2316] px-1.5 pb-2 pt-3 touch-pan-x transition-opacity sm:gap-2 sm:px-2.5 sm:pb-2 sm:pt-3 [@media(max-height:500px)]:px-1.5 [@media(max-height:500px)]:pb-1.5 [@media(max-height:500px)]:pt-2.5 ${
            isOpponentTurn ? 'opacity-80' : ''
          }`}
        >
          {POWERUP_ORDER.map((id) => {
            const meta = POWERUP_META[id];
            const count = hud.stock[id];
            const active = hud.selectedArrow === id;
            const depleted = count <= 0;
            const disabled = !hud.canSelectPowerUp || depleted;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectPowerUp(id);
                }}
                title={`${meta.label} (${meta.keyHint}) — ${meta.shortDesc}`}
                aria-label={`${meta.label} power-up, ${count} left`}
                aria-pressed={active}
                className={`relative flex min-h-[44px] min-w-[43px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-xl border-2 px-1 py-1 transition-all duration-100 sm:min-h-[46px] sm:min-w-[76px] sm:flex-row sm:gap-1.5 sm:px-2.5 [@media(max-height:500px)]:min-h-[38px] [@media(max-height:500px)]:min-w-[62px] [@media(max-height:500px)]:py-0.5 ${
                  active
                    ? 'border-[#3B2316] bg-gradient-to-b from-[#FEF08A] via-[#FBBF24] to-[#F59E0B] -translate-y-0.5 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75),0_3px_0_#3B2316] ring-2 ring-[#FFF8EB]/85'
                    : depleted
                    ? 'arcade-chip-empty cursor-not-allowed border-[#B89D7A] opacity-65 shadow-[inset_0_1px_2px_rgba(59,35,22,0.16)]'
                    : disabled
                    ? 'cursor-not-allowed border-[#C8B08E] bg-gradient-to-b from-[#FAF3E6] to-[#EDE0C9] opacity-60 shadow-[0_2px_0_rgba(59,35,22,0.28)]'
                    : 'border-[#3B2316] bg-gradient-to-b from-white via-[#FFFDF7] to-[#FBEED4] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.95),0_3px_0_#3B2316] hover:-translate-y-0.5 hover:from-white hover:to-[#FFEEC8] active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]'
                }`}
              >
                {/* Glossy top specular sheen strip */}
                {!depleted && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-[2px] top-[1px] h-[42%] rounded-t-[8px] bg-gradient-to-b from-white/65 to-transparent"
                  />
                )}
                <span
                  className={`relative z-10 flex h-5 w-5 items-center justify-center rounded-full border sm:h-6 sm:w-6 ${
                    active
                      ? 'border-[#3B2316]/35 bg-[#FFF8EB]/90'
                      : depleted
                      ? 'border-[#C8B08E]/70 bg-[#E6D7BF]/60 grayscale'
                      : POWERUP_HALO_CLASS[id]
                  }`}
                >
                  <PowerUpIcon id={id} />
                </span>
                <span
                  className={`font-display relative z-10 text-[9px] font-extrabold leading-none sm:text-xs ${
                    depleted ? 'text-[#7A5E47]' : 'text-[#3B2316]'
                  }`}
                >
                  {meta.label}
                </span>
                {/* Stock / Depleted badge */}
                <span
                  className={`absolute -right-1 -top-2 z-20 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[1.5px] px-1 text-[9px] font-extrabold tabular-nums sm:-right-1.5 sm:h-5 sm:min-w-[20px] sm:border-2 sm:text-[10px] ${
                    active
                      ? 'border-[#3B2316] bg-gradient-to-b from-[#FF6B8E] to-[#E8436A] text-[#FFF8EB] shadow-[0_1.5px_0_#3B2316]'
                      : depleted
                      ? 'border-[#A68A6B] bg-[#EFE3CF] text-[#8C7055]'
                      : 'border-[#3B2316] bg-gradient-to-b from-[#5C3924] to-[#3B2316] text-[#FFF8EB] shadow-[0_1.5px_0_rgba(59,35,22,0.5)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          <div className="mx-0.5 h-7 w-[2px] shrink-0 rounded-full bg-[#D8C09B] sm:h-8" aria-hidden="true" />

          <button
            type="button"
            disabled={!hud.canSelectPowerUp}
            onClick={(e) => {
              e.currentTarget.blur();
              onQuickFire();
            }}
            aria-label="Fire arrow"
            className={`arcade-gloss font-display flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border-2 border-[#3B2316] px-3 text-xs font-extrabold text-[#FFF8EB] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-[0_1.5px_0_rgba(59,35,22,0.4)] sm:min-h-[46px] sm:px-4 sm:text-sm [@media(max-height:500px)]:min-h-[38px] ${
              (hud.activePlayer === 'poonam' && hud.matchMode === 'local_2p') ||
              (isOnline && myFighter === 'poonam')
                ? 'bg-gradient-to-b from-[#2CC0DB] to-[#177E94]'
                : 'bg-gradient-to-b from-[#FF6187] to-[#D63258]'
            }`}
          >
            <span className="relative z-10">Shoot</span>
          </button>

          <button
            type="button"
            aria-label={isOnline ? 'Toggle live chat' : 'Toggle chat with Nova'}
            aria-expanded={chatOpen}
            onClick={(e) => {
              e.currentTarget.blur();
              setChatOpen((v) => !v);
            }}
            className={`arcade-gloss flex min-h-[44px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:min-h-[46px] sm:min-w-[44px] [@media(max-height:500px)]:min-h-[38px] [@media(max-height:500px)]:min-w-[38px] ${
              chatOpen
                ? 'bg-gradient-to-b from-[#2CC0DB] to-[#177E94] text-white'
                : 'bg-gradient-to-b from-[#F0FAFC] to-[#CFEAF2] text-[#1D8FA6]'
            }`}
          >
            <MessageCircle className="relative z-10 h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
