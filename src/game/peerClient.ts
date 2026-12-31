import Peer, { type DataConnection } from 'peerjs';
import {
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseNetMessage,
  roomCodeToPeerId,
  type NetMessage,
  type OnlineRole,
  type OnlineSnapshot,
} from './online';

export interface PeerClientCallbacks {
  onStatus: (snapshot: OnlineSnapshot) => void;
  onMessage: (msg: NetMessage) => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

/**
 * Real PeerJS WebRTC DataChannel client supporting 4-digit Create/Join Room Codes
 * across separate phones/networks without requiring a custom backend.
 */
export class PeerMatchClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: PeerClientCallbacks;
  private snapshot: OnlineSnapshot = {
    status: 'idle',
    role: null,
    roomCode: '',
    error: '',
  };
  private createAttempts = 0;
  private destroyed = false;

  constructor(callbacks: PeerClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getSnapshot(): OnlineSnapshot {
    return { ...this.snapshot };
  }

  public isConnected(): boolean {
    return this.snapshot.status === 'connected' && Boolean(this.conn?.open);
  }

  public createRoom(): void {
    this.teardown();
    this.destroyed = false;
    this.createAttempts = 0;
    this.tryCreateRoom();
  }

  private tryCreateRoom(): void {
    if (this.destroyed) return;
    this.createAttempts += 1;
    const code = generateRoomCode();
    this.emitStatus({ status: 'creating', role: 'host', roomCode: code, error: '' });

    const peer = new Peer(roomCodeToPeerId(code), {
      debug: 0,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.emitStatus({ status: 'waiting', role: 'host', roomCode: code, error: '' });
    });

    peer.on('connection', (incoming) => {
      if (this.destroyed || this.peer !== peer) {
        incoming.close();
        return;
      }
      // Accept only one live opponent per room
      if (this.conn && this.conn.open) {
        incoming.close();
        return;
      }
      this.attachConnection(incoming, 'host', code);
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return;
      if (err.type === 'unavailable-id' && this.createAttempts < 5) {
        peer.destroy();
        this.peer = null;
        this.tryCreateRoom();
        return;
      }
      this.emitStatus({
        status: 'error',
        role: 'host',
        roomCode: code,
        error: this.formatPeerError(err.type),
      });
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return;
      if (!this.conn?.open) {
        try {
          peer.reconnect();
        } catch {
          // ignore reconnect failures
        }
      }
    });
  }

  public joinRoom(rawCode: string): void {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      this.emitStatus({
        status: 'error',
        role: 'guest',
        roomCode: code,
        error: 'Enter a valid 4-digit room code.',
      });
      return;
    }

    this.teardown();
    this.destroyed = false;
    this.emitStatus({ status: 'connecting', role: 'guest', roomCode: code, error: '' });

    const peer = new Peer({
      debug: 0,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    const connectTimeout = window.setTimeout(() => {
      if (!this.destroyed && this.peer === peer && this.snapshot.status === 'connecting') {
        this.emitStatus({
          status: 'error',
          role: 'guest',
          roomCode: code,
          error: 'Room not responding. Check the 4-digit code and try again.',
        });
        this.teardown(false);
      }
    }, 12000);

    peer.on('open', () => {
      if (this.destroyed || this.peer !== peer) {
        window.clearTimeout(connectTimeout);
        return;
      }
      const conn = peer.connect(roomCodeToPeerId(code), {
        reliable: true,
        serialization: 'json',
      });
      this.attachConnection(conn, 'guest', code, () => window.clearTimeout(connectTimeout));
    });

    peer.on('error', (err) => {
      window.clearTimeout(connectTimeout);
      if (this.destroyed || this.peer !== peer) return;
      this.emitStatus({
        status: 'error',
        role: 'guest',
        roomCode: code,
        error: this.formatPeerError(err.type),
      });
    });
  }

  private attachConnection(
    conn: DataConnection,
    role: OnlineRole,
    roomCode: string,
    onOpenExtra?: () => void
  ): void {
    this.conn = conn;

    conn.on('open', () => {
      onOpenExtra?.();
      if (this.destroyed || this.conn !== conn) return;
      this.emitStatus({ status: 'connected', role, roomCode, error: '' });
      this.send({ type: 'hello', sender: role });
    });

    conn.on('data', (raw) => {
      if (this.destroyed || this.conn !== conn) return;
      const parsed = parseNetMessage(raw);
      if (parsed) {
        this.callbacks.onMessage(parsed);
      }
    });

    conn.on('close', () => {
      onOpenExtra?.();
      if (this.destroyed || this.conn !== conn) return;
      this.conn = null;
      this.emitStatus({
        status: 'disconnected',
        role,
        roomCode,
        error: 'Opponent disconnected from the match.',
      });
    });

    conn.on('error', () => {
      onOpenExtra?.();
      if (this.destroyed || this.conn !== conn) return;
      this.emitStatus({
        status: 'error',
        role,
        roomCode,
        error: 'Connection dropped. Please try rejoining.',
      });
    });
  }

  public send(msg: NetMessage): boolean {
    if (!this.conn || !this.conn.open) return false;
    try {
      this.conn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  public leave(): void {
    if (this.conn?.open && this.snapshot.role) {
      this.send({ type: 'leave', sender: this.snapshot.role });
    }
    this.teardown(true);
  }

  public destroy(): void {
    this.destroyed = true;
    this.teardown(false);
  }

  private teardown(resetStatus = true): void {
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    if (resetStatus) {
      this.emitStatus({ status: 'idle', role: null, roomCode: '', error: '' });
    }
  }

  private formatPeerError(type: string): string {
    switch (type) {
      case 'peer-unavailable':
        return 'Room not found. Double-check the 4-digit code.';
      case 'network':
      case 'server-error':
        return 'Unable to reach signaling server. Check your internet.';
      case 'unavailable-id':
        return 'That room code is busy. Please try creating again.';
      case 'webrtc':
        return 'WebRTC connection blocked on this network.';
      default:
        return 'Could not connect. Please try again.';
    }
  }

  private emitStatus(next: OnlineSnapshot): void {
    this.snapshot = next;
    this.callbacks.onStatus({ ...next });
  }
}
