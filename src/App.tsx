import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Screen, useGameStore } from './store/gameStore';
import { HomePage } from './components/HomePage';
import { TitleScreen } from './components/TitleScreen';
import { SettingsDrawer } from './components/SettingsDrawer';
import { DispatchCurtain } from './components/DispatchCurtain';
import { FieldManualModal } from './components/FieldManualModal';
import { ChangelogModal } from './components/ChangelogModal';
import { audioService } from './services/audioService';
import { initNativeAndroidShell, isNativeAndroid } from './services/platformService';

// Lazy-load heavy Strategic SVG map, PixiJS Tactical RTS, and Nation/Skirmish screens
// so the Web Homepage initial JS payload remains < 300 KB.
const NationSelect = lazy(() =>
  import('./components/NationSelect').then((m) => ({ default: m.NationSelect }))
);
const SkirmishSetup = lazy(() =>
  import('./components/SkirmishSetup').then((m) => ({ default: m.SkirmishSetup }))
);
const StrategicView = lazy(() =>
  import('./components/StrategicView').then((m) => ({ default: m.StrategicView }))
);
const TacticalView = lazy(() =>
  import('./components/TacticalView').then((m) => ({ default: m.TacticalView }))
);

function parseHashToScreen(hash: string): Screen | null {
  const clean = hash.replace(/^#\/?/, '').toLowerCase();
  if (clean === 'home' || clean === '') return 'home';
  if (clean === 'play' || clean === 'title') return 'title';
  if (clean === 'campaign' || clean === 'nation_select') return 'nation_select';
  if (clean === 'skirmish' || clean === 'skirmish_setup' || clean === 'annihilation') return 'skirmish_setup';
  return null;
}

function screenToHash(screen: Screen): string | null {
  switch (screen) {
    case 'home':
      return '#home';
    case 'title':
      return '#play';
    case 'nation_select':
      return '#campaign';
    case 'skirmish_setup':
      return '#skirmish';
    default:
      return null;
  }
}

const SwissLoader: React.FC = () => (
  <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col items-center justify-center p-6">
    <div className="border-2 border-[#111111] bg-[#FAFAF7] p-6 w-full max-w-sm">
      <div className="flex items-center gap-3 mb-3">
        <img src="./brand/fv-symbol.svg" alt="FuyukiVerse" className="w-6 h-6 object-contain" />
        <span className="font-mono-num text-[11px] font-bold uppercase tracking-[0.18em] text-[#D92B2B]">
          LOADING THEATER MODULE...
        </span>
      </div>
      <div className="h-1.5 w-full bg-[#E8E4DA] overflow-hidden">
        <div className="h-full w-2/3 bg-[#111111] animate-pulse" />
      </div>
    </div>
  </div>
);

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const lang = useGameStore((s) => s.lang);
  const goToScreen = useGameStore((s) => s.goToScreen);
  const [confirmExitBattle, setConfirmExitBattle] = useState(false);

  // Adaptive dual-platform entry:
  // Web -> Swiss Editorial Homepage (#home unless deep-linked to #play/#campaign/#skirmish)
  // Offline Android APK -> Direct compact 100dvh Command Hub (title)
  useEffect(() => {
    const native = isNativeAndroid();
    if (native) {
      if (useGameStore.getState().screen === 'home') {
        goToScreen('title');
      }
      return;
    }

    const cleanHash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    const fromHash = parseHashToScreen(window.location.hash);
    if (fromHash && fromHash !== useGameStore.getState().screen) {
      if (cleanHash === 'skirmish' || cleanHash === 'skirmish_setup') {
        useGameStore.getState().setAnnihilationHubTab('skirmish');
      } else if (cleanHash === 'annihilation') {
        useGameStore.getState().setAnnihilationHubTab('campaign');
      }
      goToScreen(fromHash);
    } else if (!window.location.hash) {
      goToScreen('home');
    }

    const onHashChange = () => {
      const next = parseHashToScreen(window.location.hash);
      const cur = useGameStore.getState().screen;
      // Do not hijack active Strategic/Tactical sessions unless explicitly navigating to #home/#play
      if (next && next !== cur && (cur !== 'strategic' && cur !== 'tactical' || next === 'home' || next === 'title')) {
        goToScreen(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [goToScreen]);

  // Keep Web URL hash synced with top-level screens (relative ./ safe)
  useEffect(() => {
    if (isNativeAndroid()) return;
    const targetHash = screenToHash(screen);
    if (targetHash && window.location.hash !== targetHash) {
      try {
        window.history.replaceState(null, '', targetHash);
      } catch {
        // Ignore in sandboxed iframe contexts
      }
    }
  }, [screen]);

  // Sync procedural 1935 soundtrack mode to active screen
  useEffect(() => {
    if (screen === 'tactical') audioService.setMusicMode('tactical');
    else if (screen === 'strategic') audioService.setMusicMode('strategic');
    else audioService.setMusicMode('homepage');
  }, [screen]);

  // Native Android immersive status bar + modal-first hardware Back button navigation (HIGH-10)
  useEffect(() => {
    return initNativeAndroidShell(() => {
      const st = useGameStore.getState();
      if (st.changelogOpen) {
        st.setChangelogOpen(false);
        return true;
      }
      if (st.fieldManualOpen) {
        st.setFieldManualOpen(false);
        return true;
      }
      if (st.settingsOpen) {
        st.setSettingsOpen(false);
        return true;
      }
      if (st.screen === 'nation_select' || st.screen === 'skirmish_setup') {
        st.goToScreen('title');
        return true;
      }
      if (st.screen === 'strategic') {
        st.goToScreen('title');
        return true;
      }
      if (st.screen === 'tactical') {
        setConfirmExitBattle(true);
        return true;
      }
      if (st.screen === 'title' && !isNativeAndroid()) {
        st.goToScreen('home');
        return true;
      }
      return false; // Minimize app when on Android root Command Hub
    });
  }, []);

  // Unlock Web Audio cleanly on first user gesture
  useEffect(() => {
    const onFirstGesture = () => {
      audioService.unlock();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  let content: React.ReactNode;
  switch (screen) {
    case 'home':
      content = <HomePage />;
      break;
    case 'nation_select':
      content = <NationSelect />;
      break;
    case 'skirmish_setup':
      content = <SkirmishSetup />;
      break;
    case 'strategic':
      content = <StrategicView />;
      break;
    case 'tactical':
      content = <TacticalView />;
      break;
    case 'title':
    default:
      content = <TitleScreen />;
      break;
  }

  return (
    <>
      <Suspense fallback={<SwissLoader />}>{content}</Suspense>
      <SettingsDrawer />
      <FieldManualModal />
      <ChangelogModal />
      <DispatchCurtain />

      {/* Android Hardware Back Battle Forfeit Confirmation Modal */}
      {confirmExitBattle && (
        <div
          className="fixed inset-0 z-[60] bg-[#111111]/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm border-2 border-[#111111] bg-[#FAFAF7] text-[#111111]">
            <div className="px-4 py-2.5 bg-[#D92B2B] text-[#FAFAF7] border-b-2 border-[#111111] font-mono-num text-xs font-bold uppercase tracking-wider">
              {lang === 'th' ? 'ยืนยันการถอนทัพ' : 'CONFIRM TACTICAL RETREAT'}
            </div>
            <div className="p-4 text-xs leading-relaxed">
              {lang === 'th'
                ? 'คุณต้องการถอนกำลังออกจากสมรภูมินี้ใช่หรือไม่?'
                : 'Leave the active tactical engagement and retreat to command?'}
            </div>
            <div className="grid grid-cols-2 border-t-2 border-[#111111] divide-x-2 divide-[#111111]">
              <button
                onClick={() => setConfirmExitBattle(false)}
                className="py-2.5 bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-xs font-bold uppercase cursor-pointer"
              >
                {lang === 'th' ? 'สู้ต่อ' : 'RESUME'}
              </button>
              <button
                onClick={() => {
                  setConfirmExitBattle(false);
                  useGameStore.getState().exitTacticalToStrategic();
                }}
                className="py-2.5 bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-xs font-bold uppercase cursor-pointer"
              >
                {lang === 'th' ? 'ยืนยันถอนทัพ' : 'RETREAT'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default App;
