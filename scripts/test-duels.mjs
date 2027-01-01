/** Plays complete random matches host vs. guest over a delayed in-order link, plus the pairing flow. */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const real = globalThis.setTimeout;
globalThis.setTimeout = (f, ms = 0) => real(f, ms / 40); // game pauses run 40x faster
const js = buildSync({
  stdin: { contents: "export * from './src/shared/index.ts'; export { RIDDLES } from './src/shared/riddles.ts'; export { feedback } from './src/games/duels/mastermind.ts'; export { handTotal } from './src/games/duels/blackjackDuel.ts';", resolveDir: '.' },
  bundle: true, write: false, format: 'esm'
}).outputFiles[0].text;
const FD = await import('data:text/javascript,' + encodeURIComponent(js));
const sleep = (ms) => new Promise((r) => real(r, ms));

/** In-order JSON link with random latency; returns the largest packet seen */
function link() {
  const l = { max: 0, chain: [Promise.resolve(), Promise.resolve()] };
  l.to = (dir, deliver) => async (type, payload) => {
    const json = JSON.stringify({ type, payload, seq: 999, ts: Date.now() });
    l.max = Math.max(l.max, Buffer.byteLength(json));
    l.chain[dir] = l.chain[dir].then(() => sleep(Math.random() * 2)).then(() => { const p = JSON.parse(json); return void deliver(p.type, p.payload); });
  };
  return l;
}

const buttons = (g) => [...FD.renderGame(g, { me: '<b>x', opp: 'y' }).matchAll(/data-a="([^"]*)"( disabled)?/g)]
  .filter((m) => !m[2]).map((m) => m[1].replace(/&quot;/g, '"')).filter((a) => a !== 'exit' && a !== 'rematch').map((a) => JSON.parse(a));

/** What both phones must agree on */
const shared = {
  ultimate_ttt: (s) => [s.cells, s.subs, s.next, s.won],
  dots_boxes: (s) => [s.h, s.v, s.box, s.turn],
  memory_duel: (s) => [s.order, s.own],
  blackjack_duel: (s) => [s.pts, s.r, s.me === 1 ? [s.mine, s.theirs] : [s.theirs, s.mine]],
  reflex_duel: (s) => [s.pts, s.r, s.ms],
  riddle_rush: (s) => [s.pts, s.q, s.i],
  mastermind: (s) => (s.me === 1 ? [s.mine, s.theirs, s.secret, s.oppCode] : [s.theirs, s.mine, s.oppCode, s.secret])
};

async function match(id) {
  const l = link();
  let h, g;
  h = new FD.GameSession(FD.ENGINES[id], 1, l.to(0, (t, p) => g.receive(t, p)), () => {});
  g = new FD.GameSession(FD.ENGINES[id], 2, l.to(1, (t, p) => h.receive(t, p)), () => {});
  h.open(); g.open();
  const results = [];
  for (let round = 1; round <= 4; round++) {
    const t0 = Date.now();
    while (!(h.result && g.result)) {
      assert(Date.now() - t0 < 20000, `${id} round ${round} got stuck`);
      for (const x of [h, g]) {
        const list = buttons(x);
        const p = x.s.phase === 'wait' ? 0.01 : 0.6; // a reflex player rarely jumps the gun
        // sometimes guess the real code, so cracking, the last chance and draws are all exercised
        const code = (x === h ? g : h).s.secret;
        if (id === 'mastermind' && code && x.s.secret && !x.s.draft.length && Math.random() < 0.02) x.s.draft = [...code];
        if (list.length && Math.random() < p) x.act(list[Math.floor(Math.random() * list.length)]);
      }
      await sleep(Math.random() * 2);
    }
    await sleep(15);
    assert.equal(h.result, g.result, id);
    assert.deepEqual(shared[id](h.s), shared[id](g.s), id);
    assert.deepEqual([h.wins.me, h.wins.opp], [g.wins.opp, g.wins.me], id);
    results.push(h.result);
    // rematch from host, from guest, then both at the same instant
    if (round !== 2) h.rematch();
    if (round !== 1) g.rematch();
    await sleep(10);
    assert.equal(h.round, round + 1); assert.equal(g.round, round + 1);
  }
  h.close(); g.close();
  assert(l.max <= 180, `${id} packet of ${l.max} bytes`);
  return `${id}: results ${results.join('')}, largest packet ${l.max} bytes`;
}

