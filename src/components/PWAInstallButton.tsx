import { useState } from 'react';
import { CheckCircle2, ChevronDown, Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'topbar' | 'panel';
  onNotify?: (text: string, tone?: 'success' | 'error') => void;
}

export function PWAInstallButton({ variant = 'topbar', onNotify }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleInstallClick = async () => {
    const accepted = await install();
    if (accepted) {
      onNotify?.('RupeeLedger installed on your device');
    }
  };

  if (variant === 'topbar') {
    if (isInstalled || !isInstallable) return null;
    return (
      <button
        type="button"
        onClick={handleInstallClick}
        className="min-h-[36px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        Install
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">Install App on Phone</p>
            <p className="text-xs text-slate-500 leading-snug">
              {isInstalled
                ? 'Running as an installed app on your device'
                : 'Add RupeeLedger to your home screen with offline support'}
            </p>
          </div>
        </div>
      </div>

      {isInstalled ? (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-4 h-4" />
          Installed on device
        </div>
      ) : isInstallable ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="min-h-[44px] w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4" />
          Install RupeeLedger App
        </button>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="min-h-[40px] w-full px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-between transition-colors"
          >
            <span>{isIOS ? 'How to install on iPhone / iPad' : 'How to install on Android'}</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform ${showGuide ? 'rotate-180' : ''}`}
            />
          </button>

          {showGuide && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-700 space-y-1.5 leading-relaxed">
              {isIOS ? (
                <>
                  <p>1. Open this app URL directly in Safari.</p>
                  <p>2. Tap the Share button and choose Add to Home Screen.</p>
                </>
              ) : (
                <>
                  <p>1. Open the app URL directly in Chrome on Android (outside any preview frame).</p>
                  <p>2. Tap the Chrome menu (three dots) and choose Install app or Add to Home screen.</p>
                  <p className="text-[11px] text-slate-500 pt-1">
                    Note: Direct .apk binaries require Android Studio/Gradle locally (not available in this web sandbox). Installing via Chrome gives a full-screen offline Android app icon without sideloading warnings.
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
