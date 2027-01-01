import { between } from '../../shared/bot';
import { clock, other, shuffle, type Base, type Engine, type Player, type Result } from '../../shared/session';

/** Square 0 = a8 ... 63 = h1. Positive = white: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. */
export interface Pos {
  b: number[];
  w: 1 | -1; // side to move
  c: number; // castling rights: 1 K, 2 Q, 4 k, 8 q
  ep: number;
  h: number; // half moves since a capture or pawn move
}
export interface Move { f: number; t: number; p: number } // p = promotion piece or 0

const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = [...DIAG, ...STRAIGHT];
const BACK = [4, 2, 3, 5, 6, 3, 2, 4];
export const startPos = (): Pos => ({
  b: [...BACK.map((x) => -x), ...Array(8).fill(-1), ...Array(32).fill(0), ...Array(8).fill(1), ...BACK], w: 1, c: 15, ep: -1, h: 0
});

export function attacked(b: number[], sq: number, by: 1 | -1): boolean {
  const r = sq >> 3, c = sq & 7;
  for (const dc of [-1, 1]) {
    const rr = r + by, cc = c + dc; // white pawns stand one row below what they attack
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by) return true;
  }
  for (const [dr, dc] of KNIGHT) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === 2 * by) return true;
  }
  for (let k = 0; k < 8; k++) {
    const [dr, dc] = ALL[k];
    for (let rr = r + dr, cc = c + dc, n = 1; rr >= 0 && rr < 8 && cc >= 0 && cc < 8; rr += dr, cc += dc, n++) {
      const v = b[rr * 8 + cc] * by;
      if (!v) continue;
      if (v === 5 || v === (k < 4 ? 3 : 4) || (v === 6 && n === 1)) return true;
      break;
    }
  }
  return false;
}
export const inCheck = (p: Pos, side = p.w) => attacked(p.b, p.b.indexOf(6 * side), -side as 1 | -1);

function pseudo(p: Pos, captures = false): Move[] {
  const out: Move[] = [], { b, w } = p;
  const add = (f: number, t: number) => out.push({ f, t, p: 0 });
  for (let f = 0; f < 64; f++) {
    const v = b[f] * w;
    if (v <= 0) continue;
    const r = f >> 3, c = f & 7;
    if (v === 1) {
      const last = w === 1 ? 1 : 6, push = (t: number) => (r === last ? [5, 4, 3, 2].forEach((x) => out.push({ f, t, p: x })) : add(f, t));
      const one = f - 8 * w;
      if (!b[one] && (!captures || r === last)) {
        push(one);
        if (r === (w === 1 ? 6 : 1) && !b[one - 8 * w]) add(f, one - 8 * w);
      }
      for (const dc of [-1, 1]) if (c + dc >= 0 && c + dc < 8 && (b[one + dc] * w < 0 || one + dc === p.ep)) push(one + dc);
      continue;
    }
    for (const [dr, dc] of v === 2 ? KNIGHT : v === 3 ? DIAG : v === 4 ? STRAIGHT : ALL) {
      for (let rr = r + dr, cc = c + dc; rr >= 0 && rr < 8 && cc >= 0 && cc < 8; rr += dr, cc += dc) {
        const t = rr * 8 + cc, x = b[t] * w;
        if (x > 0) break;
        if (x < 0 || !captures) add(f, t);
        if (x < 0 || v === 2 || v === 6) break;
      }
    }
    if (v === 6 && !captures) {
      const home = w === 1 ? 60 : 4, foe = -w as 1 | -1;
      if (f !== home || !(p.c & (w === 1 ? 3 : 12)) || attacked(b, home, foe)) continue;
      if (p.c & (w === 1 ? 1 : 4) && b[home + 3] === 4 * w && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, foe)) add(f, home + 2);
      if (p.c & (w === 1 ? 2 : 8) && b[home - 4] === 4 * w && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, foe)) add(f, home - 2);
    }
  }
  return out;
}
const RIGHTS: Record<number, number> = { 60: 3, 63: 1, 56: 2, 4: 12, 7: 4, 0: 8 };
export function make(p: Pos, m: Move): Pos {
  const b = p.b.slice(), v = b[m.f], kind = v * p.w, hit = b[m.t];
  b[m.f] = 0;
  b[m.t] = m.p ? m.p * p.w : v;
  if (kind === 1 && m.t === p.ep) b[m.t + 8 * p.w] = 0;
  if (kind === 6 && Math.abs(m.t - m.f) === 2) {
    const right = m.t > m.f;
    b[right ? m.t + 1 : m.t - 2] = 0;
    b[right ? m.t - 1 : m.t + 1] = 4 * p.w;
  }
  return {
    b, w: -p.w as 1 | -1, c: p.c & ~(RIGHTS[m.f] || 0) & ~(RIGHTS[m.t] || 0),
    ep: kind === 1 && Math.abs(m.t - m.f) === 16 ? (m.t + m.f) / 2 : -1, h: kind === 1 || hit ? 0 : p.h + 1
  };
}
export const moves = (p: Pos): Move[] => pseudo(p).filter((m) => !inCheck(make(p, m), p.w));

