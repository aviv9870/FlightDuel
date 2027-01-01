import { GameSession, type Engine } from './session';

/**
 * Solo mode. The bot is a complete second player: it runs its own GameSession as the guest and talks to the
 * human's session with the same packets as a real phone, so it sees only what a real opponent would see.
 */
export class SoloDuel {
  readonly session: GameSession;
  private readonly bot: GameSession;
  private live = false;
  private thinking: any = null;
  private round = 0;

  constructor(private engine: Engine, changed: () => void) {
    const post = (to: () => GameSession) => (type: string, payload: any) => {
      const copy = JSON.parse(JSON.stringify(payload));
      setTimeout(() => this.live && to().receive(type, copy), 0);
    };
    this.session = new GameSession(engine, 1, post(() => this.bot), changed);
    this.bot = new GameSession(engine, 2, post(() => this.session), () => this.think());
  }

  open() {
    this.live = true;
    this.bot.open();
    this.session.open();
  }

  close() {
    this.live = false;
    clearTimeout(this.thinking);
    this.thinking = null;
    this.bot.close();
    this.session.close();
  }

  private think() {
    const s = this.bot.s;
    const ms = this.bot.result || !this.engine.botDelay ? null : this.engine.botDelay(s);
    if (ms === null || this.round !== this.bot.round) {
      clearTimeout(this.thinking);
      this.thinking = null;
      this.round = this.bot.round;
    }
    if (ms === null || this.thinking !== null || !this.live) return;
    this.thinking = setTimeout(() => {
      this.thinking = null;
      const a = this.live && !this.bot.result && this.engine.bot?.(this.bot.s);
      if (a) this.bot.act(a);
    }, ms);
  }
}

export const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
export const between = (a: number, b: number) => a + Math.random() * (b - a);
