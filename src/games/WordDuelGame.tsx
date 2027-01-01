import React, { useEffect, useState } from 'react';
import { ArrowRight, Delete, RotateCcw, Trophy } from 'lucide-react';
import { audio } from '../core/sound';
import { HelpButton } from './GameRulesModal';
import type { GameComponentProps } from './types';

// Built-in offline Hebrew 5-letter dictionary (101 verified 5-letter words, no internet required!)
const DICTIONARY: string[] = ["חופשה", "שמיים", "דרכון", "טלפון", "חברים", "שולחן", "בקבוק", "חולצה", "מנורה", "ניקוד", "שקיעה", "זריחה", "עננים", "רוחות", "בריכה", "מסעדה", "גלידה", "עוגיה", "תותים", "מסיבה", "מתנות", "מצלמה", "כריות", "שמיכה", "סוללה", "נופים", "ארמון", "גשרים", "נהרות", "יערות", "פרחים", "ציפור", "צוללת", "ספינה", "חופים", "גלישה", "שחייה", "אימון", "הצלחה", "אלופה", "מהירה", "חזקים", "שמחים", "מיוחד", "מושלם", "משקפת", "קפיצה", "מסלול", "טיסות", "אוויר", "כרטיס", "בדיקה", "נחיתה", "המראה", "טייסת", "סיפור", "שירים", "סרטים", "אתרים", "מדינה", "עולמי", "קדימה", "אחורה", "שמאלה", "ימינה", "שלווה", "תכנית", "מקלדת", "מסכים", "כפתור", "חיבור", "שידור", "קליטה", "גיטרה", "פסנתר", "תופים", "ריקוד", "שערים", "בעיטה", "מסירה", "התקפה", "עבודה", "חופשי", "שבתות", "חגיגה", "ארוחה", "תבלין", "סלטים", "פסטות", "מאפים", "עוגות", "לימון", "בננות", "אפרסק", "אבטיח", "ענבים", "תמרים", "שקדים", "זיתים", "גבינה", "חביתה"];

const FINAL_MAP: Record<string, string> = {
  ך: 'כ',
  ם: 'מ',
  ן: 'נ',
  ף: 'פ',
  ץ: 'צ'
};

function normChar(ch: string) {
  return FINAL_MAP[ch] || ch;
}

type TileState = 'correct' | 'present' | 'absent';

