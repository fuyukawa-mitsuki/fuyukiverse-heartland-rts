import React, { useState } from 'react';
import { ArrowUpRight, Volume2, VolumeX, Trash2, Upload, X } from 'lucide-react';
import { UI_STRINGS, tText } from '../data/i18n';
import { FACTIONS, BLOCS, BlocId } from '../data/factions';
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

  const blocList: BlocId[] = ['ATO', 'IFN', 'EURASIAN_UNION', 'TREATY_OF_ROME', 'AUF'];

  return (
    <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden">
      {/* Top Swiss Editorial Index Bar */}
      <header className="h-12 border-b-2 border-[#111111] grid grid-cols-12 items-stretch text-[11px] font-bold uppercase tracking-[0.14em]">
        <div className="col-span-5 px-5 flex items-center gap-3 border-r border-[#111111]">
          <span className="inline-block w-3 h-3 bg-[#D92B2B]" />
          <span>FUYUKIVERSE ARCHIVE // A003 SEASON 6</span>
        </div>
        <div className="col-span-4 px-5 flex items-center border-r border-[#111111] font-mono-num text-[#525252]">
          CODENAME RRR • 1935.01.01
        </div>
        <div className="col-span-3 flex items-stretch justify-end">
          <button
            onClick={() => {
              audioService.playClick();
              toggleLang();
            }}
            className="px-4 border-l border-[#111111] hover:bg-[#111111] hover:text-[#F4F2EC] transition-colors cursor-pointer"
          >
            {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
          </button>
          <button
            onClick={handleMute}
            className="px-4 border-l border-[#111111] hover:bg-[#111111] hover:text-[#F4F2EC] transition-colors cursor-pointer"
            title="Audio"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main 12-Column Swiss Poster Grid */}
      <main className="flex-1 grid grid-cols-12 overflow-hidden">
        {/* Left 7 Columns: Monumental Swiss Typography */}
        <section className="col-span-12 lg:col-span-7 p-8 md:p-12 border-r-2 border-[#111111] flex flex-col justify-between bg-[#FAFAF7]">
          <div>
            <div className="flex items-center gap-4 mb-8">
              <span className="font-mono-num text-xs font-bold px-2 py-0.5 bg-[#111111] text-[#FAFAF7]">
                01
              </span>
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#525252]">
                {tText(UI_STRINGS.subtitle, lang)}
              </span>
            </div>

            <div className="font-mono-num text-[84px] md:text-[112px] font-black leading-[0.82] tracking-[-0.05em] text-[#D92B2B] mb-4">
              1935
            </div>

            <h1 className="font-display text-4xl md:text-6xl font-black uppercase leading-[0.94] tracking-[-0.035em] text-[#111111] max-w-2xl">
              {tText(UI_STRINGS.gameTitle, lang)}
            </h1>

            <p className="mt-6 text-sm md:text-base text-[#333333] max-w-xl leading-relaxed border-l-4 border-[#111111] pl-4">
              {lang === 'th'
                ? 'บัญชาการประเทศใดก็ได้จากทั้งหมด 54 ชาติบนแผนที่โลกความละเอียดสูง 1,238 จังหวัด และซูมเข้าสู่สมรภูมิไอโซเมตริกสร้างฐานแบบเรียลไทม์ ท่ามกลางวิกฤตการณ์ปี 1935'
                : 'Command any of all 54 canonical 1935 nations across a high-definition 1,238-province world theater and zoom into real-time 2D isometric base-building tactical engagements.'}
            </p>
          </div>

          {/* Bottom 5-Bloc Index Strip */}
          <div className="pt-6 border-t border-[#111111]">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-3">
              {lang === 'th' ? 'กลุ่มมหาอำนาจหลักปี 1935' : 'ACTIVE 1935 POWER BLOCS'}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {blocList.map((bid) => {
                const b = BLOCS[bid];
                return (
                  <div key={bid} className="border border-[#111111] bg-[#F4F2EC] p-2">
                    <div className="w-full h-1.5 mb-1.5" style={{ backgroundColor: b.color }} />
                    <div className="font-mono-num text-[10px] font-bold truncate">
                      {bid.replace('_', ' ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right 5 Columns: Crisp Action Matrix */}
        <section className="col-span-12 lg:col-span-5 flex flex-col justify-between bg-[#F4F2EC]">
          <div className="flex-1 flex flex-col">
            <button
              onClick={() => {
                audioService.playOrder();
                goToScreen('nation_select');
              }}
              className="flex-1 px-8 py-6 border-b-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] text-left flex flex-col justify-between transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-mono-num text-xs font-bold tracking-[0.16em]">MODE 01</span>
                <ArrowUpRight className="w-6 h-6" />
              </div>
              <div>
                <div className="font-display text-2xl md:text-3xl font-black uppercase tracking-tight">
                  {tText(UI_STRINGS.grandCampaign, lang)}
                </div>
                <div className="text-xs opacity-90 mt-1">
                  {lang === 'th'
                    ? 'แผนที่โลก Natural Earth 50m • 8 มหาอำนาจ • การทูต • เหตุการณ์ 1935'
                    : 'Natural Earth 50m World Theater • 8 Great Powers • Diplomacy • 1935 Crises'}
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                audioService.playOrder();
                goToScreen('skirmish_setup');
              }}
              className="flex-1 px-8 py-6 border-b-2 border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-[#FAFAF7] text-[#111111] text-left flex flex-col justify-between transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-mono-num text-xs font-bold tracking-[0.16em] text-[#525252]">
                  MODE 02
                </span>
                <ArrowUpRight className="w-6 h-6" />
              </div>
              <div>
                <div className="font-display text-2xl font-black uppercase tracking-tight">
                  {tText(UI_STRINGS.skirmishBattle, lang)}
                </div>
                <div className="text-xs opacity-75 mt-1">
                  {lang === 'th'
                    ? 'เข้าสู่สมรภูมิไอโซเมตริก 40×40 สร้างฐานทัพทันที'
                    : 'Direct 40×40 2D Isometric Base-Building Tactical Engagement'}
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                audioService.playClick();
                setSaves(listSaveSlots());
                setShowLoad(true);
              }}
              className="px-8 py-6 bg-[#E8E4DA] hover:bg-[#111111] hover:text-[#FAFAF7] text-[#111111] text-left flex items-center justify-between transition-colors cursor-pointer"
            >
              <div>
                <div className="font-mono-num text-[10px] font-bold tracking-[0.16em] uppercase opacity-70">
                  ARCHIVE // {saves.length} SLOTS
                </div>
                <div className="font-display text-lg font-black uppercase mt-0.5">
                  {tText(UI_STRINGS.loadCampaign, lang)}
                </div>
              </div>
              <ArrowUpRight className="w-5 h-5" />
            </button>
          </div>
        </section>
      </main>

      {/* Load Campaign Modal (Swiss Sharp Box) */}
      {showLoad && (
        <div className="fixed inset-0 z-50 bg-[#111111]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg border-2 border-[#111111] bg-[#FAFAF7]">
            <div className="px-5 py-3 border-b-2 border-[#111111] bg-[#111111] text-[#FAFAF7] flex items-center justify-between">
              <span className="font-mono-num text-xs font-bold uppercase tracking-[0.14em]">
                {tText(UI_STRINGS.loadCampaign, lang)}
              </span>
              <button onClick={() => setShowLoad(false)} className="cursor-pointer hover:text-[#D92B2B]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <div className="flex justify-end mb-4">
                <label className="flex items-center gap-2 px-3 py-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] text-xs font-bold uppercase cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{lang === 'th' ? 'นำเข้า JSON' : 'Import JSON'}</span>
                  <input type="file" accept=".json" className="hidden" onChange={handleImportJson} />
                </label>
              </div>
              {importErr && <p className="text-xs font-bold text-[#D92B2B] mb-3">{importErr}</p>}
              {saves.length === 0 ? (
                <p className="text-xs font-mono-num uppercase text-[#525252] py-8 text-center border border-dashed border-[#111111]">
                  {lang === 'th' ? 'ยังไม่มีแคมเปญที่บันทึกไว้' : 'NO SAVED CAMPAIGNS IN ARCHIVE'}
                </p>
              ) : (
                <div className="divide-y divide-[#111111] border border-[#111111] max-h-72 overflow-y-auto">
                  {saves.map((s) => (
                    <div key={s.id} className="flex items-center justify-between p-3 bg-[#F4F2EC]">
                      <div>
                        <div className="text-xs font-bold uppercase flex items-center gap-2">
                          <span
                            className="inline-block w-2.5 h-2.5 border border-[#111111]"
                            style={{ backgroundColor: FACTIONS[s.playerFaction].color }}
                          />
                          <span>{s.name}</span>
                        </div>
                        <div className="text-[11px] font-mono-num text-[#525252] mt-0.5">
                          {s.playerFaction} • {formatCampaignDate(s.day, lang)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            audioService.playOrder();
                            loadCampaignState(s.state);
                          }}
                          className="px-3 py-1 bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-bold text-[11px] uppercase cursor-pointer"
                        >
                          {lang === 'th' ? 'โหลด' : 'LOAD'}
                        </button>
                        <button
                          onClick={() => {
                            deleteSaveSlot(s.id);
                            setSaves(listSaveSlots());
                          }}
                          className="p-1.5 border border-[#111111] hover:bg-[#D92B2B] hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
