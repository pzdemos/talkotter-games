// OtterPlay 服务端入口：静态托管 client/dist + Socket.IO 房间
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './rooms.mjs';
import { GAME_META } from './games/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '../client/dist');
const PORT = Number(process.env.PORT || 3910);
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.rooms.size }));
app.get('/api/games', (_req, res) => res.json(Object.values(GAME_META)));

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
      else if (filePath.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    },
  }));
  // SPA 回退（/r/ABCD 等直链）
  app.get(/^\/(?!socket\.io|api|healthz).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(DIST, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true },
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

const rooms = new RoomManager(io);
const STICKERS = new Set(['hi', 'lol', 'wow', 'love', 'sad', 'ok']);

io.on('connection', (socket) => {
  let bound = null; // {code, seat, token}

  const bind = (room, seat, token, name) => {
    bound = { code: room.code, seat, token };
    rooms.attach(room, seat, socket.id, name);
  };

  socket.on('room:create', ({ gameId, name } = {}, ack = () => {}) => {
    const r = rooms.create(String(gameId), name);
    if (r.error) return ack({ error: r.error });
    const room = rooms.rooms.get(r.code);
    bind(room, r.seat, r.token, name);
    ack({ ok: true, code: r.code, seat: r.seat, token: r.token });
  });

  socket.on('room:join', ({ code, name } = {}, ack = () => {}) => {
    const r = rooms.join(String(code), name);
    if (r.error) return ack({ error: r.error });
    const room = rooms.rooms.get(r.code);
    bind(room, r.seat, r.token, name);
    ack({ ok: true, code: r.code, seat: r.seat, token: r.token });
  });

  socket.on('room:bot', (_payload, ack = () => {}) => {
    const ref = bound;
    const room = ref && rooms.rooms.get(ref.code);
    if (!room) return ack({ error: 'not-found' });
    ack(rooms.addBot(room.code));
  });

  socket.on('room:rejoin', ({ code, token, name } = {}, ack = () => {}) => {
    const r = rooms.rejoin(String(code), String(token));
    if (r.error) return ack({ error: r.error });
    bind(r.room, r.seat, r.token);
    if (name) rooms.rename(socket.id, name);
    ack({ ok: true, code: r.code, seat: r.seat });
  });

  socket.on('move', (payload, ack = () => {}) => {
    const r = rooms.move(socket.id, payload);
    r.error ? ack(r) : ack({ ok: true, ...(r.result !== undefined ? { result: r.result } : {}) });
  });

  socket.on('rematch', (ok, ack = () => {}) => ack(rooms.setRematch(socket.id, ok)));
  socket.on('rename', (name) => rooms.rename(socket.id, name));
  socket.on('poke', (sticker, ack = () => {}) => ack(rooms.poke(socket.id, sticker, STICKERS)));
  socket.on('room:leave', () => rooms.leave(socket.id));
  socket.on('disconnect', () => rooms.detach(socket.id));
});

function sanitize(s) {
  return String(s ?? '').trim().slice(0, 16);
}

server.listen(PORT, HOST, () => {
  console.log(`[otterplay] listening on http://${HOST}:${PORT}`);
});
