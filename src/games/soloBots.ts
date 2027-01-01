import { pick } from '../shared/bot';
import { checkWinner, createBoard } from './Connect4Game';
import { generateRandomFleet, SHIP_LENGTHS } from './BattleshipGame';
import type { GamePacket } from '../transport/types';

type Send = (type: GamePacket['type'], payload?: any) => void;
/** Plays the guest's side of a game that has no Engine, speaking the same packets as a phone */
export interface PacketBot {
  receive: Send;
  stop(): void;
}

export function connect4Bot(send: Send): PacketBot {
  let board = createBoard();
  let timer: any;
  const drop = (b: number[][], c: number, p: number) => {
    const r = b.map((row) => row[c]).lastIndexOf(0);
    b[r][c] = p;
    return r;
  };
  const open = () => [3, 2, 4, 1, 5, 0, 6].filter((c) => !board[0][c]);
  /** Every window of four: three own discs with a gap are worth the most */
  const evaluate = () => {
    let v = 0;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      if (r + 3 * dr > 5 || c + 3 * dc > 6 || c + 3 * dc < 0) continue;
      let a = 0, b = 0;
      for (let k = 0; k < 4; k++) {
        const x = board[r + k * dr][c + k * dc];
        if (x === 2) a++;
        else if (x === 1) b++;
      }
      if (!b) v += [0, 1, 6, 30, 0][a];
      if (!a) v -= [0, 1, 6, 30, 0][b];
    }
    return v;
  };
  const wins = (r: number, c: number, p: number) => [[0, 1], [1, 0], [1, 1], [1, -1]].some(([dr, dc]) => {
    let n = 1;
    for (const s of [1, -1]) for (let k = 1; board[r + s * k * dr]?.[c + s * k * dc] === p; k++) n++;
    return n >= 4;
  });
  const search = (p: 1 | 2, depth: number, alpha: number, beta: number): number => {
    const list = open();
    if (!list.length) return 0;
    if (!depth) return evaluate() * (p === 2 ? 1 : -1);
    let best = -Infinity;
    for (const c of list) {
      const r = drop(board, c, p);
      const v = wins(r, c, p) ? 10000 + depth : -search(p === 1 ? 2 : 1, depth - 1, -beta, -Math.max(alpha, best));
      board[r][c] = 0;
      best = Math.max(best, v);
      if (best >= beta) break;
    }
    return best;
  };
  const play = () => {
    timer = setTimeout(() => {
      let best = -Infinity, col = open()[0];
      for (const c of open()) {
        const r = drop(board, c, 2);
        const v = (wins(r, c, 2) ? 20000 : -search(1, 5, -Infinity, -best)) + Math.random();
        board[r][c] = 0;
        if (v > best) [best, col] = [v, c];
      }
      drop(board, col, 2);
      send('GAME_ACTION', { game: 'connect4', col });
    }, 650);
  };
  return {
    receive(type, p) {
      if (type === 'REMATCH') {
        clearTimeout(timer);
        board = createBoard();
        if (p?.starter === 2) play();
      } else if (type === 'GAME_ACTION') {
        drop(board, p.col, 1);
        if (!checkWinner(board).winner) play();
      }
    },
    stop: () => clearTimeout(timer)
  };
}

export function battleshipBot(send: Send): PacketBot {
  let ships = generateRandomFleet();
  let hits = new Set<string>(); // on my ships
  let shots = new Map<string, 'hit' | 'miss' | 'sunk'>();
  let afloat = [...SHIP_LENGTHS];
  let timer: any;
  const later = (ms: number, f: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(f, ms);
  };
  const say = (payload: any) => send('GAME_ACTION', { game: 'battleship', ...payload });

  /** Rates each cell by how many ship placements fit there; placements through an open hit weigh most */
  const aim = () => {
    const heat = new Map<string, number>();
    for (const len of afloat) for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      if (r + dr * (len - 1) > 7 || c + dc * (len - 1) > 7) continue;
      const cells = Array.from({ length: len }, (_, k) => `${r + dr * k},${c + dc * k}`);
      if (cells.some((k) => shots.get(k) === 'miss' || shots.get(k) === 'sunk')) continue;
      const weight = 50 ** cells.filter((k) => shots.get(k) === 'hit').length;
      for (const k of cells) if (!shots.has(k)) heat.set(k, (heat.get(k) || 0) + weight);
    }
    const all = Array.from({ length: 64 }, (_, i) => `${i >> 3},${i & 7}`).filter((k) => !shots.has(k));
    const top = Math.max(0, ...heat.values());
    return pick(top ? all.filter((k) => (heat.get(k) || 0) >= top * 0.85) : all);
  };
  const fire = () => later(950, () => {
    const [r, c] = aim().split(',').map(Number);
    say({ kind: 'FIRE', r, c });
  });
  /** A sunk ship is the straight run of open hits through the last shot with a length that was still afloat */
  const sink = (r: number, c: number) => {
    const runs = [[0, 1], [1, 0]].map(([dr, dc]) => {
      const run = [`${r},${c}`];
      for (const s of [1, -1]) for (let k = 1; shots.get(`${r + s * k * dr},${c + s * k * dc}`) === 'hit'; k++) run.push(`${r + s * k * dr},${c + s * k * dc}`);
      return run;
    }).sort((a, b) => b.length - a.length);
    const run = runs.find((x) => afloat.includes(x.length)) || runs[0];
    run.forEach((k) => shots.set(k, 'sunk'));
    const i = afloat.indexOf(run.length);
    afloat.splice(i < 0 ? 0 : i, 1);
  };
  return {
    receive(type, p) {
      if (type === 'REMATCH') {
        clearTimeout(timer);
        ships = generateRandomFleet();
        hits = new Set();
        shots = new Map();
        afloat = [...SHIP_LENGTHS];
      } else if (type !== 'GAME_ACTION') return;
      else if (p.kind === 'READY') later(500, () => say({ kind: 'READY' }));
      else if (p.kind === 'FIRE') {
        const k = `${p.r},${p.c}`, ship = ships.find((s) => s.cells.includes(k));
        if (ship) hits.add(k);
        later(350, () => {
          say({ kind: 'RESULT', r: p.r, c: p.c, hit: !!ship, sunk: !!ship && ship.cells.every((x) => hits.has(x)), allSunk: ships.every((s) => s.cells.every((x) => hits.has(x))) });
          if (!ship) fire();
        });
      } else if (p.kind === 'RESULT') {
        shots.set(`${p.r},${p.c}`, p.hit ? 'hit' : 'miss');
        if (p.sunk) sink(p.r, p.c);
        if (p.hit && !p.allSunk) fire();
      }
    },
    stop: () => clearTimeout(timer)
  };
}
