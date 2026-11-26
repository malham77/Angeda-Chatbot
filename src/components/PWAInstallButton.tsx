import React from 'react';
import { Download } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isInIframe, install } = usePWAInstall();

  // Hide when already running in standalone installed PWA mode
  if (isInstalled) {
    return null;
  }

  // Direct native Chrome/Android/Edge one-click install prompt (no instructions modal)
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install Angeda ChatBot"
        aria-label="Install Angeda ChatBot"
        className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  // Inside preview iframe, Chrome restricts beforeinstallprompt; open top-level Chrome tab directly for install
  if (isInIframe) {
    return (
      <a
        href={typeof window !== 'undefined' ? window.location.href : '/'}
        target="_blank"
        rel="noopener noreferrer"
        title="Open Angeda ChatBot in Chrome to Install"
        aria-label="Install Angeda ChatBot"
        className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
      </a>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-16 right-3 sm:right-5 z-40 flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>Offline Mode — Cached robot &amp; uploaded songs available</span>
    </div>
  );
};
