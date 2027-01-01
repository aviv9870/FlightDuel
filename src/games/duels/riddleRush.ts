import { between, pick } from '../../shared/bot';
import { RIDDLES } from '../../shared/riddles';
import { clock, esc, isIdx, on, shuffle, type Base, type Engine, type Msg, type Player, type Result } from '../../shared/session';

const COUNT = 7, LIMIT = 25000, GRACE = 600, REVEAL = 5000;
interface Ans { a: number; ms: number }
interface S extends Base {
  q: number[];
  i: number;
  shown: number;
  ans: Record<number, Ans | null>;
  win: 0 | Player | null; // null = question still open
  pts: Record<number, number>;
}

/** Same rotation on both phones, so option numbers match without sending them */
const rot = (s: S) => (s.q[s.i] * 3 + s.i) % 4;
const right = (s: S) => (4 - rot(s)) % 4; // displayed position of the correct option
const options = (s: S) => [0, 1, 2, 3].map((k) => RIDDLES[s.q[s.i]][1][(k + rot(s)) % 4]);
const over = (s: S) => s.q.length > 0 && s.i >= COUNT;
function ask(s: S, i: number) {
  s.i = i;
  s.ans = { 1: null, 2: null };
  s.win = null;
  s.shown = clock();
}
function decide(s: S, w: 0 | Player): Msg[] {
  s.win = w;
  if (w) s.pts[w]++;
  return [{ k: 'WIN', i: s.i, w }];
}
/** Host only. Answer times are measured on each phone, so a late packet does not lose the point. */
function judge(s: S, final = false): Msg[] {
  if (s.win !== null || over(s)) return [];
  const ok = (p: Player) => s.ans[p]?.a === right(s);
  const a = s.ans[1], b = s.ans[2];
  if (ok(1) && ok(2)) return decide(s, a!.ms <= b!.ms ? 1 : 2);
  if (ok(2)) return decide(s, 2);
  if (ok(1)) return b || final ? decide(s, 1) : [];
  return (a && b) || final ? decide(s, 0) : [];
}

export const riddleRush: Engine<S> = {
  id: 'riddle_rush',
  title: 'חידות בטיסה',
  init: (b) => ({ ...b, q: [], i: 0, shown: 0, ans: { 1: null, 2: null }, win: null, pts: { 1: 0, 2: 0 } }),
  start(s) {
    if (s.me !== 1) return [];
    if (!s.q.length) {
      s.q = shuffle(RIDDLES.map((_, i) => i)).slice(0, COUNT);
      ask(s, 0);
    }
    return [{ k: 'SEED', q: s.q }];
  },
  act(s, a) {
    if (!s.q.length || over(s)) return;
    if (a.k === 'ANS' && isIdx(a.a, 4) && !s.ans[s.me] && s.win === null) {
      s.ans[s.me] = { a: a.a, ms: Math.round(clock() - s.shown) };
      return [{ k: 'ANS', i: s.i, ...s.ans[s.me] }, ...(s.me === 1 ? judge(s) : [])];
    }
    if (a.k === 'END' && s.me === 1) return judge(s, true);
    if (a.k === 'NEXT' && s.me === 1 && s.win !== null) {
      ask(s, s.i + 1);
      return [{ k: 'Q', i: s.i }];
    }
  },
  recv(s, p) {
    if (p.k === 'SEED') {
      if (s.me === 2 && !s.q.length && Array.isArray(p.q) && p.q.length === COUNT && p.q.every((x: any) => isIdx(x, RIDDLES.length))) {
        s.q = p.q;
        ask(s, 0);
      }
    } else if (!s.q.length || over(s)) return;
    else if (p.k === 'ANS' && p.i === s.i && isIdx(p.a, 4) && !s.ans[s.opp]) {
      s.ans[s.opp] = { a: p.a, ms: Number(p.ms) || 0 };
      if (s.me === 1) return judge(s);
    } else if (s.me === 2 && p.k === 'WIN' && p.i === s.i && isIdx(p.w, 3) && s.win === null) decide(s, p.w as 0 | Player);
    else if (s.me === 2 && p.k === 'Q' && p.i === s.i + 1) ask(s, p.i);
  },
  timer(s) {
    if (s.me !== 1 || !s.q.length || over(s)) return null;
    if (s.win !== null) return { key: 'n' + s.i, ms: REVEAL, a: { k: 'NEXT' } };
    if (s.ans[1]?.a === right(s)) return { key: 'g' + s.i, ms: GRACE, a: { k: 'END' } };
    return { key: 'q' + s.i, ms: LIMIT, a: { k: 'END' } };
  },
  result: (s): Result => (!over(s) ? 0 : s.pts[1] === s.pts[2] ? 3 : s.pts[1] > s.pts[2] ? 1 : 2),
  botDelay: (s) => (s.q.length && !over(s) && s.win === null && !s.ans[s.me] ? between(6000, 17000) : null),
  bot: (s) => ({ k: 'ANS', a: Math.random() < 0.6 ? right(s) : pick([0, 1, 2, 3].filter((k) => k !== right(s))) }),
  view(s, n) {
    const score = `<div class="fd-score"><span class="p${s.me}">אתה: ${s.pts[s.me]}</span><span>${over(s) ? 'סיום' : `חידה ${s.i + 1}/${COUNT}`}</span><span class="p${s.opp}">יריב: ${s.pts[s.opp]}</span></div>`;
    if (!s.q.length) return { cls: '', text: 'המארח בוחר חידות...', html: '' };
    if (over(s)) {
      const w = riddleRush.result(s);
      return { cls: w === s.me ? 'win' : w === 3 ? '' : 'lose', text: w === 3 ? 'תיקו!' : w === s.me ? '🏆 ניצחת בחידון!' : `${n.opp} ניצח בחידון`, html: score };
    }
    const mine = s.ans[s.me], theirs = s.ans[s.opp], open = s.win === null, ok = right(s);
    const opts = options(s).map((t, k) => {
      const c = open ? (mine?.a === k ? (k === ok ? 'pick' : 'bad') : '') : k === ok ? 'good' : mine?.a === k ? 'bad' : '';
      return `<button class="rd-o ${c}" ${on({ k: 'ANS', a: k }, open && !mine)}>${esc(t)}</button>`;
    }).join('');
    return {
      cls: open ? (mine ? '' : 'my') : s.win === s.me ? 'win' : s.win ? 'lose' : '',
      text: !open ? (s.win === s.me ? 'נכון! הנקודה שלך' : s.win ? `${n.opp} ענה נכון ראשון` : 'אף אחד לא זכה בנקודה')
        : mine ? (mine.a === ok ? 'נכון! בודקים מי היה מהיר יותר...' : 'טעות — ננעלת לחידה הזו') : theirs && theirs.a !== ok ? `${n.opp} טעה! ההזדמנות שלך` : 'מי עונה ראשון?',
      html: `${score}<div class="fd-card"><div class="rd-q">${esc(RIDDLES[s.q[s.i]][0])}</div>
        ${open ? `<div class="rd-t"><i style="animation-duration:${LIMIT}ms;animation-delay:-${Math.round(clock() - s.shown)}ms"></i></div>` : ''}
        <div class="rd">${opts}</div>${open ? '' : `<p class="rd-e">💡 ${esc(RIDDLES[s.q[s.i]][2])}</p>`}</div>`
    };
  }
};
