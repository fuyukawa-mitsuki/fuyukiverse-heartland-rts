import React, { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';

/**
 * 0.9s Swiss Editorial Dispatch Curtain bridging Grand Strategy <-> Isometric Tactical RTS.
 */
export const DispatchCurtain: React.FC = () => {
  const { dispatchTransition, clearDispatchTransition, lang } = useGameStore();
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!dispatchTransition) {
      setFading(false);
      return;
    }
    setFading(false);
    const fadeTimer = window.setTimeout(() => setFading(true), 680);
    const doneTimer = window.setTimeout(() => clearDispatchTransition(), 920);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [dispatchTransition, clearDispatchTransition]);

  if (!dispatchTransition) return null;

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#111111] text-[#FAFAF7] flex flex-col items-center justify-center p-6 pointer-events-none transition-opacity duration-200 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-xl border-2 border-[#FAFAF7] p-6 bg-[#111111]">
        <div className="flex items-center justify-between border-b border-[#FAFAF7]/30 pb-2 mb-4">
          <div className="flex items-center gap-2.5">
            <img
              src="./brand/fv-symbol.svg"
              alt="FuyukiVerse"
              className="w-5 h-5 object-contain invert"
            />
            <span className="w-2.5 h-2.5 bg-[#D92B2B]" />
            <span className="font-mono-num text-[11px] font-bold tracking-[0.2em] text-[#D92B2B]">
              {dispatchTransition.code}
            </span>
          </div>
          <span className="font-mono-num text-[10px] text-[#AAAAAA]">FUYUKIVERSE // RRR</span>
        </div>

        <h2 className="font-display text-3xl md:text-4xl font-black uppercase tracking-tight leading-none">
          {lang === 'th' ? dispatchTransition.titleTh : dispatchTransition.titleEn}
        </h2>
        <p className="font-mono-num text-xs text-[#CCCCCC] mt-2 tracking-wider">
          {lang === 'th' ? dispatchTransition.subtitleTh : dispatchTransition.subtitleEn}
        </p>

        <div className="mt-5 h-1.5 w-full bg-[#333333] overflow-hidden">
          <div className="h-full bg-[#D92B2B] animate-[pulse_0.6s_ease-in-out_infinite] w-full" />
        </div>
      </div>
    </div>
  );
};
