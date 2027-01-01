import { between } from '../../shared/bot';
import { clock, isIdx, other, shuffle, type Base, type Engine, type Player, type Result } from '../../shared/session';

/** 1 / 2 = man / king of player 1 (moves up), -1 / -2 = player 2 (moves down) */
export interface Step { f: number; t: number; x: number } // x = captured square, -1 for a plain move
interface Pos { b: number[]; turn: Player; chain: number; quiet: number }
export interface CheckersState extends Base, Pos { last: number[]; won: Result }
type S = CheckersState;

const sign = (p: Player) => (p === 1 ? 1 : -1);
const QUIET_LIMIT = 80; // 40 moves each without a capture or a man moving = draw

/** Legal steps of the player to move. Capturing is mandatory; during a chain only the same piece may continue. */
export function steps(s: Pos): Step[] {
  const me = sign(s.turn), jumps: Step[] = [], plain: Step[] = [];
  for (let f = 0; f < 64; f++) {
    const v = s.b[f] * me;
    if (v <= 0 || (s.chain >= 0 && f !== s.chain)) continue;
    const r = f >> 3, c = f & 7;
    for (const dr of v === 2 ? [-1, 1] : [-me]) for (const dc of [-1, 1]) {
      const r1 = r + dr, c1 = c + dc, r2 = r1 + dr, c2 = c1 + dc;
      if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue;
      const mid = r1 * 8 + c1;
      if (!s.b[mid]) plain.push({ f, t: mid, x: -1 });
      else if (s.b[mid] * me < 0 && r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8 && !s.b[r2 * 8 + c2]) jumps.push({ f, t: r2 * 8 + c2, x: mid });
    }
  }
  return jumps.length || s.chain >= 0 ? jumps : plain;
}
function apply(s: Pos, m: Step) {
  const v = s.b[m.f], man = Math.abs(v) === 1;
  s.b[m.f] = 0;
  s.b[m.t] = v;
  if (m.x >= 0) s.b[m.x] = 0;
  s.quiet = man || m.x >= 0 ? 0 : s.quiet + 1;
  const crowned = man && (m.t >> 3) === (v > 0 ? 0 : 7);
  if (crowned) s.b[m.t] = v * 2;
  s.chain = -1;
  if (m.x >= 0 && !crowned) {
    s.chain = m.t;
    if (steps(s).length) return; // same player keeps jumping
    s.chain = -1;
  }
  s.turn = other(s.turn);
}
function play(s: S, f: any, t: any) {
  const m = !s.won && isIdx(f, 64) && isIdx(t, 64) && steps(s).find((x) => x.f === f && x.t === t);
  if (!m) return false;
  apply(s, m);
  s.last = [f, t];
  if (!steps(s).length) s.won = other(s.turn);
  else if (s.quiet >= QUIET_LIMIT) s.won = 3;
  return true;
}
const clone = (s: Pos): Pos => ({ b: [...s.b], turn: s.turn, chain: s.chain, quiet: s.quiet });
function evaluate(b: number[]) {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const x = b[i];
    if (!x) continue;
    const r = i >> 3, c = i & 7, mid = c > 1 && c < 6 ? 3 : 0;
    v += x === 1 ? 100 + (7 - r) * 3 + mid + (r === 7 ? 8 : 0) : x === -1 ? -(100 + r * 3 + mid + (r === 0 ? 8 : 0)) : Math.sign(x) * (165 + mid + (r > 1 && r < 6 ? 4 : 0));
  }
  return v;
}
function search(s: Pos, depth: number, alpha: number, beta: number, until: number): number {
  const list = steps(s), max = s.turn === 1;
  if (!list.length) return (max ? -1 : 1) * (10000 + depth);
  // never stop in the middle of an exchange
  if ((depth <= 0 && list[0].x < 0) || depth < -12 || clock() > until) return evaluate(s.b);
  let best = max ? -Infinity : Infinity;
  for (const m of list) {
    const n = clone(s);
    apply(n, m);
    const v = search(n, depth - 1, alpha, beta, until);
    if (max) alpha = Math.max(alpha, (best = Math.max(best, v)));
    else beta = Math.min(beta, (best = Math.min(best, v)));
    if (alpha >= beta) break;
  }
  return best;
}
export const count = (s: S, p: Player) => s.b.filter((x) => x * sign(p) > 0).length;

export const checkers: Engine<S> = {
  id: 'checkers',
  title: 'דמקה',
  init: (b) => ({
    ...b, turn: b.starter, chain: -1, quiet: 0, last: [], won: 0,
    b: Array.from({ length: 64 }, (_, i) => (((i >> 3) + i) % 2 ? (i < 24 ? -1 : i >= 40 ? 1 : 0) : 0))
  }),
  act(s, a) {
    if (s.turn === s.me && play(s, a.f, a.t)) return [{ f: a.f, t: a.t }];
  },
  recv(s, p) {
    if (s.turn === s.opp) play(s, p.f, p.t);
  },
  result: (s) => s.won,
  botDelay: (s) => (s.turn === s.me ? (s.chain >= 0 ? 450 : between(500, 800)) : null),
  bot(s) {
    const until = clock() + 450, me = sign(s.turn);
    let list = shuffle(steps(s)), choice = list[0];
    if (list.length === 1) return { f: choice.f, t: choice.t };
    for (let depth = 2; depth <= 9 && clock() < until; depth++) {
      let best = -Infinity, top = list[0];
      for (const m of list) {
        const n = clone(s);
        apply(n, m);
        const v = me * search(n, depth, me > 0 ? best : -Infinity, me > 0 ? Infinity : -best, until);
        if (clock() > until) break;
        if (v > best) [best, top] = [v, m];
      }
      if (clock() > until && depth > 2) break; // unfinished depth
      choice = top;
      list = [top, ...list.filter((m) => m !== top)];
    }
    return { f: choice.f, t: choice.t };
  }
};
