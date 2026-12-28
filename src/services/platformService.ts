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

/**
 * Initializes native Android immersive status bar & hardware Back button routing.
 * Safe no-op on Web browsers.
 */
export function initNativeAndroidShell(onBackPressed: () => boolean): () => void {
  if (!isNativeAndroid()) return () => {};

  // Hide system status bar for full-screen edge-to-edge strategy play
  StatusBar.hide().catch(() => {});

  let removeListener: (() => void) | null = null;
  CapApp.addListener('backButton', () => {
    const handled = onBackPressed();
    if (!handled) {
      CapApp.minimizeApp().catch(() => {});
    }
  })
    .then((handle) => {
      removeListener = () => {
        handle.remove().catch(() => {});
      };
    })
    .catch(() => {});

  return () => {
    removeListener?.();
  };
}

export function openExternalUrl(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}
