import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

interface RoomPlayer {
  socketId: string;
  slotId: number;
  uid: string;
  name: string;
  nation: 'alliance' | 'iron' | 'dominion' | 'gti' | 'haavk';
  color: string;
  team: number;
  ready: boolean;
  isAI: boolean;
  difficulty: 'easy' | 'normal' | 'hard';
}

interface GameRoom {
  code: string;
  name: string;
  hostSocketId: string;
  mapId: string;
  mode: '1v1' | '2v2' | 'ffa4' | 'ffa8' | 'custom';
  maxPlayers: number;
  status: 'lobby' | 'playing' | 'finished';
  seed: number;
  tick: number;
  players: RoomPlayer[];
  commandLog: Array<{ tick: number; cmdId: string; command: unknown }>;
  createdAt: number;
}

interface ClientSession {
  socketId: string;
  ws: WebSocket;
  uid: string;
  name: string;
  nation: 'alliance' | 'iron' | 'dominion' | 'gti' | 'haavk';
  authenticated: boolean;
  roomCode: string | null;
  queueMode: string | null;
}

const COLORS = [
  '#4f6b47', // Olive Drab
  '#8f342d', // Oxide Crimson
  '#3f688a', // Tactical Steel Blue
  '#9c7d3c', // Desert Ochre
  '#5f4d73', // Slate Plum
  '#3f7075', // Maritime Teal
  '#945430', // Burnt Rust
  '#636b70', // Gunmetal Grey
];

const VALID_MAPS = new Set([
  'iron_crossing',
  'red_dunes',
  'frostbite_bay',
  'emerald_ring',
  'obsidian_strait',
]);
const VALID_NATIONS = new Set<RoomPlayer['nation']>(['alliance', 'iron', 'dominion', 'gti', 'haavk']);
const VALID_MODES = new Set<GameRoom['mode']>(['1v1', '2v2', 'ffa4', 'ffa8', 'custom']);
const MAX_ROOM_AGE_MS = 4 * 60 * 60 * 1000;

const rooms = new Map<string, GameRoom>();
const clients = new Map<string, ClientSession>();
const queues = new Map<string, string[]>(); // mode -> socketIds

let nextSocketSeq = 1;

function allocateSlotId(room: GameRoom): number {
  const used = new Set(room.players.map((p) => p.slotId));
  for (let s = 0; s < 8; s++) {
    if (!used.has(s)) return s;
  }
  return room.players.length;
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: GameRoom, payload: unknown) {
  const msg = JSON.stringify(payload);
  for (const p of room.players) {
    if (p.isAI) continue;
    const c = clients.get(p.socketId);
    if (c && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(msg);
    }
  }
}

function serializeRoom(room: GameRoom) {
  return {
    code: room.code,
    name: room.name,
    hostSocketId: room.hostSocketId,
    mapId: room.mapId,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    status: room.status,
    seed: room.seed,
    tick: room.tick,
    players: room.players,
  };
}

function notifyQueueCounts(mode: string) {
  const list = queues.get(mode) ?? [];
  const needed = mode === '1v1' ? 2 : mode === '2v2' ? 4 : mode === 'ffa4' ? 4 : 8;
  for (const sid of list) {
    const c = clients.get(sid);
    if (c) {
      sendJson(c.ws, {
        type: 'queue_status',
        mode,
        count: list.length,
        needed,
      });
    }
  }
}

function removeFromQueue(socketId: string) {
  for (const [mode, list] of queues.entries()) {
    const idx = list.indexOf(socketId);
    if (idx !== -1) {
      list.splice(idx, 1);
      queues.set(mode, list);
      notifyQueueCounts(mode);
    }
  }
  const c = clients.get(socketId);
  if (c) c.queueMode = null;
}

function startRoomMatch(room: GameRoom, fillAI: boolean) {
  if (room.status === 'playing') return;
  if (fillAI) {
    const targetCount = Math.min(8, Math.max(2, room.maxPlayers));
    const nations: Array<RoomPlayer['nation']> = ['alliance', 'iron', 'dominion', 'gti', 'haavk'];
    while (room.players.length < targetCount) {
      const slot = allocateSlotId(room);
      const aiTeam = room.mode === '2v2' ? (slot % 2 === 0 ? 0 : 1) : slot;
      room.players.push({
        socketId: `ai-${room.code}-${slot}`,
        slotId: slot,
        uid: `ai-${slot}`,
        name: `Bot Commander ${slot + 1}`,
        nation: nations[slot % nations.length],
        color: COLORS[slot % COLORS.length],
        team: aiTeam,
        ready: true,
        isAI: true,
        difficulty: 'normal',
      });
    }
  }
  room.status = 'playing';
  room.seed = Math.floor(Math.random() * 999999) + 1;
  room.tick = 0;
  room.commandLog = [];
  broadcastRoom(room, { type: 'match_start', room: serializeRoom(room) });
}

