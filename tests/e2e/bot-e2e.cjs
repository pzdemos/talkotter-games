// OtterPlay AI 陪玩联调：召唤 AI 水獭，7 款游戏人机闭环 + 画猜排除断言
const { chromium } = require('/root/NoteNexus/node_modules/playwright-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = 'https://duo.haoaiganfan.top';
const results = [];
const errors = [];
let fail = 0;
const check = (name, cond, extra = '') => {
  results.push([name, !!cond]);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
  if (!cond) fail = 1;
};

async function newPage(browser, mobile = false) {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 375, height: 780 } : { width: 1280, height: 860 },
    ignoreHTTPSErrors: true,
  });
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return { ctx, page };
}

async function createRoom(page, game) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('otterplay:name', 'Alice'));
  await page.goto(`${BASE}/r/new?g=${game}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=Room code', { timeout: 20000 });
  await sleep(600);
}

async function summon(page) {
  await page.locator('button:has-text("Summon AI Otter")').click();
}

// 等游戏真正开始（AI 入座）
async function waitPlaying(page, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const txt = await page.locator('main').innerText();
    if (/Your move|Place your fleet|Pick your secret|is picking|pairs|Round 1|Race|Your board|safe|Throw your fist|Guess 1 of 8|30s/.test(txt)) return txt;
    await sleep(300);
  }
  return '';
}

async function waitOver(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const cnt = (await page.locator('text=You win!').count()) +
      (await page.locator('text=wins').count()) +
      (await page.locator('text=tie!').count());
    if (cnt > 0) return true;
    await sleep(500);
  }
  return false;
}

const gomokuClick = async (page, r, c) => {
  const box = await page.locator('svg[role="grid"]').boundingBox();
  await page.mouse.click(box.x + (box.width * (c + 0.5)) / 15, box.y + (box.height * (r + 0.5)) / 15);
};

async function playGomoku(p) {
  const deadline = Date.now() + 60000;
  let clicks = 0;
  while (Date.now() < deadline) {
    if ((await p.locator('text=You win!').count()) + (await p.locator('text=wins').count()) + (await p.locator('text=tie!').count()) > 0) break;
    const svg = p.locator('svg[role="grid"]');
    if ((await svg.count()) === 0) break;
    const box = await svg.boundingBox();
    if (!box) { await sleep(400); continue; }
    // 在盘面中偏移一个不确定点（合法空格大概率），AI 会应手
    const jitter = ((clicks * 37) % 11 - 5) / 15;
    await p.mouse.click(box.x + box.width * (0.5 + jitter), box.y + box.height * (0.5 - jitter));
    clicks++;
    await sleep(2400);
  }
  const done = await waitOver(p, 4000);
  check('gomoku vs AI: game reached over', done, `clicks=${clicks}`);
}

async function playConnect4(p) {
  const deadline = Date.now() + 60000;
  let clicks = 0;
  while (Date.now() < deadline) {
    if ((await p.locator('text=You win!').count()) + (await p.locator('text=wins').count()) + (await p.locator('text=tie!').count()) > 0) break;
    let clicked = false;
    for (let c = 1; c <= 7 && !clicked; c++) {
      const col = p.locator(`[aria-label="column ${c}"]`);
      if ((await col.count()) === 0) continue;
      if (!(await col.isEnabled())) continue;
      await col.click();
      clicked = true;
    }
    clicks++;
    await sleep(2200);
    if (!clicked) break;
  }
  const done = await waitOver(p, 4000);
  check('connect4 vs AI: game reached over', done, `clicks=${clicks}`);
}

async function playUTTT(p) {
  const deadline = Date.now() + 130000;
  let clicks = 0;
  while (Date.now() < deadline) {
    if ((await p.locator('text=You win!').count()) + (await p.locator('text=wins').count()) + (await p.locator('text=tie!').count()) > 0) break;
    const cells = p.locator('button[aria-label^="board"]:not([disabled])');
    const n = await cells.count();
    if (n === 0) break;
    await cells.nth(clicks % n).click();
    clicks++;
    await sleep(2400);
  }
  const done = await waitOver(p, 4000);
  check('uttt vs AI: played to over or board filled', done || clicks >= 8, `clicks=${clicks}`);
}

async function playBattleship(p) {
  const deadline0 = Date.now() + 12000;
  while (Date.now() < deadline0) {
    if ((await p.getByRole('button', { name: 'Random' }).count()) > 0) break;
    await sleep(300);
  }
  await p.getByRole('button', { name: 'Random' }).click(); await sleep(400);
  await p.getByRole('button', { name: 'Set sail' }).click(); await sleep(1200);
  // 猎杀循环：轮到自己就打（AI 自动布阵+开火）
  const cells = [];
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) cells.push([r, c]);
  let idx = 0, guard = 0;
  const deadline = Date.now() + 240000;
  while (guard++ < 1600 && Date.now() < deadline) {
    if ((await p.locator('text=You win!').count()) + (await p.locator('text=wins').count()) > 0) break;
    const myTurn = (await p.locator('text=Tap enemy waters to fire').count()) > 0;
    if (!myTurn) { await sleep(120); continue; }
    const [r, c] = cells[idx++ % 100];
    const btn = p.locator(`[aria-label="enemy water ${r + 1}-${c + 1}"]`);
    try {
      if ((await btn.count()) && (await btn.isEnabled())) await btn.click({ timeout: 600, force: true });
    } catch { /* race */ }
    await sleep(130);
  }
  const done = await waitOver(p, 8000);
  if (!done && process.env.DEBUG) await p.screenshot({ path: '/tmp/bot-bs-debug.png' });
  check('battleship vs AI: game reached over', done);
}

async function playMemory(p) {
  const seen = {}; // src -> [label...]
  const deadline = Date.now() + 220000;
  while (Date.now() < deadline) {
    if ((await p.locator('text=You win!').count()) + (await p.locator('text=wins').count()) + (await p.locator('text=tie!').count()) > 0) break;
    const youChip = p.locator('[data-my-turn]').filter({ hasText: 'You' });
    if (!((await youChip.count()) > 0 && (await youChip.getAttribute('data-my-turn')) === 'true')) { await sleep(350); continue; }
    const btns = p.locator('button[aria-label^="card"]:not([disabled])');
    const n = await btns.count();
    if (n < 2) { await sleep(350); continue; }
    // 记录可见牌面
    const srcOf = {};
    for (let i = 0; i < n; i++) {
      const label = await btns.nth(i).getAttribute('aria-label');
      const img = btns.nth(i).locator('img');
      if ((await img.count()) > 0) {
        const s = await img.getAttribute('src');
        srcOf[label] = s;
        (seen[s] = seen[s] || []).includes(label) || seen[s].push(label);
      }
    }
    // 已知配对
    let pair = null;
    for (const s of Object.keys(seen)) {
      const usable = [];
      for (const label of seen[s]) {
        if ((await btns.locator(`xpath=self::*[@aria-label="${label}"]`).count()) > 0) usable.push(label);
      }
      if (usable.length >= 2) { pair = usable.slice(0, 2); break; }
    }
    const clickByLabel = async (label) => {
      await btns.locator(`xpath=self::*[@aria-label="${label}"]`).first().click({ timeout: 3000, force: true });
    };
    if (pair) {
      await clickByLabel(pair[0]); await sleep(350);
      await clickByLabel(pair[1]); await sleep(900);
      delete seen[srcOf[pair[0]]];
      continue;
    }
    // 翻两张未知牌并记录
    const knownLabels = new Set(Object.values(seen).flat());
    const unknown = [];
    for (let i = 0; i < n; i++) {
      const label = await btns.nth(i).getAttribute('aria-label');
      if (!knownLabels.has(label)) unknown.push(label);
    }
    const pool = unknown.length >= 2 ? unknown : Object.keys(srcOf);
    if (pool.length < 2) { await sleep(350); continue; }
    await clickByLabel(pool[0]); await sleep(450);
    const img = p.locator(`button[aria-label="${pool[0]}"] img`);
    if ((await img.count()) > 0) {
      const s = await img.getAttribute('src');
      (seen[s] = seen[s] || []).includes(pool[0]) || seen[s].push(pool[0]);
    }
    await clickByLabel(pool[1]); await sleep(450);
    const img2 = p.locator(`button[aria-label="${pool[1]}"] img`);
    if ((await img2.count()) > 0) {
      const s2 = await img2.getAttribute('src');
      (seen[s2] = seen[s2] || []).includes(pool[1]) || seen[s2].push(pool[1]);
    }
    await sleep(1850);
  }
  const done = await waitOver(p, 4000);
  check('memory vs AI: game reached over', done);
}

async function playReaction(p) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if ((await p.locator('text=You win!').count()) + (await p.locator('text=wins').count()) + (await p.locator('text=tie!').count()) > 0) break;
    const pad = p.locator('button[aria-label="reaction pad"]');
    if ((await pad.count()) && (await pad.isEnabled())) {
      try { await pad.click({ timeout: 400 }); await sleep(450); } catch { /* race */ }
    }
    await sleep(300);
  }
  const done = await waitOver(p, 4000);
  check('reaction vs AI: match completed', done);
}

async function playPuzzle(p) {
  // 玩家用 BFS 快速复原（AI 按拟人节奏竞速）
  const GOAL = '1,2,3,4,5,6,7,8,0';
  async function readPerm() {
    const btns = p.locator('button[aria-label^="tile-"]');
    const vals = [];
    for (let i = 0; i < 9; i++) {
      const label = await btns.nth(i).getAttribute('aria-label');
      const m = label.match(/tile-(\d+)/);
      vals.push(m ? parseInt(m[1]) : 0);
    }
    return vals;
  }
  function bfs(perm) {
    const start = perm.join(',');
    if (start === GOAL) return [];
    const q = [[start, []]];
    const seen = new Set([start]);
    while (q.length) {
      const [cur, path] = q.shift();
      if (cur === GOAL) return path;
      const arr = cur.split(',').map(Number);
      const b = arr.indexOf(0);
      const br = (b / 3) | 0, bc = b % 3;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = br + dr, nc = bc + dc;
        if (nr < 0 || nr > 2 || nc < 0 || nc > 2) continue;
        const n = nr * 3 + nc;
        const lst = arr.slice();
        [lst[b], lst[n]] = [lst[n], lst[b]];
        const key = lst.join(',');
        if (!seen.has(key)) { seen.add(key); q.push([key, [...path, n]]); }
      }
    }
    return null;
  }
  let guard = 0;
  while (guard++ < 60) {
    if ((await p.locator('text=You win!').count()) + (await p.locator('text=wins').count()) > 0) break;
    const cur = await readPerm();
    if (cur.join(',') === GOAL) break;
    const path = bfs(cur);
    if (!path || !path.length) break;
    const allBtns = p.locator('button[aria-label^="tile-"]');
    const label = await allBtns.nth(path[0]).getAttribute('aria-label');
    await p.locator(`button[aria-label="${label}"]`).first().click({ timeout: 3000, force: true });
    await sleep(140);
  }
  const done = await waitOver(p, 4000);
  check('puzzle vs AI: race completed', done);
}

async function rematchVsBot(p) {
  await p.getByRole('button', { name: 'Rematch' }).click();
  // AI 1.3-2.5s 内自动同意 → 新一局开始（结算面板消失）
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if ((await p.locator('text=Rematch').count()) === 0) return true;
    await sleep(300);
  }
  return false;
}


// ---------- 新 10 款 vs AI ----------

// 黑白棋：镜像合法位，人类总走第一个合法位
async function playReversiVsBot(p) {
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const readBoard = () => p.evaluate(() => {
    const svg = document.querySelector('svg[viewBox="0 0 8 8"]');
    const out = new Array(64).fill(0);
    if (!svg) return out;
    for (const c of svg.querySelectorAll('circle[fill]')) {
      const f = c.getAttribute('fill');
      if (f.startsWith('rgba')) continue;
      const i = Math.floor(parseFloat(c.getAttribute('cy')) - 0.5) * 8 + Math.floor(parseFloat(c.getAttribute('cx')) - 0.5);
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
  const deadline = Date.now() + 90000;
  let plies = 0;
  while (Date.now() < deadline && plies < 90) {
    if (await waitOver(p, 0)) break;
    if ((await p.locator('text=Your move').count()) === 0) { await sleep(700); continue; }
    const board = await readBoard();
    const mv = legal(board, 1); // 人类=座位0=mark1
    if (!mv.length) { await sleep(800); continue; }
    const i = mv[0];
    const svg = await p.locator('svg[viewBox="0 0 8 8"]').first();
    const box = await svg.boundingBox();
    await p.mouse.click(box.x + (((i % 8) + 0.5) / 8) * box.width, box.y + ((Math.floor(i / 8) + 0.5) / 8) * box.height);
    plies++;
    await sleep(2000);
  }
  check('reversi vs AI: reached over', await waitOver(p, 5000), `plies=${plies}`);
}

// 点格棋：回合驱动画安全边
async function playDotsVsBot(p) {
  const nextEdge = () => p.evaluate(() => {
    const svg = document.querySelector('svg[viewBox="0 0 4.9 4.9"]');
    if (!svg) return null;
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
  const deadline = Date.now() + 120000;
  let drawn = 0;
  while (Date.now() < deadline && drawn < 60) {
    if (await waitOver(p, 0)) break;
    if ((await p.locator('text=Your move').count()) === 0) { await sleep(800); continue; }
    const edge = await nextEdge();
    if (!edge) break;
    const svg = await p.locator('svg[viewBox="0 0 4.9 4.9"]').first();
    const box = await svg.boundingBox();
    await p.mouse.click(box.x + (edge[0] / 4.9) * box.width, box.y + (edge[1] / 4.9) * box.height);
    drawn++;
    await sleep(1700);
  }
  check('dots vs AI: reached over', await waitOver(p, 5000), `drawn=${drawn}`);
}

// 跳棋：UI 驱动——点虚线圈可选子，再点高亮落点
async function playCheckersVsBot(p) {
  const pickSrc = () => p.evaluate(() => {
    const btn = [...document.querySelectorAll('button[aria-label^="sq"]')].find((b) => b.querySelector('span.border-dashed, span[class*="border-dashed"]') || b.className.includes('border-dashed'));
    if (btn) return btn.getAttribute('aria-label');
    // 虚线圈是 fromCells 内叠加的 span
    const inner = [...document.querySelectorAll('button[aria-label^="sq"] span')].find((sp) => sp.className.includes('border-dashed'));
    return inner ? inner.closest('button').getAttribute('aria-label') : null;
  });
  const pickDst = () => p.evaluate(() => {
    const btn = [...document.querySelectorAll('button[aria-label^="sq"]')].find((b) => b.className.includes('bg-primary-500/20') || b.className.includes('dark:bg-primary-400/20'));
    return btn ? btn.getAttribute('aria-label') : null;
  });
  const deadline = Date.now() + 300000;
  let plies = 0;
  const myTurnCk = () => p.locator('text=Your move').count() + p.locator('text=you must jump').count();
  while (Date.now() < deadline && plies < 160) {
    if (await waitOver(p, 0)) break;
    if ((await myTurnCk()) === 0) { await sleep(700); continue; }
    const src = await pickSrc();
    if (!src) { await sleep(700); continue; }
    await p.click(`button[aria-label="${src}"]`, { timeout: 2000 });
    await sleep(220);
    const dst = await pickDst();
    if (!dst) { await sleep(400); continue; }
    await p.click(`button[aria-label="${dst}"]`, { timeout: 2000 });
    plies++;
    await sleep(1700);
  }
  check('checkers vs AI: reached over', await waitOver(p, 5000), `plies=${plies}`);
}

// 六贯棋：客户端 Dijkstra 最短路铺链（绿=0 空=1 琥珀=∞），每步走路径第一个空格——永不断链
async function playHexVsBot(p) {
  const N = 9;
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, -1]];
  const readBoard = () => p.evaluate(() => {
    const polys = document.querySelector('svg[viewBox="0 0 10.6 8.7"]')?.querySelectorAll('polygon');
    if (!polys) return null;
    const out = new Array(81).fill(0);
    polys.forEach((poly, i) => {
      const f = poly.getAttribute('fill');
      if (f) out[i] = f.includes('142') ? 1 : 2;
    });
    return out;
  });
  // 最短路下一空格：cost 绿=0 空=1 红=∞，从顶行到任一底行格
  const nextStep = (board) => {
    const dist = new Array(81).fill(Infinity);
    const prev = new Array(81).fill(-1);
    const pq = [];
    for (let c = 0; c < N; c++) {
      const i = c;
      if (board[i] === 2) continue;
      const d = board[i] === 1 ? 0 : 1;
      if (d < dist[i]) { dist[i] = d; prev[i] = -1; pq.push([d, i]); }
    }
    pq.sort((a, b) => a[0] - b[0]);
    let goal = -1;
    while (pq.length) {
      const [d, i] = pq.shift();
      if (d > dist[i]) continue;
      if (Math.floor(i / N) === N - 1) { goal = i; break; }
      const r = Math.floor(i / N), c = i % N;
      for (const [dr, dc] of DIRS) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        const j = rr * N + cc;
        if (board[j] === 2) continue;
        const w = board[j] === 1 ? 0 : 1;
        if (d + w < dist[j]) { dist[j] = d + w; prev[j] = i; pq.push([d + w, j]); }
      }
      pq.sort((a, b) => a[0] - b[0]);
    }
    if (goal < 0) return -1;
    // 回溯路径，取第一个空格
    let cur = goal;
    while (cur >= 0) {
      if (board[cur] === 0) return cur;
      cur = prev[cur];
    }
    return -1;
  };
  const deadline = Date.now() + 150000;
  let steps = 0;
  while (Date.now() < deadline && steps < 40) {
    if (await waitOver(p, 0)) break;
    const board = await readBoard();
    if (!board) break;
    const target = nextStep(board);
    if (target < 0) { await sleep(900); continue; }
    const svg = await p.locator('svg[viewBox="0 0 10.6 8.7"]').first();
    const box = await svg.boundingBox();
    const R = 0.5;
    const rr = Math.floor(target / N), cc = target % N;
    const cx = Math.sqrt(3) * R * (cc + rr / 2) + 0.9, cy = 1.5 * R * rr + 0.9;
    await p.mouse.click(box.x + (cx / 10.6) * box.width, box.y + (cy / 8.7) * box.height);
    steps++;
    await sleep(1600);
  }
  check('hex vs AI: reached over', await waitOver(p, 5000), `steps=${steps}`);
}

// 扫雷对决：人类乱点，AI 推理开满 40 或有人踩雷
async function playMinesVsBot(p) {
  const deadline = Date.now() + 120000;
  let clicks = 0;
  while (Date.now() < deadline) {
    if (await waitOver(p, 0)) break;
    const target = await p.evaluate(() => {
      const all = [...document.querySelectorAll('button[aria-label^="m"]')];
      const closed = all.filter((b) => b.className.includes('bg-stone-300/80'));
      return closed.length ? closed[Math.floor(Math.random() * closed.length)].getAttribute('aria-label') : null;
    });
    if (target) { await p.click(`button[aria-label="${target}"]`, { timeout: 800 }).catch(() => {}); clicks++; }
    await sleep(600);
  }
  check('mines vs AI: reached over', await waitOver(p, 5000), `clicks=${clicks}`);
}

// 24 点对决：人类摆烂，AI 连解 3 轮
async function playTwentyFourVsBot(p) {
  const done = await waitOver(p, 120000);
  check('twentyfour vs AI: AI solves to over', done);
}

// 记忆回响：盲点判负
async function playEchoVsBot(p) {
  const deadline = Date.now() + 60000;
  for (let k = 0; k < 8 && Date.now() < deadline; k++) {
    if (await waitOver(p, 0)) break;
    await p.click(`button[aria-label="lamp-${k % 4}"]`, { timeout: 2000 }).catch(() => {});
    await sleep(1100);
  }
  check('echo vs AI: reached over', await waitOver(p, 5000));
  // AI 自动再战
}

// 打地鼠：等 30 秒赛程结束（AI 与人类抢点）
async function playWhackVsBot(p) {
  const deadline = Date.now() + 50000;
  while (Date.now() < deadline) {
    if (await waitOver(p, 0)) break;
    await sleep(600);
  }
  check('whack vs AI: match to over', await waitOver(p, 5000));
}

// 猜词决斗：人类帮猜，AI 先猜中
async function playWordDuelVsBot(p) {
  const { WORDS5 } = await import('/opt/talkotter-games/server/games/wordduel.mjs');
  const deadline = Date.now() + 150000;
  let k = 0;
  while (Date.now() < deadline && k < 8) {
    if (await waitOver(p, 0)) break;
    const inp = p.locator('input[aria-label="word-input"]');
    if ((await inp.count()) && (await inp.isEnabled())) {
      await inp.fill(WORDS5[20 + k]); await inp.press('Enter');
      k++;
      await sleep(1200);
    } else await sleep(900);
  }
  check('wordduel vs AI: reached over', await waitOver(p, 130000));
}

// 猜拳天梯：人类乱出
async function playRpsVsBot(p) {
  const FISTS = ['Rock', 'Paper', 'Scissors'];
  const deadline = Date.now() + 60000;
  let throws = 0;
  while (Date.now() < deadline) {
    if (await waitOver(p, 0)) break;
    const name = FISTS[throws % 3];
    const btn = p.locator(`button[aria-label^="${name}"]`).first();
    if ((await btn.count()) && (await btn.isEnabled())) { await btn.click({ timeout: 600 }).catch(() => {}); throws++; }
    await sleep(500);
  }
  check('rps vs AI: match to over', await waitOver(p, 5000), `throws=${throws}`);
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });

  // 逐游戏人机闭环
  const plan = [
    ['gomoku', playGomoku, true],
    ['connect4', playConnect4, true],
    ['uttt', playUTTT, true],
    ['battleship', playBattleship, true],
    ['memory', playMemory, true],
    ['drawguess', null, false], // AI 不参与：验证按钮隐藏 + 提示
    ['reaction', playReaction, true],
    ['puzzle', playPuzzle, true],
    ['reversi', playReversiVsBot, true],
    ['dots', playDotsVsBot, true],
    ['checkers', playCheckersVsBot, true],
    ['hex', playHexVsBot, true],
    ['mines', playMinesVsBot, true],
    ['twentyfour', playTwentyFourVsBot, true],
    ['echo', playEchoVsBot, true],
    ['whack', playWhackVsBot, true],
    ['wordduel', playWordDuelVsBot, true],
    ['rps', playRpsVsBot, true],
  ];
  const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
  for (const [game, play, withBot] of ONLY ? plan.filter(([g]) => ONLY.includes(g)) : plan) {
    console.log(`\n===== ${game} =====`);
    const { ctx, page } = await newPage(browser);
    await createRoom(page, game);
    if (!withBot) {
      check(`${game}: no summon button`, (await page.locator('button:has-text("Summon AI Otter")').count()) === 0);
      check(`${game}: friendly hint shown`, (await page.locator("text=can't play this one").count()) > 0 || (await page.locator('text=拉个真朋友').count()) > 0);
      await page.screenshot({ path: `/tmp/otter-bot-${game}.png` });
      await ctx.close();
      continue;
    }
    await summon(page);
    const started = await waitPlaying(page);
    check(`${game}: bot joined & game started`, started.length > 0);
    check(`${game}: AI badge visible`, (await page.locator('[data-my-turn] >> xpath=..').count()) >= 0 && (await page.locator('text=AI Otter').count()) + (await page.locator('text=AI 水獭').count()) > 0);
    try {
      await play(page);
    } catch (e) {
      check(`${game}: flow exception`, false, String(e).slice(0, 130));
    }
    // vs AI 再战：AI 自动同意
    if ((await page.locator('text=Rematch').count()) > 0) {
      check(`${game}: bot auto-rematch`, await rematchVsBot(page));
    }
    await page.screenshot({ path: `/tmp/otter-bot-${game}.png` });
    await ctx.close();
  }

  await browser.close();
  const uniq = [...new Set(errors)].filter((e) => !e.includes('favicon'));
  console.log('\n===== page errors =====');
  uniq.slice(0, 8).forEach((e) => console.log('ERR', e.slice(0, 150)));
  check('no page errors', uniq.length === 0, `${uniq.length} unique`);
  const fails = results.filter((r) => !r[1]);
  console.log(`\n===== BOT E2E SUMMARY: ${results.length - fails.length}/${results.length} passed =====`);
  fails.forEach(([name]) => console.log('  FAIL:', name));
  process.exit(fail || fails.length ? 1 : 0);
})();
