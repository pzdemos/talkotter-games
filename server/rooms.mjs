// 房间管理：4 位房间码、断线 30s 保护、重连令牌、再战换先
import { makeCode, makeToken } from './util.mjs';
import { GAMES } from './games/index.mjs';

const DISCONNECT_GRACE_MS = 30_000;
const ROOM_TTL_MS = 2 * 60 * 60_000; // 空房最长保留

export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map(); // code → room
    this.sockets = new Map(); // socketId → {code, seat}
    setInterval(() => this.sweep(), 60_000);
  }

  create(gameId, name) {
    const engine = GAMES[gameId];
    if (!engine) return { error: 'unknown-game' };
    let code = makeCode();
    while (this.rooms.has(code)) code = makeCode();
    const room = {
      code,
      gameId,
      engine,
      state: null,
      phase: 'waiting',
      first: 0, // 本局先手座位；再战时轮换
      lastRoundFirst: null,
      rematch: [false, false],
      players: [null, null], // {token, name, socketId, present, disconnectTimer}
      createdAt: Date.now(),
      tickTimer: null,
    };
    const seat = 0;
    const token = makeToken();
    room.players[seat] = { token, name: sanitizeName(name), socketId: null, present: false, disconnectTimer: null };
    this.rooms.set(code, room);
    return { code, seat, token };
  }

  join(code, name) {
    const room = this.rooms.get(String(code || '').toUpperCase());
    if (!room) return { error: 'not-found' };
    const seat = room.players[0] ? (room.players[1] ? -1 : 1) : 1; // seat0 给房主
    if (seat < 0) return { error: 'full' };
    const token = makeToken();
    room.players[seat] = { token, name: sanitizeName(name), socketId: null, present: false, disconnectTimer: null };
    this.startIfReady(room);
    return { code: room.code, seat, token };
  }

  rejoin(code, token) {
    const room = this.rooms.get(String(code || '').toUpperCase());
    if (!room) return { error: 'not-found' };
    const seat = room.players.findIndex(p => p && p.token === token);
    if (seat < 0) return { error: 'bad-token' };
    return { code: room.code, seat, token, room };
  }

  attach(room, seat, socketId, name) {
    const p = room.players[seat];
    p.socketId = socketId;
    p.present = true;
    if (name) p.name = sanitizeName(name);
    if (p.disconnectTimer) { clearTimeout(p.disconnectTimer); p.disconnectTimer = null; }
    this.sockets.set(socketId, { code: room.code, seat });
    this.startIfReady(room);
    this.broadcast(room, { event: 'peer-online', seat });
    this.sync(room);
  }

  detach(socketId) {
    const ref = this.sockets.get(socketId);
    if (!ref) return;
    this.sockets.delete(socketId);
    const room = this.rooms.get(ref.code);
    if (!room) return;
    const p = room.players[ref.seat];
    if (!p || p.socketId !== socketId) return;
    p.socketId = null;
    p.present = false;
    p.disconnectTimer = setTimeout(() => {
      this.broadcast(room, { event: 'room-closed', reason: 'peer-timeout' });
      this.close(room.code);
    }, DISCONNECT_GRACE_MS);
    this.broadcast(room, { event: 'peer-offline', seat: ref.seat });
    this.sync(room);
  }

  leave(socketId) {
    const ref = this.sockets.get(socketId);
    if (!ref) return;
    this.sockets.delete(socketId);
    const room = this.rooms.get(ref.code);
    if (!room) return;
    this.broadcast(room, { event: 'room-closed', reason: 'peer-left' });
    this.close(room.code);
  }

  move(socketId, payload) {
    const ref = this.sockets.get(socketId);
    const room = ref && this.rooms.get(ref.code);
    if (!room || room.phase !== 'playing') return { error: 'not-playing' };
    const r = room.engine.move(room.state, ref.seat, payload);
    if (r.error) return r;
    if (room.state.over && !room.overAt) {
      room.phase = 'over';
      room.overAt = Date.now();
      room.rematch = [false, false];
      this.stopTick(room);
    }
    if (room.state.fx?.length) {
      this.emitAll(room, 'fx', { fx: room.state.fx });
      room.state.fx = [];
    }
    this.sync(room);
    return r;
  }

  setRematch(socketId, ok) {
    const ref = this.sockets.get(socketId);
    const room = ref && this.rooms.get(ref.code);
    if (!room || room.phase !== 'over') return { error: 'not-over' };
    room.rematch[ref.seat] = !!ok;
    if (room.rematch[0] && room.rematch[1]) {
      room.lastRoundFirst = room.first;
      room.first = 1 - room.first; // 先手轮换
      room.state = room.engine.create({ first: room.first });
      room.phase = 'playing';
      room.overAt = null;
      room.rematch = [false, false];
      this.startTick(room);
    }
    this.sync(room);
    return { ok: true };
  }

  rename(socketId, name) {
    const ref = this.sockets.get(socketId);
    const room = ref && this.rooms.get(ref.code);
    if (!room) return;
    room.players[ref.seat].name = sanitizeName(name);
    this.sync(room);
  }

  poke(socketId, sticker, allowed) {
    const ref = this.sockets.get(socketId);
    const room = ref && this.rooms.get(ref.code);
    if (!room || !allowed.has(sticker)) return { error: 'bad-sticker' };
    const now = Date.now();
    const p = room.players[ref.seat];
    if (p.lastPoke && now - p.lastPoke < 2500) return { error: 'cooldown' };
    p.lastPoke = now;
    this.emitSeat(room, 1 - ref.seat, 'poke', { from: ref.seat, sticker });
    return { ok: true };
  }

  startIfReady(room) {
    if (room.phase === 'waiting' && room.players[0]?.present && room.players[1]?.present) {
      room.phase = 'playing';
      room.state = room.engine.create({ first: room.first });
      this.startTick(room);
    }
  }

  startTick(room) {
    if (!room.engine.tick || room.tickTimer) return;
    room.tickTimer = setInterval(() => {
      if (room.phase !== 'playing' || !room.state) return;
      const changed = room.engine.tick(room.state, Date.now());
      if (room.state.fx?.length) {
        this.emitAll(room, 'fx', { fx: room.state.fx });
        room.state.fx = [];
      }
      if (changed) this.sync(room);
    }, 400);
  }

  stopTick(room) {
    if (room.tickTimer) { clearInterval(room.tickTimer); room.tickTimer = null; }
  }

  close(code) {
    const room = this.rooms.get(code);
    if (!room) return;
    this.stopTick(room);
    for (const p of room.players) {
      if (p?.disconnectTimer) clearTimeout(p.disconnectTimer);
    }
    for (const [sid, ref] of this.sockets) {
      if (ref.code === code) this.sockets.delete(sid);
    }
    this.rooms.delete(code);
  }

  sweep() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      const anyPresent = room.players.some(p => p?.present);
      const anchor = Math.max(room.createdAt, room.overAt ?? 0);
      if (!anyPresent && now - anchor > ROOM_TTL_MS) this.close(code);
    }
  }

  // 向两座位各发一份按座位裁剪的完整房间状态
  sync(room) {
    for (const seat of [0, 1]) {
      const p = room.players[seat];
      if (!p?.present) continue;
      const data = room.state && room.engine.view ? room.engine.view(room.state, seat) : null;
      p.socketId && this.io.to(p.socketId).emit('room:state', {
        code: room.code,
        gameId: room.gameId,
        phase: room.phase,
        you: seat,
        names: [room.players[0]?.name ?? '', room.players[1]?.name ?? ''],
        presence: [!!room.players[0]?.present, !!room.players[1]?.present],
        first: room.first,
        rematch: room.rematch,
        over: room.state?.over ?? null,
        data,
      });
    }
  }

  broadcast(room, msg) {
    this.emitAll(room, msg.event, msg);
  }

  emitAll(room, event, payload) {
    for (const seat of [0, 1]) {
      this.emitSeat(room, seat, event, payload);
    }
  }

  emitSeat(room, seat, event, payload) {
    const p = room.players[seat];
    if (p?.present && p.socketId) this.io.to(p.socketId).emit(event, payload);
  }
}

function sanitizeName(s) {
  const t = String(s ?? '').trim().slice(0, 16);
  return t || '';
}
