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
  | 'tictactoe'
  | 'guess_who'
  | 'taki'
  | 'poker'
  | 'chess'
  | 'checkers'
  | 'couples_quiz'
  | 'diag';

/** p2p = against the other phone, solo = offline against a local bot */
export type GameMode = 'p2p' | 'solo';

export interface GameComponentProps {
  mode: GameMode;
  role: ConnectionRole;
  myName: string;
  opponentName: string;
  sendPacket: (type: GamePacket['type'], payload?: any) => void;
  incomingPacket: GamePacket | null;
  onBackToHub: () => void;
}