// --- bot -------------------------------------------------------------------------------------------------
const VALUE = [0, 100, 320, 330, 500, 900, 0];
/** Square bonus seen from white, mirrored for black */
function bonus(kind: number, sq: number, endgame: boolean) {
  const r = sq >> 3, c = sq & 7, mid = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)); // 0 edge .. 3 centre
  if (kind === 1) return (6 - r) * (endgame ? 14 : 5) + (c > 1 && c < 6 ? (6 - r) * 3 : 0) + (r === 6 && (c === 3 || c === 4) ? -18 : 0);
  if (kind === 2) return mid * 14 - 25;
  if (kind === 3) return mid * 7 - 8 + (r === 7 ? -8 : 0);
  if (kind === 4) return r === 1 ? 12 : r === 7 && (c === 3 || c === 4) ? 6 : 0;
  if (kind === 5) return mid * 2;
  return endgame ? mid * 12 : r === 7 ? (c === 6 || c === 2 ? 30 : c === 4 ? 0 : 8) : -25 * (7 - r);
}
function evaluate(p: Pos) {
  let v = 0, heavy = 0;
  for (const x of p.b) if (Math.abs(x) > 1 && Math.abs(x) < 6) heavy += VALUE[Math.abs(x)];
  for (let i = 0; i < 64; i++) {
    const x = p.b[i];
    if (x > 0) v += VALUE[x] + bonus(x, i, heavy < 2700);
    else if (x < 0) v -= VALUE[-x] + bonus(-x, i ^ 56, heavy < 2700);
  }
  return v * p.w;
}
const TIME_UP = {};
function search(p: Pos, depth: number, alpha: number, beta: number, until: number, ply: number): number {
  if (clock() > until) throw TIME_UP;
  const quiet = depth <= 0;
  let best = quiet ? evaluate(p) : -Infinity;
  if (quiet && (best >= beta || ply > 12)) return best;
  if (!quiet && p.h >= 100) return 0;
  const worth = (m: Move) => (p.b[m.t] ? 10 * VALUE[Math.abs(p.b[m.t])] - VALUE[Math.abs(p.b[m.f])] / 10 : 0) + m.p * 100;
  const list = pseudo(p, quiet).map((m) => ({ m, v: worth(m) })).sort((a, b) => b.v - a.v);
  let any = quiet;
  for (const { m } of list) {
    const n = make(p, m);
    if (inCheck(n, p.w)) continue;
    any = true;
    best = Math.max(best, -search(n, depth - 1, -beta, -Math.max(alpha, best), until, ply + 1));
    if (best >= beta) break;
  }
  return any ? best : inCheck(p) ? -100000 + ply : 0;
}
/** Iterative deepening, at most `budget` ms so slow phones stay responsive */
export function bestMove(p: Pos, budget = 600, seen: string[] = []): Move {
  const until = clock() + budget;
  let list = shuffle(moves(p)), choice = list[0];
  try {
    for (let depth = 1; depth <= 5; depth++) {
      let best = -Infinity, top = list[0];
      for (const m of list) {
        const n = make(p, m);
        const v = seen.includes(keyOf(n)) ? Math.min(-20, -search(n, depth - 1, -Infinity, Infinity, until, 1)) : -search(n, depth - 1, -Infinity, -best, until, 1);
        if (v > best) [best, top] = [v, m];
      }
      choice = top;
      list = [top, ...list.filter((m) => m !== top)];
      if (best > 90000) break;
    }
  } catch (e) {
    if (e !== TIME_UP) throw e;
  }
  return choice;
}

// --- match -----------------------------------------------------------------------------------------------
export type Why = '' | 'mate' | 'stale' | 'time' | 'resign' | 'repeat' | 'fifty' | 'material';
export interface ChessState extends Base {
  pos: Pos;
  mins: number | null; // null = host still choosing, 0 = no clock
  left: Record<number, number>;
  since: number;
  seen: string[];
  last: Move | null;
  taken: number[];
  won: Result;
  why: Why;
}
type S = ChessState;

const keyOf = (p: Pos) => `${p.b.join('')}${p.w}${p.c}${p.ep}`;
export const sqName = (i: number) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
const sqIndex = (s: any) => (typeof s === 'string' && /^[a-h][1-8]$/.test(s) ? (8 - Number(s[1])) * 8 + s.charCodeAt(0) - 97 : -1);
const PROMO: Record<string, number> = { q: 5, r: 4, b: 3, n: 2 };
/** The starter plays white */
export const colorOf = (s: S, p: Player) => (p === s.starter ? 1 : -1);
export const toMove = (s: S): Player => (s.pos.w === 1 ? s.starter : other(s.starter));
/** Remaining time right now */
export const timeLeft = (s: S, p: Player) => Math.max(0, s.left[p] - (s.mins && !s.won && toMove(s) === p ? clock() - s.since : 0));

