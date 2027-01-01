import { between } from '../../shared/bot';
import { other, shuffle, type Base, type Engine, type Msg, type Player, type Result } from '../../shared/session';

export const CHIPS = 1000, SB = 10, BB = 20;

// --- hand ranking ----------------------------------------------------------------------------------------
export const HANDS = ['קלף גבוה', 'זוג', 'שני זוגות', 'שלישייה', 'סטרייט', 'פלאש', 'פול האוס', 'רביעייה', 'סטרייט פלאש'];
const rankOf = (c: number) => c % 13 || 13; // 1 = two ... 12 = king, 13 = ace (card 0 of a suit)
const straight = (ranks: number[]) => {
  const has = new Set(ranks);
  if (has.has(13)) has.add(0); // ace below the two
  for (let hi = 13; hi >= 4; hi--) if ([0, 1, 2, 3, 4].every((k) => has.has(hi - k))) return hi;
  return 0;
};
/** Value of the best five out of 5-7 cards. Higher wins, equal splits. */
export function evaluate(cards: number[]): number {
  const make = (cat: number, kick: number[]) => [0, 1, 2, 3, 4].reduce((v, i) => v * 14 + (kick[i] || 0), cat);
  const suit = [0, 1, 2, 3].map((k) => cards.filter((c) => Math.floor(c / 13) === k).map(rankOf).sort((a, b) => b - a)).find((l) => l.length >= 5);
  if (suit && straight(suit)) return make(8, [straight(suit)]);
  const n = Array(14).fill(0);
  for (const c of cards) n[rankOf(c)]++;
  const ranks = [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  const of = (k: number) => ranks.filter((r) => n[r] === k);
  const rest = (...used: number[]) => ranks.filter((r) => n[r] && !used.includes(r));
  const [four] = of(4), three = of(3), two = of(2);
  if (four) return make(7, [four, rest(four)[0]]);
  if (three.length && (three[1] || two[0])) return make(6, [three[0], Math.max(three[1] || 0, two[0] || 0)]);
  if (suit) return make(5, suit.slice(0, 5));
  const run = straight(ranks.filter((r) => n[r]));
  if (run) return make(4, [run]);
  if (three.length) return make(3, [three[0], ...rest(three[0]).slice(0, 2)]);
  if (two.length > 1) return make(2, [two[0], two[1], rest(two[0], two[1])[0]]);
  if (two.length) return make(1, [two[0], ...rest(two[0]).slice(0, 3)]);
  return make(0, rest().slice(0, 5));
}
export function handName(cards: number[]) {
  const v = evaluate(cards), cat = Math.floor(v / 14 ** 5);
  return cat === 8 && Math.floor(v / 14 ** 4) % 14 === 13 ? 'רויאל פלאש' : HANDS[cat];
}

// --- match -----------------------------------------------------------------------------------------------
export interface PokerState extends Base {
  hole: Record<number, number[]>; // the guest gets the host's cards only at a showdown
  deck: number[]; // host only
  board: number[];
  stack: Record<number, number>;
  bet: Record<number, number>; // this street
  pot: number; // earlier streets
  dealer: Player; // small blind, acts first before the flop
  turn: 0 | Player;
  acted: number;
  raise: number; // size of the last raise
  over: boolean; // hand finished
  shown: boolean;
  win: Result; // of the hand
  gain: number;
  last: string; // last action, e.g. "1R50"
  hand: number;
  v: number;
  wait: boolean;
}
type S = PokerState;

export function options(s: S, p: Player) {
  const o = other(p), call = Math.min(Math.max(0, s.bet[o] - s.bet[p]), s.stack[p]);
  return { call, max: Math.max(0, Math.min(s.stack[p] - call, s.stack[o])), min: s.raise };
}
const pay = (s: S, p: Player, x: number) => {
  const a = Math.min(x, s.stack[p]);
  s.stack[p] -= a;
  s.bet[p] += a;
};
function collect(s: S) {
  const extra = s.bet[1] - s.bet[2]; // an uncalled part goes back
  if (extra) {
    const p = extra > 0 ? 1 : 2;
    s.bet[p] -= Math.abs(extra);
    s.stack[p] += Math.abs(extra);
  }
  s.pot += s.bet[1] + s.bet[2];
  s.bet = { 1: 0, 2: 0 };
}
function finish(s: S, win: Result, shown: boolean) {
  collect(s);
  Object.assign(s, { win, shown, over: true, turn: 0, gain: s.pot });
  if (win === 3) {
    s.stack[1] += s.pot / 2;
    s.stack[2] += s.pot / 2;
  } else s.stack[win] += s.pot;
  s.pot = 0;
}
function nextStreet(s: S) {
  collect(s);
  const allIn = !s.stack[1] || !s.stack[2];
  if (allIn) s.board.push(...s.deck.splice(0, 5 - s.board.length));
  if (s.board.length === 5) {
    const a = evaluate([...s.hole[1], ...s.board]), b = evaluate([...s.hole[2], ...s.board]);
    return finish(s, a === b ? 3 : a > b ? 1 : 2, true);
  }
  s.board.push(...s.deck.splice(0, s.board.length ? 1 : 3));
  Object.assign(s, { turn: other(s.dealer), acted: 0, raise: BB });
}
function deal(s: S) {
  s.hand++;
  const deck = shuffle(Array.from({ length: 52 }, (_, i) => i));
  Object.assign(s, {
    hole: { 1: deck.splice(0, 2), 2: deck.splice(0, 2) }, deck, board: [], bet: { 1: 0, 2: 0 }, pot: 0, acted: 0, raise: BB, over: false, shown: false, win: 0, gain: 0, last: '',
    dealer: s.hand % 2 ? s.starter : other(s.starter)
  });
  const big = other(s.dealer);
  pay(s, s.dealer, SB);
  pay(s, big, BB);
  s.turn = s.dealer;
  if (!s.stack[s.dealer] || (!s.stack[big] && s.bet[s.dealer] >= s.bet[big])) nextStreet(s); // a blind put someone all-in
}
/** Host only */
function apply(s: S, p: Player, a: Msg): boolean {
  if (a.k === 'NEXT') {
    if (!s.over || result(s)) return false;
    deal(s);
  } else {
    if (s.over || s.turn !== p) return false;
    const { call, max, min } = options(s, p);
    if (a.k === 'FOLD') {
      s.last = p + 'F';
      finish(s, other(p), false);
    } else if (a.k === 'CALL') {
      pay(s, p, call);
      s.acted++;
      s.last = p + (call ? 'C' : 'K');
      if (s.acted >= 2 || !s.stack[1] || !s.stack[2]) nextStreet(s);
      else s.turn = other(p);
    } else if (a.k === 'RAISE') {
      const all = a.r >= max;
      const r = all ? max : a.r;
      if (!max || !Number.isInteger(r) || r <= 0 || (!all && r < min)) return false;
      pay(s, p, call + r);
      Object.assign(s, { raise: Math.max(r, min), acted: 1, turn: other(p), last: p + (all ? 'A' : 'R' + r) });
    } else return false;
  }
  s.v++;
  return true;
}
const result = (s: S): Result => (!s.over ? 0 : !s.stack[1] ? 2 : !s.stack[2] ? 1 : 0);
const snapshot = (s: S): Msg => ({
  k: 'S', v: s.v, h: s.hole[2], b: s.board, s: [s.stack[1], s.stack[2]], t: [s.bet[1], s.bet[2]], p: s.pot, d: s.dealer, u: s.turn, r: s.raise, l: s.last, i: s.hand,
  ...(s.over ? { w: s.win, g: s.gain } : {}), ...(s.shown ? { o: s.hole[1] } : {})
});
function load(s: S, p: Msg) {
  Object.assign(s, {
    v: p.v, board: p.b, stack: { 1: p.s[0], 2: p.s[1] }, bet: { 1: p.t[0], 2: p.t[1] }, pot: p.p, dealer: p.d, turn: p.u, raise: p.r, last: p.l, hand: p.i,
    over: !!p.w, win: p.w || 0, gain: p.g || 0, shown: !!p.o, hole: { 1: p.o || [], 2: p.h }, wait: false
  });
}

export const poker: Engine<S> = {
  id: 'poker',
  title: 'פוקר טקסס הולדם',
  init: (b) => ({ ...b, hole: { 1: [], 2: [] }, deck: [], board: [], stack: { 1: CHIPS, 2: CHIPS }, bet: { 1: 0, 2: 0 }, pot: 0, dealer: b.starter, turn: 0, acted: 0, raise: BB, over: false, shown: false, win: 0, gain: 0, last: '', hand: 0, v: 0, wait: false }),
  start(s) {
    if (s.me !== 1) return [];
    if (!s.hand) deal(s);
    return [snapshot(s)];
  },
  act(s, a) {
    if (s.me === 1) return apply(s, 1, a) ? [snapshot(s)] : undefined;
    if (!s.hand || s.wait || (a.k === 'NEXT' ? !s.over || !!result(s) : s.turn !== 2)) return;
    s.wait = true;
    return [{ ...a, v: s.v }];
  },
  recv(s, p) {
    if (s.me === 2) {
      if (p.k === 'S' && p.v >= s.v) load(s, p);
      return;
    }
    if (p.v === s.v) apply(s, 2, p);
    return [snapshot(s)];
  },
  result,
  botDelay: (s) => (s.hand && !s.wait && !s.over && s.turn === s.me ? between(900, 1700) : null),
  bot(s) {
    // Chance to win against a random hand, by dealing the rest of the board many times
    const mine = s.hole[s.me], rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !mine.includes(c) && !s.board.includes(c));
    let wins = 0;
    const tries = 250, need = 5 - s.board.length;
    for (let k = 0; k < tries; k++) {
      for (let i = 0; i < need + 2; i++) {
        const j = i + Math.floor(Math.random() * (rest.length - i));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      const board = [...s.board, ...rest.slice(2, 2 + need)], a = evaluate([...mine, ...board]), b = evaluate([...rest.slice(0, 2), ...board]);
      wins += a > b ? 1 : a === b ? 0.5 : 0;
    }
    const { call, max, min } = options(s, s.me), pot = s.pot + s.bet[1] + s.bet[2], luck = Math.random();
    const size = (r: number) => ({ k: 'RAISE', r: Math.min(max, Math.max(r, min)) });
    const e = wins / tries - (call > 60 ? 0.07 : call > BB ? 0.03 : 0); // a raise usually means a real hand
    if (max) {
      if (e > 0.85 && luck < 0.25) return size(max);
      if (e > 0.72 && luck < 0.75) return size(100);
      if (e > 0.58 && call <= 50 && luck < 0.45) return size(50);
      if (!call && luck < 0.08) return size(50); // bluff
    }
    return { k: !call || e > call / (pot + call) + 0.04 ? 'CALL' : 'FOLD' };
  }
};
