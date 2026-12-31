import { useState } from 'react';
import { Check, Copy, Loader2, Mountain, Wifi, X } from 'lucide-react';
import { normalizeRoomCode, isValidRoomCode, type OnlineSnapshot } from '../game/online';
import { ARENA_META, ARENA_ORDER } from '../game/physics';
import type { ArenaId } from '../game/types';

interface OnlineModalProps {
  snapshot: OnlineSnapshot;
  arena: ArenaId;
  availableArenas?: ArenaId[];
  onSelectArena: (arena: ArenaId) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onCancel: () => void;
  onClose: () => void;
}

export function OnlineModal({
  snapshot,
  arena,
  availableArenas = ARENA_ORDER,
  onSelectArena,
  onCreateRoom,
  onJoinRoom,
  onCancel,
  onClose,
}: OnlineModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(snapshot.role === 'guest' ? 'join' : 'create');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const isBusy = snapshot.status === 'creating' || snapshot.status === 'connecting';
  const isWaiting = snapshot.status === 'waiting';
  const canJoin = isValidRoomCode(joinCode) && !isBusy;

  const handleCopy = async () => {
    if (!snapshot.roomCode) return;
    try {
      await navigator.clipboard.writeText(snapshot.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API can fail inside restricted webviews
    }
  };

  return (
    <div className="arcade-scrim safe-modal-pad fixed inset-0 z-40 flex items-center justify-center">
      <div
        className="arcade-glass-modal flex max-h-[92dvh] w-full max-w-[400px] flex-col gap-4 overflow-y-auto rounded-3xl border-[4px] border-[#3B2316] p-5 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="online-modal-title"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#3B2316] bg-[#10B981] text-white">
              <Wifi className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="online-modal-title" className="font-display text-2xl font-extrabold leading-none text-[#3B2316]">
                Online Duel
              </h2>
              <p className="text-[11px] font-bold text-[#7A563C]">Play live on two phones</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close online menu"
            onClick={() => {
              onCancel();
              onClose();
            }}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-[#3B2316] bg-white text-[#3B2316] hover:bg-[#F7EBD5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Create / Join Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border-[2.5px] border-[#3B2316] bg-[#F5E8CF] p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'create'}
            onClick={() => {
              setTab('create');
              if (snapshot.status === 'error' || snapshot.status === 'disconnected') onCancel();
            }}
            className={`min-h-[38px] cursor-pointer rounded-lg text-sm font-extrabold transition-colors ${
              tab === 'create'
                ? 'bg-[#E8436A] text-[#FFF8EB]'
                : 'text-[#6B4A35] hover:bg-[#FFF8EB]/70'
            }`}
          >
            Create Room
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'join'}
            onClick={() => {
              setTab('join');
              if (isWaiting || snapshot.status === 'error' || snapshot.status === 'disconnected') onCancel();
            }}
            className={`min-h-[38px] cursor-pointer rounded-lg text-sm font-extrabold transition-colors ${
              tab === 'join'
                ? 'bg-[#1D8FA6] text-[#FFF8EB]'
                : 'text-[#6B4A35] hover:bg-[#FFF8EB]/70'
            }`}
          >
            Join Room
          </button>
        </div>

        {tab === 'create' ? (
          <div className="flex flex-col gap-3">
            {/* Arena Picker for Host */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#7A563C]">Arena</span>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Online Arena">
                {availableArenas.map((id) => {
                  const meta = ARENA_META[id];
                  const active = arena === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={isWaiting || isBusy}
                      aria-pressed={active}
                      onClick={() => onSelectArena(id)}
                      className={`flex min-h-[36px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 px-1 py-1 text-[10px] font-extrabold transition-colors disabled:opacity-60 ${
                        active
                          ? 'border-[#3B2316] bg-[#3B2316] text-[#FFF8EB]'
                          : 'border-[#D8C3A5] bg-white text-[#6B4A35] hover:bg-[#FFF5DE]'
                      }`}
                    >
                      <Mountain className="h-3.5 w-3.5" style={{ color: active ? '#FBBF24' : meta.accent }} aria-hidden="true" />
                      <span className="truncate max-w-full">{meta.name.split(' ')[1] || meta.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isWaiting || snapshot.status === 'creating' ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border-[3px] border-[#3B2316] bg-[#FFF2D6] p-4 text-center">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#7A563C]">
                  Share this 4-digit code
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className="font-mono text-4xl font-black tracking-[0.22em] text-[#3B2316] tabular-nums"
                    data-testid="room-code-display"
                  >
                    {snapshot.roomCode || '····'}
                  </span>
                  <button
                    type="button"
                    aria-label="Copy room code"
                    disabled={!isWaiting}
                    onClick={() => void handleCopy()}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border-2 border-[#3B2316] bg-white text-[#3B2316] hover:bg-[#F7EBD5] disabled:opacity-50"
                  >
                    {copied ? <Check className="h-4 w-4 text-[#10B981]" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold text-[#7A563C]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E8436A]" aria-hidden="true" />
                  <span>
                    {snapshot.status === 'creating'
                      ? 'Creating room...'
                      : 'Waiting for opponent (Nova) to join...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCancel}
                  className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-4 py-1.5 text-xs font-extrabold text-[#6B4A35] hover:bg-[#F7EBD5]"
                >
                  Cancel Room
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onCreateRoom}
                className="arcade-gloss font-display min-h-[48px] w-full cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FF6187] to-[#D63258] py-2.5 text-xl font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]"
              >
                <span className="relative z-10">Create Room (You: Blaze)</span>
              </button>
            )}
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (canJoin) onJoinRoom(joinCode);
            }}
          >
            <label htmlFor="join-room-code" className="text-center text-xs font-extrabold uppercase tracking-wide text-[#7A563C]">
              Enter Friend&apos;s 4-Digit Code
            </label>
            <input
              id="join-room-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              value={joinCode}
              onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
              placeholder="1234"
              className="w-full rounded-2xl border-[3px] border-[#3B2316] bg-white py-3 text-center font-mono text-4xl font-black tracking-[0.35em] text-[#3B2316] placeholder:text-[#D5C1A5] focus:outline-none focus:ring-4 focus:ring-[#1D8FA6]/40"
            />
            <button
              type="submit"
              disabled={!canJoin}
              className="arcade-gloss font-display flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#2CC0DB] to-[#177E94] py-2.5 text-xl font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {snapshot.status === 'connecting' ? (
                <>
                  <Loader2 className="relative z-10 h-5 w-5 animate-spin" aria-hidden="true" />
                  <span className="relative z-10">Joining #{snapshot.roomCode}...</span>
                </>
              ) : (
                <span className="relative z-10">Join Match (You: Nova)</span>
              )}
            </button>
          </form>
        )}

        {(snapshot.error || snapshot.status === 'disconnected') && (
          <p
            role="alert"
            className="rounded-xl border-2 border-[#991B1B] bg-[#FEE2E2] px-3 py-2 text-center text-xs font-bold text-[#991B1B]"
          >
            {snapshot.error || 'Disconnected from room.'}
          </p>
        )}

        <p className="text-center text-[11px] font-bold text-[#8A674D]">
          Both phones play live turn-by-turn over WebRTC. Host plays Blaze, friend plays Nova.
        </p>
      </div>
    </div>
  );
}
