import React, { useEffect, useState } from 'react';
import { chess, colorOf, inCheck, moves, sqName, timeLeft, toMove, type Why } from './duels/chess';
import type { GameComponentProps } from './types';
import { GameShell, HostChoice, resultTone, useDuel } from './useDuel';

/** Piece outlines on a 45x45 board square, index = piece kind */
const SHAPES = [
  '',
  'M22.5 9a5.5 5.5 0 0 0-4 9.3c-3.6 1.6-4.6 5-2.9 8.2L12 35v3h21v-3l-3.600-8.500c1.700-3.200.700-6.600-2.900-8.200A5.500 5.500 0 0 0 22.500 9Z',
  'M14 38h20c0-9 1.500-13-1.500-19.500C30 13 25.500 10.500 21 10l-2-3-2 4c-4 3-6 8-8 13.500-.600 2 2.500 4 4.500 2.500l4-3c1.500 0 3-.500 4-1.500C21 28 14.500 30.500 14 38Z',
  'M22.500 6a2.800 2.800 0 0 0-2 4.800C15.500 14 13 18.500 14 23c.500 2.300 2 3.800 3.500 4.500L16 33l-5 2.500V38h23v-2.500L29 33l-1.500-5.500c1.500-.700 3-2.200 3.500-4.500 1-4.500-1.500-9-6.500-12.200a2.800 2.800 0 0 0-2-4.800Z',
  'M11 38h23v-3.500l-3-2V19l3-3V9h-4.500v2.500H25V9h-5v2.500h-4.500V9H11v7l3 3v13.500l-3 2V38Z',
  'M12 38h21v-3l-2-2.500 5.500-17.500-7.500 7-1.500-12-5 11-5-11-1.500 12-7.500-7L14 32.500 12 35v3Z',
  'M21 5v3h-3v3h3v3.500c-1.500 1-2 3-1 5.500-5-3.500-12-1.500-12 4.500 0 4 3 6.500 5 8.500v5h19v-5c2-2 5-4.500 5-8.500 0-6-7-8-12-4.500 1-2.500.500-4.500-1-5.500V11h3V8h-3V5h-3Z'
];
const Piece: React.FC<{ v: number }> = ({ v }) => (
  <svg viewBox="0 0 45 45" className="w-full h-full" aria-hidden="true">
    <path d={SHAPES[Math.abs(v)]} fill={v > 0 ? '#f8fafc' : '#1e293b'} stroke={v > 0 ? '#334155' : '#e2e8f0'} strokeWidth={1.6} strokeLinejoin="round" />
  </svg>
);
const WHY: Record<Why, string> = { '': '', mate: 'שחמט', stale: 'פט', time: 'נגמר הזמן', resign: 'פרישה', repeat: 'אותה עמדה 3 פעמים', fifty: '50 מהלכים בלי התקדמות', material: 'אין מספיק כלים למט' };
const NAMES = ['', 'רגלי', 'פרש', 'רץ', 'צריח', 'מלכה', 'מלך'];
const time = (ms: number) => `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;

export const ChessGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act } = useDuel(chess, props);
  const [from, setFrom] = useState(-1);
  const [promo, setPromo] = useState(-1); // target square waiting for a piece choice
  const [asking, setAsking] = useState(false);
  const [, tick] = useState(0);
  const turn = toMove(s), mine = s.mins !== null && !s.won && turn === s.me, opp = props.opponentName;
  const legal = mine ? moves(s.pos) : [], targets = legal.filter((m) => m.f === from).map((m) => m.t);
  const check = s.mins !== null && inCheck(s.pos), king = check ? s.pos.b.indexOf(6 * s.pos.w) : -1;
  const white = colorOf(s, s.me) === 1;

  useEffect(() => {
    setFrom(-1);
    setPromo(-1);
    setAsking(false);
  }, [turn, session.round]);
  useEffect(() => {
    if (!s.mins || s.won) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [s.mins, s.won]);

  const tap = (i: number) => {
    if (!targets.includes(i)) return setFrom(s.pos.b[i] * s.pos.w > 0 ? i : -1);
    if (legal.some((m) => m.f === from && m.t === i && m.p)) setPromo(i);
    else act({ from: sqName(from), to: sqName(i) });
  };
  const status = s.mins === null ? 'משחקים עם שעון?'
    : s.won === 3 ? `תיקו — ${WHY[s.why]}`
    : s.won ? `${s.won === s.me ? '🏆 ניצחת' : `${opp} ניצח`} — ${WHY[s.why]}`
    : `${check ? 'שח! ' : ''}${mine ? `תורך (${white ? 'לבן' : 'שחור'})` : `תור ${opp}...`}`;
  const side = (p: 1 | 2, name: string) => {
    const c = colorOf(s, p);
    return (
      <div className="flex items-center justify-between gap-2 min-h-[30px]">
        <span className="font-bold text-sm truncate">{name}</span>
        <span className="flex flex-1 flex-wrap" dir="ltr">
          {s.taken.filter((v) => v * c < 0).sort((a, b) => Math.abs(b) - Math.abs(a)).map((v, i) => <span key={i} className="w-5 h-5 -ml-1.5"><Piece v={v} /></span>)}
        </span>
        {!!s.mins && <span className={`fd-pill ${turn === p && !s.won ? '!bg-sky-500 !text-slate-950' : ''}`} dir="ltr">{time(timeLeft(s, p))}</span>}
      </div>
    );
  };
  return (
    <GameShell title="שחמט" session={session} onExit={props.onBackToHub} tone={s.won ? resultTone(session) : mine ? 'my' : ''} status={status}>
      {s.mins === null ? (
        <HostChoice host={s.me === 1} hostName={opp} title="שעון שחמט לכל שחקן" act={act} options={[
          { label: 'ללא שעון', a: { k: 'TIME', m: 0 } }, { label: '3 דקות', a: { k: 'TIME', m: 3 } },
          { label: '5 דקות', a: { k: 'TIME', m: 5 } }, { label: '10 דקות', a: { k: 'TIME', m: 10 } }
        ]} />
      ) : (
        <>
          {side(s.opp, opp)}
          <div className="relative">
            <div className="bd">
              {Array.from({ length: 64 }, (_, k) => {
                const i = white ? k : 63 - k, v = s.pos.b[i];
                return (
                  <button
                    key={i}
                    disabled={!mine}
                    onClick={() => tap(i)}
                    aria-label={`${sqName(i)}${v ? ` ${NAMES[Math.abs(v)]} ${v > 0 ? 'לבן' : 'שחור'}` : ''}`}
                    data-sq={sqName(i)}
                    className={`bd-s ${((i >> 3) + i) % 2 ? 'dk' : 'lt'} ${s.last && (s.last.f === i || s.last.t === i) ? 'last' : ''} ${from === i ? 'sel' : ''} ${king === i ? 'chk' : ''}`}
                  >
                    {v !== 0 && <Piece v={v} />}
                    {targets.includes(i) && <i className={`bd-t ${v ? 'hit' : ''}`} />}
                  </button>
                );
              })}
            </div>
            {promo >= 0 && (
              <div className="absolute inset-0 bg-slate-950/80 rounded-xl flex flex-col items-center justify-center gap-3">
                <b>הכתרה — בחר כלי</b>
                <div className="flex gap-2" dir="ltr">
                  {['q', 'r', 'b', 'n'].map((p, k) => (
                    <button key={p} aria-label={NAMES[5 - k]} className="w-16 h-16 rounded-2xl bg-sky-800" onClick={() => act({ from: sqName(from), to: sqName(promo), promo: p })}>
                      <Piece v={(5 - k) * s.pos.w} />
                    </button>
                  ))}
                </div>
                <button className="fd-btn2" onClick={() => setPromo(-1)}>ביטול</button>
              </div>
            )}
          </div>
          {side(s.me, props.myName)}
          {!s.won && (asking ? (
            <div className="fd-row">
              <button className="fd-btn2 big flex-1 !bg-rose-800" onClick={() => act({ k: 'RESIGN' })}>כן, לפרוש</button>
              <button className="fd-btn2 big flex-1" onClick={() => setAsking(false)}>להמשיך לשחק</button>
            </div>
          ) : <button className="fd-btn2 self-center" onClick={() => setAsking(true)}>🏳️ פרישה</button>)}
        </>
      )}
    </GameShell>
  );
};
