# OtterPlay · 獭游馆

Two-player real-time games suite for [TalkOtter](https://talkotter.com) — 18 handcrafted duels that play in the browser with nothing but a room link.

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
| Reversi | turn-based | 8×8 flips, auto-pass, positional AI |
| Dots & Boxes | turn-based | 5×5 dots, chain-grant rule, gift-avoiding AI |
| Checkers | turn-based | forced captures, multi-jump, coronation, 40-move draw rule |
| Hex | turn-based | 9×9 rhombus, golden win-path, Dijkstra-shortest-path AI |
| Mine Duel | real-time | one shared 12×12 field, race to 40 safe cells, boom = instant loss |
| Twenty-Four | real-time | merge 4 cards with +−×÷ to hit 24, first to 3 rounds |
| Echo | turn-based | repeat the light sequence then add one, wrong tap loses |
| Whack-a-Mole | real-time | same otter pops for both, first tap scores, 30s |
| Word Duel | real-time | shared-blackboard Wordle for two, 5-letter EN list |
| Fist Ladder | real-time | simultaneous RPS reveal, first to 3, throw history public |

All game logic is **server-authoritative** (Socket.IO): hidden info (memory card faces, battleship fleets, mine positions, the secret word) never reaches the opponent's client.

## AI Otter (auto companion)

Don't have a friend around? Hit **Summon AI Otter** in the waiting room — an AI otter takes seat two and plays all games except Draw & Guess (no vision, no fake guessing — honest by design).

- Server-authoritative bots run on the same masked views a human client would get: the memory bot can't peek at the deck, the battleship bot can't see your fleet, the mines bot reads only revealed numbers and flags, the word-duel bot infers from the shared blackboard alone.
- Human-like pacing (0.5–1.7s "thinking"), sampled reaction times (220–420ms), occasional false starts / wrong taps, memory with a forget rate.
- End of match: the bot sends a sticker (party / sad / ok) and auto-accepts the rematch.
- Brains: gomoku pattern heuristics · connect4 alpha-beta (depth 5) · ultimate TTT weighted evaluation · battleship hunt/target + parity · memory known-pair lookup · sliding puzzle BFS · reversi position weights + corner-denial · dots third-edge avoidance · checkers minimax (depth 4) · hex dual Dijkstra shortest paths · mines constraint solver + edge guessing · twentyfour exhaustive solver · echo server-truth recall · whack sampled reflexes · wordduel blackboard candidate filtering + letter frequency · rps first-order Markov exploitation.

## Architecture

```
├── server/            Node ESM, zero framework (express + socket.io)
│   ├── index.mjs      HTTP static + Socket.IO wiring
│   ├── rooms.mjs      Room manager: 4-char codes, reconnect tokens,
│   │                  30s disconnect grace, rematch with first-player swap
│   └── games/*.mjs    One authoritative engine per game
│                      interface: create/move/view(seat)/tick
└── client/            React 19 + Vite 6 + TS + Tailwind 3
```

## Tests

- `node --test tests/*.test.mjs` — engine + bot-brain unit tests (120)
- `node tests/e2e/e2e.cjs` — two-player full-loop, old 8 games (33 checks)
- `node tests/e2e/e2e-new.cjs` — two-player full-loop, new 10 games (24 checks)
- `node tests/e2e/bot-e2e.cjs` — vs-AI full-loop, 17 games + drawguess exclusion (71 checks)
- `node tests/e2e/url-regression.cjs` — URL lifecycle (snowballing fix)