function end(s: S, won: Result, why: Why) {
  s.won = won;
  s.why = why;
}
function thin(b: number[]) {
  const rest = b.filter((x) => x && Math.abs(x) !== 6).map(Math.abs);
  return !rest.length || (rest.length === 1 && (rest[0] === 2 || rest[0] === 3));
}
function play(s: S, a: any): Move | null {
  const f = sqIndex(a.from), t = sqIndex(a.to);
  const list = s.won || s.mins === null ? [] : moves(s.pos).filter((m) => m.f === f && m.t === t);
  const m = list.find((x) => x.p === (x.p ? PROMO[a.promo] || 5 : 0));
  if (!m) return null;
  const mover = toMove(s), hit = s.pos.b[t] || (Math.abs(s.pos.b[f]) === 1 && t === s.pos.ep ? -s.pos.w : 0);
  if (hit) s.taken.push(hit);
  s.pos = make(s.pos, m);
  s.last = m;
  s.since = clock();
  const k = keyOf(s.pos);
  s.seen.push(k);
  if (!moves(s.pos).length) inCheck(s.pos) ? end(s, mover, 'mate') : end(s, 3, 'stale');
  else if (thin(s.pos.b)) end(s, 3, 'material');
  else if (s.pos.h >= 100) end(s, 3, 'fifty');
  else if (s.seen.filter((x) => x === k).length >= 3) end(s, 3, 'repeat');
  return m;
}
function begin(s: S, mins: number) {
  s.mins = mins;
  s.left = { 1: mins * 60000, 2: mins * 60000 };
  s.since = clock();
}
/** Running out of time loses, unless the opponent has nothing left to mate with */
function flag(s: S, loser: Player) {
  const winner = other(loser), c = colorOf(s, winner);
  s.left[loser] = 0;
  end(s, s.pos.b.some((x) => x * c > 0 && x * c !== 6) ? winner : 3, 'time');
}
const isMins = (x: any) => [0, 3, 5, 10].includes(x);

export const chess: Engine<S> = {
  id: 'chess',
  title: 'שחמט',
  init: (b) => ({ ...b, pos: startPos(), mins: null, left: { 1: 0, 2: 0 }, since: 0, seen: [keyOf(startPos())], last: null, taken: [], won: 0, why: '' }),
  act(s, a) {
    if (a.k === 'TIME') {
      if (s.me !== 1 || s.mins !== null || !isMins(a.m)) return;
      begin(s, a.m);
      return [{ k: 'TIME', m: a.m }];
    }
    if (s.won || s.mins === null) return;
    if (a.k === 'RESIGN') {
      end(s, s.opp, 'resign');
      return [{ k: 'RESIGN' }];
    }
    if (toMove(s) !== s.me) return;
    const left = timeLeft(s, s.me);
    if (a.k === 'FLAG' || (s.mins && !left)) {
      flag(s, s.me);
      return [{ k: 'FLAG' }];
    }
    if (!play(s, a)) return;
    s.left[s.me] = left;
    return [{ from: a.from, to: a.to, ...(a.promo ? { promo: a.promo } : {}), ...(s.mins ? { ms: Math.round(left) } : {}) }];
  },
  recv(s, p) {
    if (p.k === 'TIME') {
      if (s.me === 2 && s.mins === null && isMins(p.m)) begin(s, p.m);
    } else if (s.won || s.mins === null) return;
    else if (p.k === 'RESIGN') end(s, s.me, 'resign');
    else if (toMove(s) !== s.opp) return;
    else if (p.k === 'FLAG') flag(s, s.opp);
    else if (play(s, p) && s.mins && p.ms >= 0 && p.ms <= s.left[s.opp]) s.left[s.opp] = p.ms; // each phone measures its own player
  },
  timer: (s) => (s.mins && !s.won && toMove(s) === s.me ? { key: 'f' + s.seen.length, ms: timeLeft(s, s.me), a: { k: 'FLAG' } } : null),
  result: (s) => s.won,
  botDelay: (s) => (s.mins !== null && !s.won && toMove(s) === s.me ? between(300, 700) : null),
  bot(s) {
    const m = bestMove(s.pos, s.mins && timeLeft(s, s.me) < 20000 ? 150 : 600, s.seen);
    return { from: sqName(m.f), to: sqName(m.t), ...(m.p ? { promo: ' nbrq'[m.p - 1] } : {}) };
  }
};
