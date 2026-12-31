import React, { useEffect, useState } from 'react';
import { Activity, ArrowRight, Send, Zap } from 'lucide-react';
import type { GameComponentProps } from './types';

interface LogEntry {
  id: number;
  dir: 'tx' | 'rx' | 'sys';
  text: string;
  time: string;
}

export const PingPongDiag: React.FC<GameComponentProps> = ({
  sendPacket,
  incomingPacket,
  onBackToHub
}) => {
  const [logs, setLogs] = useState<LogEntry[]>([
    { id: 1, dir: 'sys', text: 'מסך בדיקת חומרה ו-BLE MTU מוכן. שלח הודעה או בדוק חבילת 1KB.', time: nowStr() }
  ]);
  const [msg, setMsg] = useState('שלום ממצב טיסה!');
  const [lastRtt, setLastRtt] = useState<number | null>(null);

  function nowStr() {
    return new Date().toLocaleTimeString('he-IL', { hour12: false });
  }

  const pushLog = (dir: LogEntry['dir'], text: string) => {
    setLogs((prev) => [{ id: Date.now() + Math.random(), dir, text, time: nowStr() }, ...prev.slice(0, 29)]);
  };

  useEffect(() => {
    if (!incomingPacket) return;
    if (incomingPacket.type === 'DIAG_ECHO') {
      const len = JSON.stringify(incomingPacket.payload).length;
      pushLog('rx', `התקבל ECHO (${len} bytes): "${String(incomingPacket.payload?.text || '').slice(0, 40)}"`);
      sendPacket('DIAG_REPLY', {
        sentAt: incomingPacket.payload?.sentAt,
        bytesReceived: len
      });
    } else if (incomingPacket.type === 'DIAG_REPLY') {
      const rtt = Date.now() - (incomingPacket.payload?.sentAt || Date.now());
      setLastRtt(rtt);
      pushLog('rx', `PONG התקבל! RTT: ${rtt}ms (${incomingPacket.payload?.bytesReceived} bytes אומתו)`);
    }
  }, [incomingPacket]);

  const sendEcho = () => {
    if (!msg.trim()) return;
    pushLog('tx', `שולח: "${msg}"`);
    sendPacket('DIAG_ECHO', { text: msg, sentAt: Date.now() });
    setMsg('');
  };

  const sendMtuStress = () => {
    const bigPayload = 'BLE_CHUNK_TEST_'.repeat(70); // ~1050 bytes -> forces multi-chunk reassembly
    pushLog('tx', `בדיקת Chunking: שולח ${bigPayload.length} bytes...`);
    sendPacket('DIAG_ECHO', { text: bigPayload, sentAt: Date.now() });
  };

  return (
    <div className="flex flex-col h-full max-w-md mx-auto w-full px-4 py-4">
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={onBackToHub}
          className="flex items-center gap-1.5 text-slate-400 hover:text-white text-sm bg-slate-800/70 px-3 py-1.5 rounded-xl"
        >
          <ArrowRight className="w-4 h-4" /> לובי
        </button>
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" /> בדיקת BLE Ping-Pong
        </h2>
        <span className="text-xs font-mono bg-slate-800 px-2.5 py-1 rounded-xl text-emerald-300">
          {lastRtt !== null ? `${lastRtt}ms` : '-- ms'}
        </span>
      </div>

      <div className="flex gap-2 mb-3">
        <input
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && sendEcho()}
          placeholder="הודעת בדיקה ליריב..."
          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
        />
        <button
          onClick={sendEcho}
          className="px-4 rounded-xl bg-sky-500 text-slate-950 font-bold flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" /> שלח
        </button>
      </div>

      <button
        onClick={sendMtuStress}
        className="mb-4 w-full py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-semibold text-xs flex items-center justify-center gap-2"
      >
        <Zap className="w-4 h-4" /> בדיקת פיצול חבילות (שלח 1KB מעל BLE)
      </button>

      <div className="flex-1 overflow-y-auto bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-2 font-mono text-xs">
        {logs.map((l) => (
          <div
            key={l.id}
            className={`p-2 rounded-lg border ${
              l.dir === 'tx'
                ? 'bg-sky-500/10 border-sky-500/20 text-sky-200'
                : l.dir === 'rx'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-200'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <span className="opacity-50 ml-2">[{l.time}]</span>
            {l.text}
          </div>
        ))}
      </div>
    </div>
  );
};
