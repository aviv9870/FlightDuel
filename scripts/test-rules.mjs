/** Rule checks with known answers: chess perft, poker ranking, taki, checkers, tic-tac-toe, guess who. */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const load = async (f) => import('data:text/javascript,' + encodeURIComponent(buildSync({ entryPoints: [`src/games/duels/${f}.ts`], bundle: true, write: false, format: 'esm' }).outputFiles[0].text));
const [C, P, T, K, X, G] = await Promise.all(['chess', 'poker', 'taki', 'checkers', 'ticTacToe', 'guessWho'].map(load));
const base = { me: 1, opp: 2, starter: 1 };

// --- chess: number of legal move sequences, published reference values
const fen = (f) => {
  const [rows, w, c, ep] = f.split(' ');
  const b = [...rows.replaceAll('/', '')].flatMap((x) => (/\d/.test(x) ? Array(+x).fill(0) : [(' pnbrqk'.indexOf(x.toLowerCase())) * (x < 'a' ? 1 : -1)]));
  return { b, w: w === 'w' ? 1 : -1, c: [...'KQkq'].reduce((v, x, i) => v + (c.includes(x) ? 1 << i : 0), 0), ep: ep === '-' ? -1 : (8 - ep[1]) * 8 + ep.charCodeAt(0) - 97, h: 0 };
};
const perft = (p, d) => { const l = C.moves(p); return d === 1 ? l.length : l.reduce((n, m) => n + perft(C.make(p, m), d - 1), 0); };
for (const [f, d, n] of [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', 4, 43238],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', 3, 9467],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', 3, 62379]
]) assert.equal(perft(fen(f), d), n, f);
const mate = C.bestMove(fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -'));
assert.equal(C.sqName(mate.f) + C.sqName(mate.t), 'd1d8');
const game = (list) => { const s = C.chess.init(base); C.chess.act(s, { k: 'TIME', m: 0 }); list.forEach((m, i) => C.chess[i % 2 ? 'recv' : 'act'](s, { from: m.slice(0, 2), to: m.slice(2, 4), promo: m[4] })); return s; };
let s = game(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
assert.deepEqual([s.won, s.why], [2, 'mate']);
s = game(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
assert.deepEqual([s.won, s.why], [3, 'repeat']);
s = game(['e2e3', 'a7a5', 'd1h5', 'a8a6', 'h5a5', 'h7h5', 'h2h4', 'a6h6', 'a5c7', 'f7f6', 'c7d7', 'e8f7', 'd7b7', 'd8d3', 'b7b8', 'd3h7', 'b8c8', 'f7g6', 'c8e6']);
assert.deepEqual([s.won, s.why], [3, 'stale']); // Sam Loyd's ten-move stalemate
s = game(['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'h7h6', 'b7a8n']);
assert.equal(s.pos.b[0], 2);
s = C.chess.init(base); C.chess.act(s, { k: 'TIME', m: 3 }); C.chess.act(s, { k: 'FLAG' });
assert.deepEqual([s.won, s.why], [2, 'time']);

// --- poker
const card = (t) => 'shdc'.indexOf(t[1]) * 13 + 'A23456789TJQK'.indexOf(t[0]);
const ev = (t) => P.evaluate(t.split(' ').map(card));
const order = ['2s 4h 7d 9c Js Qh Ad', '2s 2h 7d 9c Js Qh Ad', '2s 2h 7d 7c Js Qh 3d', '2s 2h 2d 7c Js Qh 4d', 'As 2h 3d 4c 5s Qh Qd', 'Ts Jh Qd Kc As 2h 2d', '2s 4s 7s 9s Js Qh Ad', '2s 2h 2d 7c 7s Qh Ad', '2s 2h 2d 2c 7s 7h 7d', 'As 2s 3s 4s 5s Kh Kd', 'Ts Js Qs Ks As 2h 3d'].map(ev);
for (let i = 1; i < order.length; i++) assert(order[i] > order[i - 1], `poker rank ${i}`);
assert(ev('As Ah Kd Qc 9s 3h 2d') > ev('As Ah Kd Jc Ts 3h 2d'), 'kicker');
assert(ev('Ks Kh Kd Qc Qs Qh 2d') > ev('Qs Qh Qd Kc Ks 3h 2d'), 'full house');
assert.equal(ev('As Ks Qh Jd 9c 2h 3d'), ev('Ah Kd Qh Jd 9c 2s 4d'));
assert.equal(P.handName('Ts Js Qs Ks As'.split(' ').map(card)), 'רויאל פלאש');
s = P.poker.init(base); P.poker.start(s);
assert.deepEqual([s.stack[1], s.stack[2], s.turn], [990, 980, 1]);
P.poker.act(s, { k: 'RAISE', r: 20 }); assert.equal(s.turn, 2);
P.poker.recv(s, { k: 'RAISE', r: 99999, v: s.v }); assert.equal(s.stack[2], 0); assert.equal(s.stack[1], 960);
P.poker.act(s, { k: 'CALL' }); assert(s.over && s.shown && s.board.length === 5); assert.equal(s.stack[1] + s.stack[2], 2000);
s = P.poker.init(base); s.stack = { 1: 1985, 2: 15 }; P.poker.start(s); // short big blind is all-in at once
P.poker.act(s, { k: 'CALL' }); assert(s.over); assert.equal(s.stack[1] + s.stack[2], 2000);

// --- taki: colour * 13 + symbol
const taki = (hand, top, more = {}) => { const t = T.taki.init(base); T.taki.start(t); Object.assign(t, { top, color: Math.floor(top / 13), ...more }); t.hands[1] = hand; t.v = 0; return t; };
const red = (y) => y, blue = (y) => 13 + y;
s = taki([red(T.PLUS2), blue(1), blue(2)], red(0)); T.taki.act(s, { k: 'PLAY', c: red(T.PLUS2) }); assert.deepEqual([s.pend, s.turn], [2, 2]);
s.hands[2] = [blue(T.PLUS2), blue(5), red(4)]; T.taki.recv(s, { k: 'PLAY', c: red(4), v: s.v }); assert.equal(s.turn, 2); // must stack or draw
T.taki.recv(s, { k: 'PLAY', c: blue(T.PLUS2), v: s.v }); assert.deepEqual([s.pend, s.turn], [4, 1]);
T.taki.act(s, { k: 'DRAW' }); assert.deepEqual([s.hands[1].length, s.pend, s.turn], [6, 0, 2]);
s = taki([red(T.STOP), blue(1)], red(0)); T.taki.act(s, { k: 'PLAY', c: red(T.STOP) }); assert.equal(s.turn, 1);
s = taki([red(T.TAKI), red(2), red(T.PLUS2), red(5), blue(1)], red(0));
for (const c of [red(T.TAKI), red(T.PLUS2), red(2)]) T.taki.act(s, { k: 'PLAY', c });
assert(s.open && !s.pend && s.turn === 1); T.taki.act(s, { k: 'PLAY', c: blue(1) }); assert.equal(s.top, red(2));
T.taki.act(s, { k: 'CLOSE' }); assert.deepEqual([s.open, s.pend, s.turn], [false, 0, 2]);
s = taki([T.KING, blue(1), blue(7)], red(0), { pend: 6 }); T.taki.act(s, { k: 'PLAY', c: T.KING }); assert.deepEqual([s.pend, s.turn, s.free], [0, 1, true]);
T.taki.act(s, { k: 'PLAY', c: blue(1) }); assert.deepEqual([s.color, s.turn], [1, 2]);
s = taki([T.SUPER, red(1), red(3)], red(0)); for (const c of [T.SUPER, red(1), red(3)]) T.taki.act(s, { k: 'PLAY', c }); assert.equal(s.won, 1);
s = taki([T.CHANGE, blue(1)], red(0)); T.taki.act(s, { k: 'PLAY', c: T.CHANGE, col: 2 }); assert.deepEqual([s.color, s.turn], [2, 2]);
assert(!JSON.stringify(T.taki.start(s)).includes('"hands"'), 'host never sends its own hand');

// --- checkers: perft from the start position (published: 7, 49, 302, 1469, 7361)
const walk = (p, d) => { let n = 0; for (const m of K.steps(p)) { const q = { ...structuredClone(p), me: p.turn, opp: 3 - p.turn, won: 0 }; K.checkers.act(q, { f: m.f, t: m.t }); n += q.turn === p.turn && !q.won ? walk(q, d) : d === 1 ? 1 : walk(q, d - 1); } return n; };
assert.deepEqual([1, 2, 3, 4, 5].map((d) => walk(K.checkers.init(base), d)), [7, 49, 302, 1469, 7361]);

// --- tic-tac-toe
s = X.ticTacToe.init(base); X.ticTacToe.act(s, { k: 'MODE', m: 'infinity' });
[0, 3, 1, 4, 8, 7].forEach((i, k) => X.ticTacToe[k % 2 ? 'recv' : 'act'](s, { i }));
assert.equal(X.fading(s, 1), 0); X.ticTacToe.act(s, { i: 2 });
assert.deepEqual([s.cells[0], s.marks[1], s.won], [0, [1, 8, 2], 0]);

// --- guess who
assert.equal(G.PEOPLE.length, 24);
const traits = G.PEOPLE.map((p) => G.QUESTIONS.map((q) => +q.test(p)).join(''));
assert.equal(new Set(traits).size, 24, 'two characters cannot be told apart');
for (const q of G.QUESTIONS) { const n = G.PEOPLE.filter(q.test).length; assert(n > 0 && n < 24, q.ask); }
console.log('rules: ok');
