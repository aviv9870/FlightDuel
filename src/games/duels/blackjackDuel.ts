import { between } from '../../shared/bot';
import { esc, isIdx, on, pips, shuffle, type Base, type Engine, type Result } from '../../shared/session';

const TARGET = 3; // best of 5
type Status = 'play' | 'stand' | 'bust';
interface S extends Base {
  r: number;
  deck: number[];
  mine: number[];
  st: Status;
  oppSt: Status;
  oppCount: number;
  theirs: number[] | null; // revealed only once both sides finished
  settled: boolean;
  last: Result;
  pts: Record<number, number>;
}

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];
export function handTotal(cards: number[]): number {
  let sum = 0, aces = 0;
  for (const c of cards) {
    const r = c % 13;
    sum += r === 0 ? 11 : Math.min(10, r + 1);
    if (r === 0) aces++;
  }
  while (sum > 21 && aces--) sum -= 10;
  return sum;
}
function deal(s: S) {
  s.deck = shuffle(Array.from({ length: 52 }, (_, i) => i));
  s.mine = s.deck.splice(0, 2);
  s.st = handTotal(s.mine) === 21 ? 'stand' : 'play';
  s.oppSt = 'play';
  s.oppCount = 2;
  s.theirs = null;
  s.settled = false;
  s.last = 0;
}
const status = (s: S) => ({ k: 'ST', r: s.r, st: s.st, c: s.mine.length });
const done = (s: S) => s.st !== 'play' && s.oppSt !== 'play';
const reveal = (s: S) => ({ k: 'SHOW', r: s.r, cards: s.mine });
function settle(s: S) {
  if (!s.theirs || s.settled || !done(s)) return;
  const v = (c: number[]) => (handTotal(c) > 21 ? 0 : handTotal(c));
  const a = v(s.mine), b = v(s.theirs);
  s.settled = true;
  s.last = a === b ? 3 : a > b ? s.me : s.opp;
  if (s.last !== 3) s.pts[s.last]++;
}
const result = (s: S): Result => (s.pts[1] >= TARGET ? 1 : s.pts[2] >= TARGET ? 2 : 0);

export const blackjackDuel: Engine<S> = {
  id: 'blackjack_duel',
  title: 'דו-קרב 21',
  init(b) {
    const s = { ...b, r: 1, pts: { 1: 0, 2: 0 } } as unknown as S;
    deal(s);
    return s;
  },
  start: (s) => [status(s)],
  act(s, a) {
    if (a.k === 'NEXT') {
      if (!s.settled || result(s)) return;
      s.r++;
      deal(s);
      return [{ k: 'NEXT', r: s.r }, status(s)];
    }
    if (s.st !== 'play') return;
    if (a.k === 'HIT') {
      s.mine.push(s.deck.pop()!);
      const t = handTotal(s.mine);
      if (t > 21) s.st = 'bust';
      else if (t === 21) s.st = 'stand';
    } else if (a.k === 'STAND') s.st = 'stand';
    else return;
    return done(s) ? [status(s), reveal(s)] : [status(s)];
  },
  recv(s, p) {
    if (p.k === 'NEXT' && p.r === s.r + 1 && s.settled && !result(s)) {
      s.r++;
      deal(s);
      return [status(s)];
    }
    if (p.r !== s.r) return;
    if (p.k === 'ST' && ['play', 'stand', 'bust'].includes(p.st) && s.oppSt === 'play') {
      s.oppSt = p.st;
      s.oppCount = isIdx(p.c, 30) ? p.c : s.oppCount;
      if (done(s)) return [reveal(s)];
    } else if (p.k === 'SHOW' && !s.theirs && Array.isArray(p.cards) && p.cards.every((c: any) => isIdx(c, 52))) {
      s.theirs = p.cards;
      settle(s);
    }
  },
  result,
  botDelay: (s) => (s.st === 'play' ? between(700, 1300) : null),
  bot: (s) => ({ k: s.oppSt !== 'bust' && handTotal(s.mine) < 17 ? 'HIT' : 'STAND' }),
  view(s, n) {
    const won = result(s);
    const card = (c: number) => `<span class="bj-c${c >= 13 && c < 39 ? ' red' : ''}"><b>${RANKS[c % 13]}</b>${SUITS[Math.floor(c / 13)]}</span>`;
    const label = { play: 'משחק', stand: 'עצר', bust: 'נשרף' };
    const show = s.settled && s.theirs;
    const t = handTotal(s.mine);
    const roundText = s.last === 3 ? 'תיקו בסיבוב' : s.last === s.me ? 'לקחת את הסיבוב!' : `${n.opp} לקח את הסיבוב`;
    return {
      cls: won ? (won === s.me ? 'win' : 'lose') : s.settled ? (s.last === s.me ? 'win' : s.last === 3 ? '' : 'lose') : s.st === 'play' ? 'my' : '',
      text: won ? (won === s.me ? '🏆 ניצחת את הדו-קרב!' : `${n.opp} ניצח את הדו-קרב`) : s.settled ? roundText
        : s.st === 'play' ? 'משוך קלף או עצור' : s.st === 'bust' ? `נשרפת עם ${t}. ממתין ל${n.opp}...` : `עצרת על ${t}. ממתין ל${n.opp}...`,
      html: `<div class="fd-score"><span class="p${s.me}">${pips(s.pts[s.me], TARGET)}</span><span>סיבוב ${s.r} · ראשון ל-${TARGET}</span><span class="p${s.opp}">${pips(s.pts[s.opp], TARGET)}</span></div>
        <div class="fd-card"><div class="bj-h"><b>${esc(n.opp)}</b><span class="fd-pill">${show ? handTotal(s.theirs!) : label[s.oppSt]}</span></div>
          <div class="bj">${show ? s.theirs!.map(card).join('') : '<span class="bj-c back"></span>'.repeat(s.oppCount)}</div></div>
        <div class="fd-card"><div class="bj-h"><b>הקלפים שלך</b><span class="fd-pill">${t}${t > 21 ? ' · נשרף' : ''}</span></div><div class="bj">${s.mine.map(card).join('')}</div></div>
        ${won ? '' : s.settled ? `<button class="fd-btn" ${on({ k: 'NEXT' })}>לסיבוב הבא</button>`
          : `<div class="fd-row"><button class="fd-btn" ${on({ k: 'HIT' }, s.st === 'play')}>משוך</button><button class="fd-btn2 big" ${on({ k: 'STAND' }, s.st === 'play')}>עצור</button></div>`}`
    };
  }
};
