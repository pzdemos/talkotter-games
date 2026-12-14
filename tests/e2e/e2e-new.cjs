// OtterPlay 新 10 款双人联调（playwright-core 1.65 + chromium-1254）
const { chromium } = require('/root/NoteNexus/node_modules/playwright-core');

const BASE = 'https://duo.haoaiganfan.top';
const results = [];
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, cond, extra = '') {
  results.push([name, !!cond, extra]);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
}

async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, ignoreHTTPSErrors: true });
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return { ctx, page };
}

async function createRoom(page, game, name) {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.evaluate((n) => { localStorage.setItem('otterplay:name', n); }, name);
  await page.goto(`${BASE}/r/new?g=${game}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Room code', { timeout: 15000 });
  return (await page.locator('.font-display.text-4xl').first().innerText()).trim();
}

async function joinRoom(page, code, name) {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.evaluate((n) => localStorage.setItem('otterplay:name', n), name);
  await page.goto(`${BASE}/r/${code}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('header', { timeout: 15000 });
}


const BOARD_VB = { reversi: '0 0 8 8', dots: '0 0 4.9 4.9', hex: '0 0 10.6 8.7' };
async function boardSvg(p, game) {
  return p.locator(`svg[viewBox="${BOARD_VB[game]}"]`).first();
}
async function physClick(p, game, vx, vy) {
  const svg = await boardSvg(p, game);
  const box = await svg.boundingBox();
  const vb = BOARD_VB[game].split(' ');
  const x = box.x + (vx / parseFloat(vb[2])) * box.width;
  const y = box.y + (vy / parseFloat(vb[3])) * box.height;
  await page_mouse(p, x, y);
}
async function page_mouse(p, x, y) {
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.up();
}

const gameOver = (p) => p.evaluate(() => /You win!|wins|tie!/.test(document.body.innerText));

// ---------- 黑白棋：镜像翻转判定，双方对下到终局 ----------
async function playReversi(pa, pb) {
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const readBoard = (p) => p.evaluate(() => {
    const svg = document.querySelector('svg[viewBox="0 0 8 8"]');
    const out = new Array(64).fill(0);
    for (const c of svg.querySelectorAll('circle[fill]')) {
      const f = c.getAttribute('fill');
      if (f.startsWith('rgba')) continue; // 棋子高光
      const cx = parseFloat(c.getAttribute('cx')), cy = parseFloat(c.getAttribute('cy'));
      const i = Math.floor(cy - 0.5) * 8 + Math.floor(cx - 0.5);
      if (i >= 0 && i < 64) out[i] = f.includes('142') ? 1 : 2;
    }
    return out;
  });
  const legal = (board, mark) => {
    const foe = 3 - mark, out = [];
    for (let i = 0; i < 64; i++) {
      if (board[i] !== 0) continue;
      const r = Math.floor(i / 8), c = i % 8;
      for (const [dr, dc] of DIRS) {
        let rr = r + dr, cc = c + dc, seen = 0;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === foe) { seen++; rr += dr; cc += dc; }
        if (seen && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === mark) { out.push(i); break; }
      }
    }
    return out;
  };
  const clickCell = (p, i) => physClick(p, 'reversi', (i % 8) + 0.5, Math.floor(i / 8) + 0.5);

  const pages = [[pa, 1], [pb, 2]];
  let over = false;
  for (let ply = 0; ply < 80 && !over; ply++) {
    const [p, mark] = pages[ply % 2];
    const board = await readBoard(p);
    const mv = legal(board, mark);
    if (mv.length) { await clickCell(p, mv[0]); await sleep(420); }
    if (ply % 4 === 3) over = await gameOver(pa);
  }
  await sleep(900);
  check('reversi: reached game over', over || (await gameOver(pa)), '80-ply budget');
}

