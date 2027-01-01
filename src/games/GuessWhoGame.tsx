import React, { useEffect, useState } from 'react';
import { FREE_MAX, PEOPLE, QUESTIONS, candidates, guessWho } from './duels/guessWho';
import { Puppet } from './Puppet';
import type { GameComponentProps } from './types';
import { GameShell, resultTone, useDuel } from './useDuel';

const GROUPS = [...new Set(QUESTIONS.map((x) => x.group))];

export const GuessWhoGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act } = useDuel(guessWho, props);
  const [menu, setMenu] = useState<'' | 'ask' | 'guess'>('');
  const [group, setGroup] = useState(GROUPS[0]);
  const opp = props.opponentName, mine = s.turn === s.me && s.asked === null && !s.review && !s.won;
  const [text, setText] = useState('');
  useEffect(() => setMenu(''), [s.turn, s.review, session.round]);
  useEffect(() => setText(''), [s.log.length, session.round]); // an unclear question stays, to be reworded

  const question = s.won ? '' : s.voice ? `${opp} שאל אותך שאלה בקול` : s.incoming;
  const reply = (y: number) => act({ k: s.voice ? 'REPLY' : 'FREE_A', y });
  const fit = candidates(s), stale = PEOPLE.filter((_, i) => !fit.includes(i) && !s.down.includes(i)).length;
  const status = s.won ? (s.won === s.me ? `🏆 ניצחת! הדמות של ${opp}: ${PEOPLE[s.oppSecret].name}` : `${opp} ניצח. הדמות של ${opp}: ${PEOPLE[s.oppSecret].name}`)
    : question ? `${opp} מחכה לתשובה שלך` : menu === 'guess' ? 'הקש על הדמות של היריב — טעות מפסידה!' : s.review ? 'הפל דמויות לפי התשובה וסיים את התור' : mine ? 'תורך — שאל או נחש' : s.asked !== null ? `ממתין לתשובה של ${opp}...` : `תור ${opp}...`;
  const tap = (c: number) => {
    if (menu !== 'guess') return act({ k: 'FLIP', c });
    setMenu('');
    act({ k: 'GUESS', c });
  };
  return (
    <GameShell title="נחש מי" session={session} onExit={props.onBackToHub} tone={s.won ? resultTone(session) : question || mine || s.review ? 'my' : ''} status={status}>
      <div className="fd-card flex items-center gap-3 !p-2.5">
        <div className="w-14 shrink-0 rounded-xl bg-sky-950 overflow-hidden"><Puppet c={PEOPLE[s.secret]} index={s.secret} /></div>
        <div className="flex-1 text-sm">
          <div className="text-xs text-slate-400">הדמות הסודית שלך</div>
          <b>{PEOPLE[s.secret].name}</b> · {PEOPLE[s.secret].job}
        </div>
        <div className="text-center text-xs text-slate-400 shrink-0">אצלך {24 - s.down.length}<br />אצל היריב {24 - s.oppDown}</div>
      </div>
      {question && (
        <div className="fixed inset-0 z-40 bg-slate-950/80 flex items-center justify-center p-4">
          <div role="alertdialog" aria-label="שאלה מהיריב" className="fd-card w-full max-w-sm !p-5 !border-2 !border-amber-400 shadow-2xl">
            <div className="text-xs text-amber-300 font-bold text-center">{s.voice ? 'שאלה בקול' : `${opp} שואל`}</div>
            <div className="text-xl font-black text-center my-3 break-words" dir="auto">{question}</div>
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="w-24 rounded-2xl bg-sky-950 overflow-hidden"><Puppet c={PEOPLE[s.secret]} index={s.secret} /></div>
              <div className="text-sm"><span className="text-xs text-slate-400">הדמות הסודית שלך</span><br /><b>{PEOPLE[s.secret].name}</b><br />{PEOPLE[s.secret].job}</div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-2xl">
              <button className="py-4 rounded-2xl bg-emerald-500 text-slate-950 font-black" onClick={() => reply(1)}>כן</button>
              <button className="py-4 rounded-2xl bg-rose-600 text-white font-black" onClick={() => reply(0)}>לא</button>
            </div>
          </div>
        </div>
      )}
      {s.review && !s.won && <button className="fd-btn" onClick={() => act({ k: 'DONE' })}>סיים תור</button>}
      {!s.won && !s.review && (
        <div className="fd-row">
          <button className="fd-btn" disabled={!mine} onClick={() => setMenu(menu === 'ask' ? '' : 'ask')}>❓ שאל שאלה</button>
          <button className={`fd-btn2 big ${menu === 'guess' ? '!bg-amber-600' : ''}`} disabled={!mine} onClick={() => setMenu(menu === 'guess' ? '' : 'guess')}>{menu === 'guess' ? 'בטל ניחוש' : '🎯 ניחוש סופי'}</button>
        </div>
      )}
      {mine && menu !== 'guess' && (
        <form
          className="fd-card !p-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) act({ k: 'FREE', text });
          }}
        >
          <div className="fd-row">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={FREE_MAX}
              placeholder="הקלד שאלה חופשית ליריב..."
              aria-label="שאלה חופשית"
              enterKeyHint="send"
              autoComplete="off"
              className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:border-sky-400"
            />
            <button type="submit" className="fd-btn2 !bg-sky-600 shrink-0" disabled={!text.trim()}>שלח שאלה</button>
          </div>
          {s.unclear && <p role="alert" className="text-xs text-amber-300 text-center mt-2">לא הצלחתי להבין את השאלה — נסח אחרת או בחר שאלה מהירה</p>}
        </form>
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
      {s.log.length > 0 && (
        <div className="fd-card !p-2.5">
          <div className="text-xs font-bold text-slate-400 mb-1">יומן השאלות</div>
          <ol className="max-h-24 overflow-y-auto text-xs flex flex-col gap-1">
            {[...s.log].reverse().map((l, i) => (
              <li key={s.log.length - i} className="flex justify-between gap-2">
                <span className="min-w-0 break-words"><span className={l.mine ? 'text-sky-300' : 'text-amber-300'}>{l.mine ? 'אתה' : opp}:</span> {l.text}</span>
                <b className={`shrink-0 ${l.yes ? 'text-emerald-300' : 'text-rose-300'}`}>{l.yes ? '✅ כן' : '❌ לא'}</b>
              </li>
            ))}
          </ol>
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
