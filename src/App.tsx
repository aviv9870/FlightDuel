import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Bluetooth, Gamepad2, LogOut, Radio, Search, Unplug, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { createTransport, type ConnectionRole, type ConnectionState, type DiscoveredRoom, type GamePacket } from './transport';
import { audio } from './core/sound';
import { GuestAuth, HostAuth, randomDigits } from './shared/auth';
import { ENGINES, GAME_IDS } from './shared/catalog';
// Small enough to be inlined by Vite (assetsInlineLimit), so the logo is there offline too
import logo from './assets/logo.webp';
import logoSmall from './assets/logo-small.webp';
import { Lobby } from './Lobby';
import { Connect4Game } from './games/Connect4Game';
import { BattleshipGame } from './games/BattleshipGame';
import { WordDuelGame } from './games/WordDuelGame';
import { PingPongDiag } from './games/PingPongDiag';
import { DuelGame } from './games/DuelGame';
import { SoloPacketGame } from './games/SoloPacketGame';
import { battleshipBot, connect4Bot } from './games/soloBots';
import { TicTacToeGame } from './games/TicTacToeGame';
import { GuessWhoGame } from './games/GuessWhoGame';
import { TakiGame } from './games/TakiGame';
import { PokerGame } from './games/PokerGame';
import { ChessGame } from './games/ChessGame';
import { CheckersGame } from './games/CheckersGame';
import { CouplesQuizGame } from './games/CouplesQuizGame';
import { GameRulesModal, HelpContext, firstVisit, markVisited } from './games/GameRulesModal';
import type { GameComponentProps, GameId } from './games/types';

const GAMES: Partial<Record<GameId, React.FC<GameComponentProps>>> = {
  connect4: Connect4Game,
  battleship: BattleshipGame,
  wordduel: WordDuelGame,
  tictactoe: TicTacToeGame,
  guess_who: GuessWhoGame,
  taki: TakiGame,
  poker: PokerGame,
  chess: ChessGame,
  checkers: CheckersGame,
  couples_quiz: CouplesQuizGame,
  diag: PingPongDiag
};
const PACKET_BOTS = { connect4: connect4Bot, battleship: battleshipBot } as const;

