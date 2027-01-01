import { between } from '../../shared/bot';
import { clock, on, pips, type Base, type Engine, type Result } from '../../shared/session';

const TARGET = 3; // best of 5
const FOUL = -1, TIMEOUT = -2;
interface S extends Base {
  ready: Record<number, boolean>;
  phase: 'ready' | 'wait' | 'go' | 'done' | 'show';
  r: number;
  delay: number;
  green: number;
  ms: Record<number, number | null>;
  last: Result;
  pts: Record<number, number>;
}

const result = (s: S): Result => (s.pts[1] >= TARGET ? 1 : s.pts[2] >= TARGET ? 2 : 0);
function begin(s: S, r: number, delay: number) {
  Object.assign(s, { phase: 'wait', r, delay, ms: { 1: null, 2: null }, last: 0 });
}
function hostRound(s: S) {
  const d = 1500 + Math.floor(Math.random() * 3001);
  begin(s, s.r + 1, d);
  return [{ k: 'ROUND', r: s.r, d }];
}
function settle(s: S) {
  const a = s.ms[1], b = s.ms[2];
  if (a === null || b === null) return;
  // Only locally measured times are compared, so BLE latency cannot decide a round
  s.last = a < 0 && b < 0 ? 3 : a < 0 ? 2 : b < 0 ? 1 : a === b ? 3 : a < b ? 1 : 2;
  if (s.last !== 3) s.pts[s.last]++;
  s.phase = 'show';
}
function finish(s: S, ms: number) {
  s.ms[s.me] = ms;
  s.phase = 'done';
  settle(s);
  return [{ k: 'MS', r: s.r, ms }];
}

export const reflexDuel: Engine<S> = {
  id: 'reflex_duel',
  title: 'תגובה מהירה',
  init: (b) => ({ ...b, ready: { 1: false, 2: false }, phase: 'ready', r: 0, delay: 0, green: 0, ms: { 1: null, 2: null }, last: 0, pts: { 1: 0, 2: 0 } }),
  act(s, a) {
    if (a.k === 'READY' && s.phase === 'ready' && !s.ready[s.me]) {
      s.ready[s.me] = true;
      return [{ k: 'READY' }, ...(s.me === 1 && s.ready[2] ? hostRound(s) : [])];
    }
    if (a.k === 'GREEN' && s.phase === 'wait') {
      s.phase = 'go';
      s.green = clock();
    } else if (a.k === 'TAP') {
      if (s.phase === 'wait') return finish(s, FOUL);
      if (s.phase === 'go') return finish(s, Math.round(clock() - s.green));
    } else if (a.k === 'LATE' && s.phase === 'go') return finish(s, TIMEOUT);
    else if (a.k === 'NEXT' && s.phase === 'show' && s.me === 1 && !result(s)) return hostRound(s);
  },
  recv(s, p) {
    if (p.k === 'READY') {
      s.ready[s.opp] = true;
      if (s.me === 1 && s.ready[1] && s.phase === 'ready') return hostRound(s);
    } else if (p.k === 'ROUND') {
      if (s.me === 2 && p.r === s.r + 1 && p.d >= 1000 && p.d <= 6000) begin(s, p.r, p.d);
    } else if (p.k === 'MS' && p.r === s.r && Number.isInteger(p.ms) && s.ms[s.opp] === null) {
      s.ms[s.opp] = p.ms;
      settle(s);
    }
  },
  timer(s) {
    if (s.phase === 'wait') return { key: 'g' + s.r, ms: s.delay, a: { k: 'GREEN' } };
    if (s.phase === 'go') return { key: 't' + s.r, ms: 4000, a: { k: 'LATE' } };
    if (s.phase === 'show' && s.me === 1 && !result(s)) return { key: 'n' + s.r, ms: 2600, a: { k: 'NEXT' } };
    return null;
  },
  result,
  botDelay: (s) => (s.phase === 'ready' && !s.ready[s.me] ? 400 : s.phase === 'go' ? between(240, 480) : null),
  bot: (s) => ({ k: s.phase === 'ready' ? 'READY' : 'TAP' }),
  view(s, n) {
    const won = result(s);
    const t = (ms: number | null) => (ms === null ? '...' : ms === FOUL ? 'מוקדם מדי!' : ms === TIMEOUT ? 'לא לחץ' : `${ms}ms`);
    const pad: Record<S['phase'], [string, string]> = {
      ready: ['', ''],
      wait: ['red', 'חכה לירוק...'],
      go: ['green', 'לחץ!'],
      done: ['', `${t(s.ms[s.me])}<small>ממתין לתוצאת היריב</small>`],
      show: ['', `<div class="rx-t"><span class="p${s.me}">אתה<b>${t(s.ms[s.me])}</b></span><span class="p${s.opp}">יריב<b>${t(s.ms[s.opp])}</b></span></div>`]
    };
    const live = s.phase === 'wait' || s.phase === 'go';
    return {
      cls: won ? (won === s.me ? 'win' : 'lose') : s.phase === 'show' ? (s.last === s.me ? 'win' : s.last === 3 ? '' : 'lose') : 'my',
      text: won ? (won === s.me ? '🏆 ניצחת את הדו-קרב!' : `${n.opp} ניצח את הדו-קרב`)
        : s.phase === 'ready' ? (s.ready[s.me] ? `ממתין ל${n.opp}...` : 'ברגע שהמסך ירוק — לחץ!')
        : s.phase === 'show' ? (s.last === 3 ? 'אין מנצח בסיבוב — משחקים שוב' : s.last === s.me ? 'הסיבוב שלך!' : `הסיבוב של ${n.opp}`) : `סיבוב ${s.r}`,
      html: `<div class="fd-score"><span class="p${s.me}">${pips(s.pts[s.me], TARGET)}</span><span>ראשון ל-${TARGET}</span><span class="p${s.opp}">${pips(s.pts[s.opp], TARGET)}</span></div>
        ${s.phase === 'ready' ? `<button class="fd-btn" ${on({ k: 'READY' }, !s.ready[s.me])}>${s.ready[s.me] ? 'ממתין ליריב...' : 'אני מוכן'}</button><p class="fd-note">לחיצה לפני הירוק פוסלת אותך בסיבוב.</p>`
          : `<button class="rx ${pad[s.phase][0]}" data-now ${on({ k: 'TAP' }, live)}>${pad[s.phase][1]}</button>`}`
    };
  }
};
