import { Play, Star } from 'lucide-react';
import { BOT_DIFFICULTY_META } from '../game/bot';
import { ARENA_META } from '../game/physics';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onLeaveOnline?: () => void;
  onOpenReview: () => void;
  onWatchBestShot?: () => void;
}

export function StatusModal({
  hud,
  onResume,
  onRestart,
  onTitle,
  onLeaveOnline,
  onOpenReview,
  onWatchBestShot,
}: StatusModalProps) {
  const arenaName = ARENA_META[hud.arena]?.name ?? 'Sunlit Valley';
  const diffLabel = BOT_DIFFICULTY_META[hud.difficulty]?.label ?? 'Easy';

  if (hud.mode === 'paused') {
    return (
      <div className="arcade-scrim safe-modal-pad fixed inset-0 z-30 flex items-center justify-center">
        <div
          className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[360px] flex-col items-center gap-4 overflow-y-auto rounded-3xl border-[4px] border-[#3B2316] p-5 text-center sm:gap-5 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
        >
          <h2 id="pause-title" className="font-display text-4xl font-extrabold text-[#3B2316]">
            Paused
          </h2>
          <p className="text-sm font-semibold text-[#7A563C]">
            {arenaName}
            {hud.matchMode === 'vs_ai' ? ` · ${diffLabel} Bot` : ' · 2 Players'} · Round {hud.round} · Wind {Math.abs(hud.wind)} {hud.wind > 0 ? '→' : hud.wind < 0 ? '←' : '·'}
          </p>
          <div className="flex w-full flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="arcade-gloss font-display cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FF6187] to-[#D63258] py-2.5 text-xl font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]"
            >
              <span className="relative z-10">Resume</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="arcade-gloss font-display cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FDE047] to-[#F59E0B] py-2.5 text-lg font-extrabold text-[#3B2316] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]"
            >
              <span className="relative z-10">Restart Duel</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="arcade-gloss cursor-pointer rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#F7EBD5] py-2 text-sm font-bold text-[#6B4A35] shadow-[0_2px_0_rgba(59,35,22,0.22)] hover:to-[#EFE0C2]"
            >
              <span className="relative z-10">Back to Title</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.mode === 'gameover') {
    const jaguWon = hud.stats.winner === 'jagu';
    const is2P = hud.matchMode === 'local_2p';
    const isOnline = hud.matchMode === 'online';
    const isBothHumans = is2P || isOnline;
    const isHost = hud.onlineRole !== 'guest';
    const accuracy =
      hud.stats.jaguShots > 0 ? Math.round((hud.stats.jaguHits / hud.stats.jaguShots) * 100) : 0;
    const p2Accuracy =
      hud.stats.poonamShots > 0 ? Math.round((hud.stats.poonamHits / hud.stats.poonamShots) * 100) : 0;

    return (
      <div className="arcade-scrim safe-modal-pad fixed inset-0 z-30 flex items-center justify-center">
        <div
          className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[430px] flex-col items-center gap-3.5 overflow-y-auto rounded-3xl border-[4px] border-[#3B2316] p-5 text-center sm:gap-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="result-title"
        >
          <div className="flex flex-col items-center gap-1">
            <h2
              id="result-title"
              className={`font-display text-4xl font-extrabold sm:text-5xl ${
                jaguWon ? 'text-[#E8436A]' : 'text-[#1D8FA6]'
              }`}
            >
              {jaguWon ? `${hud.p1Name || 'Blaze'} Wins!` : `${hud.p2Name || 'Nova'} Wins!`}
            </h2>
            <p className="text-sm font-semibold text-[#7A563C]">
              {isOnline
                ? `Online room #${hud.onlineRoomCode || '----'} · ${hud.stats.rounds} rounds`
                : is2P
                ? `${arenaName} champion in ${hud.stats.rounds} rounds!`
                : jaguWon
                ? `Beat ${diffLabel} Bot in ${arenaName}!`
                : `${diffLabel} Bot won — adjust for the wind and take another shot.`}
            </p>
          </div>

          {isBothHumans ? (
            <div className="grid w-full grid-cols-2 gap-2.5">
              <div className="flex flex-col items-center rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FFF0F4] to-[#FFDCE6] p-3 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.85),0_3px_0_#3B2316]">
                <span className="font-display text-lg font-extrabold text-[#E8436A]">
                  {isOnline
                    ? isHost
                      ? `${hud.p1Name || 'Blaze'} (You)`
                      : hud.p1Name || 'Blaze'
                    : `${hud.p1Name || 'Blaze'} (P1)`}
                </span>
                <span className="text-xs font-bold tabular-nums text-[#3B2316]">
                  {accuracy}% acc · {hud.stats.jaguDamageDealt} dmg
                </span>
                <span className="text-[11px] font-bold text-[#7A563C]">
                  {hud.stats.jaguHeadshots} headshots
                </span>
              </div>
              <div className="flex flex-col items-center rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#ECF9FC] to-[#D4EEF5] p-3 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.85),0_3px_0_#3B2316]">
                <span className="font-display text-lg font-extrabold text-[#1D8FA6]">
                  {isOnline
                    ? !isHost
                      ? `${hud.p2Name || 'Nova'} (You)`
                      : hud.p2Name || 'Nova'
                    : `${hud.p2Name || 'Nova'} (P2)`}
                </span>
                <span className="text-xs font-bold tabular-nums text-[#3B2316]">
                  {p2Accuracy}% acc · {hud.stats.poonamDamageDealt} dmg
                </span>
                <span className="text-[11px] font-bold text-[#7A563C]">
                  {hud.stats.poonamHeadshots} headshots
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="grid w-full grid-cols-3 gap-2">
                <div className="flex flex-col items-center rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FFF9EB] to-[#FBEBC6] p-2.5 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.88),0_3px_0_#3B2316]">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#7A563C]">Score</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums text-[#3B2316]">
                    {hud.stats.score}
                  </span>
                </div>
                <div className="flex flex-col items-center rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FFF9EB] to-[#FBEBC6] p-2.5 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.88),0_3px_0_#3B2316]">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#7A563C]">Accuracy</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums text-[#3B2316]">
                    {accuracy}%
                  </span>
                </div>
                <div className="flex flex-col items-center rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FFF9EB] to-[#FBEBC6] p-2.5 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.88),0_3px_0_#3B2316]">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#7A563C]">Best</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums text-[#3B2316]">
                    {hud.stats.bestScore}
                  </span>
                </div>
              </div>
              <p className="text-xs font-bold tabular-nums text-[#6B4A35]">
                Rounds {hud.stats.rounds} · Headshots {hud.stats.jaguHeadshots} · Damage {hud.stats.jaguDamageDealt}
              </p>
            </>
          )}

          <div className="flex w-full flex-col gap-2.5 pt-1">
            <button
              type="button"
              data-testid="post-match-rate-btn"
              onClick={onOpenReview}
              className="arcade-gloss font-display flex items-center justify-center gap-2 cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FCD34D] to-[#F59E0B] py-2.5 text-lg font-extrabold text-[#3B2316] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
            >
              <Star className="h-5 w-5 fill-[#3B2316] text-[#3B2316]" aria-hidden="true" />
              <span>Rate Your Match</span>
            </button>
            <div className={hud.hasBestShot && onWatchBestShot ? 'grid w-full grid-cols-2 gap-2.5' : 'flex w-full'}>
              {hud.hasBestShot && onWatchBestShot && (
                <button
                  type="button"
                  data-testid="watch-best-shot-btn"
                  onClick={onWatchBestShot}
                  className="arcade-gloss font-display flex cursor-pointer flex-col items-center justify-center rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#38BDF8] to-[#0284C7] px-2 py-2.5 text-base font-extrabold leading-tight text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:text-lg"
                >
                  <span className="relative z-10 inline-flex items-center gap-1">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Watch Best Shot</span>
                  </span>
                  {hud.bestShotSummary && (
                    <span className="relative z-10 text-[10px] font-bold text-[#E0F2FE]">
                      {hud.bestShotSummary}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="arcade-gloss font-display flex-1 cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FF6187] to-[#D63258] px-2 py-3 text-xl font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:text-2xl"
              >
                <span className="relative z-10">{isBothHumans || jaguWon ? 'Play Again' : 'Try Again'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={isOnline ? (onLeaveOnline ?? onTitle) : onTitle}
              className="arcade-gloss cursor-pointer rounded-2xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-white to-[#F7EBD5] py-2 text-sm font-bold text-[#6B4A35] shadow-[0_2px_0_rgba(59,35,22,0.22)] hover:to-[#EFE0C2]"
            >
              <span className="relative z-10">{isOnline ? 'Leave Room' : 'Title Screen'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
