/** Plays complete random matches host vs. guest over a delayed in-order link and against every bot, plus the pairing flow. */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const real = globalThis.setTimeout;
globalThis.setTimeout = (f, ms = 0) => real(f, ms / 40); // game pauses run 40x faster
const js = buildSync({
  stdin: { contents: `export * from './src/shared/session.ts';
    export * from './src/shared/auth.ts';
    export * from './src/shared/catalog.ts';
    export { SoloDuel } from './src/shared/bot.ts';
    export { connect4Bot, battleshipBot } from './src/games/soloBots.ts';
    export { checkWinner, createBoard } from './src/games/Connect4Game.tsx';
    export * as taki from './src/games/duels/taki.ts';
    export * as poker from './src/games/duels/poker.ts';
    export * as chess from './src/games/duels/chess.ts';
    export * as checkers from './src/games/duels/checkers.ts';
    export * as ttt from './src/games/duels/ticTacToe.ts';
    export * as who from './src/games/duels/guessWho.ts';
    export { couplesQuiz } from './src/games/duels/couplesQuiz.ts';
    export { RIDDLES } from './src/shared/riddles.ts';
    export { feedback } from './src/games/duels/mastermind.ts';
    export { handTotal } from './src/games/duels/blackjackDuel.ts';`, resolveDir: '.' },
  bundle: true, write: false, format: 'esm', jsx: 'automatic', platform: 'neutral', mainFields: ['module', 'main'], define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'var document;' }
}).outputFiles[0].text;
const FD = await import('data:text/javascript,' + encodeURIComponent(js));
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const engines = { ...FD.ENGINES, taki: FD.taki.taki, poker: FD.poker.poker, chess: FD.chess.chess, checkers: FD.checkers.checkers, tictactoe: FD.ttt.ticTacToe, guess_who: FD.who.guessWho, couples_quiz: FD.couplesQuiz };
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

/** Legal taps of the games drawn by React components */
const choices = {
  taki: (s) => (s.turn !== s.me || s.wait || s.top < 0 ? [] : [...s.hands[s.me].filter((c) => FD.taki.playable(s, c)).map((c) => ({ k: 'PLAY', c, col: pick([0, 1, 2, 3]) })), { k: s.open ? 'CLOSE' : 'DRAW' }]),
  poker: (s) => (s.over ? [{ k: 'NEXT' }] : s.turn !== s.me ? [] : [{ k: 'CALL' }, { k: 'CALL' }, { k: 'FOLD' }, { k: 'RAISE', r: 50 }, { k: 'RAISE', r: 100 }, { k: 'RAISE', r: FD.poker.options(s, s.me).max }]),
  chess: (s) => (s.mins === null ? [{ k: 'TIME', m: pick([0, 10]) }] : FD.chess.toMove(s) !== s.me ? [] : FD.chess.moves(s.pos).map((m) => ({ from: FD.chess.sqName(m.f), to: FD.chess.sqName(m.t), ...(m.p ? { promo: pick(['q', 'n']) } : {}) })).concat(Math.random() < 0.01 ? { k: 'RESIGN' } : [])),
  checkers: (s) => (s.turn !== s.me ? [] : FD.checkers.steps(s).map((m) => ({ f: m.f, t: m.t }))),
  tictactoe: (s) => (!s.mode ? [{ k: 'MODE', m: pick(['classic', 'infinity']) }] : s.turn !== s.me ? [] : s.cells.flatMap((c, i) => (c ? [] : [{ i }]))),
  guess_who: (s) => (s.voice ? [{ k: 'REPLY', y: 1 }] : s.incoming ? [{ k: 'FREE_A', y: pick([0, 1]) }] : s.review ? [{ k: 'AUTO' }, { k: 'DONE' }] : s.turn !== s.me ? [] : [{ k: 'AUTO' }, ...(FD.who.candidates(s).length < 3 ? FD.who.candidates(s).map((c) => ({ k: 'GUESS', c })) : FD.who.QUESTIONS.map((_, q) => ({ k: 'ASK', q }))), { k: 'ASK', q: -1 }, { k: 'FREE', text: pick(['יש לו כובע?', 'יש לו חיית מחמד?', 'ש'.repeat(200)]) }]),
  couples_quiz: () => [{ k: 'PICK', o: 0 }, { k: 'PICK', o: 1 }, { k: 'PICK', o: 2 }, { k: 'BACK' }]
};
const buttons = (g) => (choices[g.engine.id] ? (g.result ? [] : choices[g.engine.id](g.s)) : [...FD.renderGame(g, { me: '<b>x', opp: 'y' }).matchAll(/data-a="([^"]*)"( disabled)?/g)]
  .filter((m) => !m[2]).map((m) => m[1].replace(/&quot;/g, '"')).filter((a) => !['exit', 'help', 'rematch'].includes(a)).map((a) => JSON.parse(a)));