// ---------- 点格棋：40 条边无脑画完即终局 ----------
async function playDots(pa, pb) {
  const nextEdge = (p) => p.evaluate(() => {
    const svg = document.querySelector('svg[viewBox="0 0 4.9 4.9"]');
    const drawn = new Set([...svg.querySelectorAll('line')].map((l) => `${l.getAttribute('x1')},${l.getAttribute('y1')},${l.getAttribute('x2')},${l.getAttribute('y2')}`));
    const cand = [];
    const PAD = 0.45;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
      const k = `${PAD + c},${PAD + r},${PAD + c + 1},${PAD + r}`;
      if (!drawn.has(k)) cand.push([PAD + c + 0.5, PAD + r]);
    }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      const k = `${PAD + c},${PAD + r},${PAD + c},${PAD + r + 1}`;
      if (!drawn.has(k)) cand.push([PAD + c, PAD + r + 0.5]);
    }
    return cand.length ? cand[0] : null;
  });
  let over = false;
  let guard = 0;
  while (!over && guard++ < 300) {
    if (await gameOver(pa)) { over = true; break; }
    // 回合驱动：找「Your move」的那一页
    let actor = null;
    for (const p of [pa, pb]) {
      if ((await p.locator('text=Your move').count()) > 0) { actor = p; break; }
    }
    if (!actor) { await sleep(280); continue; }
    const edge = await nextEdge(actor);
    if (!edge) break;
    await physClick(actor, 'dots', edge[0], edge[1]);
    await sleep(360);
  }
  over = over || (await gameOver(pa));
  await sleep(900);
  check('dots: reached game over', over || (await gameOver(pa)));
}

// ---------- 跳棋：双方随机走合法着，必吃规则会加速清盘 ----------
async function playCheckers(pa, pb) {
  const readBoard = (p) => p.evaluate(() => {
    const out = new Array(64).fill(0);
    for (let i = 0; i < 64; i++) {
      const btn = document.querySelector(`button[aria-label="sq${i}"]`);
      if (!btn) continue;
      const disc = btn.querySelector('span[style]');
      if (!disc) continue;
      const bg = getComputedStyle(disc).backgroundColor;
      const king = disc.textContent.includes('👑');
      if (bg.includes('62, 142, 109')) out[i] = king ? 3 : 1;
      else if (bg.includes('217, 119, 6')) out[i] = king ? 4 : 2;
    }
    return out;
  });
  const legal = (board, seat) => {
    const owner = (v) => (v === 1 || v === 3 ? 0 : v === 2 || v === 4 ? 1 : -1);
    const fwd = seat === 0 ? -1 : 1;
    const eats = [], slides = [];
    for (let i = 0; i < 64; i++) {
      if (owner(board[i]) !== seat) continue;
      const r = Math.floor(i / 8), c = i % 8;
      const king = board[i] >= 3;
      const dirs = king ? [[fwd, -1], [fwd, 1], [-fwd, -1], [-fwd, 1]] : [[fwd, -1], [fwd, 1]];
      for (const [dr, dc] of dirs) {
        const mr = r + dr, mc = c + dc;
        if (mr < 0 || mr > 7 || mc < 0 || mc > 7) continue;
        const mid = board[mr * 8 + mc];
        const tr = r + 2 * dr, tc = c + 2 * dc;
        if (tr >= 0 && tr < 8 && tc >= 0 && tc < 8 && mid !== 0 && owner(mid) === 1 - seat && board[tr * 8 + tc] === 0) eats.push({ from: i, to: tr * 8 + tc });
        if (board[mr * 8 + mc] === 0) slides.push({ from: i, to: mr * 8 + mc });
      }
    }
    return eats.length ? eats : slides;
  };
  const moveP = async (p, mv) => {
    await p.click(`button[aria-label="sq${mv.from}"]`, { timeout: 2000 });
    await sleep(120);
    await p.click(`button[aria-label="sq${mv.to}"]`, { timeout: 2000 });
  };
  const pages = [[pa, 0], [pb, 1]];
  let over = false;
  for (let ply = 0; ply < 120 && !over; ply++) {
    const [p, seat] = pages[ply % 2];
    const board = await readBoard(p);
    const mvs = legal(board, seat);
    if (!mvs.length) { over = await gameOver(pa); if (over) break; await sleep(300); continue; }
    const mv = mvs[Math.floor(Math.random() * mvs.length)];
    await moveP(p, mv);
    await sleep(380);
    if (ply % 4 === 3) over = await gameOver(pa);
  }
  await sleep(900);
  check('checkers: reached game over', over || (await gameOver(pa)), '120-ply budget');
}