function leaveRoom(client: ClientSession) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;
  room.players = room.players.filter((p) => p.socketId !== client.socketId);
  const humanLeft = room.players.filter((p) => !p.isAI);
  if (humanLeft.length === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostSocketId === client.socketId) {
    room.hostSocketId = humanLeft[0].socketId;
  }
  broadcastRoom(room, { type: 'room_update', room: serializeRoom(room) });
}

function tryMatchmaking(mode: string) {
  const rawList = queues.get(mode) ?? [];
  const list = rawList.filter((sid) => {
    const c = clients.get(sid);
    return Boolean(c && c.ws.readyState === WebSocket.OPEN);
  });
  queues.set(mode, list);
  const needed = mode === '1v1' ? 2 : mode === '2v2' ? 4 : mode === 'ffa4' ? 4 : 8;
  if (list.length < needed) {
    notifyQueueCounts(mode);
    return;
  }

  const matched = list.splice(0, needed);
  queues.set(mode, list);
  const code = makeRoomCode();
  const mapPool = ['iron_crossing', 'red_dunes', 'frostbite_bay', 'emerald_ring', 'obsidian_strait'];
  const mapId = mapPool[Math.floor(Math.random() * mapPool.length)];
  const room: GameRoom = {
    code,
    name: `${mode.toUpperCase()} Match`,
    hostSocketId: matched[0],
    mapId,
    mode: mode as GameRoom['mode'],
    maxPlayers: needed,
    status: 'lobby',
    seed: 1,
    tick: 0,
    players: [],
    commandLog: [],
    createdAt: Date.now(),
  };

  matched.forEach((sid, idx) => {
    const c = clients.get(sid);
    if (!c) return;
    c.queueMode = null;
    c.roomCode = code;
    room.players.push({
      socketId: sid,
      slotId: idx,
      uid: c.uid,
      name: c.name,
      nation: c.nation,
      color: COLORS[idx % COLORS.length],
      team: mode === '2v2' ? (idx < 2 ? 0 : 1) : idx,
      ready: true,
      isAI: false,
      difficulty: 'normal',
    });
  });

  rooms.set(code, room);
  startRoomMatch(room, false);
}