/** What both phones must agree on */
const shared = {
  taki: (s) => [s.hands[2], s.size, s.top, s.color, s.turn, s.pend, s.won],
  poker: (s) => [s.stack, s.board, s.bet, s.pot, s.dealer, s.hand, s.win, s.stack[1] + s.stack[2] === 2000],
  chess: (s) => [s.pos, s.won, s.why, s.taken, s.mins],
  checkers: (s) => [s.b, s.turn, s.won],
  tictactoe: (s) => [s.mode, s.cells, s.marks, s.won, s.line],
  guess_who: (s) => (s.me === 1 ? [s.secret, s.oppSecret, s.guess, s.log.map((l) => [l.mine, l.text, l.yes])] : [s.oppSecret, s.secret, s.guess, s.log.map((l) => [!l.mine, l.text, l.yes])]),
  couples_quiz: (s) => (s.me === 1 ? [s.q, s.mine, s.theirs, s.guess, s.theirGuess] : [s.q, s.theirs, s.mine, s.theirGuess, s.guess]),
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
  h = new FD.GameSession(engines[id], 1, l.to(0, (t, p) => g.receive(t, p)), () => {});
  g = new FD.GameSession(engines[id], 2, l.to(1, (t, p) => h.receive(t, p)), () => {});
  h.open(); g.open();
  const results = [];
  for (let round = 1; round <= 4; round++) {
    const t0 = Date.now();
    while (!(h.result && g.result)) {
      assert(Date.now() - t0 < 40000, `${id} round ${round} got stuck`);
      for (const x of [h, g]) {
        const list = buttons(x).filter((a) => a.q !== -1); // asking out loud exists only between two people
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
  assert(l.max <= 420, `${id} packet of ${l.max} bytes`);
  return `${id}: results ${results.join('')}, largest packet ${l.max} bytes`;
}

/** A random player against the built-in bot; the bot has to finish every game and rarely lose where skill counts */
async function solo(id, rounds) {
  const g = new FD.SoloDuel(engines[id], () => {});
  g.open(); g.close(); g.open(); // React StrictMode mounts twice
  const x = g.session;
  for (let round = 1; round <= rounds; round++) {
    const t0 = Date.now();
    while (!x.result) {
      assert(Date.now() - t0 < 50000, `solo ${id} got stuck in round ${round}`);
      const list = buttons(x).filter((a) => a.q !== -1); // asking out loud exists only between two people
      const p = id === 'reflex_duel' && x.s.phase === 'wait' ? 0.01 : 0.7;
      if (list.length && Math.random() < p) x.act(pick(list));
      await sleep(2);
    }
    x.rematch();
    assert.equal(x.round, round + 1);
  }
  g.close();
  if (['tictactoe', 'chess', 'checkers', 'ultimate_ttt', 'dots_boxes'].includes(id)) assert.equal(x.wins.me, 0, `solo ${id}: the bot lost ${x.wins.me} of ${rounds} to random play`);
  return `solo ${id}: bot won ${x.wins.opp} of ${rounds}`;
}
async function soloConnect4() {
  let board = FD.createBoard(), turn = 1, bots = 0;
  const drop = (c, p) => { const r = board.map((row) => row[c]).lastIndexOf(0); assert(r >= 0, 'bot played a full column'); board[r][c] = p; };
  const bot = FD.connect4Bot((t, p) => { drop(p.col, 2); turn = 1; });
  for (let round = 1; round <= 4; round++) {
    while (!FD.checkWinner(board).winner) {
      if (turn === 1) { const c = pick([0, 1, 2, 3, 4, 5, 6].filter((k) => !board[0][k])); drop(c, 1); turn = 2; bot.receive('GAME_ACTION', { game: 'connect4', col: c }); }
      await sleep(2);
    }
    assert.notEqual(FD.checkWinner(board).winner, 1); bots++;
    board = FD.createBoard(); turn = round % 2 ? 2 : 1;
    bot.receive('REMATCH', { starter: turn });
  }
  bot.stop();
  return `solo connect4: bot unbeaten in ${bots}`;
}
async function soloBattleship() {
  const ships = [['0,0', '0,1', '0,2', '0,3'], ['2,0', '2,1', '2,2'], ['4,5', '5,5', '6,5'], ['7,0', '7,1'], ['1,7', '2,7']];
  const shots = [];
  for (let round = 0; round < 3; round++) {
    const hit = new Set(), fired = new Set(); let mine = true, ready = false, over = '', wait = false, botShots = 0;
    const bot = FD.battleshipBot((t, p) => {
      if (p.kind === 'READY') ready = true;
      else if (p.kind === 'RESULT') { wait = false; if (p.allSunk) over = 'me'; else if (!p.hit) mine = false; }
      else if (p.kind === 'FIRE') {
        assert(!mine, 'bot fired out of turn'); const k = `${p.r},${p.c}`; assert(!hit.has('!' + k), 'bot fired twice at one cell'); hit.add('!' + k); botShots++;
        const s = ships.find((x) => x.includes(k)); if (s) hit.add(k); else mine = true;
        const all = ships.every((x) => x.every((c) => hit.has(c)));
        if (all) over = 'bot';
        bot.receive('GAME_ACTION', { kind: 'RESULT', r: p.r, c: p.c, hit: !!s, sunk: !!s && s.every((c) => hit.has(c)), allSunk: all });
      }
    });
    bot.receive('GAME_ACTION', { kind: 'READY' });
    while (!over) {
      if (ready && mine && !wait) { let k; do k = `${pick([0, 1, 2, 3, 4, 5, 6, 7])},${pick([0, 1, 2, 3, 4, 5, 6, 7])}`; while (fired.has(k)); fired.add(k); wait = true; const [r, c] = k.split(',').map(Number); bot.receive('GAME_ACTION', { kind: 'FIRE', r, c }); }
      await sleep(2);
    }
    bot.stop(); shots.push(over + botShots);
  }
  return `solo battleship: ${shots.join(' ')}`;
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

// The parts run as separate processes (see package.json): thinking bots would disturb the timing of the others
const ids = Object.keys(engines), deep = ['chess', 'checkers', 'ultimate_ttt'];
const parts = {
  p2p: [pairing, ...ids.flatMap((id) => [() => match(id), () => match(id)])],
  solo: [soloConnect4, soloBattleship, ...ids.filter((id) => !deep.includes(id)).map((id) => () => solo(id, 4))],
  deep: [async () => { const out = []; for (const id of deep) out.push(await solo(id, 2)); return out.join('\n'); }]
};
for (const line of await Promise.all(parts[process.argv[2]].map((f) => f()))) console.log(line);
process.exit(0);