// ---------- 六贯棋：A 铺直列连上下 ----------
async function playHex(pa, pb) {
  const center = (i) => {
    const r = Math.floor(i / 9), c = i % 9, R = 0.5;
    return [Math.sqrt(3) * R * (c + r / 2) + 0.9, 1.5 * R * r + 0.9];
  };
  const tapCell = (p, i) => {
    const [cx, cy] = center(i);
    return physClick(p, 'hex', cx, cy);
  };
  for (let r = 0; r < 9; r++) {
    await tapCell(pa, r * 9 + 4); await sleep(430);
    if (r < 8) {
      const junk = await pb.evaluate(() => {
        const polys = document.querySelector('svg[viewBox="0 0 10.6 8.7"]').querySelectorAll('polygon');
        for (let k = 0; k < polys.length; k++) if (!polys[k].getAttribute('fill')) return k;
        return -1;
      });
      if (junk >= 0) { await tapCell(pb, junk); await sleep(430); }
    }
  }
  await sleep(900);
  check('hex: A wins with vertical link', (await pa.locator('text=You win!').count()) > 0);
  check('hex: B sees loss', (await pb.locator('text=wins').count()) > 0);
}

// ---------- 扫雷对决：双方乱点，15% 步骤踩雷率很快终局 ----------
async function playMines(pa, pb) {
  const pages = [pa, pb];
  const deadline = Date.now() + 60000;
  let clicks = 0;
  while (Date.now() < deadline) {
    if (await gameOver(pa)) break;
    for (const p of pages) {
      const done = await p.evaluate(() => {
        const btns = [...document.querySelectorAll('button[aria-label^="m"]')].filter((b) => !b.className.includes('aspect-square') || true);
        const closed = btns.filter((b) => !b.textContent.trim() && !b.className.includes('dark:bg-stone-700/70') === false);
        const all = [...document.querySelectorAll('button[aria-label^="m"]')];
        const unopened = all.filter((b) => {
          const cls = b.className;
          return cls.includes('bg-stone-300/80');
        });
        if (!unopened.length) return -1;
        return parseInt(unopened[Math.floor(Math.random() * unopened.length)].getAttribute('aria-label').slice(1), 10);
      });
      if (done >= 0) { await p.click(`button[aria-label="m${done}"]`, { timeout: 1000 }).catch(() => {}); clicks++; }
    }
    await sleep(260);
  }
  await sleep(900);
  check('mines: reached game over', await gameOver(pa), `clicks=${clicks}`);
}

