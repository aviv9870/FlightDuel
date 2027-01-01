import React, { createContext, useContext, useEffect, useRef } from 'react';
import { GAME_RULES } from './gameRules';
import type { GameId } from './types';

/** Opens or closes the rules of the running game; the game underneath stays as it is */
export const HelpContext = createContext<() => void>(() => {});
export const HelpButton: React.FC = () => {
  const toggle = useContext(HelpContext);
  return <button type="button" className="fd-help" onClick={toggle} aria-label="איך משחקים">?</button>;
};

const key = (id: GameId) => `fd_rules_${id}`;
export const firstVisit = (id: GameId) => id in GAME_RULES && !localStorage.getItem(key(id));
export const markVisited = (id: GameId) => localStorage.setItem(key(id), '1');

export const GameRulesModal: React.FC<{ gameId: GameId; intro: boolean; onClose: () => void }> = ({ gameId, intro, onClose }) => {
  const done = useRef<HTMLButtonElement>(null);
  useEffect(() => done.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const rules = gameId === 'diag' ? null : GAME_RULES[gameId];
  if (!rules) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-title"
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-full overflow-y-auto bg-slate-900 border border-sky-500/50 rounded-3xl p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-sky-300">איך משחקים?</div>
            <h2 id="rules-title" className="text-xl font-black">{rules.title}</h2>
          </div>
          <button onClick={onClose} aria-label="סגור" className="w-10 h-10 shrink-0 rounded-full bg-slate-800 text-slate-200 font-bold">✕</button>
        </div>
        <p className="mt-3 p-3 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-100 text-sm font-semibold">{rules.goal}</p>
        <ol className="mt-4 flex flex-col gap-2.5 text-sm leading-snug">
          {rules.steps.map((t, i) => (
            <li key={i} className="flex gap-2.5">
              <b className="w-6 h-6 shrink-0 rounded-full bg-sky-500 text-slate-950 text-xs flex items-center justify-center">{i + 1}</b>
              <span>{t}</span>
            </li>
          ))}
        </ol>
        <button ref={done} onClick={onClose} className="mt-5 w-full py-3.5 rounded-2xl bg-sky-500 text-slate-950 font-black">
          {intro ? 'הבנתי, בוא נשחק' : 'הבנתי'}
        </button>
      </div>
    </div>
  );
};