async function pairing() {
  const make = (code = '1234') => {
    const l = link(), log = { kicks: 0, locks: 0, drops: 0 };
    let h, g;
    h = new FD.HostAuth(code, 'נועה', { send: l.to(0, (t, p) => g.receive(t, p)), kick: async () => { log.kicks++; h.peerLeft(); }, lock: async () => { log.locks++; }, changed() {} });
    const guest = () => (g = new FD.GuestAuth('יואב', { connect: async () => h.peerConnected(), send: l.to(1, (t, p) => h.receive(t, p)), drop: async () => { log.drops++; }, changed() {} }));
    guest();
    return { h, get g() { return g; }, guest, log };
  };
  const wait = () => sleep(25);

  let x = make(); // happy path
  await x.g.submit('1234'); await wait();
  assert.equal(x.h.phase, 'ask'); assert.equal(x.h.peerName, 'יואב'); assert.equal(x.g.phase, 'waiting');
  await x.h.receive('AUTH_OK', { nonce: x.h.roomNonce }); assert.equal(x.h.phase, 'ask', 'AUTH_OK before approval must not open the room');
  await x.h.approve(); await wait();
  assert.equal(x.g.phase, 'confirm'); assert.equal(x.g.hostName, 'נועה'); assert.equal(x.log.locks, 0);
  await x.g.accept(); await wait();
  assert.equal(x.h.phase, 'locked'); assert.equal(x.g.phase, 'in'); assert.equal(x.log.locks, 1);
  await x.h.receive('AUTH_REQUEST', { name: 'z', code: '1234' }); assert.equal(x.h.phase, 'locked');

  x = make(); // 4 wrong codes close the room
  for (let i = 1; i <= 4; i++) {
    await x.g.submit('000' + i); await wait();
    assert.equal(x.h.fails, i); assert.equal(x.g.phase, 'code'); assert.match(x.g.error, i < 4 ? new RegExp(`נותרו ${4 - i}`) : /נסגר/);
    assert.equal(x.h.phase, i < 4 ? 'open' : 'closed');
  }
  await x.g.submit('1234'); await wait(); assert.equal(x.h.phase, 'closed');

  x = make(); // host rejects, guest may try again
  await x.g.submit('1234'); await wait(); await x.h.reject(); await wait();
  assert.equal(x.h.phase, 'open'); assert.match(x.g.error, /דחה/); assert.equal(x.log.kicks, 1);
  await x.g.submit('1234'); await wait(); await x.h.approve(); await wait(); // guest cancels at the last step
  await x.g.cancel(); await wait(); assert.equal(x.h.phase, 'open'); assert.equal(x.g.phase, 'ended');

  x = make(); // wrong nonce
  await x.g.submit('1234'); await wait(); await x.h.approve(); await x.h.receive('AUTH_OK', { nonce: 'XXXXXX' });
  assert.equal(x.h.phase, 'open'); assert.equal(x.log.locks, 0);
  x = make(); // silent peer is dropped
  x.h.peerConnected(); await sleep(420); assert.equal(x.log.kicks, 1); assert.equal(x.h.phase, 'open');
  return 'pairing: ok';
}

assert.equal(FD.RIDDLES.length, 50);
for (const [q, o, e] of FD.RIDDLES) assert(q && e && o.length === 4 && new Set(o).size === 4, q);
assert.equal(new Set(FD.RIDDLES.map((r) => r[0])).size, 50);
assert.deepEqual(FD.feedback([0, 0, 1, 2], [0, 1, 0, 0]), { b: 1, h: 2 });
assert.deepEqual(FD.feedback([5, 5, 5, 5], [5, 5, 5, 5]), { b: 4, h: 0 });
assert.equal(FD.handTotal([0, 13, 8]), 21); // A + A + 9
assert.equal(FD.handTotal([0, 12]), 21);
assert.equal(FD.handTotal([12, 11, 1]), 22);

for (const line of await Promise.all([pairing(), ...Object.keys(FD.ENGINES).flatMap((id) => [match(id), match(id), match(id)])])) console.log(line);
process.exit(0);
