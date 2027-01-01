import React, { useEffect, useState } from 'react';
import { PEOPLE, QUESTIONS, candidates, guessWho } from './duels/guessWho';
import { Puppet } from './Puppet';
import type { GameComponentProps } from './types';
import { GameShell, resultTone, useDuel } from './useDuel';

const GROUPS = [...new Set(QUESTIONS.map((x) => x.group))];

export const GuessWhoGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act } = useDuel(guessWho, props);
  const [menu, setMenu] = useState<'' | 'ask' | 'guess'>('');
  const [group, setGroup] = useState(GROUPS[0]);
  const opp = props.opponentName, mine = s.turn === s.me && s.asked === null && !s.won;
  useEffect(() => setMenu(''), [s.turn, session.round]);

  const last = s.log[s.log.length - 1];
  const lastText = last && `${last.mine ? 'שאלת' : `${opp} שאל`}: ${last.q < 0 ? 'שאלה בקול' : QUESTIONS[last.q].ask} ${last.yes ? '✅ כן' : '❌ לא'}`;
  const fit = candidates(s), stale = PEOPLE.filter((_, i) => !fit.includes(i) && !s.down.includes(i)).length;
  const status = s.won ? (s.won === s.me ? `🏆 ניצחת! הדמות של ${opp}: ${PEOPLE[s.oppSecret].name}` : `${opp} ניצח. הדמות של ${opp}: ${PEOPLE[s.oppSecret].name}`)
    : s.voice ? `${opp} שאל שאלה בקול — ענה` : menu === 'guess' ? 'הקש על הדמות של היריב — טעות מפסידה!' : mine ? 'תורך — שאל או נחש' : s.asked !== null ? `ממתין לתשובה של ${opp}...` : `תור ${opp}...`;
  const tap = (c: number) => {
    if (menu !== 'guess') return act({ k: 'FLIP', c });
    setMenu('');
    act({ k: 'GUESS', c });
  };
  return (
    <GameShell title="נחש מי" session={session} onExit={props.onBackToHub} tone={s.won ? resultTone(session) : s.voice || mine ? 'my' : ''} status={status}>
      <div className="fd-card flex items-center gap-3 !p-2.5">
        <div className="w-14 shrink-0 rounded-xl bg-sky-950 overflow-hidden"><Puppet c={PEOPLE[s.secret]} index={s.secret} /></div>
        <div className="flex-1 text-sm">
          <div className="text-xs text-slate-400">הדמות הסודית שלך</div>
          <b>{PEOPLE[s.secret].name}</b> · {PEOPLE[s.secret].job}
          {lastText && <div className="text-xs text-amber-200 mt-1">{lastText}</div>}
        </div>
        <div className="text-center text-xs text-slate-400 shrink-0">אצלך {24 - s.down.length}<br />אצל היריב {24 - s.oppDown}</div>
      </div>
      {s.voice && (
        <div className="fd-row">
          <button className="fd-btn" onClick={() => act({ k: 'REPLY', y: 1 })}>כן</button>
          <button className="fd-btn2 big flex-1" onClick={() => act({ k: 'REPLY', y: 0 })}>לא</button>
        </div>
      )}
      {!s.won && (
        <div className="fd-row">
          <button className="fd-btn" disabled={!mine} onClick={() => setMenu(menu === 'ask' ? '' : 'ask')}>❓ שאל שאלה</button>
          <button className={`fd-btn2 big ${menu === 'guess' ? '!bg-amber-600' : ''}`} disabled={!mine} onClick={() => setMenu(menu === 'guess' ? '' : 'guess')}>{menu === 'guess' ? 'בטל ניחוש' : '🎯 ניחוש סופי'}</button>
        </div>
      )}
      {menu === 'ask' && mine && (
        <div className="fd-card">
          <div className="flex flex-wrap gap-1.5 mb-3">
            {GROUPS.map((g) => <button key={g} className={`fd-btn2 ${g === group ? '!bg-sky-600' : ''}`} onClick={() => setGroup(g)}>{g}</button>)}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {QUESTIONS.map((x, i) => x.group === group && (
              <button key={i} className="fd-btn2 !bg-slate-700" disabled={s.facts.some((f) => f[0] === i)} onClick={() => act({ k: 'ASK', q: i })}>{x.ask}</button>
            ))}
          </div>
          {props.mode === 'p2p' && <button className="fd-btn2 w-full mt-3" onClick={() => act({ k: 'ASK', q: -1 })}>🗣️ שאלתי שאלה חופשית בקול</button>}
        </div>
      )}
      {stale > 0 && !s.won && <button className="fd-btn2 self-center" onClick={() => act({ k: 'AUTO' })}>הפל {stale} דמויות שלא מתאימות לתשובות</button>}
      <div className="grid grid-cols-5 gap-1.5">
        {PEOPLE.map((c, i) => {
          const down = s.down.includes(i);
          return (
            <button
              key={c.name}
              disabled={!!s.won}
              aria-label={`${c.name}, ${c.job}`}
              aria-pressed={down}
              onClick={() => tap(i)}
              className={`gw ${down ? 'down' : ''} ${menu === 'guess' ? 'aim' : ''} ${s.won && i === s.oppSecret ? 'found' : ''}`}
            >
              <Puppet c={c} index={i} />
              <b>{c.name}</b><small>{c.job}</small>
            </button>
          );
        })}
      </div>
      <p className="fd-note">הקשה על דמות מפילה או מרימה אותה.</p>
    </GameShell>
  );
};
