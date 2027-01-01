import React, { useRef } from 'react';
import { COUPLES_QUESTIONS } from '../shared/couplesQuestions';
import { COUNT, couplesQuiz, phase, scores } from './duels/couplesQuiz';
import type { GameComponentProps } from './types';
import { GameShell, resultTone, useDuel } from './useDuel';

export const CouplesQuizGame: React.FC<GameComponentProps> = (props) => {
  const { session, s, act } = useDuel(couplesQuiz, props);
  const opp = props.opponentName, now = phase(s);
  const sheet = now === 'setup_quiz' ? s.mine : now === 'guessing' ? s.guess : null;
  const last = useRef(0);
  // The next question appears under the finger, so a double tap must not answer it too
  const choose = (o: number) => {
    if (Date.now() - last.current < 250) return;
    last.current = Date.now();
    act({ k: 'PICK', o });
  };
  const [mine, theirs] = scores(s);
  const status = {
    loading: `ממתין לשאלות מ${opp}...`,
    setup_quiz: 'שלב 1: ענה על עצמך, בפרטיות',
    waiting_partner: 'ממתין שהבן/בת זוג יסיימו...',
    guessing: `שלב 2: מה ${opp} ענה/תה?`,
    waiting_guesses: `סיימת! ממתין לניחושים של ${opp}...`,
    results: mine === theirs ? 'תיקו — מכירים אחד את השני אותו דבר!' : mine > theirs ? `🏆 ניצחת! הניחושים שלך מדויקים יותר` : `${opp} מכיר/ה אותך טוב יותר!`
  }[now];
  const mark = (ok: boolean) => (ok ? '✅' : '❌');

  return (
    <GameShell title="זוג מנצח?" session={session} onExit={props.onBackToHub} tone={now === 'results' ? resultTone(session) : sheet ? 'my' : ''} status={status}>
      {sheet && (
        <div className="fd-card">
          <div className="flex justify-between text-xs font-bold text-slate-400 mb-2">
            <span>{now === 'setup_quiz' ? 'התשובה שלי' : `הניחוש שלי על ${opp}`}</span>
            <span>{sheet.length + 1} מתוך {COUNT}</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden mb-3">
            <div className={`h-full rounded-full transition-all ${now === 'setup_quiz' ? 'bg-rose-400' : 'bg-violet-400'}`} style={{ width: `${((sheet.length + 1) * 100) / COUNT}%` }} />
          </div>
          <div className="rd-q">{COUPLES_QUESTIONS[s.q[sheet.length]][0]}</div>
          <div className="rd" key={`${now}${sheet.length}`}>
            {COUPLES_QUESTIONS[s.q[sheet.length]][1].map((t, o) => <button key={o} className="rd-o" onClick={() => choose(o)}>{t}</button>)}
          </div>
          <button className="fd-btn2 mt-3" disabled={!sheet.length} onClick={() => act({ k: 'BACK' })}>→ לשאלה הקודמת</button>
        </div>
      )}
      {(now === 'waiting_partner' || now === 'waiting_guesses') && (
        <div className="fd-card text-center !py-10">
          <div className="text-5xl mb-3 fd-blink">💞</div>
          <p className="text-sm text-slate-300">{now === 'waiting_partner' ? 'התשובות שלך נשלחו ונשארות חסויות עד סוף הניחושים.' : 'התוצאות ייפתחו לשניכם כשגם הניחושים של הצד השני יגיעו.'}</p>
        </div>
      )}
      {now === 'results' && (
        <>
          <div className="grid grid-cols-2 gap-2 text-center">
            {[['אתה ניחשת נכון', mine], [`${opp} ניחש/ה נכון`, theirs]].map(([label, n], i) => (
              <div key={i} className="fd-card">
                <div className="text-xs text-slate-400">{label}</div>
                <div className={`text-4xl font-black mt-1 ${i ? 'text-violet-300' : 'text-rose-300'}`}>{n}%</div>
              </div>
            ))}
          </div>
          {s.q.map((id, i) => {
            const [question, options] = COUPLES_QUESTIONS[id];
            return (
              <div key={id} className="fd-card text-sm">
                <b>{i + 1}. {question}</b>
                <dl className="mt-2 grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1.5 text-[13px]">
                  <dt className="text-slate-400">{opp} ענה/תה</dt><dd className="font-bold col-span-2">{options[s.theirs![i]]}</dd>
                  <dt className="text-slate-400">אני ניחשתי</dt><dd>{options[s.guess[i]]}</dd><dd>{mark(s.guess[i] === s.theirs![i])}</dd>
                  <dt className="text-slate-400 border-t border-slate-800 pt-1.5">אני עניתי</dt><dd className="font-bold col-span-2 border-t border-slate-800 pt-1.5">{options[s.mine[i]]}</dd>
                  <dt className="text-slate-400">{opp} ניחש/ה</dt><dd>{options[s.theirGuess![i]]}</dd><dd>{mark(s.theirGuess![i] === s.mine[i])}</dd>
                </dl>
              </div>
            );
          })}
        </>
      )}
    </GameShell>
  );
};
