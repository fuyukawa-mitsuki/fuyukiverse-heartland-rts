import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronRight, FileClock, Search, Tag, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { CHANGELOG_ENTRIES, ChangelogCategory, getResolvedChangelog } from '../data/changelog';
import { tText } from '../data/i18n';
import { getAppBuildDate, getAppVersion } from '../services/platformService';
import { audioService } from '../services/audioService';

const CATEGORY_META: Record<
  ChangelogCategory,
  { en: string; th: string; bg: string; text: string }
> = {
  major: { en: 'MAJOR', th: 'อัปเกรดใหญ่', bg: 'bg-[#D92B2B]', text: 'text-[#FAFAF7]' },
  feature: { en: 'FEATURE', th: 'ฟีเจอร์', bg: 'bg-[#1B3B6F]', text: 'text-[#FAFAF7]' },
  art: { en: 'ART', th: 'งานศิลป์', bg: 'bg-[#111111]', text: 'text-[#FAFAF7]' },
  fix: { en: 'FIX', th: 'แก้ไขบั๊ก', bg: 'bg-[#0F766E]', text: 'text-[#FAFAF7]' },
};

interface VersionBadgeButtonProps {
  prefix?: string;
  showDate?: boolean;
  variant?: 'dark' | 'light' | 'inline';
  className?: string;
}

/**
 * Clickable Swiss-Editorial version & build-date badge usable on every screen.
 * Clicking opens the global ChangelogModal displaying every release version, date & change log.
 */
export const VersionBadgeButton: React.FC<VersionBadgeButtonProps> = ({
  prefix,
  showDate = true,
  variant = 'dark',
  className = '',
}) => {
  const lang = useGameStore((s) => s.lang);
  const setChangelogOpen = useGameStore((s) => s.setChangelogOpen);
  const version = getAppVersion();
  const buildDate = getAppBuildDate();

  const baseStyles =
    variant === 'dark'
      ? 'bg-[#111111] text-[#FAFAF7] hover:bg-[#D92B2B] border border-[#111111] px-2 py-0.5'
      : variant === 'light'
        ? 'bg-[#FAFAF7] text-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] border border-[#111111] px-2 py-0.5'
        : 'text-current hover:text-[#D92B2B] underline decoration-dotted underline-offset-4';

  return (
    <button
      type="button"
      data-testid="version-badge-btn"
      onClick={() => {
        audioService.playClick();
        setChangelogOpen(true);
      }}
      title={
        lang === 'th'
          ? `ดูบันทึกการเปลี่ยนแปลงและวันที่เวอร์ชัน (v${version} • ${buildDate})`
          : `View full changelog & release dates (v${version} • ${buildDate})`
      }
      className={`inline-flex items-center gap-1.5 font-mono-num text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer transition-colors shrink-0 ${baseStyles} ${className}`}
    >
      <FileClock className="w-3 h-3 shrink-0" />
      <span>
        {prefix ? `${prefix} • ` : ''}v{version}
        {showDate ? ` • ${buildDate}` : ''}
      </span>
    </button>
  );
};

