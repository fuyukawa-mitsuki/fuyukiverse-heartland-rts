import React from 'react';
import { LoreEvent, EventChoice } from '../data/events';
import { Language, tText } from '../data/i18n';

interface EventModalProps {
  event: LoreEvent;
  lang: Language;
  onChoose: (choice: EventChoice) => void;
}

export const EventModal: React.FC<EventModalProps> = ({ event, lang, onChoose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-[#111111]/70 flex items-center justify-center p-4">
      <div className="w-full max-w-xl border-2 border-[#111111] bg-[#FAFAF7] text-[#111111] max-h-[92dvh] overflow-y-auto">
        {/* Red Swiss Signal Header */}
        <div className="px-6 py-3 bg-[#D92B2B] text-[#FAFAF7] border-b-2 border-[#111111] flex items-center justify-between gap-2">
          <span className="font-mono-num text-[11px] font-bold uppercase tracking-[0.18em]">
            {lang === 'th' ? 'โทรเลขข่าวกรอง 1935–1936' : '1935–1936 DIPLOMATIC DISPATCH'}
          </span>
          <span className="font-mono-num text-xs font-bold shrink-0">{tText(event.dateLabel, lang)}</span>
        </div>

        <div className="p-5 sm:p-6">
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase tracking-tight leading-tight mb-3">
            {tText(event.title, lang)}
          </h2>
          <p className="text-sm text-[#333333] leading-relaxed border-l-4 border-[#111111] pl-4 mb-5">
            {tText(event.description, lang)}
          </p>

          <div className="divide-y divide-[#111111] border-2 border-[#111111]">
            {event.choices.map((ch, idx) => (
              <button
                key={ch.id}
                onClick={() => onChoose(ch)}
                className="w-full text-left p-4 bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs uppercase tracking-wide">
                    0{idx + 1} // {tText(ch.label, lang)}
                  </span>
                </div>
                <div className="font-mono-num text-[11px] font-bold text-[#1B3B6F] group-hover:text-[#FAFAF7] mt-1">
                  {tText(ch.effectText, lang)}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
