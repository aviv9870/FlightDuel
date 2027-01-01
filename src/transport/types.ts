export type ConnectionRole = 'host' | 'guest';

export type ConnectionState =
  | 'idle'
  | 'hosting'
  | 'scanning'
  | 'connecting'
  | 'connected'
  | 'disconnected';

export interface DiscoveredRoom {
  deviceId: string;
  roomCode: string;
  hostName?: string;
  rssi?: number;
  lastSeen: number;
}

export type PacketType =
  | 'HELLO'
  | 'PING'
  | 'PONG'
  | 'SELECT_GAME'
  | 'EXIT_GAME'
  | 'GAME_ACTION'
  | 'REMATCH'
  | 'DIAG_ECHO'
  | 'DIAG_REPLY'
  | 'AUTH_REQUEST'
  | 'AUTH_APPROVE'
  | 'AUTH_REJECT'
  | 'AUTH_OK'
  | 'AUTH_FAIL';

export interface GamePacket {
  type: PacketType;
  payload?: any;
  seq: number;
  ts: number;
}

export interface P2PTransport {
  readonly mode: 'ble-native' | 'web-ble' | 'browser-mock';
  readonly canHost: boolean;
  requestPermissions(): Promise<boolean>;
  startHosting(roomCode: string, hostName: string): Promise<void>;
  stopHosting(): Promise<void>;
  /** Host: accept only the current guest and stop advertising */
  lockPeer(): Promise<void>;
  /** Host: drop the current guest, keep the room open */
  kickPeer(): Promise<void>;
  startScanning(onRoomFound: (room: DiscoveredRoom) => void): Promise<void>;
  stopScanning(): Promise<void>;
  connect(deviceId: string): Promise<void>;
  disconnect(): Promise<void>;
  send(packet: GamePacket): Promise<void>;
  onMessage(handler: (packet: GamePacket) => void): () => void;
  onStateChange(handler: (state: ConnectionState, reason?: string) => void): () => void;
}
