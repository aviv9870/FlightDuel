import { PacketChunker } from './chunker';
import type { ConnectionState, DiscoveredRoom, GamePacket, P2PTransport } from './types';

const SERVICE_UUID = '7f1a0001-4d8c-4b61-9a2e-f116d0e10000';
const RX_UUID = '7f1a0002-4d8c-4b61-9a2e-f116d0e10000';
const TX_UUID = '7f1a0003-4d8c-4b61-9a2e-f116d0e10000';

export class WebBluetoothTransport implements P2PTransport {
  readonly mode = 'web-ble' as const;
  readonly canHost = false; // Browsers / Bluefy only act as BLE Central (Guest)
  private chunker = new PacketChunker();
  private device: any = null;
  private rxChar: any = null;
  private txChar: any = null;
  private writeChain: Promise<void> = Promise.resolve();
  private msgHandlers = new Set<(packet: GamePacket) => void>();
  private stateHandlers = new Set<(state: ConnectionState, reason?: string) => void>();

  private emitState(state: ConnectionState, reason?: string) {
    this.stateHandlers.forEach((h) => h(state, reason));
  }

  async requestPermissions(): Promise<boolean> {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  async startHosting(): Promise<void> {
    throw new Error('בדפדפן (כולל Bluefy) אפשר רק להצטרף לחדר. פתח חדר מאפליקציית האנדרואיד.');
  }

  async stopHosting(): Promise<void> {}
  async lockPeer(): Promise<void> {}
  async kickPeer(): Promise<void> {}

  async startScanning(onRoomFound: (room: DiscoveredRoom) => void): Promise<void> {
    const bt = (navigator as any).bluetooth;
    if (!bt) throw new Error('Web Bluetooth לא נתמך בדפדפן זה');

    this.emitState('scanning');
    try {
      const device = await bt.requestDevice({
        filters: [{ services: [SERVICE_UUID] }]
      });
      this.device = device;
      const rawName: string = device.name || 'FlightDuel';
      const roomCode = rawName.startsWith('FD-') ? rawName.slice(3) : rawName;
      onRoomFound({
        deviceId: device.id,
        roomCode,
        hostName: rawName,
        lastSeen: Date.now()
      });
    } catch (err: any) {
      this.emitState('idle');
      if (err?.name !== 'NotFoundError') throw err;
    }
  }

  async stopScanning(): Promise<void> {}

  async connect(): Promise<void> {
    if (!this.device) throw new Error('לא נבחר מכשיר');
    this.emitState('connecting');

    const device = this.device;
    this.chunker = new PacketChunker(); // nothing half-received survives from an earlier link
    device.addEventListener('gattserverdisconnected', () => {
      if (!this.rxChar) return; // we hung up ourselves
      this.rxChar = null;
      this.txChar = null;
      this.emitState('disconnected', 'remote_disconnect');
    }, { once: true });

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    const rx = await service.getCharacteristic(RX_UUID);
    const tx = await service.getCharacteristic(TX_UUID);
    // Listen before subscribing; same function, so a reused characteristic never delivers twice
    tx.addEventListener('characteristicvaluechanged', this.onNotify);
    await tx.startNotifications();
    this.rxChar = rx;
    this.txChar = tx;
    this.emitState('connected');
  }

  private onNotify = (ev: any) => {
    const dv: DataView = ev.target.value;
    const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const fullJson = this.chunker.receiveBase64Chunk(btoa(bin));
    if (!fullJson) return;
    let packet: GamePacket;
    try {
      packet = JSON.parse(fullJson);
    } catch (e) {
      console.error('[WebBLE] parse error', e);
      return;
    }
    this.msgHandlers.forEach((h) => h(packet));
  };

  async disconnect(): Promise<void> {
    this.txChar?.removeEventListener('characteristicvaluechanged', this.onNotify);
    this.rxChar = null;
    this.txChar = null;
    try {
      if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    } catch {}
    this.emitState('disconnected', 'local_disconnect');
  }

  async send(packet: GamePacket): Promise<void> {
    if (!this.rxChar) throw new Error('אין חיבור');
    // 20-byte BLE floor guarantees 100% compatibility on Bluefy iOS
    const b64Chunks = this.chunker.encodeToBase64Chunks(JSON.stringify(packet), 20);
    const result = this.writeChain.then(async () => {
      for (const b64 of b64Chunks) {
        if (!this.rxChar) throw new Error('החיבור נסגר');
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        if (typeof this.rxChar.writeValueWithResponse === 'function') {
          await this.rxChar.writeValueWithResponse(bytes);
        } else {
          await this.rxChar.writeValue(bytes);
        }
      }
    });
    this.writeChain = result.catch(() => {});
    await result;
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
