import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        className="arcade-gloss flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FDE047] to-[#F59E0B] px-3 py-1.5 text-xs font-extrabold text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316] sm:px-3.5 sm:py-2 sm:text-sm [@media(max-height:500px)]:min-h-[32px] [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1"
      >
        <Download className="relative z-10 h-4 w-4" aria-hidden="true" />
        <span className="relative z-10">{isInstallable ? 'Install App' : isIOS ? 'Add to Home' : 'Install Game'}</span>
      </button>

      {showGuide && (
        <div
          className="arcade-scrim safe-modal-pad fixed inset-0 z-50 flex items-center justify-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
            className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[380px] flex-col gap-3 overflow-y-auto rounded-3xl border-[4px] border-[#3B2316] p-5 text-[#3B2316]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-[#1D8FA6]" aria-hidden="true" />
                <h3 id="install-guide-title" className="font-display text-2xl font-extrabold leading-tight">
                  Play Fullscreen on Mobile
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowGuide(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-2 border-[#3B2316] bg-white hover:bg-[#F7EBD5]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <p className="text-sm font-semibold leading-relaxed text-[#5A3A24]">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                3. Launch from your home screen for fullscreen offline play!
              </p>
            ) : (
              <p className="text-sm font-semibold leading-relaxed text-[#5A3A24]">
                1. Open your browser menu (⋮).<br />
                2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.<br />
                3. It opens straight into the game, fullscreen, even offline!
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="arcade-gloss font-display mt-1 w-full cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FF6187] to-[#D63258] py-2 text-lg font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]"
            >
              <span className="relative z-10">Got It!</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-3 left-3 z-50 flex items-center gap-1.5 rounded-xl border-2 border-[#3B2316] bg-[#F59E0B] px-3 py-1.5 text-xs font-extrabold text-[#3B2316] shadow-[0_3px_0_#3B2316]"
    >
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Offline Mode</span>
    </div>
  );
}
