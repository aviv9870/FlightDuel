/**
 * Binary frame chunker for BLE GATT (safe for any MTU from 20 to 512 bytes).
 * Frame format:
 *   byte 0: msgId (0..255)
 *   byte 1: chunkIndex (0..255)
 *   byte 2: totalChunks (1..255)
 *   byte 3..N: UTF-8 JSON bytes
 */
export class PacketChunker {
  private nextMsgId = 1;
  private incoming = new Map<number, { total: number; parts: Map<number, Uint8Array>; createdAt: number }>();
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();

  encodeToBase64Chunks(jsonString: string, maxChunkSize = 160): string[] {
    const raw = this.encoder.encode(jsonString);
    const payloadCapacity = Math.max(17, maxChunkSize - 3);
    const totalChunks = Math.max(1, Math.ceil(raw.length / payloadCapacity));
    if (totalChunks > 255) {
      throw new Error('Packet exceeds max BLE chunk limit');
    }

    const msgId = this.nextMsgId;
    this.nextMsgId = (this.nextMsgId + 1) % 256;

    const chunks: string[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const slice = raw.slice(i * payloadCapacity, (i + 1) * payloadCapacity);
      const frame = new Uint8Array(3 + slice.length);
      frame[0] = msgId;
      frame[1] = i;
      frame[2] = totalChunks;
      frame.set(slice, 3);
      chunks.push(this.bytesToBase64(frame));
    }
    return chunks;
  }

  receiveBase64Chunk(base64: string): string | null {
    const now = Date.now();
    // Clean stale incomplete messages (>10s)
    for (const [id, entry] of this.incoming.entries()) {
      if (now - entry.createdAt > 10000) this.incoming.delete(id);
    }

    const frame = this.base64ToBytes(base64);
    if (frame.length < 4) return null;

    const msgId = frame[0];
    const index = frame[1];
    const total = frame[2];
    const payload = frame.slice(3);

    if (total === 1) {
      return this.decoder.decode(payload);
    }

    let bucket = this.incoming.get(msgId);
    if (!bucket) {
      bucket = { total, parts: new Map(), createdAt: now };
      this.incoming.set(msgId, bucket);
    }
    bucket.parts.set(index, payload);

    if (bucket.parts.size === bucket.total) {
      this.incoming.delete(msgId);
      let totalLen = 0;
      for (let i = 0; i < total; i++) {
        const part = bucket.parts.get(i);
        if (!part) return null;
        totalLen += part.length;
      }
      const merged = new Uint8Array(totalLen);
      let offset = 0;
      for (let i = 0; i < total; i++) {
        const part = bucket.parts.get(i)!;
        merged.set(part, offset);
        offset += part.length;
      }
      return this.decoder.decode(merged);
    }
    return null;
  }

  private bytesToBase64(bytes: Uint8Array): string {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  private base64ToBytes(b64: string): Uint8Array {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
}
