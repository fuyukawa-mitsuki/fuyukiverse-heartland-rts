import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Volume2,
  VolumeX,
  Trash2,
  Upload,
  X,
  Settings,
  Smartphone,
  BookOpen,
  Home,
} from 'lucide-react';
import { UI_STRINGS, tText, tr } from '../data/i18n';
import { FACTIONS, BLOCS, BlocId } from '../data/factions';
import { PROVINCE_COUNT, TOTAL_NATIONS } from '../data/worldStats';
import { useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';
import { deleteSaveSlot, listSaveSlots, parseCampaignJson, SaveSlot } from '../services/saveService';
import { formatCampaignDate } from '../engine/strategic/types';
import { getAppVersion, isNativeAndroid, openExternalUrl } from '../services/platformService';
import { VersionBadgeButton } from './ChangelogModal';
import { checkForAndroidUpdate, LATEST_APK_DOWNLOAD_URL, UpdateCheckResult } from '../services/updateService';

export const TitleScreen: React.FC = () => {
  const {
    lang,
    toggleLang,
    muted,
    setMuted,
    setSettingsOpen,
    setFieldManualOpen,
    setAnnihilationHubTab,
    goToScreen,
    loadCampaignState,
  } = useGameStore();
  const [showLoad, setShowLoad] = useState(false);
  const [saves, setSaves] = useState<SaveSlot[]>(() => listSaveSlots());
  const [importErr, setImportErr] = useState<string | null>(null);
  const [androidUpdate, setAndroidUpdate] = useState<UpdateCheckResult | null>(null);
  const nativeAndroid = isNativeAndroid();
  const appVersion = getAppVersion();

  useEffect(() => {
    if (!nativeAndroid) return;
    let alive = true;
    checkForAndroidUpdate().then((res) => {
      if (alive && res?.hasUpdate) setAndroidUpdate(res);
    });
    return () => {
      alive = false;
    };
  }, [nativeAndroid]);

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
    <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden safe-pad">
      {/* Top Swiss Editorial Index Bar */}
      <header className="shrink-0 h-11 border-b-2 border-[#111111] grid grid-cols-12 items-stretch text-[11px] font-bold uppercase tracking-[0.14em] bg-[#FAFAF7]">
        <div className="col-span-6 sm:col-span-5 px-3 sm:px-5 flex items-center gap-2.5 border-r border-[#111111] truncate">
          <img
            src="./brand/fv-symbol.svg"
            alt="FuyukiVerse"
            className="w-6 h-6 object-contain shrink-0"
          />
          <span className="truncate">FUYUKIVERSE ARCHIVE // A003 SEASON 6</span>
        </div>
        <div className="hidden sm:flex col-span-3 px-3 items-center justify-between gap-2 border-r border-[#111111] font-mono-num text-[#525252] truncate">
          <span className="truncate">CODENAME RRR</span>
          <VersionBadgeButton variant="light" showDate />
        </div>
        <div className="col-span-6 sm:col-span-4 flex items-stretch justify-end">
          {!nativeAndroid && (
            <button
              onClick={() => {
                audioService.playClick();
                goToScreen('home');
              }}
              className="px-2.5 border-l border-[#111111] hover:bg-[#111111] hover:text-[#F4F2EC] transition-colors cursor-pointer flex items-center gap-1"
              title={tr('home.backHome', lang)}
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{tr('home.backHome', lang)}</span>
            </button>
          )}
          <button
            onClick={() => {
              audioService.playClick();
              setFieldManualOpen(true);
            }}
            className="px-2.5 border-l border-[#111111] hover:bg-[#111111] hover:text-[#F4F2EC] transition-colors cursor-pointer flex items-center gap-1"
            title={tr('home.fieldManual', lang)}
            aria-label="Open Field Manual"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{tr('home.fieldManual', lang)}</span>
          </button>
          <button
            onClick={() => {
              audioService.playClick();
              toggleLang();
            }}
            className="px-2.5 border-l border-[#111111] hover:bg-[#111111] hover:text-[#F4F2EC] transition-colors cursor-pointer"
          >
            {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
          </button>
          <button
            onClick={() => {
              audioService.playClick();
              setSettingsOpen(true);
            }}
            className="px-2.5 border-l border-[#111111] hover:bg-[#111111] hover:text-[#F4F2EC] transition-colors cursor-pointer"
            title="Settings"
            aria-label="Open Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={handleMute}
            className="px-2.5 border-l border-[#111111] hover:bg-[#111111] hover:text-[#F4F2EC] transition-colors cursor-pointer"
            title="Audio"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#D92B2B]" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Native Android In-App Update Notification Banner (when online & newer APK exists) */}
      {androidUpdate && (
        <button
          onClick={() => openExternalUrl(androidUpdate.downloadUrl)}
          className="shrink-0 w-full px-4 py-2 bg-[#1B3B6F] hover:bg-[#111111] text-[#FAFAF7] border-b-2 border-[#111111] flex items-center justify-between text-xs font-mono-num font-bold uppercase tracking-wider cursor-pointer"
        >
          <span>
            {lang === 'th'
              ? `พบเวอร์ชันใหม่ v${androidUpdate.latestVersion} — แตะเพื่อดาวน์โหลด APK อัปเดต`
              : `NEW ANDROID BUILD v${androidUpdate.latestVersion} AVAILABLE — TAP TO UPDATE APK`}
          </span>
          <ArrowUpRight className="w-4 h-4 shrink-0" />
        </button>
      )}

      {/* Main 12-Column Swiss Poster Grid (Fits cleanly inside 1024x600 tablets & scrolls on narrow mobile) */}
      <main className="flex-1 min-h-0 grid grid-cols-12 overflow-y-auto lg:overflow-hidden">
        {/* Left 7 Columns: Monumental Swiss Typography */}
        <section className="col-span-12 lg:col-span-7 p-5 md:p-7 xl:p-11 border-b-2 lg:border-b-0 lg:border-r-2 border-[#111111] flex flex-col justify-between bg-[#FAFAF7] min-h-0">
          <div>
            <div className="flex items-center gap-3 mb-4 xl:mb-7">
              <span className="font-mono-num text-xs font-bold px-2 py-0.5 bg-[#111111] text-[#FAFAF7]">
                01
              </span>
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#525252]">
                {tText(UI_STRINGS.subtitle, lang)}
              </span>
            </div>

            <div className="font-mono-num text-[64px] md:text-[78px] xl:text-[108px] font-black leading-[0.82] tracking-[-0.05em] text-[#D92B2B] mb-2.5">
              1935
            </div>

            <h1 className="font-display text-3xl md:text-4xl xl:text-6xl font-black uppercase leading-[0.94] tracking-[-0.035em] text-[#111111] max-w-2xl">
              {tText(UI_STRINGS.gameTitle, lang)}
            </h1>

            <p className="mt-4 text-xs md:text-sm xl:text-base text-[#333333] max-w-xl leading-relaxed border-l-4 border-[#111111] pl-3.5">
              {lang === 'th'
                ? `บัญชาการประเทศใดก็ได้จากทั้งหมด ${TOTAL_NATIONS} ชาติบนแผนที่โลกเวกเตอร์ SVG กว่า ${PROVINCE_COUNT.toLocaleString()} จังหวัด และซูมเข้าสู่สมรภูมิไอโซเมตริกสร้างฐานแบบเรียลไทม์ ท่ามกลางวิกฤตการณ์ปี 1935`
                : `Command any of all ${TOTAL_NATIONS} canonical 1935 nations across a razor-sharp ${PROVINCE_COUNT.toLocaleString()}-province SVG world theater and zoom into real-time 2D isometric base-building tactical engagements.`}
            </p>
          </div>

          {/* Bottom 5-Bloc Index Strip */}
          <div className="pt-4 mt-4 border-t border-[#111111]">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
              {lang === 'th' ? 'กลุ่มมหาอำนาจหลักปี 1935' : 'ACTIVE 1935 POWER BLOCS'}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {blocList.map((bid) => {
                const b = BLOCS[bid];
                return (
                  <div key={bid} className="border border-[#111111] bg-[#F4F2EC] p-1.5">
                    <div className="w-full h-1.5 mb-1" style={{ backgroundColor: b.color }} />
                    <div className="font-mono-num text-[9px] font-bold truncate">
                      {bid.replace(/_/g, ' ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right 5 Columns: Crisp Action Matrix */}
        <section className="col-span-12 lg:col-span-5 flex flex-col justify-between bg-[#F4F2EC] min-h-0">
          <div className="flex-1 flex flex-col min-h-0">
            <button
              onClick={() => {
                audioService.playOrder();
                goToScreen('nation_select');
              }}
              className="flex-1 px-6 xl:px-8 py-4 xl:py-6 border-b-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] text-left flex flex-col justify-between transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-mono-num text-xs font-bold tracking-[0.16em]">MODE 01</span>
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display text-xl md:text-2xl xl:text-3xl font-black uppercase tracking-tight">
                  {tText(UI_STRINGS.grandCampaign, lang)}
                </div>
                <div className="text-[11px] opacity-90 mt-1">
                  {lang === 'th'
                    ? `แผนที่ SVG ${PROVINCE_COUNT.toLocaleString()} จังหวัด • ${TOTAL_NATIONS} ชาติ • การทูต • เหตุการณ์ 1935`
                    : `${PROVINCE_COUNT.toLocaleString()}-Province Vector SVG Map • ${TOTAL_NATIONS} Nations • 1935 Crises`}
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                audioService.playOrder();
                setAnnihilationHubTab('campaign');
                goToScreen('skirmish_setup');
              }}
              className="flex-1 px-6 xl:px-8 py-4 xl:py-6 border-b-2 border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-[#FAFAF7] text-[#111111] text-left flex flex-col justify-between transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-mono-num text-xs font-bold tracking-[0.16em] text-[#525252]">
                  MODE 02 // ANNIHILATION
                </span>
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display text-xl xl:text-2xl font-black uppercase tracking-tight">
                  {lang === 'th' ? 'โหมดทำลายล้าง (ANNIHILATION)' : 'ANNIHILATION MODE'}
                </div>
                <div className="text-xs opacity-75 mt-1">
                  {lang === 'th'
                    ? '3 แคมเปญ (จักรวรรดิ · ยูเรเซีย · ญี่ปุ่น — 15 ภารกิจ) + Skirmish (หอคอยชัยชนะ / ทำลายล้าง)'
                    : '3 Story Campaigns (Imperial · Eurasian · Japanese — 15 Missions) + Skirmish (Victory Tower & Annihilation)'}
                </div>
              </div>
            </button>

            <div className="grid grid-cols-12 divide-x-2 divide-[#111111] bg-[#E8E4DA]">
              <button
                onClick={() => {
                  audioService.playClick();
                  setSaves(listSaveSlots());
                  setShowLoad(true);
                }}
                className="col-span-7 px-5 xl:px-7 py-4 xl:py-5 hover:bg-[#111111] hover:text-[#FAFAF7] text-[#111111] text-left flex items-center justify-between transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-mono-num text-[9px] font-bold tracking-[0.14em] uppercase opacity-70">
                    ARCHIVE // {saves.length} SLOTS
                  </div>
                  <div className="font-display text-base xl:text-lg font-black uppercase mt-0.5 truncate">
                    {tText(UI_STRINGS.loadCampaign, lang)}
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>

              {nativeAndroid ? (
                <button
                  onClick={() => {
                    audioService.playClick();
                    setFieldManualOpen(true);
                  }}
                  className="col-span-5 px-4 py-4 xl:py-5 bg-[#1B3B6F] hover:bg-[#111111] text-[#FAFAF7] text-left flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono-num text-[9px] font-bold tracking-[0.14em] uppercase opacity-80 flex items-center gap-1">
                      <BookOpen className="w-3 h-3" />
                      <span>OFFLINE GUIDE</span>
                    </div>
                    <div className="font-display text-sm xl:text-base font-black uppercase mt-0.5 truncate">
                      {tr('home.fieldManual', lang)}
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <a
                  href={LATEST_APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => audioService.playClick()}
                  className="col-span-5 px-4 py-4 xl:py-5 bg-[#1B3B6F] hover:bg-[#111111] text-[#FAFAF7] text-left flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono-num text-[9px] font-bold tracking-[0.14em] uppercase opacity-80 flex items-center gap-1">
                      <Smartphone className="w-3 h-3" />
                      <span>OFFLINE APK</span>
                    </div>
                    <div className="font-display text-sm xl:text-base font-black uppercase mt-0.5 truncate">
                      {lang === 'th' ? 'โหลดแอนดรอยด์' : 'ANDROID APK'}
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </a>
              )}
            </div>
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
                            style={{ backgroundColor: FACTIONS[s.playerFaction]?.color ?? '#555' }}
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