// Server authoritative tick heartbeat + stale room cleanup
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const hasConnectedHuman = room.players.some((p) => {
      if (p.isAI) return false;
      const c = clients.get(p.socketId);
      return Boolean(c && c.ws.readyState === WebSocket.OPEN);
    });
    if (!hasConnectedHuman || now - room.createdAt > MAX_ROOM_AGE_MS) {
      rooms.delete(code);
      continue;
    }
    if (room.status === 'playing') {
      room.tick += 2;
      broadcastRoom(room, { type: 'sim_tick', tick: room.tick });
    }
  }
}, 100);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, playersOnline: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const open = Array.from(rooms.values())
      .filter((r) => r.status === 'lobby')
      .map((r) => ({
        code: r.code,
        name: r.name,
        mapId: r.mapId,
        mode: r.mode,
        maxPlayers: r.maxPlayers,
        playerCount: r.players.length,
      }));
    res.json({ rooms: open, playersOnline: clients.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client with an unconditional transport.connect(...) even when
    // hmr:false and ws:false. Serve the real transformed module (keeping updateStyle,
    // removeStyle, injectQuery, createHotContext, ErrorOverlay) with the dead WS connect skipped.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR disabled in AI Studio middleware mode */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws) => {
    const seq = nextSocketSeq++;
    const socketId = `sock_${seq}`;
    const session: ClientSession = {
      socketId,
      ws,
      uid: socketId,
      name: `Commander ${seq}`,
      nation: 'alliance',
      authenticated: false,
      roomCode: null,
      queueMode: null,
    };
    clients.set(socketId, session);
    sendJson(ws, { type: 'welcome', socketId, online: clients.size });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'identify') {
        const uid = String(msg.uid || '').trim().slice(0, 128);
        const idToken = typeof msg.idToken === 'string' ? msg.idToken.trim() : '';
        const isGuest = !uid || uid.startsWith('guest_') || uid.startsWith('sock_') || !idToken;
        if (isGuest) {
          session.authenticated = false;
          sendJson(ws, { type: 'error', message: 'กรุณาเข้าสู่ระบบด้วย Google ก่อนเล่นออนไลน์' });
          return;
        }
        session.uid = uid;
        session.name = String(msg.name || session.name).trim().slice(0, 28) || session.name;
        if (typeof msg.nation === 'string' && VALID_NATIONS.has(msg.nation as RoomPlayer['nation'])) {
          session.nation = msg.nation as RoomPlayer['nation'];
        }
        session.authenticated = true;
        sendJson(ws, { type: 'identified', socketId, online: clients.size });
        return;
      }

      // Enforce authentication for all online matchmaking, room, and command events
      if (!session.authenticated) {
        sendJson(ws, { type: 'error', message: 'กรุณาเข้าสู่ระบบด้วย Google ก่อนใช้งานโหมดออนไลน์' });
        return;
      }

      if (type === 'queue_join') {
        leaveRoom(session);
        removeFromQueue(socketId);
        const mode = String(msg.mode || '1v1');
        if (!['1v1', '2v2', 'ffa4', 'ffa8'].includes(mode)) return;
        session.queueMode = mode;
        const list = queues.get(mode) ?? [];
        list.push(socketId);
        queues.set(mode, list);
        tryMatchmaking(mode);
      } else if (type === 'queue_leave') {
        removeFromQueue(socketId);
        sendJson(ws, { type: 'queue_left' });
      } else if (type === 'create_room') {
        removeFromQueue(socketId);
        leaveRoom(session);
        const code = makeRoomCode();
        const maxPlayers = Math.max(2, Math.min(8, Number(msg.maxPlayers || 4)));
        const rawMap = String(msg.mapId || 'iron_crossing');
        const mapId = VALID_MAPS.has(rawMap) ? rawMap : 'iron_crossing';
        const rawMode = String(msg.mode || 'custom') as GameRoom['mode'];
        const mode: GameRoom['mode'] = VALID_MODES.has(rawMode) ? rawMode : 'custom';
        const cleanRoomName = String(msg.roomName || '').trim().slice(0, 32) || `${session.name}'s Room`;
        const room: GameRoom = {
          code,
          name: cleanRoomName,
          hostSocketId: socketId,
          mapId,
          mode,
          maxPlayers,
          status: 'lobby',
          seed: Math.floor(Math.random() * 999999) + 1,
          tick: 0,
          players: [
            {
              socketId,
              slotId: 0,
              uid: session.uid,
              name: session.name,
              nation: session.nation,
              color: COLORS[0],
              team: 0,
              ready: true,
              isAI: false,
              difficulty: 'normal',
            },
          ],
          commandLog: [],
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        session.roomCode = code;
        sendJson(ws, { type: 'room_update', room: serializeRoom(room) });
      } else if (type === 'join_room') {
        removeFromQueue(socketId);
        leaveRoom(session);
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room || room.status !== 'lobby') {
          sendJson(ws, { type: 'error', message: 'ไม่พบห้องหรือเกมเริ่มไปแล้ว' });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          sendJson(ws, { type: 'error', message: 'ห้องเต็มแล้ว' });
          return;
        }
        const slot = allocateSlotId(room);
        room.players.push({
          socketId,
          slotId: slot,
          uid: session.uid,
          name: session.name,
          nation: session.nation,
          color: COLORS[slot % COLORS.length],
          team: room.mode === '2v2' ? (slot % 2) : slot,
          ready: false,
          isAI: false,
          difficulty: 'normal',
        });
        session.roomCode = code;
        broadcastRoom(room, { type: 'room_update', room: serializeRoom(room) });
      } else if (type === 'update_slot') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room || room.status !== 'lobby') return;
        const p = room.players.find((pl) => pl.socketId === socketId);
        if (!p) return;
        if (typeof msg.nation === 'string' && VALID_NATIONS.has(msg.nation as RoomPlayer['nation'])) {
          p.nation = msg.nation as RoomPlayer['nation'];
          session.nation = p.nation;
        }
        if (typeof msg.ready === 'boolean') p.ready = msg.ready;
        if (typeof msg.team === 'number' && Number.isFinite(msg.team)) {
          p.team = Math.max(0, Math.min(7, Math.floor(msg.team)));
        }
        if (room.hostSocketId === socketId && typeof msg.mapId === 'string' && VALID_MAPS.has(msg.mapId)) {
          room.mapId = msg.mapId;
        }
        broadcastRoom(room, { type: 'room_update', room: serializeRoom(room) });
      } else if (type === 'start_room') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room || room.hostSocketId !== socketId) return;
        startRoomMatch(room, Boolean(msg.fillAI ?? true));
      } else if (type === 'leave_room') {
        leaveRoom(session);
      } else if (type === 'game_cmd') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room || room.status !== 'playing') return;
        const sender = room.players.find((pl) => pl.socketId === socketId);
        if (!sender) return;
        const cmdObj = msg.command as Record<string, unknown> | null;
        if (!cmdObj || typeof cmdObj !== 'object' || typeof cmdObj.cmd !== 'string') return;
        // Enforce authoritative sender ownership so clients cannot issue commands for opponents
        if (cmdObj.playerId !== sender.slotId) return;
        const cmdId = String(msg.cmdId || `${socketId}_${Date.now()}_${Math.random()}`).slice(0, 96);
        const entry = { tick: room.tick, cmdId, command: cmdObj };
        if (room.commandLog.length < 1500) room.commandLog.push(entry);
        broadcastRoom(room, { type: 'game_cmd', ...entry });
      } else if (type === 'match_end') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room) return;
        if (room.status === 'playing') room.status = 'finished';
      } else if (type === 'sync_request') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room) return;
        sendJson(ws, {
          type: 'sync_response',
          room: serializeRoom(room),
          commandLog: room.commandLog,
        });
      }
    });

    ws.on('close', () => {
      removeFromQueue(socketId);
      leaveRoom(session);
      clients.delete(socketId);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`REMNANTS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start REMNANTS server:', err);
  process.exit(1);
});
