import React from 'react';
import { handName, options, poker } from './duels/poker';
import type { GameComponentProps } from './types';
import { GameShell, PlayingCard, resultTone, useDuel } from './useDuel';

export const PokerGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act, result } = useDuel(poker, props);
  const opp = props.opponentName, mine = s.turn === s.me && !s.wait && !s.over;
  const { call, max, min } = options(s, s.me);
  const pot = s.over ? s.gain : s.pot + s.bet[1] + s.bet[2];
  // The host's phone deals, so it holds both hands: the opponent's stay hidden until a showdown
  const cards = (p: 1 | 2) => (p === s.me || s.shown ? s.hole[p] : []);
  const name = (p: 1 | 2) => (cards(p).length && s.board.length >= 3 ? handName([...cards(p), ...s.board]) : '');
  const won = s.win === 3 ? 'הקופה מתחלקת' : s.win === s.me ? `לקחת ${s.gain}` : `${opp} לקח ${s.gain}`;
  const lastBy = Number(s.last[0]), code = s.last[1];
  const last = !code ? '' : `${lastBy === s.me ? 'אתה' : opp}: ${({ F: 'פרש', C: 'השווה', K: 'צ׳ק', A: 'All-In!', R: `העלה ב-${s.last.slice(2)}` } as Record<string, string>)[code]}`;
  const status = !s.hand ? 'המארח מחלק קלפים...'
    : result ? (result === s.me ? '🏆 לקחת את כל הצ׳יפים!' : `${opp} לקח את כל הצ׳יפים`)
    : s.over ? (s.shown ? `${won} — ${name(s.win === s.opp ? s.opp : s.me)}` : won)
    : mine ? (call ? `תורך — צריך להשוות ${call}` : 'תורך') : s.wait ? 'שולח...' : `תור ${opp}...`;
  const seat = (p: 1 | 2, who: string) => (
    <div className="fd-card">
      <div className="bj-h">
        <b>{who} {s.dealer === p && s.hand > 0 && <span className="text-xs text-amber-300">· דילר</span>}</b>
        <span className="fd-pill">🪙 {s.stack[p]}</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="bj">{cards(p).length ? cards(p).map((c) => <PlayingCard key={c} card={c} />) : s.hand ? [0, 1].map((i) => <PlayingCard key={i} />) : null}</div>
        <div className="text-left text-sm">
          {s.bet[p] > 0 && <div className="text-amber-300 font-bold">הימור: {s.bet[p]}</div>}
          <div className="text-slate-300">{name(p)}</div>
        </div>
      </div>
    </div>
  );
  const raise = (r: number) => (
    <button className="fd-btn2 big flex-1 !px-2" disabled={!mine || r >= max || r < min} onClick={() => act({ k: 'RAISE', r })}>{`\u200E+${r}`}</button>
  );
  return (
    <GameShell
      title="פוקר טקסס הולדם"
      session={session}
      onExit={props.onBackToHub}
      tone={result ? resultTone(session) : s.over ? (s.win === s.me ? 'win' : s.win === 3 ? '' : 'lose') : mine ? 'my' : ''}
      status={status}
    >
      {seat(s.opp, opp)}
      <div className="rounded-3xl p-3 bg-emerald-900/60 border border-emerald-700 text-center">
        <div className="font-black text-amber-300 mb-2">קופה: {pot}</div>
        <div className="bj justify-center">
          {Array.from({ length: 5 }, (_, i) => (s.board[i] === undefined ? <span key={i} className="bj-c !bg-emerald-950/60" /> : <PlayingCard key={i} card={s.board[i]} />))}
        </div>
        <div className="text-xs text-emerald-200 mt-2 min-h-[16px]">{last}</div>
      </div>
      {seat(s.me, props.myName)}
      {s.over ? !result && <button className="fd-btn" disabled={s.wait} onClick={() => act({ k: 'NEXT' })}>ליד הבאה</button> : (
        <>
          <div className="fd-row">
            <button className="fd-btn" disabled={!mine} onClick={() => act({ k: 'CALL' })}>{call ? `השווה ${call}` : 'צ׳ק'}</button>
            <button className="fd-btn2 big !bg-rose-900" disabled={!mine} onClick={() => act({ k: 'FOLD' })}>פרוש</button>
          </div>
          <div className="fd-row">
            {raise(50)}{raise(100)}
            <button className="fd-btn2 big flex-1 !px-2 !bg-amber-700" disabled={!mine || !max} onClick={() => act({ k: 'RAISE', r: max })}>All-In</button>
          </div>
        </>
      )}
      <p className="fd-note">בליינדים 10/20 · הדילר מתחלף בכל יד · צ׳יפים וירטואליים בלבד</p>
    </GameShell>
  );
};
