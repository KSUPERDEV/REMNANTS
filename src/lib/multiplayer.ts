import type { GameCommand, MapId, NationId } from '../game/types';

export interface OnlineRoomPlayer {
  socketId: string;
  slotId: number;
  uid: string;
  name: string;
  nation: NationId;
  color: string;
  team: number;
  ready: boolean;
  isAI: boolean;
  difficulty: 'easy' | 'normal' | 'hard';
}

export interface OnlineRoom {
  code: string;
  name: string;
  hostSocketId: string;
  mapId: MapId;
  mode: '1v1' | '2v2' | 'ffa4' | 'ffa8' | 'custom';
  maxPlayers: number;
  status: 'lobby' | 'playing' | 'finished';
  seed: number;
  tick: number;
  players: OnlineRoomPlayer[];
}

export interface MultiplayerEvents {
  onWelcome?: (socketId: string, online: number) => void;
  onQueueStatus?: (mode: string, count: number, needed: number) => void;
  onQueueLeft?: () => void;
  onRoomUpdate?: (room: OnlineRoom) => void;
  onMatchStart?: (room: OnlineRoom) => void;
  onGameCmd?: (tick: number, cmdId: string, command: GameCommand) => void;
  onSimTick?: (tick: number) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private events: MultiplayerEvents = {};
  socketId: string | null = null;
  connected = false;
  private shouldReconnect = false;
  private lastIdentity: { uid: string; name: string; nation: NationId; idToken: string } | null = null;

  setEvents(events: MultiplayerEvents) {
    this.events = events;
  }

  connect(identity: { uid: string; name: string; nation: NationId; idToken: string }) {
    this.lastIdentity = identity;
    this.shouldReconnect = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.send({ type: 'identify', ...identity });
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      if (this.lastIdentity) this.send({ type: 'identify', ...this.lastIdentity });
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'welcome') {
          this.socketId = msg.socketId;
          this.events.onWelcome?.(msg.socketId, msg.online);
        } else if (msg.type === 'queue_status') {
          this.events.onQueueStatus?.(msg.mode, msg.count, msg.needed);
        } else if (msg.type === 'queue_left') {
          this.events.onQueueLeft?.();
        } else if (msg.type === 'room_update') {
          this.events.onRoomUpdate?.(msg.room);
        } else if (msg.type === 'match_start') {
          this.events.onMatchStart?.(msg.room);
        } else if (msg.type === 'game_cmd') {
          this.events.onGameCmd?.(msg.tick, msg.cmdId, msg.command);
        } else if (msg.type === 'sim_tick') {
          this.events.onSimTick?.(msg.tick);
        } else if (msg.type === 'error') {
          this.events.onError?.(msg.message || 'Connection error');
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.events.onClose?.();
      if (this.shouldReconnect) {
        window.setTimeout(() => {
          if (this.shouldReconnect && this.lastIdentity) this.connect(this.lastIdentity);
        }, 2500);
      }
    };
  }

  disconnect() {
    this.shouldReconnect = false;
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }

  private send(payload: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  joinQueue(mode: '1v1' | '2v2' | 'ffa4' | 'ffa8') {
    this.send({ type: 'queue_join', mode });
  }

  leaveQueue() {
    this.send({ type: 'queue_leave' });
  }

  createRoom(opts: { roomName: string; mapId: MapId; mode: string; maxPlayers: number }) {
    this.send({ type: 'create_room', ...opts });
  }

  joinRoom(code: string) {
    this.send({ type: 'join_room', code });
  }

  updateSlot(patch: { nation?: NationId; ready?: boolean; team?: number; mapId?: MapId }) {
    this.send({ type: 'update_slot', ...patch });
  }

  startRoom(fillAI = true) {
    this.send({ type: 'start_room', fillAI });
  }

  leaveRoom() {
    this.send({ type: 'leave_room' });
  }

  sendCommand(command: GameCommand) {
    const cmdId = `${this.socketId || 'local'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.send({ type: 'game_cmd', cmdId, command });
  }

  notifyMatchEnd() {
    this.send({ type: 'match_end' });
  }
}

export const mpClient = new MultiplayerClient();
