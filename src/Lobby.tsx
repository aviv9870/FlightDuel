import React, { useEffect, useState } from 'react';
import { Activity, Music } from 'lucide-react';
import { CATALOG } from './shared/catalog';
import type { GameId, GameMode } from './games/types';

const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => <h2 className="text-sm font-black text-amber-300 mb-2">{children}</h2>;

/** Game list, the same for a duel and for solo mode */
export const Lobby: React.FC<{ mode: GameMode; onPick: (id: GameId) => void; onHelp: (id: GameId) => void }> = ({ mode, onPick, onHelp }) => {
  const [note, setNote] = useState(false);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(false), 3500);
    return () => clearTimeout(id);
  }, [note]);
  return (
    <>
      {CATALOG.map((group) => (
        <section key={group.title}>
          <Heading>{group.title}</Heading>
          <div className="grid grid-cols-2 gap-2.5">
            {group.games.map((g) => (
              <div key={g.id} className={`relative flex ${group.games.length === 1 ? 'col-span-2' : ''}`}>
                <button
                  onClick={() => onPick(g.id as GameId)}
                  className={`flex-1 text-right p-3.5 rounded-2xl border active:scale-[0.98] transition ${g.tag ? 'bg-gradient-to-l from-rose-950 to-slate-900 border-rose-400/40' : 'bg-slate-900 border-slate-800 hover:border-sky-500/50'}`}
                >
                  <div className="text-2xl mb-1.5">{g.icon}</div>
                  <div className="font-bold text-sm">
                    {g.name}
                    {g.tag && <span className="ms-2 text-[11px] font-black bg-rose-400 text-slate-950 px-2 py-0.5 rounded-full">{g.tag}</span>}
                  </div>
                  <div className="text-[11px] leading-snug text-slate-400 mt-0.5">{g.sub}</div>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onHelp(g.id as GameId);
                  }}
                  aria-label={`איך משחקים: ${g.name}`}
                  className="absolute top-2 left-2 w-9 h-9 rounded-full bg-sky-950 border border-sky-400/60 text-sky-200 font-black"
                >
                  ?
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section>
        <Heading>{mode === 'solo' ? 'בדרך' : 'בדרך וכלים'}</Heading>
        <div className="flex flex-col gap-2.5">
          <button
            onClick={() => setNote(true)}
            className="text-right p-4 rounded-2xl border border-dashed border-violet-400/50 bg-gradient-to-l from-violet-950/70 to-slate-900 flex items-center gap-3.5 opacity-80"
          >
            <span className="w-11 h-11 rounded-2xl bg-violet-500/25 text-violet-200 flex items-center justify-center shrink-0"><Music className="w-5 h-5" /></span>
            <span className="flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm">משחק שירים</span>
                <span className="text-[11px] font-black bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full">בבנייה · בקרוב</span>
              </span>
              <span className="block text-[11px] leading-snug text-slate-300 mt-1">זיהוי שירים, השלמת מילים ודו-קרב מוזיקלי אופליין</span>
            </span>
          </button>
          {mode === 'p2p' && (
            <button
              onClick={() => onPick('diag')}
              className="text-right p-3.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-slate-600 transition flex items-center gap-3"
            >
              <Activity className="w-5 h-5 text-slate-400 shrink-0" />
              <span>
                <span className="block font-semibold text-sm text-slate-300">מסך בדיקת BLE Ping-Pong & MTU</span>
                <span className="block text-xs text-slate-400">לבדיקת החיבור בין הטלפונים במצב טיסה</span>
              </span>
            </button>
          )}
        </div>
      </section>
      {note && (
        <div role="status" className="fixed inset-x-4 bottom-6 z-10 max-w-md mx-auto p-4 rounded-2xl bg-violet-700 text-white font-bold text-sm text-center shadow-2xl">
          משחק השירים בבנייה ויעלה בעדכון הבא!
        </div>
      )}
    </>
  );
};
