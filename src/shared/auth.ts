/** Room pairing: 4-digit code + manual approval on both phones. Shared by the app and the Bluefy page. */
import type { Msg } from './session';

export type AuthType = 'AUTH_REQUEST' | 'AUTH_APPROVE' | 'AUTH_REJECT' | 'AUTH_OK' | 'AUTH_FAIL';
export const MAX_CODE_TRIES = 4;
const REQUEST_TIMEOUT_MS = 15000;

const cleanName = (v: any) => String(v ?? '').trim().slice(0, 16) || 'יריב';

export function randomDigits(): string {
  return String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
}
export function randomNonce(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => abc[b % abc.length]).join('');
}

export interface HostAuthIO {
  send(type: AuthType, payload: Msg): Promise<void>;
  /** Drop the current peer; the room stays open */
  kick(): Promise<void>;
  /** Stop advertising and accept only the current peer */
  lock(): Promise<void>;
  changed(): void;
}

export class HostAuth {
  phase: 'open' | 'kicking' | 'ask' | 'wait' | 'locked' | 'closed' = 'open';
  readonly roomNonce = randomNonce();
  peerName = '';
  fails = 0;
  private timer: any = null;

  constructor(readonly roomCode: string, private hostName: string, private io: HostAuthIO) {}

  /** A phone connected but has not proved anything yet */
  peerConnected() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.phase === 'open') void this.kick();
    }, REQUEST_TIMEOUT_MS);
  }

  peerLeft() {
    clearTimeout(this.timer);
    if (this.phase === 'ask' || this.phase === 'wait') {
      this.phase = 'open';
      this.io.changed();
    }
  }

  async receive(type: string, p: Msg = {}) {
    if (type === 'AUTH_REQUEST' && this.phase === 'open') {
      clearTimeout(this.timer);
      if (String(p.code) !== this.roomCode) {
        this.fails++;
        await this.kick('AUTH_FAIL', { left: Math.max(0, MAX_CODE_TRIES - this.fails) });
        return;
      }
      this.peerName = cleanName(p.name);
      this.phase = 'ask';
      this.io.changed();
    } else if (type === 'AUTH_OK' && this.phase === 'wait') {
      if (p.nonce !== this.roomNonce) {
        await this.kick('AUTH_FAIL', {});
        return;
      }
      this.phase = 'locked'; // set before awaiting: the guest's next packet may already be a game packet
      this.io.changed();
      await this.io.lock().catch(() => {});
    } else if (type === 'AUTH_REJECT' && (this.phase === 'ask' || this.phase === 'wait')) {
      await this.kick();
    }
  }

  async approve() {
    if (this.phase !== 'ask') return;
    this.phase = 'wait';
    this.io.changed();
    await this.io.send('AUTH_APPROVE', { hostName: this.hostName, nonce: this.roomNonce }).catch(() => {});
  }

  async reject() {
    if (this.phase === 'ask' || this.phase === 'wait') await this.kick('AUTH_REJECT', {});
  }

  dispose() {
    clearTimeout(this.timer);
    this.phase = 'closed';
  }

  private async kick(type?: AuthType, payload: Msg = {}) {
    clearTimeout(this.timer);
    this.phase = 'kicking';
    this.io.changed();
    if (type) {
      await this.io.send(type, payload).catch(() => {});
      await new Promise((r) => setTimeout(r, 300)); // let the radio deliver it before the link drops
    }
    await this.io.kick().catch(() => {});
    if (this.phase !== 'kicking') return; // disposed meanwhile
    this.phase = this.fails >= MAX_CODE_TRIES ? 'closed' : 'open';
    this.io.changed();
  }
}

export interface GuestAuthIO {
  connect(): Promise<void>;
  send(type: AuthType, payload: Msg): Promise<void>;
  drop(): Promise<void>;
  changed(): void;
}

export class GuestAuth {
  phase: 'code' | 'connecting' | 'waiting' | 'confirm' | 'in' | 'ended' = 'code';
  code = '';
  hostName = '';
  error = '';
  private nonce = '';

  constructor(private name: string, private io: GuestAuthIO) {}

  async submit(code: string) {
    if (this.phase !== 'code') return;
    this.code = code.replace(/\D/g, '');
    if (this.code.length !== 4) return this.back('הקלד קוד בן 4 ספרות.');
    this.error = '';
    this.phase = 'connecting';
    this.io.changed();
    try {
      await this.io.connect();
      if ((this.phase as string) !== 'connecting') return;
      this.phase = 'waiting';
      this.io.changed();
      await this.io.send('AUTH_REQUEST', { name: this.name, code: this.code });
    } catch (err: any) {
      if ((this.phase as string) === 'ended') return;
      this.back('החיבור לחדר נכשל: ' + (err?.message || err));
      await this.io.drop().catch(() => {});
    }
  }

  async receive(type: string, p: Msg = {}) {
    if (type === 'AUTH_APPROVE' && this.phase === 'waiting') {
      this.hostName = cleanName(p.hostName);
      this.nonce = String(p.nonce ?? '');
      this.phase = 'confirm';
      this.io.changed();
    } else if (type === 'AUTH_FAIL' && this.phase !== 'ended') {
      this.back(p.left === 0 ? 'יותר מדי קודים שגויים. החדר נסגר — בקש מהמארח לפתוח חדר חדש.'
        : typeof p.left === 'number' ? `קוד שגוי. נותרו ${p.left} ניסיונות.` : 'האימות נכשל. נסה שוב.');
      await this.io.drop().catch(() => {});
    } else if (type === 'AUTH_REJECT' && this.phase !== 'ended') {
      this.back('המארח דחה את הבקשה.');
      await this.io.drop().catch(() => {});
    }
  }

  async accept() {
    if (this.phase !== 'confirm') return;
    this.phase = 'in';
    this.io.changed();
    await this.io.send('AUTH_OK', { nonce: this.nonce }).catch(() => {});
  }

  async cancel() {
    const talking = this.phase === 'waiting' || this.phase === 'confirm';
    this.phase = 'ended';
    this.io.changed();
    if (talking) await this.io.send('AUTH_REJECT', {}).catch(() => {});
    await this.io.drop().catch(() => {});
  }

  /** The link dropped on its own */
  lost() {
    if (this.phase === 'connecting' || this.phase === 'waiting' || this.phase === 'confirm') {
      this.back('החיבור נותק, או שהחדר תפוס. נסה שוב.');
    }
  }

  private back(error: string) {
    this.error = error;
    this.phase = 'code';
    this.io.changed();
  }
}
