import React, { useEffect, useState } from 'react';
import { RotateCcw, ArrowRight, Trophy } from 'lucide-react';
import { audio } from '../core/sound';
import { HelpButton } from './GameRulesModal';
import type { GameComponentProps } from './types';

const ROWS = 6;
const COLS = 7;
type Cell = 0 | 1 | 2; // 1 = host (sky), 2 = guest (amber)

export function createBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(0));
}

export function checkWinner(board: Cell[][]): { winner: Cell | 'draw' | null; line: [number, number][] } {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const player = board[r][c];
      if (!player) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let step = 1; step < 4; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && board[nr][nc] === player) {
            line.push([nr, nc]);
          } else {
            break;
          }
        }
        if (line.length === 4) return { winner: player, line };
      }
    }
  }
  const full = board[0].every((cell) => cell !== 0);
  if (full) return { winner: 'draw', line: [] };
  return { winner: null, line: [] };
}

export const Connect4Game: React.FC<GameComponentProps> = ({
  role,
  myName,
  opponentName,
  sendPacket,
  incomingPacket,
  onBackToHub
}) => {
  const myNum: Cell = role === 'host' ? 1 : 2;
  const oppNum: Cell = role === 'host' ? 2 : 1;

  const [board, setBoard] = useState<Cell[][]>(createBoard);
  const [turn, setTurn] = useState<Cell>(1); // host starts first round
  const [starter, setStarter] = useState<Cell>(1);
  const [winner, setWinner] = useState<Cell | 'draw' | null>(null);
  const [winLine, setWinLine] = useState<[number, number][]>([]);
  const [scores, setScores] = useState({ me: 0, opp: 0 });

  const dropDisc = (col: number, player: Cell) => {
    const next = board.map((row) => [...row]);
    let placedRow = -1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (next[r][col] === 0) {
        next[r][col] = player;
        placedRow = r;
        break;
      }
    }
    if (placedRow === -1) return;
    setBoard(next);

    const res = checkWinner(next);
    if (res.winner) {
      setWinner(res.winner);
      setWinLine(res.line);
      if (res.winner === myNum) {
        setScores((s) => ({ ...s, me: s.me + 1 }));
        audio.win();
      } else if (res.winner === oppNum) {
        setScores((s) => ({ ...s, opp: s.opp + 1 }));
        audio.miss();
      }
    } else {
      setTurn(player === 1 ? 2 : 1);
      audio.tap();
    }
  };

  useEffect(() => {
    if (!incomingPacket) return;
    if (incomingPacket.type === 'GAME_ACTION' && incomingPacket.payload?.game === 'connect4') {
      const { col } = incomingPacket.payload;
      if (typeof col === 'number') {
        dropDisc(col, oppNum);
      }
    } else if (incomingPacket.type === 'REMATCH') {
      const nextStarter: Cell = incomingPacket.payload?.starter ?? (starter === 1 ? 2 : 1);
      setBoard(createBoard());
      setWinner(null);
      setWinLine([]);
      setStarter(nextStarter);
      setTurn(nextStarter);
    }
  }, [incomingPacket]);

  const handleColClick = (col: number) => {
    if (winner || turn !== myNum) return;
    if (board[0][col] !== 0) return;
    dropDisc(col, myNum);
    sendPacket('GAME_ACTION', { game: 'connect4', col });
  };

  const handleRematch = () => {
    const nextStarter: Cell = starter === 1 ? 2 : 1;
    setBoard(createBoard());
    setWinner(null);
    setWinLine([]);
    setStarter(nextStarter);
    setTurn(nextStarter);
    sendPacket('REMATCH', { starter: nextStarter });
  };

  const isWinningCell = (r: number, c: number) =>
    winLine.some(([wr, wc]) => wr === r && wc === c);

  const isMyTurn = !winner && turn === myNum;

  return (
    <div className="flex flex-col h-full max-w-md mx-auto w-full px-4 py-4">
      <div className="flex items-center justify-between mb-4">
        <span className="flex items-center gap-1.5">
          <button
            onClick={onBackToHub}
            className="flex items-center gap-1.5 text-slate-400 hover:text-white text-sm bg-slate-800/70 px-3 py-1.5 rounded-xl"
          >
            <ArrowRight className="w-4 h-4" /> לובי
          </button>
          <HelpButton />
        </span>
        <h2 className="font-bold text-lg text-white">ארבע בשורה</h2>
        <div className="text-xs font-mono bg-slate-800 px-3 py-1.5 rounded-xl text-slate-300">
          {scores.me} - {scores.opp}
        </div>
      </div>

      {/* Turn banner */}
      <div
        className={`mb-4 rounded-2xl px-4 py-3 text-center border transition-all ${
          winner
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            : isMyTurn
            ? 'bg-sky-500/15 border-sky-500/40 text-sky-200'
            : 'bg-slate-800/60 border-slate-700 text-slate-400'
        }`}
      >
        {winner === 'draw' && <span className="font-bold">תיקו! הלוח מלא.</span>}
        {winner === myNum && (
          <span className="font-bold flex items-center justify-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" /> ניצחת את הסיבוב!
          </span>
        )}
        {winner === oppNum && <span className="font-bold">{opponentName} ניצח את הסיבוב</span>}
        {!winner && (
          <span className="font-semibold">
            {isMyTurn ? `תורך לשחק (${myName})` : `ממתין למהלך של ${opponentName}...`}
          </span>
        )}
      </div>

      {/* Board */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-3 shadow-2xl">
        <div className="grid grid-cols-7 gap-2" dir="ltr">
          {Array.from({ length: COLS }).map((_, col) => (
            <button
              key={`col-${col}`}
              onClick={() => handleColClick(col)}
              disabled={!isMyTurn || board[0][col] !== 0}
              className="flex flex-col gap-2 group focus:outline-none disabled:cursor-default"
            >
              {Array.from({ length: ROWS }).map((__, row) => {
                const cell = board[row][col];
                const win = isWinningCell(row, col);
                return (
                  <div
                    key={`${row}-${col}`}
                    className={`aspect-square rounded-full transition-all duration-200 border ${
                      cell === 0
                        ? 'bg-slate-950 border-slate-800 group-hover:border-sky-500/40'
                        : cell === 1
                        ? 'bg-gradient-to-br from-sky-400 to-blue-600 border-sky-300 shadow-lg shadow-sky-500/20'
                        : 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300 shadow-lg shadow-amber-500/20'
                    } ${win ? 'ring-4 ring-white scale-105' : ''}`}
                  />
                );
              })}
            </button>
          ))}
        </div>
      </div>

      {/* Legend + Rematch */}
      <div className="mt-5 flex items-center justify-between text-xs text-slate-400 px-1">
        <div className="flex items-center gap-2">
          <span className={`w-3.5 h-3.5 rounded-full ${myNum === 1 ? 'bg-sky-400' : 'bg-amber-400'}`} />
          <span>אתה ({myName})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`w-3.5 h-3.5 rounded-full ${oppNum === 1 ? 'bg-sky-400' : 'bg-amber-400'}`} />
          <span>{opponentName}</span>
        </div>
      </div>

      {winner && (
        <button
          onClick={handleRematch}
          className="mt-5 w-full py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20"
        >
          <RotateCcw className="w-4 h-4" /> סיבוב חוזר
        </button>
      )}
    </div>
  );
};
