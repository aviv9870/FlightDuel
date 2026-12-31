import { registerPlugin } from '@capacitor/core';
import type { BleP2PPlugin } from './definitions';

const BleP2P = registerPlugin<BleP2PPlugin>('BleP2P', {
  web: () => import('./web').then((m) => new m.BleP2PWeb())
});

export * from './definitions';
export { BleP2P };
