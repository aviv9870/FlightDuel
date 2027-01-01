import { WebPlugin } from '@capacitor/core';
import type { BleP2PPlugin } from './definitions';

export class BleP2PWeb extends WebPlugin implements BleP2PPlugin {
  async requestPermissions(): Promise<{ granted: boolean }> {
    return { granted: true };
  }
  async startHosting(): Promise<void> {
    throw this.unimplemented('Use BrowserMockTransport on web.');
  }
  async stopHosting(): Promise<void> {}
  async lockPeer(): Promise<void> {}
  async kickPeer(): Promise<void> {}
  async startScanning(): Promise<void> {
    throw this.unimplemented('Use BrowserMockTransport on web.');
  }
  async stopScanning(): Promise<void> {}
  async connect(): Promise<{ mtu: number }> {
    throw this.unimplemented('Use BrowserMockTransport on web.');
  }
  async disconnect(): Promise<void> {}
  async sendChunk(): Promise<void> {
    throw this.unimplemented('Use BrowserMockTransport on web.');
  }
}