export default function App() {
  const transport = useMemo(() => createTransport(), []);

  const [nickname, setNickname] = useState(() => localStorage.getItem('fd_name') || 'נוסע 1');
  const [connState, setConnState] = useState<ConnectionState>('idle');
  const [role, setRole] = useState<ConnectionRole>('host');
  const [roomCode, setRoomCode] = useState('');
  const [rooms, setRooms] = useState<DiscoveredRoom[]>([]);
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [incomingPacket, setIncomingPacket] = useState<GamePacket | null>(null);
  const [muted, setMuted] = useState(true);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [solo, setSolo] = useState(false);
  const [rules, setRules] = useState<{ id: GameId; intro: boolean } | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  // Pairing state lives in refs: packets can arrive faster than React renders
  const hostAuth = useRef<HostAuth | null>(null);
  const guestAuth = useRef<GuestAuth | null>(null);
  const isPaired = () => hostAuth.current?.phase === 'locked' || guestAuth.current?.phase === 'in';
  const paired = isPaired();
  const opponentName = hostAuth.current?.peerName || guestAuth.current?.hostName || 'יריב';

  const seqRef = useRef(1);
  const transmit = (type: GamePacket['type'], payload?: any) =>
    transport.send({ type, payload, seq: seqRef.current++, ts: Date.now() });
  const sendPacket = (type: GamePacket['type'], payload?: any) => {
    if (solo) return; // nobody to talk to; solo games bring their own bot
    transmit(type, payload).catch((err) => console.error('Send error:', err));
  };

  /** Opens a game (null = lobby); the rules show by themselves the first time */
  const showGame = (id: GameId | null) => {
    setIncomingPacket(null); // a new game must not replay the previous game's last packet
    setActiveGame(id);
    setRules(id && firstVisit(id) ? { id, intro: true } : null);
  };

  /** Back to the landing screen; safe to call in any state */
  const leave = (error: string | null = null) => {
    hostAuth.current?.dispose();
    hostAuth.current = null;
    guestAuth.current = null;
    showGame(null);
    setRttMs(null);
    setRooms([]);
    setErrorMsg(error);
    void transport.disconnect().catch(() => {}).then(() => setConnState('idle'));
  };

  useEffect(() => {
    window.scrollTo(0, 0); // must not be returned: newer Chrome gives back a promise, React expects a cleanup
  }, [activeGame, solo]);

  useEffect(() => {
    localStorage.setItem('fd_name', nickname);
  }, [nickname]);

  useEffect(() => {
    const unsubState = transport.onStateChange((st, reason) => {
      setConnState(st);
      if (st === 'connected') hostAuth.current?.peerConnected();
      else if (st === 'hosting') hostAuth.current?.peerLeft();
      else if (st === 'disconnected') {
        if (guestAuth.current && !isPaired()) guestAuth.current.lost();
        else if (guestAuth.current || hostAuth.current) {
          leave(
            reason?.startsWith('advertise_error') || reason?.startsWith('service_error')
              ? `לא ניתן לפתוח חדר (${reason}). כבה והדלק את ה-Bluetooth ונסה שוב.`
              : 'החיבור נותק. ודא שהבלוטות׳ פתוח ושני המכשירים קרובים.'
          );
        }
      }
    });

    const unsubMsg = transport.onMessage((packet) => {
      const { type, payload } = packet;
      if (type.startsWith('AUTH_')) {
        void (hostAuth.current || guestAuth.current)?.receive(type, payload);
        return;
      }
      if (!isPaired()) return; // nothing but pairing is accepted before both players approved
      if (type === 'PING') {
        sendPacket('PONG', { sentAt: payload?.sentAt });
      } else if (type === 'PONG') {
        if (payload?.sentAt) setRttMs(Date.now() - payload.sentAt);
      } else if (type === 'SELECT_GAME') {
        if (!GAME_IDS.includes(payload?.gameId)) return;
        flushSync(() => showGame(payload.gameId));
      } else if (type === 'EXIT_GAME') {
        showGame(null);
      } else {
        // Render each packet on its own: batching would drop all but the last of a quick burst
        flushSync(() => setIncomingPacket(packet));
      }
    });

    return () => {
      unsubState();
      unsubMsg();
    };
  }, [transport]);

  // Heartbeat every 4s while playing
  useEffect(() => {
    if (!paired) return;
    const id = window.setInterval(() => sendPacket('PING', { sentAt: Date.now() }), 4000);
    return () => window.clearInterval(id);
  }, [paired]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.muted = next;
  };

  // e.g. Bluetooth is off (common right after enabling airplane mode)
  const transportError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    leave(
      msg.includes('Bluetooth is disabled')
        ? 'ה-Bluetooth כבוי. הפעל אותו (גם במצב טיסה) ונסה שוב.'
        : `שגיאת Bluetooth: ${msg}`
    );
  };

  const handleStartHosting = async () => {
    setErrorMsg(null);
    try {
      if (!(await transport.requestPermissions())) {
        setErrorMsg('נדרשת הרשאת Bluetooth כדי לפתוח חדר.');
        return;
      }
      const code = randomDigits();
      const auth: HostAuth = new HostAuth(code, nickname, {
        send: transmit,
        kick: () => transport.kickPeer(),
        lock: () => transport.lockPeer(),
        changed: () => {
          if (hostAuth.current !== auth) return;
          if (auth.phase === 'closed') leave('החדר נסגר אחרי 4 קודים שגויים. פתח חדר חדש.');
          else if (auth.phase === 'ask') audio.win();
          redraw();
        }
      });
      hostAuth.current = auth;
      setRole('host');
      setRoomCode(code);
      await transport.startHosting(code, nickname);
    } catch (err) {
      transportError(err);
    }
  };

  const handleStartScanning = async () => {
    setErrorMsg(null);
    setRole('guest');
    setRooms([]);
    try {
      if (!(await transport.requestPermissions())) {
        setErrorMsg('נדרשת הרשאת Bluetooth כדי לסרוק חדרים.');
        return;
      }
      await transport.startScanning((room) => {
        if (transport.mode === 'web-ble') return handleJoinRoom(room); // already picked in the browser's dialog
        setRooms((prev) =>
          prev.some((r) => r.deviceId === room.deviceId)
            ? prev.map((r) => (r.deviceId === room.deviceId ? room : r))
            : [...prev, room]
        );
      });
    } catch (err) {
      transportError(err);
    }
  };

  /** The link itself opens only once a code was typed, so an idle guest never blocks the room */
  const handleJoinRoom = (room: DiscoveredRoom) => {
    setRoomCode(room.roomCode);
    setCodeInput('');
    void transport.stopScanning().catch(() => {});
    const auth: GuestAuth = new GuestAuth(nickname, {
      connect: () => transport.connect(room.deviceId),
      send: transmit,
      drop: () => transport.disconnect(),
      changed: () => {
        if (guestAuth.current !== auth) return;
        if (auth.phase === 'confirm') audio.win();
        else if (auth.phase === 'in') setRoomCode(auth.code);
        redraw();
      }
    });
    guestAuth.current = auth;
    redraw();
  };

  const cancelJoin = async () => {
    const auth = guestAuth.current;
    await auth?.cancel();
    if (guestAuth.current === auth) leave();
  };

  const launchGame = (gameId: GameId) => {
    audio.tap();
    showGame(gameId);
    sendPacket('SELECT_GAME', { gameId });
  };

  const exitGame = () => {
    showGame(null);
    sendPacket('EXIT_GAME', {});
  };

  const host = hostAuth.current;
  const guest = guestAuth.current;
  const gameProps: GameComponentProps = {
    mode: solo ? 'solo' : 'p2p',
    role: solo ? 'host' : role,
    myName: nickname,
    opponentName: solo ? 'הבוט' : opponentName,
    sendPacket,
    incomingPacket,
    onBackToHub: exitGame
  };
  const playing = paired || solo;
  const waiting = solo && rules?.intro; // the bot does not start before the first explanation was read
  const Game = activeGame && GAMES[activeGame];
  const packetBot = solo ? PACKET_BOTS[activeGame as keyof typeof PACKET_BOTS] : undefined;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {/* Top Flight Status Bar */}
      <header className="px-4 py-3 border-b border-slate-800/80 bg-slate-950/70 backdrop-blur flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src={logoSmall} alt="" className="w-11 h-11" />
          <div>
            <h1 className="font-black text-base leading-none tracking-tight">FlightDuel</h1>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400">
              <WifiOff className="w-3 h-3 text-emerald-400" />
              <span>{solo ? 'מצב יחיד · ללא אינטרנט' : transport.mode === 'ble-native' ? 'מצב BLE ישיר (אפליקציה)' : transport.mode === 'web-ble' ? 'מצב Web BLE (Bluefy אורח)' : 'דפדפן ללא Bluetooth'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {paired && (
            <span className="text-[11px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Bluetooth className="w-3 h-3" /> {rttMs !== null ? `${rttMs}ms` : 'מחובר'}
            </span>
          )}
          <button
            onClick={toggleMute}
            aria-label="השתקה לטיסה"
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {activeGame && playing ? waiting ? null : (
          <HelpContext.Provider value={() => setRules((r) => (r ? null : { id: activeGame, intro: false }))}>
            {Game && (packetBot ? <SoloPacketGame Game={Game} makeBot={packetBot} {...gameProps} /> : <Game key={activeGame} {...gameProps} />)}
            {ENGINES[activeGame] && <DuelGame key={activeGame} gameId={activeGame} {...gameProps} />}
          </HelpContext.Provider>
        ) : playing ? (
          /* GAME HUB LOBBY */
          <div className="max-w-md mx-auto w-full px-4 py-6 flex flex-col gap-4">
            {solo ? (
              <div className="bg-slate-900 border border-violet-400/40 rounded-3xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-violet-300 font-semibold">מצב יחיד · ללא אינטרנט</div>
                  <div className="text-lg font-bold mt-0.5">{nickname} <span className="text-slate-500 text-sm">נגד</span> הבוט 🤖</div>
                </div>
                <button onClick={() => {
                  setRules(null);
                  setSolo(false);
                }} className="px-3.5 py-2.5 rounded-xl bg-slate-800 text-sm font-semibold flex items-center gap-1.5">
                  <LogOut className="w-4 h-4" /> למסך הראשי
                </button>
              </div>
            ) : <div className="bg-slate-900 border border-emerald-500/30 rounded-3xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-400 font-semibold">מחובר ללא אינטרנט · חדר #{roomCode}</div>
                <div className="text-lg font-bold mt-0.5">
                  {nickname} <span className="text-slate-500 text-sm">נגד</span> {opponentName}
                </div>
              </div>
              <button
                onClick={() => leave()}
                className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                title="התנתק"
              >
                <Unplug className="w-5 h-5" />
              </button>
            </div>}

            <Lobby mode={gameProps.mode} onPick={launchGame} onHelp={(id) => setRules({ id, intro: false })} />
          </div>
        ) : (
          /* CONNECTION LANDING SCREEN */
          <div className="max-w-md mx-auto w-full px-4 py-8 flex flex-col gap-5">
            <div className="text-center">
              <img src={logo} alt="FlightDuel" className="w-32 h-32 mx-auto mb-4" />
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs font-semibold mb-3">
                <Gamepad2 className="w-3.5 h-3.5" /> 1v1 ישיר בין טלפונים · עובד במצב טיסה
              </div>
              <h2 className="text-2xl font-black">משחקים יחד באוויר</h2>
              <p className="text-sm text-slate-400 mt-1.5">
                שחקן אחד פותח חדר והשני מצטרף ב-Bluetooth. עובד בין אייפון לאנדרואיד בלי Wi-Fi.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs text-center">
                {errorMsg}
              </div>
            )}

            {!host && !guest && <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4">
              <label className="text-xs text-slate-400 block mb-1.5">הכינוי שלך במשחק</label>
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={16}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-sky-400"
              />
            </div>}

            {guest ? (
              <div className="bg-slate-900 border border-sky-500/40 rounded-3xl p-6 text-center flex flex-col gap-4">
                {guest.phase === 'confirm' ? (
                  <>
                    <div className="text-lg font-black">
                      נמצא חדר #{guest.code} של {guest.hostName} — אשר כניסה למשחק
                    </div>
                    <button onClick={() => guest.accept()} className="py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black">
                      אשר והתחל
                    </button>
                  </>
                ) : guest.phase === 'code' ? (
                  <form
                    className="flex flex-col gap-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void guest.submit(codeInput);
                    }}
                  >
                    <label className="font-bold" htmlFor="room-code">הקלד את קוד החדר שמופיע אצל המארח</label>
                    <input
                      id="room-code"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      inputMode="numeric"
                      autoComplete="off"
                      autoFocus
                      dir="ltr"
                      className="w-full text-center text-4xl font-mono font-black tracking-[0.4em] bg-slate-950 border border-slate-700 rounded-2xl py-3 focus:outline-none focus:border-sky-400"
                    />
                    {guest.error && <div className="text-sm text-rose-300">{guest.error}</div>}
                    <button
                      type="submit"
                      disabled={codeInput.length !== 4}
                      className="py-3.5 rounded-2xl bg-sky-500 text-slate-950 font-black disabled:opacity-40"
                    >
                      שלח בקשת הצטרפות
                    </button>
                  </form>
                ) : (
                  <div className="font-bold text-sky-300 py-4">
                    {guest.phase === 'connecting' ? 'מתחבר לחדר...' : 'הקוד נשלח. ממתין לאישור המארח...'}
                  </div>
                )}
                <button onClick={cancelJoin} className="py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm font-semibold">
                  ביטול
                </button>
              </div>
            ) : host?.phase === 'ask' ? (
              <div role="alertdialog" className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 text-center shadow-2xl shadow-amber-500/20">
                <div className="text-xl font-black mb-5">
                  {host.peerName} מבקש להצטרף לחדר #{roomCode}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button onClick={() => host.approve()} className="py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black">
                    אשר יריב
                  </button>
                  <button onClick={() => host.reject()} className="py-3.5 rounded-2xl bg-rose-500/20 border border-rose-500/50 text-rose-200 font-black">
                    דחה
                  </button>
                </div>
              </div>
            ) : host?.phase === 'wait' ? (
              <div className="bg-slate-900 border border-amber-400/50 rounded-3xl p-6 text-center">
                <div className="font-bold mb-4">אישרת את {host.peerName}. ממתין לאישור האחרון מהצד השני...</div>
                <button onClick={() => host.reject()} className="px-5 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm font-semibold">
                  ביטול
                </button>
              </div>
            ) : !host && (connState === 'idle' || connState === 'disconnected') ? (
              <div className="grid grid-cols-1 gap-3">
                {transport.canHost && (
                  <button
                    onClick={handleStartHosting}
                    className="py-4 px-5 rounded-3xl bg-gradient-to-l from-sky-500 to-blue-600 text-white font-bold flex items-center justify-center gap-2.5 shadow-xl shadow-sky-500/20 active:scale-[0.98] transition"
                  >
                    <Radio className="w-5 h-5" /> פתח חדר משחק חדש
                  </button>
                )}
                <button
                  onClick={handleStartScanning}
                  className="py-4 px-5 rounded-3xl bg-slate-900 border border-slate-700 hover:border-sky-500/50 text-white font-bold flex items-center justify-center gap-2.5 active:scale-[0.98] transition"
                >
                  <Search className="w-5 h-5 text-sky-400" /> הצטרף לחדר קרוב
                </button>
                <button
                  onClick={() => {
                    setErrorMsg(null);
                    setSolo(true);
                  }}
                  className="py-4 px-5 rounded-3xl bg-gradient-to-l from-violet-600 to-fuchsia-700 text-white font-bold shadow-xl shadow-violet-500/20 active:scale-[0.98] transition"
                >
                  🤖 שחק לבד (נגד בוט)
                </button>
              </div>
            ) : host ? (
              <div className="bg-slate-900 border border-sky-500/40 rounded-3xl p-6 text-center">
                <div className="text-xs text-sky-300 font-semibold mb-1">משדר ב-Bluetooth... ממתין לשחקן שני</div>
                <div className="text-5xl font-black tracking-widest font-mono text-white my-3">{roomCode}</div>
                <p className="text-xs text-slate-400 mb-5">בקש מהחבר לבחור את החדר ולהקליד את הקוד הזה. אחר כך תאשר אותו כאן.</p>
                {host.fails > 0 && <p className="text-xs text-rose-300 -mt-3 mb-5">קודים שגויים: {host.fails} מתוך 4</p>}
                <button
                  onClick={() => leave()}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm font-semibold"
                >
                  ביטול
                </button>
              </div>
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-bold text-sky-300">
                    {connState === 'connecting' ? 'מתחבר לחדר...' : 'סורק חדרים קרובים...'}
                  </span>
                  <button onClick={() => leave()} className="text-xs text-slate-400 hover:text-white">
                    ביטול
                  </button>
                </div>

                {rooms.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    לא נמצאו חדרים עדיין. ודא שהחבר פתח חדר במכשיר שלו.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {rooms.map((r) => (
                      <button
                        key={r.deviceId}
                        onClick={() => handleJoinRoom(r)}
                        className="w-full p-3.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-sky-400 flex items-center justify-between transition"
                      >
                        <div className="text-right">
                          <div className="font-bold text-base font-mono">חדר #{r.roomCode}</div>
                          <div className="text-xs text-slate-400">{r.hostName}</div>
                        </div>
                        <span className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold">
                          התחבר
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {transport.mode !== 'ble-native' && !host && !guest && (
              <p className="text-center text-xs text-slate-400 mt-2">
                {transport.mode === 'web-ble'
                  ? 'אחרי שהדף נטען אפשר לעבור למצב טיסה ולהשאיר רק Bluetooth דלוק. אל תסגור ואל תרענן את הדף בטיסה.'
                  : 'לדפדפן הזה אין Bluetooth. באייפון פתח את הקישור ב-Bluefy כדי לשחק מול חבר. "שחק לבד" עובד כאן.'}
              </p>
            )}
          </div>
        )}
      </main>

      {rules && (
        <GameRulesModal
          gameId={rules.id}
          intro={rules.intro}
          onClose={() => {
            if (rules.intro) markVisited(rules.id);
            setRules(null);
          }}
        />
      )}
    </div>
  );
}