// ---------- 24 点对决：A 连解 3 轮 ----------
async function playTwentyFour(pa, pb) {
  const solve24 = (nums) => {
    const OPS = ['+', '-', '*', '/'];
    const rec = (d, vals, refs) => {
      if (vals.length === 1) return Math.abs(vals[0] - 24) < 1e-6 ? [] : null;
      const slot = 'r' + d;
      for (let i = 0; i < vals.length; i++) for (let j = 0; j < vals.length; j++) {
        if (i === j) continue;
        for (const op of OPS) {
          if (op === '-' && vals[j] > vals[i]) continue;
          if (op === '/' && vals[j] === 0) continue;
          const nv = op === '+' ? vals[i] + vals[j] : op === '-' ? vals[i] - vals[j] : op === '*' ? vals[i] * vals[j] : vals[i] / vals[j];
          const sub = rec(d + 1, [...vals.filter((_, k) => k !== i && k !== j), nv], [...refs.filter((_, k) => k !== i && k !== j), slot]);
          if (sub) return [{ a: refs[i], op, b: refs[j] }, ...sub];
        }
      }
      return null;
    };
    return rec(0, nums.map(Number), nums.map((_, i) => String(i)));
  };
  const readCards = (p) => p.evaluate(() => {
    const out = [];
    for (const b of document.querySelectorAll('button[aria-label^="card-"]')) {
      if (b.disabled) continue;
      const v = parseFloat(b.textContent);
      out.push({ ref: b.getAttribute('aria-label').replace('card-', ''), val: v });
    }
    return out;
  });
  const clickCard = (p, ref) => p.click(`button[aria-label="card-${ref}"]`, { timeout: 3000 });
  const clickOp = (p, op) => p.click(`button[aria-label="op-${op}"]`, { timeout: 3000 });

  for (let round = 0; round < 3; round++) {
    let solved = false;
    for (let attempt = 0; attempt < 6 && !solved; attempt++) {
      const cards = await readCards(pa);
      const orig = cards.filter((c) => /^\d$/.test(c.ref)).map((c) => c.val);
      if (orig.length < 4) { await sleep(600); continue; }
      const steps = solve24(orig);
      if (!steps) { await sleep(1200); continue; } // 等换题
      // 回放点击
      let ok = true;
      for (const st of steps) {
        const refA = cards.find((c) => c.ref === st.a)?.ref;
        const refB = cards.find((c) => c.ref === st.b)?.ref;
        await clickCard(pa, st.a).catch(() => { ok = false; });
        await sleep(200);
        await clickCard(pa, st.b).catch(() => { ok = false; });
        await sleep(250);
        if (!ok) break;
        await clickOp(pa, st.op).catch(() => { ok = false; });
        await sleep(420);
      }
      if (!ok) { await sleep(800); continue; }
      // 等 fx/下一轮
      for (let t = 0; t < 20; t++) {
        await sleep(400);
        const txt = await pa.evaluate(() => document.querySelector('main')?.innerText ?? '');
        if (/Round 4|第 4 轮|nailed|抢答/.test(txt)) { solved = true; break; }
        const scores = await pa.evaluate(() => (document.querySelector('main')?.innerText.match(/^\s*(\d)\s*\n?\s*(\d)/) || [])[0]);
        void scores;
        const cardState = await readCards(pa);
        if (cardState.filter((c) => /^\d$/.test(c.ref) && !c.disabled).length === 4) {
          // 新牌已发 → 本轮提交生效
          solved = true; break;
        }
      }
    }
    void solved;
  }
  await sleep(1200);
  check('twentyfour: A wins 3 rounds', (await pa.locator('text=You win!').count()) > 0);
}

// ---------- 记忆回响：盲点判负闭环（正向玩法由 bot E2E 覆盖） ----------
async function playEcho(pa, pb) {
  // A 盲点一盏（大概率错判负）→ 终局
  for (let k = 0; k < 6; k++) {
    if (await gameOver(pa)) break;
    await pa.click(`button[aria-label="lamp-${k % 4}"]`, { timeout: 2000 }).catch(() => {});
    await sleep(900);
  }
  await sleep(900);
  check('echo: wrong tap ends game', await gameOver(pa));
  // 再战闭环
  await pa.getByRole('button', { name: 'Rematch' }).click().catch(() => {}); await sleep(400);
  await pb.getByRole('button', { name: 'Rematch' }).click().catch(() => {}); await sleep(1400);
  check('echo: rematch restarts', (await pa.locator('button[aria-label^="lamp"]').count()) === 4);
}

// ---------- 打地鼠：30 秒双方点獭崽 ----------
async function playWhack(pa, pb) {
  const pages = [pa, pb];
  const deadline = Date.now() + 45000;
  let hits = 0;
  while (Date.now() < deadline) {
    if (await gameOver(pa)) break;
    for (const p of pages) {
      const hole = await p.evaluate(() => {
        const btns = [...document.querySelectorAll('button[aria-label^="hole-"]')];
        const h = btns.find((b) => b.textContent.includes('🦦'));
        return h ? h.getAttribute('aria-label') : null;
      });
      if (hole) { await p.click(`button[aria-label="${hole}"]`, { timeout: 500 }).catch(() => {}); hits++; }
    }
    await sleep(140);
  }
  await sleep(1200);
  check('whack: match completed to over', await gameOver(pa), `hits=${hits}`);
}

