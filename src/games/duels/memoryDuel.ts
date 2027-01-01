import { between, pick } from '../../shared/bot';
import { isIdx, on, other, shuffle, type Base, type Engine, type Player, type Result } from '../../shared/session';

const FACES = ['✈️', '🌴', '🧳', '🗺️', '🍹', '📸', '🌋', '🏝️'];
interface S extends Base {
  order: number[]; // face of each card, dealt by the host
  own: number[]; // who matched the card
  up: number[];
  seen: number[]; // cards turned so far, the bot's memory
  turn: Player;
}

const score = (s: S, p: Player) => s.own.filter((x) => x === p).length / 2;
const result = (s: S): Result => {
  if (!s.order.length || s.own.some((x) => !x)) return 0;
  const a = score(s, 1), b = score(s, 2);
  return a === b ? 3 : a > b ? 1 : 2;
};
const legal = (s: S, i: any) => s.order.length === 16 && isIdx(i, 16) && !s.own[i] && !s.up.includes(i);

function hide(s: S) {
  if (s.up.length !== 2) return;
  s.up = [];
  s.turn = other(s.turn);
}
function flip(s: S, i: number) {
  s.up.push(i);
  if (!s.seen.includes(i)) s.seen.push(i);
  if (s.up.length === 2 && s.order[s.up[0]] === s.order[i]) {
    for (const k of s.up) s.own[k] = s.turn;
    s.up = [];
  }
}

export const memoryDuel: Engine<S> = {
  id: 'memory_duel',
  title: 'דו-קרב זיכרון',
  init: (b) => ({ ...b, order: [], own: Array(16).fill(0), up: [], seen: [], turn: b.starter }),
  start(s) {
    if (s.me !== 1) return [];
    if (!s.order.length) s.order = shuffle(FACES.flatMap((_, i) => [i, i]));
    return [{ k: 'SEED', o: s.order }];
  },
  act(s, a) {
    if (a.k === 'HIDE') return hide(s);
    if (s.turn !== s.me || s.up.length > 1 || !legal(s, a.i)) return;
    flip(s, a.i);
    return [{ k: 'FLIP', i: a.i }];
  },
  recv(s, p) {
    if (p.k === 'SEED') {
      if (s.me === 2 && !s.order.length && Array.isArray(p.o) && p.o.length === 16 && p.o.every((x: any) => isIdx(x, 8))) s.order = p.o;
    } else if (p.k === 'FLIP') {
      hide(s); // the opponent's phone may have turned the last pair back a moment before ours
      if (s.turn === s.opp && legal(s, p.i)) flip(s, p.i);
    }
  },
  timer: (s) => (s.up.length === 2 ? { key: 'hide' + s.up.join(), ms: 1100, a: { k: 'HIDE' } } : null),
  result,
  botDelay: (s) => (s.turn === s.me && s.up.length < 2 && s.order.length ? between(700, 1200) : null),
  bot(s) {
    const free = s.order.map((_, i) => i).filter((i) => legal(s, i));
    const known = free.filter((i) => s.seen.includes(i) && Math.random() < 0.85); // now and then it forgets a card
    const twin = (i: number) => known.find((k) => k !== i && s.order[k] === s.order[i]);
    if (s.up.length) return { i: twin(s.up[0]) ?? pick(free) };
    const pair = known.find((i) => twin(i) !== undefined);
    const fresh = free.filter((i) => !s.seen.includes(i));
    return { i: pair ?? pick(fresh.length ? fresh : free) };
  },
  view(s, n) {
    const won = result(s), mine = s.turn === s.me, a = score(s, s.me), b = score(s, s.opp);
    const cards = Array.from({ length: 16 }, (_, i) => {
      const shown = s.own[i] || s.up.includes(i);
      return `<button class="mm-c${shown ? ' up' : ''} p${s.own[i]}" aria-label="קלף ${i + 1}" ${on({ i }, mine && s.up.length < 2 && legal(s, i))}>${shown ? FACES[s.order[i]] : '<span>?</span>'}</button>`;
    }).join('');
    return {
      cls: won ? (won === s.me ? 'win' : won === 3 ? '' : 'lose') : mine && s.up.length < 2 ? 'my' : '',
      text: !s.order.length ? 'המארח מערבב את הקלפים...' : won === 3 ? 'תיקו! 4-4' : won ? (won === s.me ? `🏆 ניצחת ${a}-${b}!` : `${n.opp} ניצח ${b}-${a}`)
        : s.up.length === 2 ? 'אין התאמה' : mine ? 'תורך — הפוך 2 קלפים' : `תור ${n.opp}...`,
      html: `<div class="fd-score"><span class="p${s.me}">אתה: ${a}</span><span>זוגות</span><span class="p${s.opp}">יריב: ${b}</span></div><div class="fd-card"><div class="mm">${cards}</div></div>`
    };
  }
};
