import React, { useEffect, useState } from 'react';
import { ArrowRight, Crosshair, RotateCcw, Shield, Shuffle, Trophy } from 'lucide-react';
import { audio } from '../core/sound';
import { HelpButton } from './GameRulesModal';
import type { GameComponentProps } from './types';

const SIZE = 8;
export const SHIP_LENGTHS = [4, 3, 3, 2, 2];

interface Ship {
  id: number;
  cells: string[]; // "r,c"
}

function keyOf(r: number, c: number) {
  return `${r},${c}`;
}

export function generateRandomFleet(): Ship[] {
  const occupied = new Set<string>();
  const ships: Ship[] = [];

  SHIP_LENGTHS.forEach((len, idx) => {
    let placed = false;
    let tries = 0;
    while (!placed && tries < 300) {
      tries++;
      const horizontal = Math.random() > 0.5;
      const r = Math.floor(Math.random() * (horizontal ? SIZE : SIZE - len + 1));
      const c = Math.floor(Math.random() * (horizontal ? SIZE - len + 1 : SIZE));
      const cells: string[] = [];
      let ok = true;
      for (let i = 0; i < len; i++) {
        const nr = horizontal ? r : r + i;
        const nc = horizontal ? c + i : c;
        const k = keyOf(nr, nc);
        if (occupied.has(k)) {
          ok = false;
          break;
        }
        cells.push(k);
      }
      if (ok) {
        cells.forEach((k) => occupied.add(k));
        ships.push({ id: idx, cells });
        placed = true;
      }
    }
  });
  return ships;
}

