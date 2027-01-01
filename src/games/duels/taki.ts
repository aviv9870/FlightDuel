import { between } from '../../shared/bot';
import { other, shuffle, type Base, type Engine, type Msg, type Player, type Result } from '../../shared/session';

/** Coloured cards: colour * 13 + symbol (0-8 = numbers 1-9). Then three colourless cards. */
export const PLUS2 = 9, STOP = 10, TURN = 11, TAKI = 12, CHANGE = 52, SUPER = 53, KING = 54;
export const colorOf = (c: number) => (c < 52 ? Math.floor(c / 13) : -1);
export const symOf = (c: number) => (c < 52 ? c % 13 : c);
const HAND = 8;

export interface TakiState extends Base {
  hands: Record<number, number[]>; // the guest's phone knows only its own hand
  size: Record<number, number>;
  deck: number[]; // host only
  pile: number[]; // host only
  left: number; // cards in the deck
  top: number;
  color: number;
  turn: Player;
  pend: number; // stacked +2 penalty
  open: boolean; // a TAKI run is being played
  free: boolean; // after a king any card may follow
  won: Result;
  drew: number[]; // [player, cards] of the last action, if it was a draw
  v: number;
  wait: boolean; // guest: a request is on its way to the host
}
type S = TakiState;

export function playable(s: S, c: number): boolean {
  if (s.open) return colorOf(c) === s.color;
  if (s.pend) return symOf(c) === PLUS2 || c === KING;
  return s.free || c >= 52 || colorOf(c) === s.color || (s.top < 52 && symOf(c) === symOf(s.top));
}

function draw(s: S, p: Player, count: number) {
  let got = 0;
  for (; got < count; got++) {
    if (!s.deck.length) {
      s.deck = shuffle(s.pile);
      s.pile = [];
    }
    if (!s.deck.length) break;
    s.hands[p].push(s.deck.pop()!);
  }
  s.drew = [p, got];
}
/** The effect of the card that ends the action (inside a TAKI run only the last card counts) */
function effect(s: S, p: Player) {
  s.open = false;
  const sym = symOf(s.top);
  if (!s.hands[p].length) s.won = p;
  else if (sym === STOP || sym === TURN || sym === KING) s.turn = p; // two players: another turn
  else {
    if (sym === PLUS2) s.pend += 2;
    s.turn = other(p);
  }
}
/** Host only: validates and performs an action of either player */
function apply(s: S, p: Player, a: Msg): boolean {
  if (s.won || s.turn !== p) return false;
  const hand = s.hands[p];
  if (a.k === 'CLOSE') {
    if (!s.open) return false;
    s.drew = [];
    effect(s, p);
  } else if (a.k === 'DRAW') {
    if (s.open) return false;
    draw(s, p, s.pend || 1);
    s.pend = 0;
    s.free = false;
    s.turn = other(p);
  } else if (a.k === 'PLAY') {
    const i = hand.indexOf(a.c);
    if (i < 0 || !playable(s, a.c) || (a.c === CHANGE && ![0, 1, 2, 3].includes(a.col))) return false;
    hand.splice(i, 1);
    s.pile.push(s.top);
    s.top = a.c;
    s.drew = [];
    s.free = a.c === KING;
    if (a.c === KING) s.pend = 0;
    else if (a.c === CHANGE) s.color = a.col;
    else if (a.c < 52) s.color = colorOf(a.c);
    if (symOf(a.c) === TAKI || a.c === SUPER) s.open = true;
    // A run ends by itself when no card of its colour is left
    if (!s.open || !hand.some((c) => colorOf(c) === s.color)) effect(s, p);
  } else return false;
  s.v++;
  return true;
}
const pack = (cards: number[]) => cards.map((c) => String.fromCharCode(48 + c)).join('');
const unpack = (t: any) => [...String(t)].map((x) => x.charCodeAt(0) - 48).filter((c) => c >= 0 && c <= KING);
/** Everything the guest may know */
const snapshot = (s: S): Msg => ({
  k: 'S', v: s.v, h: pack(s.hands[2]), o: s.hands[1].length, t: s.top, c: s.color, u: s.turn, p: s.pend, x: (s.open ? 1 : 0) + (s.free ? 2 : 0), w: s.won, d: s.deck.length, e: s.drew
});
function load(s: S, p: Msg) {
  Object.assign(s, { v: p.v, left: p.d, top: p.t, color: p.c, turn: p.u, pend: p.p, open: !!(p.x & 1), free: !!(p.x & 2), won: p.w, drew: p.e || [], wait: false });
  s.hands = { 1: [], 2: unpack(p.h) };
  s.size = { 1: p.o, 2: s.hands[2].length };
}
const count = (s: S) => {
  s.size = { 1: s.hands[1].length, 2: s.hands[2].length };
  s.left = s.deck.length;
};

