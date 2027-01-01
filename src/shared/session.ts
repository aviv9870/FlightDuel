/** Game runtime: each phone keeps its own copy of the state and exchanges small packets. */
export type Player = 1 | 2; // 1 = host, 2 = guest
export type Msg = Record<string, any>;
export type Result = 0 | 1 | 2 | 3; // 0 = running, 3 = draw

export interface Base {
  me: Player;
  opp: Player;
  starter: Player;
}

export interface Names {
  me: string;
  opp: string;
}

export interface View {
  cls: '' | 'my' | 'win' | 'lose';
  text: string; // plain text, escaped by renderGame
  html: string;
}

/** act / recv mutate the state and return the packets to send. Illegal input must be ignored. */
export interface Engine<S extends Base = any> {
  id: string;
  title: string;
  init(base: Base): S;
  start?(s: S): Msg[];
  act(s: S, a: Msg): Msg[] | void;
  recv(s: S, p: Msg): Msg[] | void;
  timer?(s: S): { key: string; ms: number; a: Msg } | null;
  result(s: S): Result;
  /** HTML view for DuelGame; games with their own React component leave it out */
  view?(s: S, names: Names): View;
  /** Solo mode: how long the bot thinks before acting, null = nothing to do now. It decides only when the time is up. */
  botDelay?(s: S): number | null;
  bot?(s: S): Msg | null;
}

export const other = (p: Player): Player => (p === 1 ? 2 : 1);
export const isIdx = (v: any, size: number): v is number => Number.isInteger(v) && v >= 0 && v < size;
export const clock = () => performance.now();
export const esc = (s: any) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Attributes of a clickable element; the UI shell delegates the click to session.act */
export const on = (a: Msg, enabled = true) => `data-a="${esc(JSON.stringify(a))}"${enabled ? '' : ' disabled'}`;
export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pips = (n: number, of: number) => '●'.repeat(Math.min(n, of)) + '○'.repeat(Math.max(0, of - n));

export class GameSession {
  s: Base;
  round = 1;
  wins = { me: 0, opp: 0 };
  private counted = false;
  private timerKey = '';
  private timerId: any = null;

  constructor(
    readonly engine: Engine,
    readonly me: Player,
    private send: (type: 'GAME_ACTION' | 'REMATCH', payload: Msg) => void,
    private changed: () => void
  ) {
    this.s = this.fresh();
  }

  private fresh(): Base {
    return this.engine.init({ me: this.me, opp: other(this.me), starter: this.round % 2 ? 1 : 2 });
  }

  open() {
    this.emit(this.engine.start?.(this.s));
    this.after();
  }

  close() {
    clearTimeout(this.timerId);
    this.timerKey = '';
  }

  get result(): Result {
    return this.engine.result(this.s);
  }

  act(a: Msg) {
    this.emit(this.engine.act(this.s, a));
    this.after();
  }

  receive(type: string, p: Msg | undefined) {
    if (!p) return;
    // The round number makes simultaneous rematch taps harmless and drops packets of a finished round
    if (type === 'REMATCH' && p.n === this.round + 1) this.restart();
    else if (type === 'GAME_ACTION' && p.game === this.engine.id && p.n === this.round) {
      this.emit(this.engine.recv(this.s, p));
      this.after();
    }
  }

  rematch() {
    if (!this.result) return;
    this.send('REMATCH', { n: this.round + 1 });
    this.restart();
  }

  private restart() {
    this.close();
    this.round++;
    this.counted = false;
    this.s = this.fresh();
    this.open();
  }

  private emit(msgs: Msg[] | void) {
    for (const m of msgs || []) this.send('GAME_ACTION', { game: this.engine.id, n: this.round, ...m });
  }

  private after() {
    const r = this.result;
    if (r && !this.counted) {
      this.counted = true;
      if (r === this.me) this.wins.me++;
      else if (r !== 3) this.wins.opp++;
    }
    const t = this.engine.timer?.(this.s) || null;
    if ((t?.key || '') !== this.timerKey) {
      clearTimeout(this.timerId);
      this.timerKey = t?.key || '';
      if (t) {
        this.timerId = setTimeout(() => {
          this.timerKey = '';
          this.act(t.a);
        }, t.ms);
      }
    }
    this.changed();
  }
}

/** Full screen of a running game. Buttons carry data-a; "exit", "help" and "rematch" are handled by the shell. */
export function renderGame(g: GameSession, names: Names): string {
  const v = g.engine.view!(g.s as any, names);
  return `<div class="fd-game">
    <div class="fd-top"><span class="fd-nav"><button class="fd-btn2" data-a="exit">→ לובי</button><button class="fd-help" data-a="help" aria-label="איך משחקים">?</button></span><b>${esc(g.engine.title)}</b><span class="fd-pill">${g.wins.me} - ${g.wins.opp}</span></div>
    <div class="fd-banner ${v.cls}">${esc(v.text)}</div>
    ${v.html}
    ${g.result ? '<button class="fd-btn" data-a="rematch">🔄 סיבוב חוזר</button>' : ''}
  </div>`;
}

/** Routes a tap inside renderGame's markup. Reaction taps (data-now) fire on pointerdown, the rest on click. */
export function routeTap(ev: Event, g: GameSession, exit: () => void, help: () => void) {
  const el = (ev.target as Element | null)?.closest?.('[data-a]');
  if (!el || el.hasAttribute('disabled') || (ev.type === 'pointerdown') !== el.hasAttribute('data-now')) return;
  const a = el.getAttribute('data-a')!;
  if (a === 'exit') exit();
  else if (a === 'help') help();
  else if (a === 'rematch') g.rematch();
  else g.act(JSON.parse(a));
}