// ---------- 猜词决斗：双方各猜词表词，8 次后平局或有人猜中 ----------
async function playWordDuel(pa, pb) {
  const { WORDS5 } = await import('/opt/talkotter-games/server/games/wordduel.mjs');
  const guessA = WORDS5.slice(0, 8);
  const guessB = WORDS5.slice(8, 16);
  for (let k = 0; k < 8; k++) {
    if (await gameOver(pa)) break;
    const ia = pa.locator('input[aria-label="word-input"]');
    if ((await ia.count()) && (await ia.isEnabled())) {
      await ia.fill(guessA[k]); await ia.press('Enter'); await sleep(650);
    }
    if (await gameOver(pa)) break;
    const ib = pb.locator('input[aria-label="word-input"]');
    if ((await ib.count()) && (await ib.isEnabled())) {
      await ib.fill(guessB[k]); await ib.press('Enter'); await sleep(650);
    }
  }
  await sleep(1200);
  check('wordduel: game ended (win or draw)', await gameOver(pa));
  check('wordduel: hints colored on board', (await pa.locator('span.animate-pop-in').count()) > 0);
}

// ---------- 猜拳天梯：双方出拳到 3 分 ----------
async function playRps(pa, pb) {
  const FISTS = ['Rock', 'Paper', 'Scissors'];
  const deadline = Date.now() + 45000;
  let throws = 0;
  let round = 0;
  while (Date.now() < deadline) {
    if (await gameOver(pa)) break;
    // A 出轮换手，B 出克制手 → 必分胜负
    const aHand = round % 3;
    const bHand = (aHand + 1) % 3;
    const ba = pa.locator(`button[aria-label^="${FISTS[aHand]}"]`).first();
    if ((await ba.count()) && (await ba.isEnabled())) {
      await ba.click({ timeout: 600 }).catch(() => {});
      throws++;
    }
    await sleep(250);
    const bb = pb.locator(`button[aria-label^="${FISTS[bHand]}"]`).first();
    if ((await bb.count()) && (await bb.isEnabled())) {
      await bb.click({ timeout: 600 }).catch(() => {});
      throws++;
      round++; // 揭晓后才进下一轮；若本手被拒，下一轮重复也无害
    }
    await sleep(350);
  }
  await sleep(1200);
  check('rps: match completed to over', await gameOver(pa), `throws=${throws}`);
}

const PLAYERS = { reversi: playReversi, dots: playDots, checkers: playCheckers, hex: playHex, mines: playMines, twentyfour: playTwentyFour, echo: playEcho, whack: playWhack, wordduel: playWordDuel, rps: playRps };

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(PLAYERS);
  for (const game of ONLY) {
    console.log(`\n===== ${game} =====`);
    const A = await newPage(browser), B = await newPage(browser);
    const pa = A.page, pb = B.page;
    const code = await createRoom(pa, game, 'Alice');
    check(`${game}: room code issued`, /^[A-Z2-9]{4}$/.test(code), code);
    await joinRoom(pb, code, 'Bob');
    await sleep(900);
    try {
      await PLAYERS[game](pa, pb);
    } catch (e) {
      check(`${game}: flow exception`, false, String(e).slice(0, 140));
    }
    await pa.screenshot({ path: `/tmp/otter-new-${game}-a.png` });
    await pb.screenshot({ path: `/tmp/otter-new-${game}-b.png` });
    await A.ctx.close(); await B.ctx.close();
  }
  await browser.close();

  const uniq = [...new Set(errors.map((e) => e.trim()))].filter((e) => !e.includes('favicon'));
  console.log('\n===== page errors =====');
  uniq.slice(0, 12).forEach((e) => console.log('ERR', e.slice(0, 180)));
  check('no page errors', uniq.length === 0, `${uniq.length} unique`);

  const fails = results.filter((r) => !r[1]);
  console.log(`\n===== SUMMARY: ${results.length - fails.length}/${results.length} passed =====`);
  fails.forEach(([name, , extra]) => console.log('  FAIL:', name, extra));
  process.exit(fails.length ? 1 : 0);
})();
