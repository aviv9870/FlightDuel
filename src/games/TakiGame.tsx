import React, { useEffect, useState } from 'react';
import { CHANGE, KING, PLUS2, STOP, SUPER, TAKI, TURN, colorOf, playable, symOf, taki } from './duels/taki';
import type { GameComponentProps } from './types';
import { GameShell, resultTone, useDuel } from './useDuel';

const COLORS = ['אדום', 'כחול', 'ירוק', 'צהוב'];
const face = (c: number): [string, string] => {
  const y = symOf(c);
  if (y < 9) return [String(y + 1), ''];
  return ({ [PLUS2]: ['+2', ''], [STOP]: ['✋', 'עצור'], [TURN]: ['⇄', 'שנה כיוון'], [TAKI]: ['טאקי', ''], [CHANGE]: ['🎨', 'שנה צבע'], [SUPER]: ['סופר', 'טאקי'], [KING]: ['👑', 'מלך'] } as Record<number, [string, string]>)[y];
};
const label = (c: number) => `${face(c).join(' ').trim()}${c < 52 ? ` ${COLORS[colorOf(c)]}` : ''}`;
const Card: React.FC<{ c: number; big?: boolean }> = ({ c, big }) => {
  const [main, sub] = face(c);
  return (
    <span className={`tk t${colorOf(c)} ${big ? 'big' : ''}`}>
      <b className={main.length > 2 ? 'sm' : ''}>{main}</b>{sub && <small>{sub}</small>}
    </span>
  );
};

export const TakiGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act } = useDuel(taki, props);
  const [choosing, setChoosing] = useState(false);
  const opp = props.opponentName, hand = [...s.hands[s.me]].sort((a, b) => a - b), theirs = s.size[s.opp];
  const mine = s.turn === s.me && !s.won && !s.wait && s.top >= 0;
  useEffect(() => setChoosing(false), [s.v]);

  const status = s.top < 0 ? 'המארח מחלק קלפים...'
    : s.won ? (s.won === s.me ? '🏆 נגמרו לך הקלפים — ניצחת!' : `${opp} סיים את הקלפים וניצח`)
    : s.wait ? 'שולח...'
    : !mine ? `תור ${opp}${s.open ? ' — טאקי פתוח' : ''}...`
    : s.open ? `טאקי! הורד עוד קלפים בצבע ${COLORS[s.color]}`
    : s.pend ? `שים +2 או מלך, או משוך ${s.pend} קלפים`
    : s.free ? 'אחרי מלך אפשר לשים כל קלף' : 'תורך';
  const play = (c: number) => (c === CHANGE ? setChoosing(true) : act({ k: 'PLAY', c }));
  return (
    <GameShell title="טאקי" session={session} onExit={props.onBackToHub} tone={s.won ? resultTone(session) : mine ? 'my' : ''} status={status}>
      <div className="fd-card">
        <div className="bj-h">
          <b>{opp}</b>
          <span className="fd-pill">{theirs === 1 && !s.won ? '⚠️ קלף אחרון!' : `${theirs} קלפים`}</span>
        </div>
        <div className="flex justify-center" dir="ltr">
          {Array.from({ length: Math.min(theirs, 14) }, (_, i) => <span key={i} className="tk back sm -ml-4 first:ml-0" />)}
        </div>
      </div>
      <div className="fd-card flex items-center justify-center gap-5" dir="ltr">
        <button
          disabled={!mine || s.open}
          onClick={() => act({ k: 'DRAW' })}
          aria-label="קופה — משוך קלף"
          className={`tk back big ${mine && !s.open && !hand.some((c) => playable(s, c)) ? 'ring-4 ring-sky-400' : ''}`}
        >
          <b className="sm">{s.pend ? `+${s.pend}` : 'משוך'}</b><small>{s.left} בקופה</small>
        </button>
        {s.top >= 0 && <span key={s.v} className="tk-in"><Card c={s.top} big /></span>}
        <span className={`w-12 h-12 rounded-full border-4 border-slate-700 tk-dot t${s.color}`} role="img" aria-label={`הצבע: ${COLORS[s.color]}`} />
      </div>
      {s.drew.length > 0 && <p className="fd-note">{s.drew[0] === s.me ? 'משכת' : `${opp} משך`} {s.drew[1] === 1 ? 'קלף אחד' : `${s.drew[1]} קלפים`}</p>}
      {choosing && (
        <div className="fd-card">
          <b className="block text-center mb-3">לאיזה צבע לשנות?</b>
          <div className="grid grid-cols-4 gap-2">
            {COLORS.map((n, k) => <button key={n} className={`tk-dot t${k} h-14 rounded-2xl font-black`} onClick={() => act({ k: 'PLAY', c: CHANGE, col: k })}>{n}</button>)}
          </div>
        </div>
      )}
      {s.open && mine && <button className="fd-btn" onClick={() => act({ k: 'CLOSE' })}>סגור טאקי</button>}
      <div className="fd-card">
        <div className="bj-h"><b>הקלפים שלך</b><span className="fd-pill">{hand.length === 1 && !s.won ? '⚠️ קלף אחרון!' : hand.length}</span></div>
        <div className="flex flex-wrap justify-center gap-1.5" dir="ltr">
          {hand.map((c, i) => (
            <button key={`${c}-${i}`} disabled={!mine || !playable(s, c)} aria-label={label(c)} onClick={() => play(c)} className={mine && playable(s, c) ? '-translate-y-1 transition' : 'opacity-45 transition'}>
              <Card c={c} />
            </button>
          ))}
        </div>
      </div>
    </GameShell>
  );
};
