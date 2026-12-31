import type { ConnectionRole, GamePacket } from '../transport/types';

export type GameId = 'connect4' | 'battleship' | 'wordduel' | 'diag';

export interface GameComponentProps {
  role: ConnectionRole;
  myName: string;
  opponentName: string;
  sendPacket: (type: GamePacket['type'], payload?: any) => void;
  incomingPacket: GamePacket | null;
  onBackToHub: () => void;
}
