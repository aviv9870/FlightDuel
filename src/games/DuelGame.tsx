import React, { useEffect, useReducer, useState } from 'react';
import { audio } from '../core/sound';
import { ENGINES, GameSession, renderGame, routeTap } from '../shared';
import type { GameComponentProps } from './types';

/** Runs any engine from src/games/duels. Rules and markup are shared with the Bluefy page. */
export const DuelGame: React.FC<GameComponentProps & { gameId: string }> = ({
  gameId, role, myName, opponentName, sendPacket, incomingPacket, onBackToHub
}) => {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [session] = useState(() => new GameSession(ENGINES[gameId], role === 'host' ? 1 : 2, sendPacket, redraw));
  const result = session.result;

  useEffect(() => {
    session.open();
    return () => session.close();
  }, [session]);

  useEffect(() => {
    if (incomingPacket) session.receive(incomingPacket.type, incomingPacket.payload);
  }, [incomingPacket, session]);

  useEffect(() => {
    if (result === session.me) audio.win();
    else if (result) audio.miss();
  }, [result, session]);

  const tap = (ev: React.SyntheticEvent) => {
    if ((ev.target as Element).closest('[data-a]:not([disabled])') && ev.type === 'click') audio.tap();
    routeTap(ev.nativeEvent, session, onBackToHub);
  };

  return (
    <div
      className="px-4 py-4"
      onClick={tap}
      onPointerDown={tap}
      dangerouslySetInnerHTML={{ __html: renderGame(session, { me: myName, opp: opponentName }) }}
    />
  );
};
