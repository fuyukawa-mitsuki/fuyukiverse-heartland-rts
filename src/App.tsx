import React, { useEffect } from 'react';
import { useGameStore } from './store/gameStore';
import { TitleScreen } from './components/TitleScreen';
import { NationSelect } from './components/NationSelect';
import { SkirmishSetup } from './components/SkirmishSetup';
import { StrategicView } from './components/StrategicView';
import { TacticalView } from './components/TacticalView';
import { SettingsDrawer } from './components/SettingsDrawer';
import { DispatchCurtain } from './components/DispatchCurtain';
import { audioService } from './services/audioService';

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);

  // Sync procedural 1935 soundtrack mode to active screen
  useEffect(() => {
    if (screen === 'tactical') audioService.setMusicMode('tactical');
    else if (screen === 'strategic') audioService.setMusicMode('strategic');
    else audioService.setMusicMode('title');
  }, [screen]);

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
      {content}
      <SettingsDrawer />
      <DispatchCurtain />
    </>
  );
};

export default App;
