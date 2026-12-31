import { Capacitor } from '@capacitor/core';
import { BleNativeTransport } from './BleNativeTransport';
import { WebBluetoothTransport } from './WebBluetoothTransport';
import { BrowserMockTransport } from './BrowserMockTransport';
import type { P2PTransport } from './types';

export function createTransport(): P2PTransport {
  if (Capacitor.isNativePlatform()) {
    return new BleNativeTransport();
  }
  if (typeof navigator !== 'undefined' && 'bluetooth' in navigator) {
    return new WebBluetoothTransport();
  }
  return new BrowserMockTransport();
}

export * from './types';
