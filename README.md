# OtterPlay · 獭游馆

Two-player real-time games suite for [TalkOtter](https://talkotter.com) — 8 handcrafted duels that play in the browser with nothing but a room link.

**Local: https://duo.haoaiganfan.top** · production target: `games.talkotter.com` (LA, later)

## Games

| Game | Type | Notes |
|------|------|-------|
| Gomoku | turn-based | 15×15, five-in-a-row, win-line highlight |
| Connect Four | turn-based | gravity drop with bounce physics |
| Ultimate Tic-Tac-Toe | turn-based | 9 boards, last cell routes rival's board |
| Battleship | turn-based | classic fleet, hit grants another shot, sunken ships revealed |
| Otter Memory | turn-based | 8 pairs of otter stickers, match grants extra flip |
| Draw & Guess | real-time | live stroke relay, 3-word choice, close-guess hint, 4 rounds |
| Reaction Duel | real-time | light rounds + color-match rounds, first to 5 |
| Slide Race | real-time | identical shuffle both sides, first to restore order |

All game logic is **server-authoritative** (Socket.IO): hidden info (memory card faces, battleship fleets, secret words) never reaches the opponent's client.

## AI Otter (auto companion)

Don't have a friend around? Hit **Summon AI Otter** in the waiting room — an AI otter takes seat two and plays all games except Draw & Guess (no vision, no fake guessing — honest by design).

- Server-authoritative bots run on the same masked views a human client would get: the memory bot can't peek at the deck, the battleship bot can't see your fleet.
- Human-like pacing (0.5–1.7s "thinking"), sampled reaction times (240–420ms), occasional false starts / wrong-color taps, memory with a 30% forget rate.
- End of match: the bot sends a sticker (party / sad / ok) and auto-accepts the rematch.
- Brains: gomoku pattern heuristics · connect4 alpha-beta minimax (depth 5) · ultimate TTT weighted evaluation · battleship hunt/target + parity sweep · memory known-pair lookup · sliding puzzle BFS at human pace.

## Architecture

```
├── server/            Node ESM, zero framework (express + socket.io)
│   ├── index.mjs      HTTP static + Socket.IO wiring
│   ├── rooms.mjs      Room manager: 4-char codes, reconnect tokens,
│   │                  30s disconnect grace, rematch with first-player swap
│   └── games/*.mjs    One authoritative engine per game
│                      interface: create/move/view(seat)/tick
└── client/            React 19 + Vite 6 + TS + Tailwind 3
    └── src/
        ├── tokens.css  Design tokens shared with chat-client (otter lodge v2)
        ├── i18n.tsx    EN/中文 full copy
        ├── net.ts      Socket.IO session + reconnect (localStorage token)
        └── games/      One component per game + registry
```

- **Seat glaze system**: seat 0 = onsen green `#3E8E6D`, seat 1 = amber `#D97706` — the exact friend/opponent colors of the chat client's icebreaker cards. Stones, discs, fleets, memory claims, progress bars all inherit them.
- **Design tokens** mirror chat-client (水獭旅馆 v2): warm white `#FFFDF8`, paper `#F5F0E8`, charcoal `#211E19`/`#2A261F`, Quicksand/Outfit fonts, paper-noise overlay, gold hairlines, `btn-lodge` shadows, pop curves `cubic-bezier(.34,1.56,.64,1)`.
- `?embed=1` hides site chrome for future iframe embedding inside the chat client.
- i18n: `?lang=en|zh`, persisted, auto-detected. Structure ready for the full 15-language set.

## Protocol (Socket.IO)

Client → server: `room:create` / `room:join` / `room:rejoin` / `move` / `rematch` / `rename` / `poke` / `room:leave`
Server → client: `room:state` (per-seat view), `poke`, `fx`, `room-closed`, `peer-online/offline`

## Develop & deploy

```bash
npm install && npm --prefix client install
npm test                      # 40 engine unit tests
npm --prefix client run dev   # vite dev (proxies /socket.io → :3910)
npm run deploy                # build → rsync /var/www/talkotter-games → systemd restart
```

Server runs via `talkotter-games.service` (port 3910, loopback only); nginx `duo.haoaiganfan.top` serves static + `/socket.io` upgrade proxy.

## Later (OVC overseas)

1. Deploy the same image on the LA VPS, systemd + nginx `games.talkotter.com` (CF DNS, grey cloud).
2. Chat client integration: share `?embed=1&n=<nickname>` room links into chats; the composer `+` tray gets an OtterPlay entry. No chat-client code changes required.
