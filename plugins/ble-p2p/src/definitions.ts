import type { PluginListenerHandle } from '@capacitor/core';

export interface BleRoomEvent {
  deviceId: string;
  roomCode: string;
  localName: string;
  rssi: number;
}

export interface BleDataEvent {
  base64: string;
}

export interface BleStateEvent {
  state: 'idle' | 'hosting' | 'scanning' | 'connecting' | 'connected' | 'disconnected';
  reason?: string;
}

export interface BleP2PPlugin {
  requestPermissions(): Promise<{ granted: boolean }>;
  startHosting(options: { serviceUuid: string; rxUuid: string; txUuid: string; roomCode: string }): Promise<void>;
  stopHosting(): Promise<void>;
  lockPeer(): Promise<void>;
  kickPeer(): Promise<void>;
  startScanning(options: { serviceUuid: string }): Promise<void>;
  stopScanning(): Promise<void>;
  connect(options: { deviceId: string; serviceUuid: string; rxUuid: string; txUuid: string }): Promise<{ mtu: number }>;
  disconnect(): Promise<void>;
  sendChunk(options: { base64: string }): Promise<void>;

  addListener(eventName: 'roomFound', listenerFunc: (event: BleRoomEvent) => void): Promise<PluginListenerHandle>;
  addListener(eventName: 'chunkReceived', listenerFunc: (event: BleDataEvent) => void): Promise<PluginListenerHandle>;
  addListener(eventName: 'stateChanged', listenerFunc: (event: BleStateEvent) => void): Promise<PluginListenerHandle>;
  addListener(eventName: 'mtuChanged', listenerFunc: (event: { mtu: number }) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