function evaluateGuess(guess: string, target: string): TileState[] {
  const g = [...guess].map(normChar);
  const t = [...target].map(normChar);
  const res: TileState[] = Array(5).fill('absent');
  const remaining: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (g[i] === t[i]) {
      res[i] = 'correct';
    } else {
      remaining[t[i]] = (remaining[t[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    if (remaining[g[i]] && remaining[g[i]] > 0) {
      res[i] = 'present';
      remaining[g[i]]--;
    }
  }
  return res;
}

const KEY_ROWS = [
  ['ק', 'ר', 'א', 'ט', 'ו', 'ן', 'ם', 'פ'],
  ['ש', 'ד', 'ג', 'כ', 'ע', 'י', 'ח', 'ל', 'ך', 'ף'],
  ['ז', 'ס', 'ב', 'ה', 'נ', 'מ', 'צ', 'ת', 'ץ']
];

export const WordDuelGame: React.FC<GameComponentProps> = ({
  mode,
  role,
  opponentName,
  sendPacket,
  incomingPacket,
  onBackToHub
}) => {
  const [targetWord, setTargetWord] = useState<string>(() =>
    role === 'host' ? DICTIONARY[Math.floor(Math.random() * DICTIONARY.length)] : ''
  );
  const [guesses, setGuesses] = useState<{ word: string; states: TileState[] }[]>([]);
  const [current, setCurrent] = useState('');
  const [oppProgress, setOppProgress] = useState<TileState[][]>([]);
  const [winner, setWinner] = useState<'me' | 'opp' | 'draw' | null>(null);
  const [myFailed, setMyFailed] = useState(false);
  const [oppFailed, setOppFailed] = useState(false);

  // Host sends synced word on mount
  useEffect(() => {
    if (role === 'host' && targetWord) {
      sendPacket('GAME_ACTION', { game: 'wordduel', kind: 'WORD_SEED', word: targetWord });
    }
  }, [role, targetWord]);

  useEffect(() => {
    if (!incomingPacket) return;
    if (incomingPacket.type === 'REMATCH') {
      const newWord = incomingPacket.payload?.word || DICTIONARY[Math.floor(Math.random() * DICTIONARY.length)];
      setTargetWord(newWord);
      setGuesses([]);
      setCurrent('');
      setOppProgress([]);
      setWinner(null);
      setMyFailed(false);
      setOppFailed(false);
      return;
    }
    if (incomingPacket.type !== 'GAME_ACTION' || incomingPacket.payload?.game !== 'wordduel') return;
    const p = incomingPacket.payload;

    if (p.kind === 'WORD_SEED' && typeof p.word === 'string') {
      setTargetWord(p.word);
    } else if (p.kind === 'GUESS_PROGRESS') {
      setOppProgress((prev) => [...prev, p.states]);
      if (p.solved && !winner) {
        setWinner('opp');
        audio.miss();
      } else if (p.failed) {
        setOppFailed(true);
        if (myFailed) setWinner('draw');
      }
    }
  }, [incomingPacket]); // only on a new packet, otherwise GUESS_PROGRESS is counted twice

  const handleKey = (ch: string) => {
    if (winner || myFailed || !targetWord || current.length >= 5) return;
    audio.tap();
    setCurrent((prev) => prev + ch);
  };

  const handleBackspace = () => {
    if (winner || myFailed || current.length === 0) return;
    setCurrent((prev) => prev.slice(0, -1));
  };

  const handleSubmit = () => {
    if (winner || myFailed || !targetWord || current.length !== 5) return;
    const states = evaluateGuess(current, targetWord);
    const solved = states.every((s) => s === 'correct');
    const nextGuesses = [...guesses, { word: current, states }];
    const failed = !solved && nextGuesses.length >= 6;

    setGuesses(nextGuesses);
    setCurrent('');

    sendPacket('GAME_ACTION', {
      game: 'wordduel',
      kind: 'GUESS_PROGRESS',
      states,
      solved,
      failed
    });

    if (solved) {
      setWinner('me');
      audio.win();
    } else if (failed) {
      setMyFailed(true);
      if (oppFailed || mode === 'solo') setWinner('draw');
      audio.miss();
    } else {
      audio.tap();
    }
  };

  const handleRematch = () => {
    const newWord = DICTIONARY[Math.floor(Math.random() * DICTIONARY.length)];
    setTargetWord(newWord);
    setGuesses([]);
    setCurrent('');
    setOppProgress([]);
    setWinner(null);
    setMyFailed(false);
    setOppFailed(false);
    sendPacket('REMATCH', { word: newWord });
  };

  const keyColors: Record<string, TileState> = {};
  guesses.forEach(({ word, states }) => {
    [...word].forEach((ch, idx) => {
      const st = states[idx];
      const existing = keyColors[ch];
      if (st === 'correct' || (st === 'present' && existing !== 'correct') || !existing) {
        keyColors[ch] = st;
      }
    });
  });

  return (
    <div className="flex flex-col h-full max-w-md mx-auto w-full px-3 py-3">
      <div className="flex items-center justify-between mb-2">
        <span className="flex items-center gap-1.5">
          <button
            onClick={onBackToHub}
            className="flex items-center gap-1 text-slate-400 hover:text-white text-sm bg-slate-800/70 px-3 py-1.5 rounded-xl"
          >
            <ArrowRight className="w-4 h-4" /> לובי
          </button>
          <HelpButton />
        </span>
        <h2 className="font-bold text-base text-white">דואל מילים (מרוץ!)</h2>
        <div className="text-xs text-slate-400 bg-slate-800 px-2.5 py-1 rounded-xl">
          {mode === 'solo' ? `ניחוש ${Math.min(guesses.length + 1, 6)}/6` : `${opponentName}: ${oppProgress.length}/6`}
        </div>
      </div>

      {/* Opponent live miniature progress */}
      {mode === 'p2p' && <div className="mb-2 bg-slate-900/90 border border-slate-800 rounded-2xl px-3 py-2 flex items-center justify-between">
        <span className="text-xs text-slate-400">התקדמות {opponentName} (בזמן אמת):</span>
        <div className="flex gap-1.5">
          {oppProgress.length === 0 && <span className="text-xs text-slate-600">טרם ניחש</span>}
          {oppProgress.slice(-3).map((row, rIdx) => (
            <div key={rIdx} className="flex gap-0.5">
              {row.map((st, cIdx) => (
                <span
                  key={cIdx}
                  className={`w-2.5 h-2.5 rounded-sm ${
                    st === 'correct' ? 'bg-emerald-500' : st === 'present' ? 'bg-amber-500' : 'bg-slate-700'
                  }`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>}

      {winner && (
        <div className="mb-2 rounded-2xl p-3 text-center bg-slate-900 border border-sky-500/40">
          <div className="font-bold text-sm mb-1 flex items-center justify-center gap-1.5">
            {winner === 'me' && <Trophy className="w-4 h-4 text-amber-400" />}
            {winner === 'me'
              ? mode === 'solo' ? `פתרת ב-${guesses.length} ניחושים!` : 'פתרת ראשון! ניצחון!'
              : winner === 'opp'
              ? `${opponentName} פתר לפניך!`
              : mode === 'solo' ? 'לא הפעם — נסה מילה חדשה'
              : 'שניכם לא פתרתם — תיקו!'}
          </div>
          <div className="text-xs text-slate-300">
            המילה הייתה: <span className="font-bold text-sky-400 text-sm">{targetWord}</span>
          </div>
          <button
            onClick={handleRematch}
            className="mt-2 px-4 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> מילה חדשה
          </button>
        </div>
      )}

      {/* 6x5 Board */}
      <div className="flex flex-col gap-1.5 my-1 flex-1 justify-center">
        {Array.from({ length: 6 }).map((_, rowIdx) => {
          const submitted = guesses[rowIdx];
          const isCurrent = rowIdx === guesses.length && !winner && !myFailed;
          return (
            <div key={rowIdx} className="grid grid-cols-5 gap-1.5 max-w-[270px] mx-auto w-full">
              {Array.from({ length: 5 }).map((__, colIdx) => {
                const char = submitted ? submitted.word[colIdx] : isCurrent ? current[colIdx] || '' : '';
                const st = submitted?.states[colIdx];
                return (
                  <div
                    key={colIdx}
                    className={`aspect-square rounded-xl border flex items-center justify-center text-xl font-black transition-all ${
                      st === 'correct'
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : st === 'present'
                        ? 'bg-amber-500 border-amber-300 text-slate-950'
                        : st === 'absent'
                        ? 'bg-slate-800 border-slate-700 text-slate-400'
                        : char
                        ? 'bg-slate-900 border-sky-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-600'
                    }`}
                  >
                    {char}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Hebrew Keyboard */}
      <div className="mt-2 flex flex-col gap-1.5">
        {KEY_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-1">
            {row.map((k) => {
              const st = keyColors[k];
              return (
                <button
                  key={k}
                  onClick={() => handleKey(k)}
                  className={`h-10 min-w-[29px] flex-1 max-w-[38px] rounded-lg font-bold text-sm active:scale-95 transition ${
                    st === 'correct'
                      ? 'bg-emerald-600 text-white'
                      : st === 'present'
                      ? 'bg-amber-500 text-slate-950'
                      : st === 'absent'
                      ? 'bg-slate-800/60 text-slate-500'
                      : 'bg-slate-800 text-white hover:bg-slate-700'
                  }`}
                >
                  {k}
                </button>
              );
            })}
          </div>
        ))}
        <div className="flex gap-2 mt-1">
          <button
            onClick={handleSubmit}
            disabled={current.length !== 5 || !!winner || myFailed}
            className="flex-1 py-2.5 rounded-xl bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm"
          >
            שלח ניחוש
          </button>
          <button
            onClick={handleBackspace}
            className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 flex items-center justify-center"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
