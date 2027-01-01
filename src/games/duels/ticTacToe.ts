import { between } from '../../shared/bot';
import { isIdx, other, shuffle, type Base, type Engine, type Player, type Result } from '../../shared/session';

export type TttMode = 'classic' | 'infinity';
export interface TttState extends Base {
  mode: TttMode | null; // chosen by the host
  cells: number[];
  marks: Record<number, number[]>; // each player's marks, oldest first
  turn: Player;
  won: Result;
  line: number[];
}
type S = TttState;

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const legal = (s: S, i: any) => !!s.mode && !s.won && isIdx(i, 9) && !s.cells[i];
/** The mark that disappears with the next move of player p */
export const fading = (s: S, p: Player) => (s.mode === 'infinity' && s.marks[p].length === 3 ? s.marks[p][0] : -1);

function play(s: S, i: number) {
  const p = s.turn, old = fading(s, p);
  if (old >= 0) {
    s.cells[old] = 0;
    s.marks[p].shift();
  }
  s.cells[i] = p;
  s.marks[p].push(i);
  const line = LINES.find((l) => l.every((k) => s.cells[k] === p));
  if (line) {
    s.won = p;
    s.line = line;
  } else if (s.cells.every(Boolean)) s.won = 3;
  s.turn = other(p);
}
const clone = (s: S): S => ({ ...s, cells: [...s.cells], marks: { 1: [...s.marks[1]], 2: [...s.marks[2]] } });
function minimax(s: S, depth: number, alpha: number, beta: number): number {
  if (s.won) return s.won === 3 ? 0 : -(100 + depth); // the previous player has just won
  if (!depth) return 0;
  let best = -Infinity;
  for (let i = 0; i < 9 && best < beta; i++) {
    if (!legal(s, i)) continue;
    const n = clone(s);
    play(n, i);
    best = Math.max(best, -minimax(n, depth - 1, -beta, -Math.max(alpha, best)));
  }
  return best;
}

export const ticTacToe: Engine<S> = {
  id: 'tictactoe',
  title: 'איקס-עיגול',
  init: (b) => ({ ...b, mode: null, cells: Array(9).fill(0), marks: { 1: [], 2: [] }, turn: b.starter, won: 0, line: [] }),
  act(s, a) {
    if (a.k === 'MODE') {
      if (s.me !== 1 || s.mode || (a.m !== 'classic' && a.m !== 'infinity')) return;
      s.mode = a.m;
      return [{ k: 'MODE', m: a.m }];
    }
    if (s.turn !== s.me || !legal(s, a.i)) return;
    play(s, a.i);
    return [{ i: a.i }];
  },
  recv(s, p) {
    if (p.k === 'MODE') {
      if (s.me === 2 && !s.mode && (p.m === 'classic' || p.m === 'infinity')) s.mode = p.m;
    } else if (s.turn === s.opp && legal(s, p.i)) play(s, p.i);
  },
  result: (s) => s.won,
  botDelay: (s) => (s.mode && s.turn === s.me ? between(500, 900) : null),
  bot(s) {
    let best = -Infinity, move = -1;
    for (const i of shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).filter((k) => legal(s, k))) {
      const n = clone(s);
      play(n, i);
      const v = -minimax(n, 8, -Infinity, -best);
      if (v > best || move < 0) [best, move] = [v, i];
    }
    return { i: move };
  }
};
