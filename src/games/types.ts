import type { ConnectionRole, GamePacket } from '../transport/types';

export type GameId = 
  | 'connect4'
  | 'battleship'
  | 'wordduel'
  | 'ultimate_ttt'
  | 'dots_boxes'
  | 'memory_duel'
  | 'blackjack_duel'
  | 'reflex_duel'
  | 'riddle_rush'
  | 'mastermind'
  | 'diag';

export interface GameComponentProps {
  role: ConnectionRole;
  myName: string;
  opponentName: string;
  sendPacket: (type: GamePacket['type'], payload?: any) => void;
  incomingPacket: GamePacket | null;
  onBackToHub: () => void;
}
