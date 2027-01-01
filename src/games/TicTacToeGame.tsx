import React from 'react';
import { fading, ticTacToe } from './duels/ticTacToe';
import type { GameComponentProps } from './types';
import { GameShell, HostChoice, resultTone, useDuel } from './useDuel';

export const TicTacToeGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act } = useDuel(ticTacToe, props);
  const opp = props.opponentName, mine = s.turn === s.me && !s.won;
  const old = s.won ? -1 : fading(s, s.turn);
  const mark = (p: number) => (p === 1 ? '✕' : '◯');
  return (
    <GameShell
      title={s.mode === 'infinity' ? 'איקס-עיגול · נעלם' : 'איקס-עיגול'}
      session={session}
      onExit={props.onBackToHub}
      tone={s.won ? resultTone(session) : s.mode && mine ? 'my' : ''}
      status={!s.mode ? 'באיזה מצב משחקים?' : s.won === 3 ? 'תיקו!' : s.won ? (s.won === s.me ? '🏆 ניצחת!' : `${opp} ניצח`) : mine ? `תורך (${mark(s.me)})` : `תור ${opp}...`}
    >
      {!s.mode ? (
        <HostChoice host={s.me === 1} hostName={opp} title="בחר מצב" act={act} options={[
          { label: 'קלאסי (3×3)', sub: 'שלושה ברצף מנצחים', a: { k: 'MODE', m: 'classic' } },
          { label: 'מצב נעלם (Infinity)', sub: 'רק 3 סימנים לכל שחקן — הישן ביותר נעלם. אין תיקו!', a: { k: 'MODE', m: 'infinity' } }
        ]} />
      ) : (
        <>
          <div className="fd-card">
            <div className="grid grid-cols-3 gap-2" dir="ltr">
              {s.cells.map((v, i) => (
                <button
                  key={i}
                  aria-label={`משבצת ${i + 1}`}
                  disabled={!mine || !!v}
                  onClick={() => act({ i })}
                  className={`aspect-square rounded-2xl text-6xl font-black leading-none ${s.line.includes(i) ? 'bg-emerald-700' : 'bg-slate-800'} ${v === 1 ? 'text-sky-300' : 'text-amber-300'} ${i === old ? 'fd-blink' : ''}`}
                >
                  {v ? mark(v) : ''}
                </button>
              ))}
            </div>
          </div>
          {s.mode === 'infinity' && !s.won && <p className="fd-note">הסימן המהבהב ייעלם במהלך הבא{mine ? ' שלך' : ` של ${opp}`}.</p>}
        </>
      )}
    </GameShell>
  );
};
