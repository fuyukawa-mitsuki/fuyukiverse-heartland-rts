import React from 'react';
import { Newspaper } from 'lucide-react';
import { LoreEvent, EventChoice } from '../data/events';
import { Language, tText } from '../data/i18n';

interface EventModalProps {
  event: LoreEvent;
  lang: Language;
  onChoose: (choice: EventChoice) => void;
}

export const EventModal: React.FC<EventModalProps> = ({ event, lang, onChoose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl border-2 border-amber-500/50 bg-[#121722] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-amber-950/80 via-slate-900 to-amber-950/80 border-b border-amber-500/30 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-amber-300">
            <Newspaper className="w-5 h-5" />
            <span className="font-display text-sm font-bold tracking-wider uppercase">
              {lang === 'th' ? 'ข่าวกรองโลก 1935' : '1935 WORLD DISPATCH'}
            </span>
          </div>
          <span className="text-xs font-mono-num text-amber-200/80">{tText(event.dateLabel, lang)}</span>
        </div>

        <div className="p-6">
          <h2 className="font-display text-xl font-bold text-amber-100 mb-3">
            {tText(event.title, lang)}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed mb-6">
            {tText(event.description, lang)}
          </p>

          <div className="space-y-2.5">
            {event.choices.map((ch) => (
              <button
                key={ch.id}
                onClick={() => onChoose(ch)}
                className="w-full text-left p-3.5 rounded-lg border border-amber-500/35 bg-slate-900/90 hover:bg-amber-950/40 hover:border-amber-400 transition cursor-pointer"
              >
                <div className="text-sm font-semibold text-amber-100">{tText(ch.label, lang)}</div>
                <div className="text-xs text-emerald-300/90 mt-1">{tText(ch.effectText, lang)}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
