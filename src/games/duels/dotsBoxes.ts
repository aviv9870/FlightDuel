import { isIdx, on, other, type Base, type Engine, type Player, type Result } from '../../shared/session';

const N = 4; // 4x4 boxes, 5x5 dots
interface S extends Base {
  h: number[]; // 5 rows x 4 horizontal lines
  v: number[]; // 4 rows x 5 vertical lines
  box: number[];
  turn: Player;
  last: string;
}

const score = (s: S, p: Player) => s.box.filter((x) => x === p).length;
const result = (s: S): Result => {
  if (s.box.some((x) => !x)) return 0;
  const a = score(s, 1), b = score(s, 2);
  return a === b ? 3 : a > b ? 1 : 2;
};
const legal = (s: S, d: any, i: any) => (d === 'h' || d === 'v') && isIdx(i, 20) && !s[d as 'h' | 'v'][i];

function play(s: S, d: 'h' | 'v', i: number) {
  s[d][i] = s.turn;
  s.last = d + i;
  let closed = false;
  for (let b = 0; b < N * N; b++) {
    const r = Math.floor(b / N), c = b % N;
    if (!s.box[b] && s.h[r * N + c] && s.h[(r + 1) * N + c] && s.v[r * (N + 1) + c] && s.v[r * (N + 1) + c + 1]) {
      s.box[b] = s.turn;
      closed = true;
    }
  }
  if (!closed) s.turn = other(s.turn);
}

export const dotsBoxes: Engine<S> = {
  id: 'dots_boxes',
  title: 'קווים וריבועים',
  init: (b) => ({ ...b, h: Array(20).fill(0), v: Array(20).fill(0), box: Array(16).fill(0), turn: b.starter, last: '' }),
  act(s, a) {
    if (s.turn !== s.me || !legal(s, a.d, a.i)) return;
    play(s, a.d, a.i);
    return [{ d: a.d, i: a.i }];
  },
  recv(s, p) {
    if (s.turn === s.opp && legal(s, p.d, p.i)) play(s, p.d, p.i);
  },
  result,
  view(s, n) {
    const won = result(s), mine = s.turn === s.me;
    const line = (d: 'h' | 'v', i: number) =>
      `<button class="db-${d} p${s[d][i]}${s.last === d + i ? ' last' : ''}" aria-label="קו" ${on({ d, i }, mine && !s[d][i])}><i></i></button>`;
    let html = '';
    for (let r = 0; r <= N; r++) {
      for (let c = 0; c <= N; c++) html += '<i class="db-dot"></i>' + (c < N ? line('h', r * N + c) : '');
      if (r < N) for (let c = 0; c <= N; c++) html += line('v', r * (N + 1) + c) + (c < N ? `<i class="db-box p${s.box[r * N + c]}"></i>` : '');
    }
    const a = score(s, s.me), b = score(s, s.opp);
    return {
      cls: won ? (won === s.me ? 'win' : won === 3 ? '' : 'lose') : mine ? 'my' : '',
      text: won === 3 ? 'תיקו! 8-8' : won ? (won === s.me ? `🏆 ניצחת ${a}-${b}!` : `${n.opp} ניצח ${b}-${a}`) : mine ? 'תורך — בחר קו פנוי' : `תור ${n.opp}...`,
      html: `<div class="fd-score"><span class="p${s.me}">אתה: ${a}</span><span>ריבועים</span><span class="p${s.opp}">יריב: ${b}</span></div>
        <div class="fd-card"><div class="db">${html}</div></div><p class="fd-note">סגרת ריבוע? קיבלת נקודה ותור נוסף.</p>`
    };
  }
};
