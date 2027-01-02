import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar } from '@capacitor/status-bar';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.2.0';
}

export function getAppBuildNumber(): number {
  return typeof __APP_BUILD__ !== 'undefined' ? Number(__APP_BUILD__) : 1;
}

export function getAppBuildDate(): string {
  return typeof __APP_BUILD_DATE__ !== 'undefined' ? __APP_BUILD_DATE__ : '2027-01-02';
}

/**
 * Initializes native Android immersive status bar & hardware Back button routing.
 * Guards against async listener races on quick unmount (React StrictMode / screen teardown).
 * Safe no-op on Web browsers.
 */
export function initNativeAndroidShell(onBackPressed: () => boolean): () => void {
  if (!isNativeAndroid()) return () => {};

  // Hide system status bar for full-screen edge-to-edge strategy play
  StatusBar.hide().catch(() => {});

  let cancelled = false;
  let removeListener: (() => void) | null = null;

  CapApp.addListener('backButton', () => {
    if (cancelled) return;
    const handled = onBackPressed();
    if (!handled) {
      CapApp.minimizeApp().catch(() => {});
    }
  })
    .then((handle) => {
      if (cancelled) {
        handle.remove().catch(() => {});
        return;
      }
      removeListener = () => {
        handle.remove().catch(() => {});
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    removeListener?.();
    removeListener = null;
  };
}

/**
 * Registers a native Capacitor appStateChange listener (foreground/background transitions)
 * with race-safe async cleanup. Returns a no-op cleanup on Web browsers.
 */
export function registerAppStateListener(cb: (isActive: boolean) => void): () => void {
  if (!isNativeAndroid()) return () => {};

  let cancelled = false;
  let removeListener: (() => void) | null = null;

  CapApp.addListener('appStateChange', (state) => {
    if (cancelled) return;
    cb(Boolean(state?.isActive));
  })
    .then((handle) => {
      if (cancelled) {
        handle.remove().catch(() => {});
        return;
      }
      removeListener = () => {
        handle.remove().catch(() => {});
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    removeListener?.();
    removeListener = null;
  };
}

/**
 * Opens an external URL reliably across Web browsers and Capacitor Android WebView,
 * falling back to a programmatic <a target="_blank" rel="noopener noreferrer"> click
 * if window.open is blocked, returns null, or throws.
 */
export function openExternalUrl(url: string): void {
  if (!url) return;
  try {
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (opened) return;
    }
  } catch {
    // Fall through to anchor click fallback
  }

  if (typeof document !== 'undefined') {
    try {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body?.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // Final safe no-op in non-DOM environments
    }
  }
}
