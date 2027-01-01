import { between, pick } from '../../shared/bot';
import { isIdx, on, other, type Base, type Engine, type Msg, type Player, type Result } from '../../shared/session';

const LEN = 4, COLORS = 6, MAX = 10;
interface Row { g: number[]; b: number; h: number }
interface S extends Base {
  secret: number[] | null;
  oppSet: boolean;
  draft: number[];
  pending: number[] | null;
  mine: Row[]; // my guesses at the opponent's code
  theirs: Row[];
  oppCode: number[] | null;
}

/** b = right colour in the right place, h = right colour elsewhere */
export function feedback(secret: number[], guess: number[]) {
  let b = 0, common = 0;
  for (let i = 0; i < LEN; i++) if (secret[i] === guess[i]) b++;
  for (let c = 0; c < COLORS; c++) common += Math.min(secret.filter((x) => x === c).length, guess.filter((x) => x === c).length);
  return { b, h: common - b };
}
const isCode = (v: any): v is number[] => Array.isArray(v) && v.length === LEN && v.every((c) => isIdx(c, COLORS));
const cracked = (rows: Row[]) => rows.some((r) => r.b === LEN);
/** Both players always get the same number of guesses */
const turn = (s: S): Player => (s.mine.length === s.theirs.length ? s.starter : other(s.starter));
const result = (s: S): Result => {
  if (s.mine.length !== s.theirs.length) return 0;
  const a = cracked(s.mine), b = cracked(s.theirs);
  if (a || b) return a && b ? 3 : a ? s.me : s.opp;
  return s.mine.length >= MAX ? 3 : 0;
};
const withReveal = (s: S, msgs: Msg[]) => (result(s) ? [...msgs, { k: 'CODE', c: s.secret }] : msgs);

