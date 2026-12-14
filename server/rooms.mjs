// 房间管理：4 位房间码、断线 30s 保护、重连令牌、再战换先、AI 水獭陪玩
import { makeCode, makeToken } from './util.mjs';
import { GAMES } from './games/index.mjs';
import * as botBrains from './bot.mjs';

const DISCONNECT_GRACE_MS = 30_000;
const ROOM_TTL_MS = 2 * 60 * 60_000; // 空房最长保留
const rnd = (a, b) => a + Math.random() * (b - a);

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
    if (!room) return { error: 'not-playing' };
    return this.moveRaw(room, ref.seat, payload);
  }

  setRematch(socketId, ok) {
    const ref = this.sockets.get(socketId);
    const room = ref && this.rooms.get(ref.code);
    if (!room || room.phase !== 'over') return { error: 'not-over' };
    return this.setRematchBySeat(room, ref.seat, ok);
  }

  setRematchBySeat(room, seat, ok) {
    if (room.phase !== 'over') return { error: 'not-over' };
    room.rematch[seat] = !!ok;
    if (room.rematch[0] && room.rematch[1]) {
      room.lastRoundFirst = room.first;
      room.first = 1 - room.first; // 先手轮换
      room.state = room.engine.create({ first: room.first });
      room.phase = 'playing';
      room.overAt = null;
      room.rematch = [false, false];
      room.botOverArmed = false;
      this.startTick(room);
    }
    this.sync(room);
    return { ok: true };
  }

  // AI 水獭入座（等待室、座位 1）
  addBot(code) {
    const room = this.rooms.get(String(code || '').toUpperCase());
    if (!room) return { error: 'not-found' };
    if (room.phase !== 'waiting') return { error: 'not-waiting' };
    if (room.players[1]) return { error: 'full' };
    if (!botBrains.supports(room.gameId)) return { error: 'no-bot' };
    room.players[1] = { token: 'bot', name: botBrains.BOT_NAME, socketId: null, present: true, isBot: true, disconnectTimer: null };
    room.hasBot = true;
    room.botState = {};
    room.botTimer = null;
    this.startIfReady(room);
    this.sync(room);
    return { ok: true };
  }

  // 统一的按座位落子入口（人类走 socket 包装，AI 直调）
  moveRaw(room, seat, payload) {
    if (room.phase !== 'playing') return { error: 'not-playing' };
    const r = room.engine.move(room.state, seat, payload);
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

  scheduleBot(room, fn, delay, phaseOk = 'playing') {
    if (room.botTimer) clearTimeout(room.botTimer);
    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      if (this.rooms.get(room.code) !== room) return;
      if (room.phase !== phaseOk) return;
      fn();
    }, delay);
  }

  // AI 水獭的行为调度：每次状态广播后检查一次（动作全部经 setTimeout，无递归）
  botTick(room) {
    if (!room.hasBot) return;
    const seatIdx = room.players.findIndex(p => p?.isBot);
    if (seatIdx < 0) return;

    if (room.phase === 'over') {
      if (room.botOverArmed) return;
      room.botOverArmed = true;
      const winner = room.state?.over?.winner;
      // 终局贴纸 + 自动接受再战
      this.emitSeat(room, 1 - seatIdx, 'poke', {
        from: seatIdx,
        sticker: winner === null ? 'ok' : winner === seatIdx ? 'party' : 'sad',
      });
      this.scheduleBot(room, () => this.setRematchBySeat(room, seatIdx, true), rnd(1300, 2500), 'over');
      return;
    }
    if (room.phase !== 'playing' || !room.state) return;

    const g = room.gameId;
    const view = () => (room.engine.view ? room.engine.view(room.state, seatIdx) : room.state);

    if (g === 'reaction') {
      const plan = botBrains.reactionPlan(view(), room.botState);
      if (plan) this.scheduleBot(room, () => this.moveRaw(room, seatIdx, plan.payload), plan.delay);
      return;
    }
    if (g === 'puzzle') {
      botBrains.puzzlePlan(view(), room.botState);
      if (room.botState.pz && !room.botTimer) {
        this.scheduleBot(room, () => {
          const payload = botBrains.puzzleStep(room.engine.view(room.state, seatIdx), room.botState);
          if (payload) this.moveRaw(room, seatIdx, payload);
        }, rnd(270, 430));
      }
      return;
    }

    // 实时游戏不走回合检查（双方任意时刻可动）
    if (g === 'mines' || g === 'twentyfour' || g === 'whack' || g === 'wordduel' || g === 'rps') {
      if (room.botTimer) return;
      const v = view();
      let plan = null;
      if (g === 'mines') plan = botBrains.minesPlan(v, room.botState);
      else if (g === 'twentyfour') plan = botBrains.twentyfourPlan(v, room.botState);
      else if (g === 'whack') plan = botBrains.whackPlan(v, room.botState);
      else if (g === 'wordduel') plan = botBrains.wordduelPlan(v, seatIdx, room.botState);
      else if (g === 'rps') plan = botBrains.rpsHand(v, seatIdx, room.botState);
      if (plan) this.scheduleBot(room, () => this.moveRaw(room, seatIdx, plan.payload), plan.delay);
      return;
    }

    // 海战布阵不受回合限制（双方各自独立布阵）
    if (g === 'battleship' && room.state.phase === 'placing') {
      if (!room.state.placed[seatIdx]) this.scheduleBot(room, () => this.moveRaw(room, seatIdx, { type: 'random' }), rnd(900, 1900));
      return;
    }

    if (room.state.turn !== seatIdx) return;
    if (room.botTimer) return;

    if (g === 'battleship' && room.state.phase !== 'battle') return;
    if (g === 'memory') {
      if (!room.botState.mem) room.botState.mem = { known: new Map() };
      if (room.state.pending) return;
      if (room.state.flip.length === 1) {
        const first = room.state.flip[0];
        this.scheduleBot(room, () => {
          const i = botBrains.memorySecond(room.engine.view(room.state, seatIdx), seatIdx, room.botState.mem, first);
          if (i !== null && i !== undefined) this.moveRaw(room, seatIdx, { i });
        }, rnd(450, 850));
      } else if (!room.state.flip.length) {
        this.scheduleBot(room, () => {
          const i = botBrains.memoryFlip(room.engine.view(room.state, seatIdx), seatIdx, room.botState.mem);
          if (i !== null && i !== undefined) this.moveRaw(room, seatIdx, { i });
        }, rnd(700, 1500));
      }
      return;
    }

    // 回合制棋类 + 记忆回响（回响的逐步 tap 靠 moveRaw→sync→botTick 链式驱动）
    if (g === 'echo') {
      const plan = botBrains.echoPlan(view(), room.botState);
      if (plan) this.scheduleBot(room, () => this.moveRaw(room, seatIdx, plan.payload), plan.delay);
      return;
    }

    const shotDelay = g === 'battleship' ? rnd(500, 1100) : rnd(750, 1650);
    this.scheduleBot(room, () => {
      const v = view();
      let payload = null;
      if (g === 'gomoku') payload = botBrains.gomokuMove(v, seatIdx);
      else if (g === 'connect4') payload = botBrains.connect4Move(v, seatIdx);
      else if (g === 'uttt') payload = botBrains.utttMove(v, seatIdx);
      else if (g === 'battleship') payload = botBrains.battleshipMove(v, seatIdx);
      else if (g === 'reversi') payload = botBrains.reversiMove(v, seatIdx);
      else if (g === 'dots') payload = botBrains.dotsMove(v, seatIdx);
      else if (g === 'checkers') payload = botBrains.checkersMove(v, seatIdx);
      else if (g === 'hex') payload = botBrains.hexMove(v, seatIdx);
      if (payload) this.moveRaw(room, seatIdx, payload);
    }, shotDelay);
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
      // tick 驱动的终局（如打地鼠计时到）也要切房间相位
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
      if (changed || room.phase === 'over') this.sync(room);
    }, 400);
  }

  stopTick(room) {
    if (room.tickTimer) { clearInterval(room.tickTimer); room.tickTimer = null; }
  }

  close(code) {
    const room = this.rooms.get(code);
    if (!room) return;
    this.stopTick(room);
    if (room.botTimer) clearTimeout(room.botTimer);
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
        bots: [!!room.players[0]?.isBot, !!room.players[1]?.isBot],
        first: room.first,
        rematch: room.rematch,
        over: room.state?.over ?? null,
        data,
      });
    }
    this.botTick(room);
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
