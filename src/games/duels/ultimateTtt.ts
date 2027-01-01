import { between } from '../../shared/bot';
import { isIdx, on, other, shuffle, type Base, type Engine, type Player, type Result } from '../../shared/session';

interface S extends Base {
  cells: number[]; // 9 boards x 9 cells: 0 | 1 | 2
  subs: Result[]; // winner of each small board, 3 = full without a winner
  next: number; // board that must be played, -1 = free choice
  turn: Player;
  last: number;
  won: Result;
}

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function lineOf(c: number[]): Result {
  for (const [a, b, d] of LINES) if ((c[a] === 1 || c[a] === 2) && c[a] === c[b] && c[a] === c[d]) return c[a] as Result;
  return c.every(Boolean) ? 3 : 0;
}
const legal = (s: S, b: any, i: any) =>
  !s.won && isIdx(b, 9) && isIdx(i, 9) && !s.subs[b] && !s.cells[b * 9 + i] && (s.next < 0 || s.next === b);

function play(s: S, b: number, i: number) {
  s.cells[b * 9 + i] = s.turn;
  s.last = b * 9 + i;
  s.subs[b] = lineOf(s.cells.slice(b * 9, b * 9 + 9));
  s.won = lineOf(s.subs);
  s.next = s.subs[i] ? -1 : i; // the cell sends the opponent to the matching board
  s.turn = other(s.turn);
}

const moves = (s: S) => {
  const list: [number, number][] = [];
  for (let b = 0; b < 9; b++) for (let i = 0; i < 9; i++) if (legal(s, b, i)) list.push([b, i]);
  return list;
};
const clone = (s: S): S => ({ ...s, cells: [...s.cells], subs: [...s.subs] });
/** Open lines on a 3x3 board: two in a row count far more than one */
function lines(c: number[], p: Player) {
  let v = 0;
  for (const l of LINES) {
    const mine = l.filter((k) => c[k] === p).length, theirs = l.filter((k) => c[k] && c[k] !== p).length;
    if (mine && !theirs) v += mine === 2 ? 4 : 1;
    if (theirs && !mine) v -= theirs === 2 ? 4 : 1;
  }
  return v;
}
/** Negamax, score from the point of view of the player to move */
function search(s: S, depth: number, alpha: number, beta: number): number {
  const p = s.turn;
  if (s.won) return s.won === 3 ? 0 : (s.won === p ? 1 : -1) * (10000 + depth);
  if (!depth) {
    let v = lines(s.subs, p) * 20;
    for (let b = 0; b < 9; b++) v += s.subs[b] ? (s.subs[b] === p ? 12 : s.subs[b] === 3 ? 0 : -12) : lines(s.cells.slice(b * 9, b * 9 + 9), p);
    return v;
  }
  let best = -Infinity;
  for (const [b, i] of moves(s)) {
    const n = clone(s);
    play(n, b, i);
    best = Math.max(best, -search(n, depth - 1, -beta, -Math.max(alpha, best)));
    if (best >= beta) break;
  }
  return best;
}

export const ultimateTtt: Engine<S> = {
  id: 'ultimate_ttt',
  title: 'איקס-עיגול משודרג',
  init: (b) => ({ ...b, cells: Array(81).fill(0), subs: Array(9).fill(0), next: -1, turn: b.starter, last: -1, won: 0 }),
  act(s, a) {
    if (s.turn !== s.me || !legal(s, a.b, a.i)) return;
    play(s, a.b, a.i);
    return [{ b: a.b, i: a.i }];
  },
  recv(s, p) {
    if (s.turn === s.opp && legal(s, p.b, p.i)) play(s, p.b, p.i);
  },
  result: (s) => s.won,
  botDelay: (s) => (s.turn === s.me ? between(600, 1000) : null),
  bot(s) {
    let best = -Infinity, move = null;
    for (const [b, i] of shuffle(moves(s))) {
      const n = clone(s);
      play(n, b, i);
      const v = -search(n, 3, -Infinity, -best);
      if (v > best || !move) [best, move] = [v, { b, i }];
    }
    return move;
  },
  view(s, n) {
    const mine = s.turn === s.me;
    const mark = (v: number) => (v === 1 ? '✕' : v === 2 ? '◯' : '');
    const boards = s.subs.map((w, b) => {
      const open = !s.won && !w && (s.next < 0 || s.next === b);
      const cells = Array.from({ length: 9 }, (_, i) => {
        const v = s.cells[b * 9 + i];
        return `<button class="ut-c p${v}${s.last === b * 9 + i ? ' last' : ''}" ${on({ b, i }, mine && open && !v)}>${mark(v)}</button>`;
      }).join('');
      return `<div class="ut-b${open ? ' open' : ''} w${w}">${cells}${w ? `<span class="ut-w p${w}">${w === 3 ? '＝' : mark(w)}</span>` : ''}</div>`;
    }).join('');
    return {
      cls: s.won ? (s.won === s.me ? 'win' : s.won === 3 ? '' : 'lose') : mine ? 'my' : '',
      text: s.won === 3 ? 'תיקו! אין שורה של 3 לוחות.' : s.won ? (s.won === s.me ? '🏆 ניצחת! 3 לוחות בשורה' : `${n.opp} ניצח`)
        : mine ? `תורך (${mark(s.me)}) — ${s.next < 0 ? 'בחר כל לוח פתוח' : 'שחק בלוח המסומן'}` : `תור ${n.opp}...`,
      html: `<div class="fd-card"><div class="ut">${boards}</div></div><p class="fd-note">התא שבחרת קובע באיזה לוח היריב ישחק.</p>`
    };
  }
};
