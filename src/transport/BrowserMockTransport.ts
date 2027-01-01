import { PacketChunker } from './chunker';
import type { ConnectionState, DiscoveredRoom, GamePacket, P2PTransport } from './types';

interface WireEnvelope {
  from: string;
  to?: string;
  kind: 'ADVERTISE' | 'CONNECT_REQ' | 'CONNECT_ACK' | 'DISCONNECT' | 'CHUNK';
  roomCode?: string;
  hostName?: string;
  base64?: string;
}

/**
 * Simulates BLE P2P across two browser tabs using BroadcastChannel + the real BLE PacketChunker!
 * Open http://localhost:5173 in two Chrome windows side-by-side to test multiplayer instantaneously.
 */
export class BrowserMockTransport implements P2PTransport {
  readonly mode = 'browser-mock' as const;
  readonly canHost = true;
  private peerId = `tab-${Math.random().toString(36).slice(2, 8)}`;
  private remotePeerId: string | null = null;
  private channel = new BroadcastChannel('flight-duel-ble-sim-v1');
  private chunker = new PacketChunker();

  private advertiseTimer: number | null = null;
  private hostingRoomCode: string | null = null;
  private hostingName = '';
  private scanning = false;
  private locked = false;

  private roomHandler: ((room: DiscoveredRoom) => void) | null = null;
  private msgHandlers = new Set<(packet: GamePacket) => void>();
  private stateHandlers = new Set<(state: ConnectionState, reason?: string) => void>();

  constructor() {
    this.channel.onmessage = (event: MessageEvent<WireEnvelope>) => {
      const msg = event.data;
      if (!msg || msg.from === this.peerId) return;
      if (msg.to && msg.to !== this.peerId) return;

      switch (msg.kind) {
        case 'ADVERTISE':
          if (this.scanning && msg.roomCode) {
            this.roomHandler?.({
              deviceId: msg.from,
              roomCode: msg.roomCode,
              hostName: msg.hostName || `FD-${msg.roomCode}`,
              rssi: -42,
              lastSeen: Date.now()
            });
          }
          break;

        case 'CONNECT_REQ':
          if (this.hostingRoomCode && this.remotePeerId && this.remotePeerId !== msg.from) {
            this.post({ from: this.peerId, to: msg.from, kind: 'DISCONNECT' }); // room is taken
          } else if (this.hostingRoomCode) {
            this.remotePeerId = msg.from;
            this.post({ from: this.peerId, to: msg.from, kind: 'CONNECT_ACK' });
            this.emitState('connected');
          }
          break;

        case 'CONNECT_ACK':
          if (this.remotePeerId === msg.from) {
            this.scanning = false;
            this.emitState('connected');
          }
          break;

        case 'DISCONNECT':
          if (this.remotePeerId === msg.from) {
            this.remotePeerId = null;
            this.emitState(this.hostingRoomCode && !this.locked ? 'hosting' : 'disconnected', 'peer_left');
          }
          break;

        case 'CHUNK':
          if (this.remotePeerId === msg.from && msg.base64) {
            const fullJson = this.chunker.receiveBase64Chunk(msg.base64);
            if (fullJson) {
              const packet = JSON.parse(fullJson) as GamePacket;
              this.msgHandlers.forEach((h) => h(packet));
            }
          }
          break;
      }
    };
  }

  private post(env: WireEnvelope) {
    this.channel.postMessage(env);
  }

  private emitState(state: ConnectionState, reason?: string) {
    this.stateHandlers.forEach((h) => h(state, reason));
  }

  private clearAdvertiseTimer() {
    if (this.advertiseTimer !== null) {
      window.clearInterval(this.advertiseTimer);
      this.advertiseTimer = null;
    }
  }

  async requestPermissions(): Promise<boolean> {
    return true;
  }

  async startHosting(roomCode: string, hostName: string): Promise<void> {
    this.remotePeerId = null;
    this.locked = false;
    this.hostingRoomCode = roomCode;
    this.hostingName = hostName;
    this.emitState('hosting');

    const broadcast = () => {
      if (!this.hostingRoomCode) return;
      this.post({
        from: this.peerId,
        kind: 'ADVERTISE',
        roomCode: this.hostingRoomCode,
        hostName: this.hostingName
      });
    };
    broadcast();
    this.clearAdvertiseTimer();
    this.advertiseTimer = window.setInterval(broadcast, 800);
  }

  async stopHosting(): Promise<void> {
    this.clearAdvertiseTimer();
    this.hostingRoomCode = null;
    this.emitState('idle');
  }

  async lockPeer(): Promise<void> {
    this.locked = true;
    this.clearAdvertiseTimer();
  }

  async kickPeer(): Promise<void> {
    if (this.remotePeerId) this.post({ from: this.peerId, to: this.remotePeerId, kind: 'DISCONNECT' });
    this.remotePeerId = null;
    this.emitState('hosting', 'peer_left');
  }

  async startScanning(onRoomFound: (room: DiscoveredRoom) => void): Promise<void> {
    this.roomHandler = onRoomFound;
    this.scanning = true;
    this.emitState('scanning');
  }

  async stopScanning(): Promise<void> {
    this.scanning = false;
    this.roomHandler = null;
  }

  async connect(deviceId: string): Promise<void> {
    this.remotePeerId = deviceId;
    this.emitState('connecting');
    this.post({ from: this.peerId, to: deviceId, kind: 'CONNECT_REQ' });
  }

  async disconnect(): Promise<void> {
    if (this.remotePeerId) {
      this.post({ from: this.peerId, to: this.remotePeerId, kind: 'DISCONNECT' });
    }
    this.remotePeerId = null;
    this.hostingRoomCode = null;
    this.scanning = false;
    this.clearAdvertiseTimer();
    this.emitState('disconnected', 'local_disconnect');
  }

  async send(packet: GamePacket): Promise<void> {
    if (!this.remotePeerId) return;
    // Run through the exact same BLE chunker (MTU=140) to test chunking in dev!
    const chunks = this.chunker.encodeToBase64Chunks(JSON.stringify(packet), 140);
    for (const base64 of chunks) {
      this.post({ from: this.peerId, to: this.remotePeerId, kind: 'CHUNK', base64 });
    }
  }

  onMessage(handler: (packet: GamePacket) => void): () => void {
    this.msgHandlers.add(handler);
    return () => this.msgHandlers.delete(handler);
  }

  onStateChange(handler: (state: ConnectionState, reason?: string) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }
}