export const ChangelogModal: React.FC = () => {
  const open = useGameStore((s) => s.changelogOpen);
  const setOpen = useGameStore((s) => s.setChangelogOpen);
  const lang = useGameStore((s) => s.lang);
  const isTh = lang === 'th';

  const currentVersion = getAppVersion();
  const currentBuildDate = getAppBuildDate();
  const entries = useMemo(
    () => getResolvedChangelog(currentVersion, currentBuildDate),
    [currentVersion, currentBuildDate]
  );

  const [categoryFilter, setCategoryFilter] = useState<'all' | ChangelogCategory>('all');
  const [query, setQuery] = useState('');
  const [expandedVersions, setExpandedVersions] = useState<Record<string, boolean>>(() => ({
    [entries[0]?.version ?? '1.2.17']: true,
    [entries[1]?.version ?? '1.2.16']: true,
  }));

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
    if (!q) return true;
    const hay = [
      e.version,
      e.date,
      e.codename.en,
      e.codename.th,
      ...e.highlights.en,
      ...e.highlights.th,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  const toggleVersion = (ver: string) => {
    audioService.playClick();
    setExpandedVersions((prev) => ({ ...prev, [ver]: !prev[ver] }));
  };

  return (
    <div
      data-testid="changelog-modal"
      className="fixed inset-0 z-50 bg-[#111111]/75 flex items-center justify-center p-2 sm:p-4 safe-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Version Changelog"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] border-2 border-[#111111] bg-[#FAFAF7] text-[#111111] flex flex-col overflow-hidden">
        {/* Swiss Masthead */}
        <header className="shrink-0 bg-[#111111] text-[#FAFAF7] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileClock className="w-4 h-4 text-[#D92B2B] shrink-0" />
            <div className="min-w-0">
              <div className="font-mono-num text-[11px] font-black uppercase tracking-[0.16em] truncate">
                {isTh
                  ? 'ประวัติเวอร์ชันและบันทึกการเปลี่ยนแปลง // CHANGELOG'
                  : 'RELEASE ARCHIVE & VERSION CHANGELOG'}
              </div>
              <div className="font-mono-num text-[10px] text-[#AAAAAA] uppercase">
                {isTh ? 'เวอร์ชันปัจจุบัน' : 'ACTIVE BUILD'}: v{currentVersion} • {currentBuildDate} •{' '}
                {CHANGELOG_ENTRIES.length} {isTh ? 'รุ่นบันทึกไว้' : 'RECORDED RELEASES'}
              </div>
            </div>
          </div>
          <button
            type="button"
            data-testid="changelog-close-btn"
            onClick={() => {
              audioService.playClick();
              setOpen(false);
            }}
            className="p-1.5 border border-[#FAFAF7]/30 hover:bg-[#D92B2B] hover:border-[#D92B2B] cursor-pointer transition-colors"
            aria-label="Close Changelog"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Filter & Search Bar */}
        <div className="shrink-0 border-b-2 border-[#111111] bg-[#F4F2EC] px-4 py-2.5 flex flex-wrap items-center gap-2">
          <div className="flex items-center border border-[#111111] bg-[#FAFAF7] px-2 py-1 flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-[#525252] mr-1.5 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isTh ? 'ค้นหาเวอร์ชัน วันที่ หรือระบบ...' : 'Search version, date, or feature...'}
              className="w-full bg-transparent text-[11px] font-mono-num outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {(['all', 'major', 'feature', 'art', 'fix'] as const).map((cat) => {
              const active = categoryFilter === cat;
              const label =
                cat === 'all'
                  ? isTh
                    ? 'ทั้งหมด'
                    : 'ALL'
                  : isTh
                    ? CATEGORY_META[cat].th
                    : CATEGORY_META[cat].en;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    audioService.playClick();
                    setCategoryFilter(cat);
                  }}
                  className={`px-2 py-1 border border-[#111111] font-mono-num text-[10px] font-bold uppercase cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#111111] text-[#FAFAF7]'
                      : 'bg-[#FAFAF7] text-[#111111] hover:bg-[#E8E4DA]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Version Cards */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 bg-[#F4F2EC]">
          {filtered.length === 0 && (
            <div className="border border-[#111111] bg-[#FAFAF7] p-6 text-center font-mono-num text-xs text-[#525252]">
              {isTh ? 'ไม่พบประวัติเวอร์ชันที่ตรงกับคำค้นหา' : 'No releases match the current filter.'}
            </div>
          )}

          {filtered.map((entry, idx) => {
            const isCurrent =
              entry.version === currentVersion.replace(/^v/i, '').trim() ||
              (idx === 0 && !entries.some((x) => x.version === currentVersion.replace(/^v/i, '').trim()));
            const isExpanded = Boolean(expandedVersions[entry.version]);
            const meta = CATEGORY_META[entry.category];
            const items = isTh ? entry.highlights.th : entry.highlights.en;

            return (
              <article
                key={entry.version}
                className="border-2 border-[#111111] bg-[#FAFAF7]"
              >
                <button
                  type="button"
                  onClick={() => toggleVersion(entry.version)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#F4F2EC] transition-colors cursor-pointer"
                  aria-expanded={isExpanded}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-[#111111]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-[#525252]" />
                    )}
                    <span className="font-mono-num text-xs font-black px-1.5 py-0.5 bg-[#111111] text-[#FAFAF7]">
                      v{entry.version}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-num text-[10px] font-bold text-[#525252] border border-[#111111]/30 bg-[#F4F2EC] px-1.5 py-0.5">
                      <Calendar className="w-3 h-3" />
                      {entry.date}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 ${meta.bg} ${meta.text}`}
                    >
                      <Tag className="w-2.5 h-2.5" />
                      {isTh ? meta.th : meta.en}
                    </span>
                    {isCurrent && (
                      <span className="font-mono-num text-[9px] font-black uppercase px-1.5 py-0.5 border border-[#D92B2B] text-[#D92B2B]">
                        {isTh ? 'เวอร์ชันนี้' : 'CURRENT'}
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num text-[10px] text-[#525252] shrink-0 hidden sm:inline">
                    {items.length} {isTh ? 'รายการ' : 'CHANGES'}
                  </span>
                </button>

                <div className="px-4 pb-2 text-xs font-bold text-[#111111] border-t border-[#111111]/10 pt-2">
                  {tText(entry.codename, lang)}
                </div>

                {isExpanded && (
                  <ul className="px-4 pb-3 space-y-1.5 border-t border-[#111111]/15 pt-2.5 bg-[#F4F2EC]/50">
                    {items.map((line, i) => (
                      <li key={i} className="flex items-start gap-2 text-[11px] leading-relaxed text-[#222222]">
                        <span className="font-mono-num text-[10px] font-black text-[#D92B2B] mt-0.5 shrink-0">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>

        {/* Footer */}
        <footer className="shrink-0 border-t-2 border-[#111111] bg-[#FAFAF7] px-4 py-2 flex items-center justify-between text-[10px] font-mono-num text-[#525252]">
          <span>FUYUKIVERSE 1935 // WEB + SIGNED ANDROID APK</span>
          <button
            type="button"
            onClick={() => {
              audioService.playClick();
              setOpen(false);
            }}
            className="px-3 py-1 bg-[#111111] text-[#FAFAF7] font-bold uppercase hover:bg-[#D92B2B] cursor-pointer transition-colors"
          >
            {isTh ? 'ปิดหน้าต่าง' : 'CLOSE'}
          </button>
        </footer>
      </div>
    </div>
  );
};
