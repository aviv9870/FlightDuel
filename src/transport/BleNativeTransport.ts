import { registerPlugin } from '@capacitor/core';
import type { BleP2PPlugin } from '../../plugins/ble-p2p/src/definitions';
import { PacketChunker } from './chunker';
import type { ConnectionState, DiscoveredRoom, GamePacket, P2PTransport } from './types';

// Fixed FlightDuel GATT Service & Characteristics UUIDs (lowercase for Web BLE compatibility)
const SERVICE_UUID = '7f1a0001-4d8c-4b61-9a2e-f116d0e10000';
const RX_UUID = '7f1a0002-4d8c-4b61-9a2e-f116d0e10000'; // Guest -> Host
const TX_UUID = '7f1a0003-4d8c-4b61-9a2e-f116d0e10000'; // Host -> Guest

const BleP2P = registerPlugin<BleP2PPlugin>('BleP2P');

export class BleNativeTransport implements P2PTransport {
  readonly mode = 'ble-native' as const;
  readonly canHost = true;
  private chunker = new PacketChunker();
  private mtu = 20; // Safe BLE floor until negotiated MTU event arrives
  private msgHandlers = new Set<(packet: GamePacket) => void>();
  private stateHandlers = new Set<(state: ConnectionState, reason?: string) => void>();
  private roomHandler: ((room: DiscoveredRoom) => void) | null = null;
  private listenersReady = false;
  private sendChain: Promise<void> = Promise.resolve();

  private async ensureListeners() {
    if (this.listenersReady) return;
    this.listenersReady = true;

    await BleP2P.addListener('roomFound', (ev) => {
      this.roomHandler?.({
        deviceId: ev.deviceId,
        roomCode: ev.roomCode,
        hostName: ev.localName,
        rssi: ev.rssi,
        lastSeen: Date.now()
      });
    });

    await BleP2P.addListener('mtuChanged', (ev) => {
      if (ev?.mtu) {
        this.mtu = Math.max(20, Math.min(ev.mtu, 240));
      }
    });

    await BleP2P.addListener('chunkReceived', (ev) => {
      const fullJson = this.chunker.receiveBase64Chunk(ev.base64);
      if (!fullJson) return;
      try {
        const packet = JSON.parse(fullJson) as GamePacket;
        this.msgHandlers.forEach((h) => h(packet));
      } catch (err) {
        console.error('[BLE] Failed to parse reassembled packet', err);
      }
    });

    await BleP2P.addListener('stateChanged', (ev) => {
      this.stateHandlers.forEach((h) => h(ev.state, ev.reason));
    });
  }

  async requestPermissions(): Promise<boolean> {
    const res = await BleP2P.requestPermissions();
    return res.granted;
  }

  async startHosting(roomCode: string): Promise<void> {
    await this.ensureListeners();
    this.mtu = 20;
    await BleP2P.startHosting({
      serviceUuid: SERVICE_UUID,
      rxUuid: RX_UUID,
      txUuid: TX_UUID,
      roomCode
    });
  }

  async stopHosting(): Promise<void> {
    await BleP2P.stopHosting();
  }

  async lockPeer(): Promise<void> {
    await BleP2P.lockPeer();
  }

  async kickPeer(): Promise<void> {
    await BleP2P.kickPeer();
    this.mtu = 20;
  }

  async startScanning(onRoomFound: (room: DiscoveredRoom) => void): Promise<void> {
    await this.ensureListeners();
    this.roomHandler = onRoomFound;
    await BleP2P.startScanning({ serviceUuid: SERVICE_UUID });
  }

  async stopScanning(): Promise<void> {
    this.roomHandler = null;
    await BleP2P.stopScanning();
  }

  async connect(deviceId: string): Promise<void> {
    await this.ensureListeners();
    const res = await BleP2P.connect({
      deviceId,
      serviceUuid: SERVICE_UUID,
      rxUuid: RX_UUID,
      txUuid: TX_UUID
    });
    if (res?.mtu) {
      this.mtu = Math.max(20, Math.min(res.mtu, 240));
    }
  }

  async disconnect(): Promise<void> {
    await BleP2P.disconnect();
  }

  // Packets are queued so they arrive in order; sendChunk resolves once the BLE stack sent the chunk.
  send(packet: GamePacket): Promise<void> {
    const result = this.sendChain.then(async () => {
      const chunks = this.chunker.encodeToBase64Chunks(JSON.stringify(packet), this.mtu);
      for (const base64 of chunks) {
        await BleP2P.sendChunk({ base64 });
      }
    });
    this.sendChain = result.catch(() => {});
    return result;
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
