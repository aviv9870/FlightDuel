import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Activity,
  Bluetooth,
  Gamepad2,
  Grid3X3,
  Plane,
  Radio,
  Search,
  Ship,
  Type,
  Unplug,
  Volume2,
  VolumeX,
  WifiOff
} from 'lucide-react';
import { createTransport, type ConnectionRole, type ConnectionState, type DiscoveredRoom, type GamePacket } from './transport';
import { audio } from './core/sound';
import { Connect4Game } from './games/Connect4Game';
import { BattleshipGame } from './games/BattleshipGame';
import { WordDuelGame } from './games/WordDuelGame';
import { PingPongDiag } from './games/PingPongDiag';
import type { GameId } from './games/types';

function randomRoomCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export default function App() {
  const transport = useMemo(() => createTransport(), []);

  const [nickname, setNickname] = useState(() => localStorage.getItem('fd_name') || 'נוסע 1');
  const [connState, setConnState] = useState<ConnectionState>('idle');
  const [role, setRole] = useState<ConnectionRole>('host');
  const [roomCode, setRoomCode] = useState('');
  const [rooms, setRooms] = useState<DiscoveredRoom[]>([]);
  const [opponentName, setOpponentName] = useState('יריב');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [incomingPacket, setIncomingPacket] = useState<GamePacket | null>(null);
  const [muted, setMuted] = useState(true);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const seqRef = useRef(1);

  const sendPacket = (type: GamePacket['type'], payload?: any) => {
    const packet: GamePacket = {
      type,
      payload,
      seq: seqRef.current++,
      ts: Date.now()
    };
    transport.send(packet).catch((err) => console.error('Send error:', err));
  };

  useEffect(() => {
    localStorage.setItem('fd_name', nickname);
  }, [nickname]);

  useEffect(() => {
    const unsubState = transport.onStateChange((st, reason) => {
      setConnState(st);
      if (st === 'connected') {
        setErrorMsg(null);
        // Send HELLO handshake
        setTimeout(() => {
          sendPacket('HELLO', { name: nickname });
        }, 150);
      } else if (st === 'disconnected') {
        setActiveGame(null);
        setIncomingPacket(null);
        setRttMs(null);
        if (reason && reason !== 'local_disconnect' && reason !== 'user_disconnect') {
          setErrorMsg('החיבור נותק. ודא שהבלוטות׳ פתוח ושני המכשירים קרובים.');
        }
      }
    });

    const unsubMsg = transport.onMessage((packet) => {
      if (packet.type === 'HELLO' && packet.payload?.name) {
        setOpponentName(packet.payload.name);
        return;
      }
      if (packet.type === 'PING') {
        sendPacket('PONG', { sentAt: packet.payload?.sentAt });
        return;
      }
      if (packet.type === 'PONG' && packet.payload?.sentAt) {
        setRttMs(Date.now() - packet.payload.sentAt);
        return;
      }
      if (packet.type === 'SELECT_GAME' && packet.payload?.gameId) {
        setIncomingPacket(null); // a new game must not replay the previous game's last packet
        setActiveGame(packet.payload.gameId);
        return;
      }
      if (packet.type === 'EXIT_GAME') {
        setIncomingPacket(null);
        setActiveGame(null);
        return;
      }
      // Render each packet on its own: batching would drop all but the last of a quick burst
      flushSync(() => setIncomingPacket(packet));
    });

    return () => {
      unsubState();
      unsubMsg();
    };
  }, [transport, nickname]);

  // Heartbeat every 4s while connected
  useEffect(() => {
    if (connState !== 'connected') return;
    const id = window.setInterval(() => {
      sendPacket('PING', { sentAt: Date.now() });
    }, 4000);
    return () => window.clearInterval(id);
  }, [connState]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.muted = next;
  };

  // e.g. Bluetooth is off (common right after enabling airplane mode) or the handshake failed
  const handleTransportError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setConnState('idle');
    setErrorMsg(
      msg.includes('Bluetooth is disabled')
        ? 'ה-Bluetooth כבוי. הפעל אותו (גם במצב טיסה) ונסה שוב.'
        : `שגיאת Bluetooth: ${msg}`
    );
  };

  const handleStartHosting = async () => {
    setErrorMsg(null);
    const ok = await transport.requestPermissions();
    if (!ok) {
      setErrorMsg('נדרשת הרשאת Bluetooth כדי לפתוח חדר.');
      return;
    }
    const code = randomRoomCode();
    setRole('host');
    setRoomCode(code);
    try {
      await transport.startHosting(code, nickname);
    } catch (err) {
      handleTransportError(err);
    }
  };

  const handleStartScanning = async () => {
    setErrorMsg(null);
    const ok = await transport.requestPermissions();
    if (!ok) {
      setErrorMsg('נדרשת הרשאת Bluetooth כדי לסרוק חדרים.');
      return;
    }
    setRole('guest');
    setRooms([]);
    try {
      await transport.startScanning((room) => {
      setRooms((prev) => {
        const exists = prev.find((r) => r.deviceId === room.deviceId);
        if (exists) return prev.map((r) => (r.deviceId === room.deviceId ? room : r));
        return [...prev, room];
      });
      });
    } catch (err) {
      handleTransportError(err);
    }
  };

  const handleJoinRoom = async (room: DiscoveredRoom) => {
    setRoomCode(room.roomCode);
    try {
      await transport.connect(room.deviceId);
    } catch (err) {
      await transport.disconnect().catch(() => {});
      handleTransportError(err);
    }
  };

  const handleCancelOrDisconnect = async () => {
    await transport.disconnect();
    setConnState('idle');
    setActiveGame(null);
    setRooms([]);
  };

  const launchGame = (gameId: GameId) => {
    audio.tap();
    setIncomingPacket(null);
    setActiveGame(gameId);
    sendPacket('SELECT_GAME', { gameId });
  };

  const exitGame = () => {
    setIncomingPacket(null);
    setActiveGame(null);
    sendPacket('EXIT_GAME', {});
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {/* Top Flight Status Bar */}
      <header className="px-4 py-3 border-b border-slate-800/80 bg-slate-950/70 backdrop-blur flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20">
            <Plane className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-black text-base leading-none tracking-tight">FlightDuel</h1>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400">
              <WifiOff className="w-3 h-3 text-emerald-400" />
              <span>{transport.mode === 'ble-native' ? 'מצב BLE ישיר (אפליקציה)' : transport.mode === 'web-ble' ? 'מצב Web BLE (Bluefy אורח)' : 'סימולטור דפדפן (2 טאבים)'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {connState === 'connected' && (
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
        {activeGame && connState === 'connected' ? (
          <>
            {activeGame === 'connect4' && (
              <Connect4Game
                role={role}
                myName={nickname}
                opponentName={opponentName}
                sendPacket={sendPacket}
                incomingPacket={incomingPacket}
                onBackToHub={exitGame}
              />
            )}
            {activeGame === 'battleship' && (
              <BattleshipGame
                role={role}
                myName={nickname}
                opponentName={opponentName}
                sendPacket={sendPacket}
                incomingPacket={incomingPacket}
                onBackToHub={exitGame}
              />
            )}
            {activeGame === 'wordduel' && (
              <WordDuelGame
                role={role}
                myName={nickname}
                opponentName={opponentName}
                sendPacket={sendPacket}
                incomingPacket={incomingPacket}
                onBackToHub={exitGame}
              />
            )}
            {activeGame === 'diag' && (
              <PingPongDiag
                role={role}
                myName={nickname}
                opponentName={opponentName}
                sendPacket={sendPacket}
                incomingPacket={incomingPacket}
                onBackToHub={exitGame}
              />
            )}
          </>
        ) : connState === 'connected' ? (
          /* GAME HUB LOBBY */
          <div className="max-w-md mx-auto w-full px-4 py-6 flex flex-col gap-4">
            <div className="bg-slate-900 border border-emerald-500/30 rounded-3xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-400 font-semibold">מחובר ללא אינטרנט · חדר #{roomCode}</div>
                <div className="text-lg font-bold mt-0.5">
                  {nickname} <span className="text-slate-500 text-sm">נגד</span> {opponentName}
                </div>
              </div>
              <button
                onClick={handleCancelOrDisconnect}
                className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                title="התנתק"
              >
                <Unplug className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm font-bold text-slate-300 mt-1">בחר משחק לטיסה:</div>

            <div className="grid grid-cols-1 gap-3">
              <button
                onClick={() => launchGame('battleship')}
                className="text-right p-4 rounded-3xl bg-slate-900 border border-slate-800 hover:border-sky-500/50 transition flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                  <Ship className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-bold text-base">צוללות (Battleship)</div>
                  <div className="text-xs text-slate-400 mt-0.5">לוח 8×8 סודי לכל טלפון — הטבע את צי היריב</div>
                </div>
              </button>

              <button
                onClick={() => launchGame('connect4')}
                className="text-right p-4 rounded-3xl bg-slate-900 border border-slate-800 hover:border-amber-500/50 transition flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Grid3X3 className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-bold text-base">ארבע בשורה</div>
                  <div className="text-xs text-slate-400 mt-0.5">מהיר, קלאסי וממכר לטיסות קצרות וארוכות</div>
                </div>
              </button>

              <button
                onClick={() => launchGame('wordduel')}
                className="text-right p-4 rounded-3xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 transition flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <Type className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-bold text-base">דואל מילים (Wordle תחרותי)</div>
                  <div className="text-xs text-slate-400 mt-0.5">מי פותר ראשון את המילה הסודית בעברית? מילון מובנה</div>
                </div>
              </button>

              <button
                onClick={() => launchGame('diag')}
                className="text-right p-3.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-slate-600 transition flex items-center gap-3 mt-2"
              >
                <Activity className="w-5 h-5 text-slate-400 shrink-0" />
                <div>
                  <div className="font-semibold text-sm text-slate-300">מסך בדיקת BLE Ping-Pong & MTU</div>
                  <div className="text-xs text-slate-500">לאימות חומרה בין אייפון לאנדרואיד במצב טיסה</div>
                </div>
              </button>
            </div>
          </div>
        ) : (
          /* CONNECTION LANDING SCREEN */
          <div className="max-w-md mx-auto w-full px-4 py-8 flex flex-col gap-5">
            <div className="text-center">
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

            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4">
              <label className="text-xs text-slate-400 block mb-1.5">הכינוי שלך במשחק</label>
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={16}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-sky-400"
              />
            </div>

            {connState === 'idle' || connState === 'disconnected' ? (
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
              </div>
            ) : connState === 'hosting' ? (
              <div className="bg-slate-900 border border-sky-500/40 rounded-3xl p-6 text-center">
                <div className="text-xs text-sky-300 font-semibold mb-1">משדר ב-Bluetooth... ממתין לשחקן שני</div>
                <div className="text-5xl font-black tracking-widest font-mono text-white my-3">{roomCode}</div>
                <p className="text-xs text-slate-400 mb-5">בקש מהחבר ללחוץ "הצטרף לחדר קרוב" ולבחור בקוד הזה</p>
                <button
                  onClick={handleCancelOrDisconnect}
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
                  <button onClick={handleCancelOrDisconnect} className="text-xs text-slate-400 hover:text-white">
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

            {transport.mode === 'browser-mock' && (
              <p className="text-center text-[11px] text-slate-500 mt-2">
                טיפ לפיתוח: פתח את האתר בשני חלונות דפדפן במקביל כדי לשחק אחד נגד השני מיידית.
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
