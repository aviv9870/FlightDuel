import React, { useEffect, useReducer, useState } from 'react';
import { audio } from '../core/sound';
import { SoloDuel } from '../shared/bot';
import { GameSession, type Base, type Engine, type Msg } from '../shared/session';
import { HelpButton } from './GameRulesModal';
import type { GameComponentProps } from './types';

/** Runs an engine for a mounted game, against the other phone or (solo) against the local bot */
export function useDuel<S extends Base>(engine: Engine<S>, { mode, role, sendPacket, incomingPacket }: GameComponentProps) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [duel] = useState(() => {
    if (mode === 'solo') return new SoloDuel(engine, redraw);
    const session = new GameSession(engine, role === 'host' ? 1 : 2, sendPacket, redraw);
    return { session, open: () => session.open(), close: () => session.close() };
  });
  const { session } = duel;
  const result = session.result;

  useEffect(() => {
    duel.open();
    return () => duel.close();
  }, [duel]);

  useEffect(() => {
    if (incomingPacket) session.receive(incomingPacket.type, incomingPacket.payload);
  }, [incomingPacket, session]);

  useEffect(() => {
    if (result === session.me) audio.win();
    else if (result) audio.miss();
  }, [result, session]);

  return {
    session,
    s: session.s as S,
    result,
    act(a: Msg) {
      audio.tap();
      session.act(a);
    }
  };
}

interface ShellProps {
  title: string;
  session: GameSession;
  status: string;
  tone?: '' | 'my' | 'win' | 'lose';
  onExit: () => void;
  children: React.ReactNode;
}
/** Header, status line and rematch button shared by the component games */
export const GameShell: React.FC<ShellProps> = ({ title, session, status, tone = '', onExit, children }) => (
  <div className="px-3 py-4">
    <div className="fd-game">
      <div className="fd-top">
        <span className="flex gap-1.5">
          <button className="fd-btn2" onClick={onExit}>→ לובי</button>
          <HelpButton />
        </span>
        <b>{title}</b>
        <span className="fd-pill" dir="ltr">{session.wins.me} - {session.wins.opp}</span>
      </div>
      <div className={`fd-banner ${tone}`} role="status">{status}</div>
      {children}
      {session.result ? <button className="fd-btn" onClick={() => session.rematch()}>🔄 סיבוב חוזר</button> : null}
    </div>
  </div>
);
export const resultTone = (session: GameSession) => (!session.result || session.result === 3 ? '' : session.result === session.me ? 'win' : 'lose');

/** The host picks an option before the game starts; the guest sees who is choosing */
export const HostChoice: React.FC<{ host: boolean; hostName: string; title: string; options: { label: string; sub?: string; a: Msg }[]; act: (a: Msg) => void }> = ({
  host, hostName, title, options, act
}) => (
  <div className="fd-card flex flex-col gap-3">
    <b className="text-center">{host ? title : `${hostName} בוחר את סוג המשחק...`}</b>
    {host && options.map((o) => (
      <button key={o.label} className="fd-btn2 big" onClick={() => act(o.a)}>
        {o.label}
        {o.sub && <small className="block font-normal text-xs text-slate-400 mt-1">{o.sub}</small>}
      </button>
    ))}
  </div>
);

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['♠', '♥', '♦', '♣'];
/** Card 0-51 (suit * 13 + rank); undefined = face down */
export const PlayingCard: React.FC<{ card?: number; dim?: boolean }> = ({ card, dim }) =>
  card === undefined ? <span className="bj-c back" /> : (
    <span className={`bj-c ${card >= 13 && card < 39 ? 'red' : ''}`} style={dim ? { opacity: 0.4 } : undefined}>
      <b>{RANKS[card % 13]}</b>{SUITS[Math.floor(card / 13)]}
    </span>
  );