export const BattleshipGame: React.FC<GameComponentProps> = ({
  role,
  myName,
  opponentName,
  sendPacket,
  incomingPacket,
  onBackToHub
}) => {
  const [phase, setPhase] = useState<'setup' | 'battle' | 'over'>('setup');
  const [myShips, setMyShips] = useState<Ship[]>(() => generateRandomFleet());
  const [myReady, setMyReady] = useState(false);
  const [oppReady, setOppReady] = useState(false);

  const [isMyTurn, setIsMyTurn] = useState(role === 'host');
  const [activeTab, setActiveTab] = useState<'radar' | 'fleet'>('radar');

  // Shots I fired at opponent: "r,c" -> 'hit' | 'miss'
  const [myShots, setMyShots] = useState<Record<string, 'hit' | 'miss'>>({});
  // Shots opponent fired at me
  const [oppShots, setOppShots] = useState<Record<string, 'hit' | 'miss'>>({});

  const [sunkEnemyCount, setSunkEnemyCount] = useState(0);
  const [winner, setWinner] = useState<'me' | 'opp' | null>(null);
  const [statusLog, setStatusLog] = useState('מקם את הצי שלך ולחץ "מוכן לקרב"');
  const [awaitingResult, setAwaitingResult] = useState(false);

  const allMyShipCells = new Set(myShips.flatMap((s) => s.cells));

  useEffect(() => {
    if (myReady && oppReady && phase === 'setup') {
      setPhase('battle');
      setActiveTab('radar');
      setStatusLog(role === 'host' ? 'הקרב התחיל! תורך לירות' : `הקרב התחיל! תור ${opponentName}`);
    }
  }, [myReady, oppReady, phase, role, opponentName]);

  useEffect(() => {
    if (!incomingPacket) return;
    if (incomingPacket.type === 'REMATCH') {
      resetLocal();
      return;
    }
    if (incomingPacket.type !== 'GAME_ACTION' || incomingPacket.payload?.game !== 'battleship') return;

    const p = incomingPacket.payload;

    if (p.kind === 'READY') {
      setOppReady(true);
    } else if (p.kind === 'FIRE') {
      const k = keyOf(p.r, p.c);
      const isHit = allMyShipCells.has(k);
      const nextOppShots: Record<string, 'hit' | 'miss'> = { ...oppShots, [k]: isHit ? 'hit' : 'miss' };
      setOppShots(nextOppShots);

      // Check if a ship was sunk or all ships sunk
      const hitShip = myShips.find((s) => s.cells.includes(k));
      const shipSunk = hitShip ? hitShip.cells.every((c) => nextOppShots[c] === 'hit') : false;
      const allSunk = myShips.every((s) => s.cells.every((c) => nextOppShots[c] === 'hit'));

      sendPacket('GAME_ACTION', {
        game: 'battleship',
        kind: 'RESULT',
        r: p.r,
        c: p.c,
        hit: isHit,
        sunk: shipSunk,
        allSunk
      });

      if (allSunk) {
        setWinner('opp');
        setPhase('over');
        setStatusLog(`הצי שלך הוטבע! ${opponentName} ניצח.`);
        audio.miss();
      } else if (isHit) {
        setStatusLog(shipSunk ? 'אוי! צוללת שלך הוטבעה! היריב יורה שוב.' : 'פגיעה בצי שלך! היריב מקבל תור נוסף.');
        audio.hit();
      } else {
        setIsMyTurn(true);
        setStatusLog('היריב החטיא — תורך לתקוף!');
        audio.miss();
      }
    } else if (p.kind === 'RESULT') {
      const k = keyOf(p.r, p.c);
      setAwaitingResult(false);
      setMyShots((prev) => ({ ...prev, [k]: p.hit ? 'hit' : 'miss' }));
      if (p.sunk) setSunkEnemyCount((n) => n + 1);

      if (p.allSunk) {
        setWinner('me');
        setPhase('over');
        setStatusLog('כל צי האויב הוטבע! ניצחון!');
        audio.win();
      } else if (p.hit) {
        setStatusLog(p.sunk ? 'בול פגיעה! הטבעת צוללת — ירה שוב!' : 'פגיעה! תורך שוב!');
        audio.hit();
      } else {
        setIsMyTurn(false);
        setStatusLog(`החטאה. תור ${opponentName}...`);
        audio.miss();
      }
    }
  }, [incomingPacket]);

  const resetLocal = () => {
    setMyShips(generateRandomFleet());
    setPhase('setup');
    setMyReady(false);
    setOppReady(false);
    setMyShots({});
    setOppShots({});
    setSunkEnemyCount(0);
    setWinner(null);
    setAwaitingResult(false);
    setIsMyTurn(role === 'host');
    setStatusLog('מקם את הצי שלך ולחץ "מוכן לקרב"');
  };

  const handleReady = () => {
    setMyReady(true);
    setStatusLog(oppReady ? 'מתחילים!' : `ממתין ש-${opponentName} יהיה מוכן...`);
    audio.tap();
    sendPacket('GAME_ACTION', { game: 'battleship', kind: 'READY' });
  };

  const fireAt = (r: number, c: number) => {
    if (phase !== 'battle' || !isMyTurn || awaitingResult) return;
    const k = keyOf(r, c);
    if (myShots[k]) return;
    setAwaitingResult(true);
    sendPacket('GAME_ACTION', { game: 'battleship', kind: 'FIRE', r, c });
  };

  const handleRematch = () => {
    resetLocal();
    sendPacket('REMATCH', {});
  };

  return (
    <div className="flex flex-col h-full max-w-md mx-auto w-full px-4 py-4">
      <div className="flex items-center justify-between mb-3">
        <span className="flex items-center gap-1.5">
          <button
            onClick={onBackToHub}
            className="flex items-center gap-1.5 text-slate-400 hover:text-white text-sm bg-slate-800/70 px-3 py-1.5 rounded-xl"
          >
            <ArrowRight className="w-4 h-4" /> לובי
          </button>
          <HelpButton />
        </span>
        <h2 className="font-bold text-lg text-white">צוללות (8×8)</h2>
        <div className="text-xs bg-slate-800 px-2.5 py-1.5 rounded-xl text-sky-300 font-semibold">
          הוטבעו: {sunkEnemyCount}/{SHIP_LENGTHS.length}
        </div>
      </div>

      {/* Status bar */}
      <div
        className={`mb-3 rounded-2xl px-4 py-2.5 text-sm text-center border font-medium ${
          winner === 'me'
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            : winner === 'opp'
            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            : isMyTurn && phase === 'battle'
            ? 'bg-sky-500/15 border-sky-500/40 text-sky-200'
            : 'bg-slate-800/70 border-slate-700 text-slate-300'
        }`}
      >
        {winner === 'me' && <Trophy className="w-4 h-4 inline ml-1.5 text-amber-400" />}
        {statusLog}
      </div>

      {/* Tabs during battle */}
      {phase !== 'setup' && (
        <div className="grid grid-cols-2 gap-2 mb-3 bg-slate-900 p-1 rounded-2xl border border-slate-800">
          <button
            onClick={() => setActiveTab('radar')}
            className={`py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'radar' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            <Crosshair className="w-4 h-4" /> רדאר אויב
          </button>
          <button
            onClick={() => setActiveTab('fleet')}
            className={`py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'fleet' ? 'bg-slate-700 text-white' : 'text-slate-400'
            }`}
          >
            <Shield className="w-4 h-4" /> הצי שלי
          </button>
        </div>
      )}

      {/* Grid */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-3">
        <div className="grid grid-cols-8 gap-1.5" dir="ltr">
          {Array.from({ length: SIZE }).map((_, r) =>
            Array.from({ length: SIZE }).map((__, c) => {
              const k = keyOf(r, c);
              if (phase === 'setup' || activeTab === 'fleet') {
                const hasShip = allMyShipCells.has(k);
                const shot = oppShots[k];
                return (
                  <div
                    key={k}
                    className={`aspect-square rounded-lg border flex items-center justify-center text-xs font-bold ${
                      shot === 'hit'
                        ? 'bg-rose-500/80 border-rose-300 text-white'
                        : shot === 'miss'
                        ? 'bg-slate-800 border-slate-700 text-slate-500'
                        : hasShip
                        ? 'bg-sky-500/70 border-sky-300/60'
                        : 'bg-slate-950 border-slate-800/80'
                    }`}
                  >
                    {shot === 'hit' ? '✕' : shot === 'miss' ? '•' : ''}
                  </div>
                );
              } else {
                const shot = myShots[k];
                return (
                  <button
                    key={k}
                    onClick={() => fireAt(r, c)}
                    disabled={!isMyTurn || !!shot || phase !== 'battle'}
                    className={`aspect-square rounded-lg border flex items-center justify-center text-sm font-bold transition ${
                      shot === 'hit'
                        ? 'bg-rose-500 border-rose-300 text-white shadow-md shadow-rose-500/30'
                        : shot === 'miss'
                        ? 'bg-slate-800 border-slate-700 text-slate-500'
                        : isMyTurn
                        ? 'bg-slate-950 border-slate-800 hover:border-sky-400 hover:bg-sky-500/10 active:scale-95'
                        : 'bg-slate-950 border-slate-800/60'
                    }`}
                  >
                    {shot === 'hit' ? '💥' : shot === 'miss' ? '•' : ''}
                  </button>
                );
              }
            })
          )}
        </div>
      </div>

      {/* Setup controls */}
      {phase === 'setup' && (
        <div className="mt-4 flex gap-3">
          <button
            onClick={() => {
              setMyShips(generateRandomFleet());
              audio.tap();
            }}
            disabled={myReady}
            className="flex-1 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-bold flex items-center justify-center gap-2"
          >
            <Shuffle className="w-4 h-4" /> ערבב צי
          </button>
          <button
            onClick={handleReady}
            disabled={myReady}
            className="flex-1 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-900 disabled:text-emerald-300 text-slate-950 font-bold"
          >
            {myReady ? 'ממתין ליריב...' : 'מוכן לקרב!'}
          </button>
        </div>
      )}

      {phase === 'over' && (
        <button
          onClick={handleRematch}
          className="mt-4 w-full py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> קרב חוזר
        </button>
      )}
    </div>
  );
};
