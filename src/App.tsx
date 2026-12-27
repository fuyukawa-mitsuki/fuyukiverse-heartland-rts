import React from 'react';
import { useGameStore } from './store/gameStore';
import { TitleScreen } from './components/TitleScreen';
import { NationSelect } from './components/NationSelect';
import { SkirmishSetup } from './components/SkirmishSetup';
import { StrategicView } from './components/StrategicView';
import { TacticalView } from './components/TacticalView';

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);

  switch (screen) {
    case 'nation_select':
      return <NationSelect />;
    case 'skirmish_setup':
      return <SkirmishSetup />;
    case 'strategic':
      return <StrategicView />;
    case 'tactical':
      return <TacticalView />;
    case 'title':
    default:
      return <TitleScreen />;
  }
};

export default App;