export const taki: Engine<S> = {
  id: 'taki',
  title: 'טאקי',
  init: (b) => ({ ...b, hands: { 1: [], 2: [] }, size: { 1: 0, 2: 0 }, deck: [], pile: [], left: 0, top: -1, color: 0, turn: b.starter, pend: 0, open: false, free: false, won: 0, drew: [], v: 0, wait: false }),
  start(s) {
    if (s.me !== 1) return [];
    if (s.top < 0) {
      const colored = Array.from({ length: 52 }, (_, c) => c);
      s.deck = shuffle([...colored, ...colored, CHANGE, CHANGE, CHANGE, CHANGE, SUPER, SUPER, KING, KING]);
      for (const p of [1, 2]) s.hands[p] = s.deck.splice(0, HAND);
      s.top = s.deck.splice(s.deck.findIndex((c) => symOf(c) < 9), 1)[0]; // open with a number
      s.color = colorOf(s.top);
      count(s);
    }
    return [snapshot(s)];
  },
  act(s, a) {
    if (s.me === 1) {
      if (!apply(s, 1, a)) return;
      count(s);
      return [snapshot(s)];
    }
    if (s.top < 0 || s.wait || s.won || s.turn !== 2) return;
    s.wait = true;
    return [{ ...a, v: s.v }];
  },
  recv(s, p) {
    if (s.me === 2) {
      if (p.k === 'S' && p.v >= s.v) load(s, p);
      return;
    }
    if (p.v === s.v && apply(s, 2, p)) count(s);
    return [snapshot(s)]; // also after a refused request, so the guest never stays stuck
  },
  result: (s) => s.won,
  botDelay: (s) => (s.top >= 0 && !s.wait && !s.won && s.turn === s.me ? (s.open ? between(450, 700) : between(800, 1300)) : null),
  bot(s) {
    const hand = s.hands[s.me], can = hand.filter((c) => playable(s, c));
    const inColor = (k: number) => hand.filter((c) => colorOf(c) === k).length;
    const love = [0, 1, 2, 3].sort((a, b) => inColor(b) - inColor(a))[0];
    if (!can.length) return { k: s.open ? 'CLOSE' : 'DRAW' };
    const late = s.size[s.opp] <= 3;
    const score = (c: number) => {
      const sym = symOf(c);
      if (s.open) return sym < 9 ? 50 : sym === TAKI ? 60 : sym === PLUS2 ? 10 : 5; // save the action card for last
      if (c === KING) return s.pend ? 40 : late ? 15 : 2;
      if (c === CHANGE) return 8;
      if (c === SUPER) return inColor(s.color) * 12 - 10;
      const base = inColor(colorOf(c)) * 2;
      if (sym === TAKI) return base + inColor(colorOf(c)) * 12 - 8;
      if (sym === PLUS2) return base + (late || s.pend ? 45 : 14);
      return base + (sym < 9 ? 20 : 26);
    };
    const c = can.sort((a, b) => score(b) - score(a))[0];
    return { k: 'PLAY', c, ...(c === CHANGE ? { col: love } : {}) };
  }
};
