import React, { useContext } from 'react';
import { ENGINES } from '../shared/catalog';
import { renderGame, routeTap } from '../shared/session';
import { HelpContext } from './GameRulesModal';
import type { GameComponentProps } from './types';
import { useDuel } from './useDuel';

/** Runs the engines that bring their own HTML view */
export const DuelGame: React.FC<GameComponentProps & { gameId: string }> = ({ gameId, ...props }) => {
  const { session } = useDuel(ENGINES[gameId], props);
  const help = useContext(HelpContext);
  const tap = (ev: React.SyntheticEvent) => routeTap(ev.nativeEvent, session, props.onBackToHub, help);
  return (
    <div
      className="px-4 py-4"
      onClick={tap}
      onPointerDown={tap}
      dangerouslySetInnerHTML={{ __html: renderGame(session, { me: props.myName, opp: props.opponentName }) }}
    />
  );
};
