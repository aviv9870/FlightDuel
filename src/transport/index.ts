import { Capacitor } from '@capacitor/core';
import { BleNativeTransport } from './BleNativeTransport';
import { WebBluetoothTransport } from './WebBluetoothTransport';
import { BrowserMockTransport } from './BrowserMockTransport';
import type { P2PTransport } from './types';

export function createTransport(): P2PTransport {
  if (Capacitor.isNativePlatform()) {
    return new BleNativeTransport();
  }
  // Bluefy is recognised by name as well, in case it adds navigator.bluetooth only after our script ran
  if (typeof navigator !== 'undefined' && ('bluetooth' in navigator || /bluefy/i.test((navigator as Navigator).userAgent))) {
    return new WebBluetoothTransport();
  }
  return new BrowserMockTransport();
}

export * from './types';
