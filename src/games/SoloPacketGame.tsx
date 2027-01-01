import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { GamePacket } from '../transport/types';
import type { GameComponentProps } from './types';
import type { PacketBot } from './soloBots';

interface Props extends GameComponentProps {
  Game: React.FC<GameComponentProps>;
  makeBot: (send: GameComponentProps['sendPacket']) => PacketBot;
}
/** Solo mode for the games that handle packets themselves: a local bot sits where the other phone would be */
export const SoloPacketGame: React.FC<Props> = ({ Game, makeBot, ...props }) => {
  const [incoming, setIncoming] = useState<GamePacket | null>(null);
  const bot = useRef<PacketBot | null>(null);
  const connect = () => (bot.current ??= makeBot((type, payload) =>
    flushSync(() => setIncoming({ type, payload, seq: 0, ts: Date.now() }))));
  useEffect(() => () => {
    bot.current?.stop();
    bot.current = null;
  }, []);
  return <Game {...props} incomingPacket={incoming} sendPacket={(type, payload) => connect().receive(type, payload)} />;
};
