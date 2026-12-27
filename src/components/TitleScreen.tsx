import React, { useState } from 'react';
import { Globe, Swords, FolderOpen, Volume2, VolumeX, Languages, Trash2, Upload } from 'lucide-react';
import { UI_STRINGS, tText } from '../data/i18n';
import { FACTIONS } from '../data/factions';
import { useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';
import { deleteSaveSlot, listSaveSlots, parseCampaignJson, SaveSlot } from '../services/saveService';
import { formatCampaignDate } from '../engine/strategic/types';

export const TitleScreen: React.FC = () => {
  const { lang, toggleLang, muted, setMuted, goToScreen, loadCampaignState } = useGameStore();
  const [showLoad, setShowLoad] = useState(false);
  const [saves, setSaves] = useState<SaveSlot[]>(() => listSaveSlots());
  const [importErr, setImportErr] = useState<string | null>(null);

  const handleMute = () => {
    const next = audioService.toggleMute();
    setMuted(next);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCampaignJson(String(reader.result ?? ''));
      if (parsed) {
        audioService.playOrder();
        loadCampaignState(parsed);
      } else {
        setImportErr(lang === 'th' ? 'ไฟล์บันทึกไม่ถูกต้อง' : 'Invalid campaign save JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080c14] flex flex-col items-center justify-center">
      {/* Atmospheric radial & tactical grid backdrop */}
      <div
        className="absolute inset-0 opacity-30 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 35%, rgba(200,155,60,0.28), transparent 62%), linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      />

      {/* Top utility bar */}
      <div className="absolute top-5 right-6 z-20 flex items-center gap-2">
        <button
          onClick={() => {
            audioService.playClick();
            toggleLang();
          }}
          className="flex items-center gap-2 px-3.5 py-2 rounded border border-amber-500/40 bg-slate-900/85 hover:bg-slate-800 text-amber-200 text-xs font-semibold tracking-wide transition cursor-pointer"
        >
          <Languages className="w-4 h-4" />
          {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
        </button>
        <button
          onClick={handleMute}
          className="p-2 rounded border border-slate-700 bg-slate-900/85 hover:bg-slate-800 text-slate-300 transition cursor-pointer"
          title="Toggle Audio"
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>
      </div>

      {/* Main emblem & menu */}
      <div className="relative z-10 max-w-2xl w-full px-6 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 mb-5 rounded-full border border-amber-500/40 bg-amber-950/30 text-amber-300 text-xs font-semibold tracking-[0.2em]">
          <span>★</span>
          <span>{tText(UI_STRINGS.subtitle, lang)}</span>
          <span>★</span>
        </div>

        <h1 className="font-display text-4xl md:text-5xl font-extrabold tracking-wider text-amber-100 drop-shadow-[0_4px_24px_rgba(245,158,11,0.3)] mb-4">
          {tText(UI_STRINGS.gameTitle, lang)}
        </h1>

        <p className="text-slate-300/90 text-sm md:text-base max-w-xl mx-auto mb-10 leading-relaxed">
          {lang === 'th'
            ? 'บัญชาการมหาอำนาจทั้ง 8 บนแผนที่ยุทธศาสตร์โลก 54 จังหวัด และซูมเข้าสู่สมรภูมิไอโซเมตริกสร้างฐานแบบเรียลไทม์ ท่ามกลางวิกฤตการณ์ปี 1935 แห่งจักรวาล FuyukiVerse'
            : 'Command one of 8 Great Powers across a 54-province global theater and zoom into live 2D isometric base-building tactical battles in the 1935 FuyukiVerse RRR timeline.'}
        </p>

        <div className="flex flex-col gap-3.5 max-w-md mx-auto">
          <button
            onClick={() => {
              audioService.playOrder();
              goToScreen('nation_select');
            }}
            className="group flex items-center justify-center gap-3 w-full py-4 px-6 rounded-lg bg-gradient-to-r from-amber-700 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-500 text-slate-950 font-bold text-base tracking-wide shadow-lg shadow-amber-900/40 transition cursor-pointer"
          >
            <Globe className="w-5 h-5" />
            <span>{tText(UI_STRINGS.grandCampaign, lang)}</span>
          </button>

          <button
            onClick={() => {
              audioService.playOrder();
              goToScreen('skirmish_setup');
            }}
            className="flex items-center justify-center gap-3 w-full py-3.5 px-6 rounded-lg border border-sky-500/40 bg-slate-900/90 hover:bg-slate-800 hover:border-sky-400 text-sky-200 font-semibold text-base transition cursor-pointer"
          >
            <Swords className="w-5 h-5 text-sky-400" />
            <span>{tText(UI_STRINGS.skirmishBattle, lang)}</span>
          </button>

          <button
            onClick={() => {
              audioService.playClick();
              setSaves(listSaveSlots());
              setShowLoad(true);
            }}
            className="flex items-center justify-center gap-3 w-full py-3 px-6 rounded-lg border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200 font-medium text-sm transition cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-amber-400" />
            <span>
              {tText(UI_STRINGS.loadCampaign, lang)} ({saves.length})
            </span>
          </button>
        </div>

        {/* Lore bloc badges */}
        <div className="mt-10 flex flex-wrap justify-center gap-2 text-[11px] text-slate-400">
          <span className="px-2.5 py-1 rounded bg-blue-950/60 border border-blue-800/50 text-blue-300">ATO</span>
          <span className="px-2.5 py-1 rounded bg-red-950/60 border border-red-800/50 text-red-300">IFN</span>
          <span className="px-2.5 py-1 rounded bg-emerald-950/60 border border-emerald-800/50 text-emerald-300">Eurasian Union</span>
          <span className="px-2.5 py-1 rounded bg-lime-950/60 border border-lime-800/50 text-lime-300">Treaty of Rome</span>
          <span className="px-2.5 py-1 rounded bg-orange-950/60 border border-orange-800/50 text-orange-300">Asian United Front (新世界)</span>
        </div>
      </div>

      {/* Load Campaign Modal */}
      {showLoad && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-amber-500/30 bg-[#0f1624] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-amber-200">
                {tText(UI_STRINGS.loadCampaign, lang)}
              </h2>
              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-sky-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{lang === 'th' ? 'นำเข้า JSON' : 'Import JSON'}</span>
                <input type="file" accept=".json" className="hidden" onChange={handleImportJson} />
              </label>
            </div>
            {importErr && <p className="text-xs text-rose-400 mb-3">{importErr}</p>}
            {saves.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">
                {lang === 'th' ? 'ยังไม่มีแคมเปญที่บันทึกไว้' : 'No saved campaigns yet.'}
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {saves.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-slate-900/90 border border-slate-700/80"
                  >
                    <div>
                      <div className="text-sm font-semibold text-amber-100">
                        {FACTIONS[s.playerFaction].flagEmoji} {s.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {formatCampaignDate(s.day, lang)} • {new Date(s.savedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          audioService.playOrder();
                          loadCampaignState(s.state);
                        }}
                        className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
                      >
                        {lang === 'th' ? 'โหลด' : 'Load'}
                      </button>
                      <button
                        onClick={() => {
                          deleteSaveSlot(s.id);
                          setSaves(listSaveSlots());
                        }}
                        className="p-1.5 rounded bg-slate-800 hover:bg-rose-900/60 text-slate-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowLoad(false)}
                className="px-4 py-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {tText(UI_STRINGS.back, lang)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
