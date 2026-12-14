import { useEffect, useRef, useState, useCallback } from 'react';
import { io, type Socket } from 'socket.io-client';

export const socket: Socket = io({
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 800,
});

export type Seat = 0 | 1;

export interface RoomState {
  code: string;
  gameId: string;
  phase: 'waiting' | 'playing' | 'over' | 'closed';
  you: Seat;
  names: [string, string];
  presence: [boolean, boolean];
  bots?: [boolean, boolean];
  first: Seat;
  rematch: [boolean, boolean];
  over: { winner: Seat | null } | null;
  data: any;
}

const TOKEN_KEY = (code: string) => `otterplay:room:${code}`;

export function saveSeat(code: string, token: string, seat: Seat) {
  localStorage.setItem(TOKEN_KEY(code), JSON.stringify({ token, seat }));
}
export function loadSeat(code: string): { token: string; seat: Seat } | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY(code));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// 跨页携带的参数白名单：只保留 embed/lang；g（建房指令）与 n（昵称）用完即弃，
// 否则会像滚雪球一样拼成 /r/new?g=a?g=b?g=c 这种坏链
export function carryParams(): string {
  const sp = new URLSearchParams(location.search);
  const keep = new URLSearchParams();
  for (const k of ['embed', 'lang']) {
    const v = sp.get(k);
    if (v) keep.set(k, v);
  }
  const s = keep.toString();
  return s ? `?${s}` : '';
}

export interface RoomSession {
  state: RoomState | null;
  error: 'not-found' | 'full' | 'unknown-game' | null;
  connected: boolean;
  move: (payload: any) => Promise<{ ok?: boolean; error?: string; result?: any }>;
  rematch: (ok: boolean) => void;
  rename: (name: string) => void;
  poke: (sticker: string) => void;
  summonBot: () => Promise<{ ok?: boolean; error?: string }>;
  leave: () => void;
  pokes: { id: number; from: Seat; sticker: string }[];
  fx: { id: number; type: string; seat?: Seat }[];
  connectedSeat: Seat | null;
}

export function useRoomSession(code: string | null, opts: { createGame?: string; name?: string; enabled?: boolean } = {}): RoomSession {
  const { createGame, name, enabled = true } = opts;
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState<RoomSession['error']>(null);
  const [connected, setConnected] = useState(socket.connected);
  const [pokes, setPokes] = useState<RoomSession['pokes']>([]);
  const [fx, setFx] = useState<RoomSession['fx']>([]);
  const boundRef = useRef(false);
  const idRef = useRef(0);

  const send = useCallback((event: string, payload: any): Promise<any> =>
    new Promise((resolve) => socket.emit(event, payload, (r: any) => resolve(r))), []);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onState = (s: RoomState) => setState(s);
    const onPoke = (p: { from: Seat; sticker: string }) => {
      const id = ++idRef.current;
      setPokes((prev) => [...prev.slice(-4), { id, ...p }]);
      setTimeout(() => setPokes((prev) => prev.filter((x) => x.id !== id)), 2200);
    };
    const onFx = (f: { fx: any[] }) => {
      for (const item of f.fx ?? []) {
        const id = ++idRef.current;
        setFx((prev) => [...prev, { id, ...item }]);
        setTimeout(() => setFx((prev) => prev.filter((x) => x.id !== id)), 1600);
      }
    };
    const onClosed = () => setState((s) => (s ? { ...s, phase: 'closed' as any } : s));

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onState);
    socket.on('poke', onPoke);
    socket.on('fx', onFx);
    socket.on('room-closed', onClosed);
    setConnected(socket.connected);
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onState);
      socket.off('poke', onPoke);
      socket.off('fx', onFx);
      socket.off('room-closed', onClosed);
    };
  }, []);

  // 连接建立后加入/建房（仅一次）
  useEffect(() => {
    if (!enabled || !connected || boundRef.current) return;
    if (code && createGame) {
      // 新建房
      send('room:create', { gameId: createGame, name }).then((r) => {
        if (r.error) return setError(r.error === 'unknown-game' ? 'unknown-game' : 'not-found');
        saveSeat(r.code, r.token, r.seat);
        history.replaceState(null, '', `/r/${r.code}${carryParams()}`);
        boundRef.current = true;
      });
    } else if (code) {
      const saved = loadSeat(code);
      const tryJoin = saved
        ? send('room:rejoin', { code, token: saved.token, name })
        : Promise.resolve({ error: 'bad-token' });
      tryJoin.then((r) => {
        if (r.error) {
          return send('room:join', { code, name }).then((r2) => {
            if (r2.error) return setError(r2.error === 'full' ? 'full' : 'not-found');
            saveSeat(r2.code, r2.token, r2.seat);
            boundRef.current = true;
          });
        }
        boundRef.current = true;
      });
    }
  }, [connected, code, createGame, name, enabled, send]);

  const leave = useCallback(() => {
    socket.emit('room:leave');
    if (code) localStorage.removeItem(TOKEN_KEY(code));
    location.href = `/${carryParams()}`;
  }, [code]);

  return {
    state,
    error,
    connected,
    move: (payload) => send('move', payload),
    rematch: (ok) => socket.emit('rematch', ok),
    rename: (n) => socket.emit('rename', n),
    poke: (sticker) => socket.emit('poke', sticker, () => {}),
    summonBot: () => send('room:bot', {}),
    leave,
    pokes,
    fx,
    connectedSeat: state?.you ?? null,
  };
}

// 快捷创建大厅入口用：点游戏卡 → 跳到 /r/new?g=<id>，RoomPage 统一处理建房
// carry 是 carryParams() 的结果（?embed=1&lang=zh 或空），正确合并为 & 连接
export function gameUrl(gameId: string, carry = '') {
  const q = carry.startsWith('?') ? carry.slice(1) : carry;
  return `/r/new?g=${gameId}${q ? '&' + q : ''}`;
}

export function roomLink(code: string) {
  return `${location.origin}/r/${code}`;
}