export const mastermind: Engine<S> = {
  id: 'mastermind',
  title: 'בול פגיעה',
  init: (b) => ({ ...b, secret: null, oppSet: false, draft: [], pending: null, mine: [], theirs: [], oppCode: null }),
  act(s, a) {
    if (result(s)) return;
    if (a.k === 'ADD' && isIdx(a.c, COLORS) && s.draft.length < LEN) s.draft.push(a.c);
    else if (a.k === 'DEL') s.draft.pop();
    else if (a.k === 'RND' && !s.secret) s.draft = Array.from({ length: LEN }, () => Math.floor(Math.random() * COLORS));
    else if (a.k === 'GO' && s.draft.length === LEN) {
      if (!s.secret) {
        s.secret = s.draft;
        s.draft = [];
        return [{ k: 'SET' }];
      }
      if (!s.oppSet || s.pending || turn(s) !== s.me) return;
      s.pending = s.draft;
      s.draft = [];
      return [{ k: 'G', g: s.pending }];
    }
  },
  recv(s, p) {
    if (p.k === 'SET') s.oppSet = true;
    else if (p.k === 'G' && s.secret && isCode(p.g) && turn(s) === s.opp && !result(s)) {
      const f = feedback(s.secret, p.g);
      s.theirs.push({ g: p.g, ...f });
      return withReveal(s, [{ k: 'FB', ...f }]);
    } else if (p.k === 'FB' && s.pending && isIdx(p.b, LEN + 1) && isIdx(p.h, LEN + 1)) {
      s.mine.push({ g: s.pending, b: p.b, h: p.h });
      s.pending = null;
      return withReveal(s, []);
    } else if (p.k === 'CODE' && isCode(p.c)) s.oppCode = p.c;
  },
  result,
  botDelay: (s) => (!s.secret ? 600 : s.draft.length === LEN ? 250 : s.oppSet && !s.pending && turn(s) === s.me ? between(900, 1500) : null),
  bot(s) {
    if (s.draft.length === LEN) return { k: 'GO' };
    if (!s.secret) return { k: 'RND' };
    // Any code that fits the clues so far; sometimes it overlooks the newest clue
    const clues = Math.random() < 0.3 ? s.mine.slice(0, -1) : s.mine;
    const fits: number[][] = [];
    for (let x = 0; x < COLORS ** LEN; x++) {
      const g = Array.from({ length: LEN }, (_, i) => Math.floor(x / COLORS ** i) % COLORS);
      if (!s.mine.some((r) => r.g.join() === g.join()) && clues.every((r) => { const f = feedback(g, r.g); return f.b === r.b && f.h === r.h; })) fits.push(g);
    }
    s.draft = [...pick(fits)];
    return { k: 'GO' };
  },
  view(s, n) {
    const won = result(s);
    const peg = (c: number | undefined) => (c === undefined ? '<i class="ms-p"></i>' : `<i class="ms-p c${c}">${c + 1}</i>`);
    const code = (c: number[]) => Array.from({ length: LEN }, (_, i) => peg(c[i])).join('');
    const rows = (list: Row[]) => list.map((r) => `<div class="ms-r"><div>${code(r.g)}</div><span><b class="bul">${r.b}</b><b class="hit">${r.h}</b></span></div>`).join('') || '<p class="fd-note">עוד אין ניחושים</p>';
    const myTurn = !!s.secret && s.oppSet && !s.pending && turn(s) === s.me && !won;
    const lastChance = myTurn && cracked(s.theirs);
    return {
      cls: won ? (won === s.me ? 'win' : won === 3 ? '' : 'lose') : !s.secret || myTurn ? 'my' : '',
      text: won === 3 ? (cracked(s.mine) ? 'תיקו! שניכם פיצחתם באותו סיבוב' : `תיקו! אף אחד לא פיצח ב-${MAX} ניחושים`) : won ? (won === s.me ? '🏆 פיצחת את הקוד!' : `${n.opp} פיצח את הקוד שלך`)
        : !s.secret ? 'בחר קוד סודי של 4 צבעים' : !s.oppSet ? `ממתין ש${n.opp} יבחר קוד...` : lastChance ? `${n.opp} פיצח! ניחוש אחרון שלך` : myTurn ? 'תורך לנחש' : `תור ${n.opp}...`,
      html: `${won ? '' : `<div class="fd-card"><div class="ms-d">${code(s.draft)}</div>
          <div class="ms-k">${Array.from({ length: COLORS }, (_, c) => `<button class="ms-p c${c}" aria-label="צבע ${c + 1}" ${on({ k: 'ADD', c }, (!s.secret || myTurn) && s.draft.length < LEN)}>${c + 1}</button>`).join('')}</div>
          <div class="fd-row"><button class="fd-btn" ${on({ k: 'GO' }, s.draft.length === LEN && (!s.secret || myTurn))}>${s.secret ? 'נחש' : 'קבע קוד סודי'}</button>
          ${s.secret ? '' : `<button class="fd-btn2 big" ${on({ k: 'RND' })}>🎲</button>`}<button class="fd-btn2 big" aria-label="מחק" ${on({ k: 'DEL' }, s.draft.length > 0)}>⌫</button></div></div>`}
        ${s.oppCode ? `<div class="fd-card ms-r"><b>הקוד של היריב</b><div>${code(s.oppCode)}</div></div>` : ''}
        ${s.secret ? `<div class="fd-card"><div class="bj-h"><b>הניחושים שלך</b><small><b class="bul">בול</b> <b class="hit">פגיעה</b></small></div>${rows(s.mine)}</div>
        <div class="fd-card"><div class="bj-h"><b>הניחושים של היריב</b><div class="ms-s">${code(s.secret)}</div></div>${rows(s.theirs)}</div>`
          : '<p class="fd-note"><b class="bul">בול</b> = צבע במקום הנכון · <b class="hit">פגיעה</b> = צבע נכון במקום אחר. מותר לחזור על צבע.</p>'}`
    };
  }
};
