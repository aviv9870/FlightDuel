import React, { useEffect, useState } from 'react';
import { checkers, count, steps } from './duels/checkers';
import type { GameComponentProps } from './types';
import { GameShell, resultTone, useDuel } from './useDuel';

/** Green = host, white = guest */
const Crown: React.FC<{ on: 1 | 2 }> = ({ on }) => (
  <svg viewBox="0 0 24 24" className="w-[78%]" aria-label="מלכה">
    <path d="M3 7l4.500 4L12 4l4.500 7L21 7l-2 10H5Z" fill={on === 1 ? '#fff' : '#14532d'} stroke="#f59e0b" strokeWidth="1.600" strokeLinejoin="round" />
    <path d="M5 20h14" stroke="#f59e0b" strokeWidth="2.600" strokeLinecap="round" />
  </svg>
);
const COLOR = { 1: 'ירוק', 2: 'לבן' };

export const CheckersGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act } = useDuel(checkers, props);
  const [from, setFrom] = useState(-1);
  const mine = s.turn === s.me && !s.won;
  const legal = mine ? steps(s) : [];
  const sel = s.chain >= 0 && mine ? s.chain : from;
  const targets = legal.filter((m) => m.f === sel).map((m) => m.t);
  const must = legal.length > 0 && legal[0].x >= 0;
  useEffect(() => setFrom(-1), [s.turn, session.round]);

  const tap = (i: number) => {
    if (targets.includes(i)) act({ f: sel, t: i });
    else setFrom(legal.some((m) => m.f === i) ? i : -1);
  };
  const squares = Array.from({ length: 64 }, (_, i) => (s.me === 1 ? i : 63 - i)); // own pieces at the bottom
  return (
    <GameShell
      title="דמקה"
      session={session}
      onExit={props.onBackToHub}
      tone={s.won ? resultTone(session) : mine ? 'my' : ''}
      status={s.won === 3 ? 'תיקו! 40 מהלכים בלי אכילה' : s.won ? (s.won === s.me ? '🏆 ניצחת!' : `${props.opponentName} ניצח`)
        : !mine ? `תור ${props.opponentName}...` : s.chain >= 0 ? 'המשך לאכול!' : `תורך (${COLOR[s.me]})${must ? ' — חובה לאכול' : ''}`}
    >
      <div className="grid grid-cols-2 gap-2">
        {[s.me, s.opp].map((p) => (
          <div key={p} className={`ck-n ${s.turn === p && !s.won ? 'on' : ''}`}>
            <i className={`ck c${p}`} />
            <b>{p === s.me ? 'אתה' : props.opponentName} ({COLOR[p]})</b>
            <b>{count(s, p)}</b>
          </div>
        ))}
      </div>
      <div className="bd ck-bd">
        {squares.map((i) => {
          const v = s.b[i], dark = ((i >> 3) + i) % 2 === 1;
          return (
            <button
              key={i}
              disabled={!mine || !dark}
              onClick={() => tap(i)}
              aria-label={`משבצת ${i}`}
              data-sq={i}
              className={`bd-s ${dark ? 'dk' : 'lt'} ${s.last.includes(i) ? 'last' : ''} ${sel === i ? 'sel' : ''}`}
            >
              {v !== 0 && <i className={`ck ${v > 0 ? 'c1' : 'c2'} ${legal.some((m) => m.f === i) ? 'can' : ''}`}>{Math.abs(v) === 2 && <Crown on={v > 0 ? 1 : 2} />}</i>}
              {targets.includes(i) && <i className="bd-t" />}
            </button>
          );
        })}
      </div>
      <p className="fd-note">מלכה זזה צעד אחד קדימה או אחורה. אפשר לאכול כמה כלים בתור אחד.</p>
    </GameShell>
  );
};
