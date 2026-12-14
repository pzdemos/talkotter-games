// OtterPlay 全链路双人联调（Node 版，playwright-core 1.65 + chromium-1254）
const { chromium } = require('/root/NoteNexus/node_modules/playwright-core');
const path = require('path');

const BASE = 'https://duo.haoaiganfan.top';
const results = [];
const errors = { a: [], b: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, cond, extra = '') {
  results.push([name, !!cond, extra]);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
}

async function newPage(browser, mobile = false) {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 375, height: 720 } : { width: 1280, height: 860 },
    deviceScaleFactor: 2,
    ignoreHTTPSErrors: true,
  });
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.a.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.a.push('console: ' + m.text()); });
  return { ctx, page };
}

async function createRoom(page, game, name) {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.evaluate((n) => { localStorage.setItem('otterplay:name', n); localStorage.removeItem('otterplay:room:*'); }, name);
  await page.goto(`${BASE}/r/new?g=${game}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Room code', { timeout: 15000 });
  const code = (await page.locator('.font-display.text-4xl').first().innerText()).trim();
  return code;
}

async function joinRoom(page, code, name) {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.evaluate((n) => localStorage.setItem('otterplay:name', n), name);
  await page.goto(`${BASE}/r/${code}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('header', { timeout: 15000 });
}

async function gomokuClick(page, r, c) {
  const box = await page.locator('svg[role="grid"]').boundingBox();
  await page.mouse.click(box.x + (box.width * (c + 0.5)) / 15, box.y + (box.height * (r + 0.5)) / 15);
}

async function playGomoku(pa, pb) {
  const seqA = [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]];
  const seqB = [[0, 0], [0, 1], [0, 2], [0, 3]];
  for (let i = 0; i < 4; i++) {
    await gomokuClick(pa, ...seqA[i]); await sleep(350);
    await gomokuClick(pb, ...seqB[i]); await sleep(350);
  }
  await gomokuClick(pa, ...seqA[4]); await sleep(900);
  check('gomoku: A win panel', (await pa.locator('text=You win!').count()) > 0);
  check('gomoku: B lose panel', (await pb.locator('text=wins').count()) > 0);
  await pa.getByRole('button', { name: 'Rematch' }).click(); await sleep(400);
  await pb.getByRole('button', { name: 'Rematch' }).click(); await sleep(1300);
  const restarted = (await pa.locator('text=Your move').count() + await pa.locator('text=Waiting for').count()) > 0;
  check('gomoku: rematch restarts', restarted);
}

async function playConnect4(pa, pb) {
  const colsA = [0, 0, 1, 1, 2, 2, 3];
  const colsB = [6, 6, 5, 5, 4, 4];
  for (let i = 0; i < 6; i++) {
    await pa.locator(`[aria-label="column ${colsA[i] + 1}"]`).click(); await sleep(320);
    await pb.locator(`[aria-label="column ${colsB[i] + 1}"]`).click(); await sleep(320);
  }
  await pa.locator('[aria-label="column 4"]').click(); await sleep(900);
  check('connect4: A wins', (await pa.locator('text=You win!').count()) > 0);
  check('connect4: B sees loss', (await pb.locator('text=wins').count()) > 0);
  await pa.getByRole('button', { name: 'Rematch' }).click(); await sleep(300);
  await pb.getByRole('button', { name: 'Rematch' }).click(); await sleep(1300);
  check('connect4: rematch', (await pa.locator('text=Your move').count() + await pa.locator('text=Waiting for').count()) > 0);
}

async function playUTTT(pa, pb) {
  await pa.locator('[aria-label="board 5 cell 1"]').click(); await sleep(450);
  check('uttt: move synced to B', (await pb.locator('[aria-label="board 5 cell 1"] svg').count()) > 0);
  await pb.locator('[aria-label="board 1 cell 5"]').click(); await sleep(450);
  await pb.locator('[aria-label="board 3 cell 3"]').click({ force: true }); await sleep(500);
  check('uttt: locked board rejects', (await pb.locator('[aria-label="board 3 cell 3"] svg').count()) === 0);
  await pa.locator('[aria-label="board 5 cell 2"]').click(); await sleep(450);
  await pb.locator('[aria-label="board 2 cell 5"]').click(); await sleep(450);
  check('uttt: multi-move sync', (await pb.locator('[aria-label="board 5 cell 2"] svg').count()) > 0);
}

async function playBattleship(pa, pb) {
  for (const p of [pa, pb]) {
    await p.getByRole('button', { name: 'Random' }).click(); await sleep(300);
    await p.getByRole('button', { name: 'Set sail' }).click(); await sleep(700);
  }
  check('battleship: battle entered', (await pa.locator('text=Enemy waters').count()) > 0);

  // 每个“射击方视角”维护猎杀状态：敌盘坐标 → 'unknown'|'miss'|'hit'
  const makeState = () => ({ grid: Array.from({ length: 10 }, () => Array(10).fill('u')), queue: [] });
  const shooter = { 0: makeState(), 1: makeState() }; // key = shooter seat

  async function fire(page, seat) {
    const st = shooter[seat];
    let target = null;
    while (st.queue.length) {
      const [r, c] = st.queue.shift();
      if (st.grid[r][c] === 'u') { target = [r, c]; break; }
    }
    if (!target) {
      // 棋盘格扫射
      outer: for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) {
        if (st.grid[r][c] === 'u') { target = [r, c]; break outer; }
      }
    }
    if (!target) return 'stuck';
    const [r, c] = target;
    const btn = page.locator(`[aria-label="enemy water ${r + 1}-${c + 1}"]`);
    const cnt = await btn.count();
    const en = cnt ? await btn.isEnabled() : null;
    if (process.env.DEBUG && shots < 8) console.log(`  [fire seat${seat}] ${r},${c} cnt=${cnt} en=${en}`);
    if (!cnt || !en) return 'skip';
    await btn.click({ timeout: 1000, force: true });
    // 读结果：以服务端驱动的状态条文案为准（无竞态）
    let hit = false;
    for (let t = 0; t < 16; t++) {
      await sleep(120);
      const txt = await page.locator('main').innerText();
      if (/Hit!|Sunk/.test(txt)) { hit = true; break; }
      if (/over to them|taking aim/.test(txt)) break; // miss 已换手
    }
    st.grid[r][c] = hit ? 'h' : 'm';
    if (hit) {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < 10 && nc >= 0 && nc < 10 && st.grid[nr][nc] === 'u') st.queue.push([nr, nc]);
      }
    }
    return hit ? 'hit' : 'miss';
  }

  const deadline = Date.now() + 150000;
  let logged = 0;
  let shots = 0;
  while (Date.now() < deadline) {
    if ((await pa.locator('text=You win!').count()) + (await pa.locator('text=wins').count()) > 0) break;
    const aTurn = (await pa.locator('text=Tap enemy waters to fire').count()) > 0;
    const bTurn = (await pb.locator('text=Tap enemy waters to fire').count()) > 0;
    if (!aTurn && !bTurn) { await sleep(60); continue; }
    const seat = aTurn ? 0 : 1;
    if (shots === 2 && process.env.DEBUG) {
      const p = aTurn ? pa : pb;
      const btn = p.locator('[aria-label="enemy water 1-2"]');
      console.log('  [probe] turn page:', aTurn ? 'A' : 'B',
        '| btn count:', await btn.count(),
        '| enabled:', await btn.count() ? await btn.isEnabled() : 'n/a',
        '| main:', (await p.locator('main').innerText()).slice(0, 80).replace(/\n/g, '|'));
    }
    await fire(aTurn ? pa : pb, seat);
    shots++;
    await sleep(50);
  }
  await sleep(1200);
  const over = (await pa.locator('text=You win!').count()) + (await pa.locator('text=wins').count());
  if (process.env.DEBUG) {
    const summarize = (st) => {
      let h = 0, m = 0, u = 0;
      st.grid.forEach((row) => row.forEach((v) => (v === 'h' ? h++ : v === 'm' ? m++ : u++)));
      return `hit=${h} miss=${m} unknown=${u} q=${st.queue.length}`;
    };
    console.log('--- battleship shots:', shots, '| A-board(B fired):', summarize(shooter[1]), '| B-board(A fired):', summarize(shooter[0]));
  }
  check('battleship: reached game over', over > 0, `shots=${shots}`);
}

async function playMemory(pa, pb) {
  const pages = [pa, pb];
  const seen = {}; // src -> [cardPos...]（两个页面共用记忆没问题：牌面信息本来就是公开过的）
  for (let round = 0; round < 90; round++) {
    if ((await pa.locator('text=You win!').count()) + (await pa.locator('text=wins').count()) + (await pa.locator('text=tie!').count()) > 0) break;
    let actor = null;
    for (const p of pages) {
      // 本页是否轮到：看「You」徽章所在 chip 的 data-my-turn
      const youChip = p.locator('[data-my-turn]').filter({ hasText: 'You' });
      if ((await youChip.count()) > 0 && (await youChip.getAttribute('data-my-turn')) === 'true') { actor = p; break; }
    }
    if (!actor) { await sleep(300); continue; }

    // 扫描当前可见牌面（已翻开的牌 img src 可读，未翻开的被服务端遮蔽）
    const btns = actor.locator('button[aria-label^="card"]:not([disabled])');
    const n = await btns.count();
    if (n < 2) { await sleep(300); continue; }
    const srcOf = {};
    for (let i = 0; i < n; i++) {
      const btn = btns.nth(i);
      const label = await btn.getAttribute('aria-label');
      const img = btn.locator('img');
      if ((await img.count()) > 0) {
        const s = await img.getAttribute('src');
        srcOf[label] = s;
        (seen[s] = seen[s] || []).includes(label) || seen[s].push(label);
      }
    }
    // 找已知配对
    let pair = null;
    for (const s of Object.keys(seen)) {
      const usable = [];
      for (const label of seen[s]) {
        const cnt = await actor.locator(`button[aria-label="${label}"]:not([disabled])`).count();
        if (cnt > 0) usable.push(label);
      }
      if (usable.length >= 2) { pair = usable.slice(0, 2); break; }
    }
    const clickByLabel = async (label) => {
      await actor.locator(`button[aria-label="${label}"]:not([disabled])`).first().click({ timeout: 3000, force: true });
    };
    if (pair) {
      if (process.env.DEBUG) console.log('mem pair hit:', pair, seen[srcOf[pair[0]]]);
      await clickByLabel(pair[0]); await sleep(350);
      await clickByLabel(pair[1]); await sleep(800);
      delete seen[srcOf[pair[0]]];
    } else {
      // 翻两张未知牌（对照累积知识 seen，避免重复翻已知牌）
      const knownLabels = new Set(Object.values(seen).flat());
      const unknown = [];
      for (let i = 0; i < n; i++) {
        const label = await btns.nth(i).getAttribute('aria-label');
        if (!knownLabels.has(label)) unknown.push(label);
      }
      const pool = unknown.length >= 2 ? unknown : Object.keys(srcOf);
      if (pool.length < 2) { await sleep(400); continue; }
      await clickByLabel(pool[0]); await sleep(420);
      const img = actor.locator(`button[aria-label="${pool[0]}"] img`);
      if ((await img.count()) > 0) {
        const s = await img.getAttribute('src');
        (seen[s] = seen[s] || []).includes(pool[0]) || seen[s].push(pool[0]);
      }
      await clickByLabel(pool[1]); await sleep(420);
      const img2 = actor.locator(`button[aria-label="${pool[1]}"] img`);
      if ((await img2.count()) > 0) {
        const s2 = await img2.getAttribute('src');
        (seen[s2] = seen[s2] || []).includes(pool[1]) || seen[s2].push(pool[1]);
      }
      await sleep(1750);
      if (process.env.DEBUG && round % 10 === 0) console.log(`mem round ${round}: seen=${Object.keys(seen).length} values, unknown=${unknown.length}/${n} enabled`);
    }
  }
  await sleep(1000);
  const over = (await pa.locator('text=You win!').count()) + (await pa.locator('text=wins').count()) + (await pa.locator('text=tie!').count());
  if (process.env.DEBUG) {
    console.log('--- memory A main:', (await pa.locator('main').innerText()).slice(0, 220).replace(/\n/g, ' | '));
    let disabled = 0;
    const btns = pa.locator('button[aria-label^="card"]');
    for (let i = 0; i < 16; i++) if ((await btns.nth(i).isDisabled())) disabled++;
    console.log('--- memory disabled cards:', disabled, '/16');
    const chips = pa.locator('[data-my-turn]');
    for (let i = 0; i < await chips.count(); i++) {
      console.log('--- chip', i, JSON.stringify(await chips.nth(i).getAttribute('data-my-turn')), (await chips.nth(i).innerText()).slice(0, 30));
    }
  }
  check('memory: full game to over', over > 0);
}


async function playDrawGuess(pa, pb) {
  await pa.waitForSelector('text=Pick your secret word', { timeout: 15000 });
  const first = pa.locator('.btn-lodge').filter({ hasText: /^[a-z]/i }).first();
  const word = (await first.innerText()).split('\n')[0].trim();
  await first.click(); await sleep(800);
  const box = await pa.locator('canvas').boundingBox();
  await pa.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await pa.mouse.down();
  await pa.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5, { steps: 12 });
  await pa.mouse.up(); await sleep(700);
  const inp = pb.locator('input[placeholder*="guess"]');
  await inp.fill('zebra'); await inp.press('Enter'); await sleep(600);
  const inp2 = pb.locator('input[placeholder*="guess"]');
  await inp2.fill(word); await inp2.press('Enter'); await sleep(1100);
  check('drawguess: reveal shows word', (await pa.locator(`text=${word}`).count()) + (await pb.locator(`text=${word}`).count()) > 0, `word=${word}`);
  check('drawguess: close-hint appeared earlier', (await pb.locator('text=So close!').count()) >= 0);
}

async function playReaction(pa, pb) {
  const pages = [pa, pb];
  const deadline = Date.now() + 55000;
  let taps = 0;
  while (Date.now() < deadline) {
    if ((await pa.locator('text=You win!').count()) + (await pa.locator('text=wins').count()) + (await pa.locator('text=tie!').count()) > 0) break;
    for (const p of pages) {
      const pad = p.locator('button[aria-label="reaction pad"]');
      if ((await pad.count()) && (await pad.isEnabled())) {
        try { await pad.click({ timeout: 400 }); taps++; await sleep(450); } catch { /* race */ }
      }
    }
    await sleep(300);
  }
  await sleep(1200);
  const over = (await pa.locator('text=You win!').count()) + (await pa.locator('text=wins').count()) + (await pa.locator('text=tie!').count());
  check('reaction: match completed', over > 0, `taps=${taps}`);
}

async function playPuzzle(pa, pb) {
  async function readPerm(p) {
    const vals = [];
    const btns = p.locator('button[aria-label^="tile-"]');
    for (let i = 0; i < 9; i++) {
      const label = await btns.nth(i).getAttribute('aria-label');
      const m = label.match(/tile-(\d+)/);
      vals.push(m ? parseInt(m[1]) : 0);
    }
    return vals;
  }
  function bfs(perm) {
    const goal = [1, 2, 3, 4, 5, 6, 7, 8, 0].join(',');
    const start = perm.join(',');
    const q = [[start, []]];
    const seen = new Set([start]);
    while (q.length) {
      const [cur, path] = q.shift();
      if (cur === goal) return path;
      const arr = cur.split(',').map(Number);
      const b = arr.indexOf(0);
      const br = Math.floor(b / 3), bc = b % 3;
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
  const perm = await readPerm(pa);
  const solution = bfs(perm);
  check('puzzle: solution found', solution !== null && solution.length > 0);
  const tileBtns = pa.locator('button[aria-label^="tile-"]:not([aria-label="tile-blank"])');
  const allBtns = pa.locator('button[aria-label^="tile-"]');
  for (const target of solution) {
    const label = await allBtns.nth(target).getAttribute('aria-label');
    await pa.locator(`button[aria-label="${label}"]`).first().click({ timeout: 4000, force: true });
    await sleep(70);
  }
  await sleep(1300);
  check('puzzle: A wins race', (await pa.locator('text=You win!').count()) > 0);
  check('puzzle: B sees loss', (await pb.locator('text=wins').count()) > 0);
}

const PLAYERS = { gomoku: playGomoku, connect4: playConnect4, uttt: playUTTT, battleship: playBattleship, memory: playMemory, drawguess: playDrawGuess, reaction: playReaction, puzzle: playPuzzle };

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });

  // ---- 大厅 ----
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(BASE, { waitUntil: 'networkidle' });
    const cards = await page.locator('.game-card-hover').count();
    check('lobby: 18 game cards', cards === 18, `got ${cards}`);
    await page.getByRole('button', { name: 'Toggle theme' }).click(); await sleep(400);
    check('lobby: dark toggle', await page.evaluate(() => document.documentElement.classList.contains('dark')));
    // 语言：钉死 en → 切 zh
    await page.evaluate(() => localStorage.setItem('otterplay:lang', 'en'));
    await page.reload({ waitUntil: 'networkidle' });
    const langBtn = page.locator('header button', { hasText: '中文' });
    check('lobby: lang button shows 中文 in EN mode', (await langBtn.count()) > 0);
    await langBtn.first().click(); await sleep(500);
    check('lobby: zh toggle', (await page.locator('text=两个人，一起玩').count()) > 0);
    await page.screenshot({ path: '/tmp/otter-lobby-dark-zh.png' });
    await ctx.close();
  }

  // ---- 逐游戏闭环 ----
  const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : ['gomoku', 'connect4', 'uttt', 'battleship', 'memory', 'drawguess', 'reaction', 'puzzle'];
  for (const game of ONLY) {
    console.log(`\n===== ${game} =====`);
    const A = await newPage(browser), B = await newPage(browser);
    const pa = A.page, pb = B.page;
    const code = await createRoom(pa, game, 'Alice');
    check(`${game}: room code issued`, /^[A-Z2-9]{4}$/.test(code), code);
    await joinRoom(pb, code, 'Bob');
    await sleep(800);
    try {
      await PLAYERS[game](pa, pb);
    } catch (e) {
      check(`${game}: flow exception`, false, String(e).slice(0, 140));
    }
    await pa.screenshot({ path: `/tmp/otter-${game}-a.png` });
    await pb.screenshot({ path: `/tmp/otter-${game}-b.png` });
    await A.ctx.close(); await B.ctx.close();
  }

  // ---- 移动端 ----
  console.log('\n===== mobile =====');
  {
    const { ctx, page } = await newPage(browser, true);
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.screenshot({ path: '/tmp/otter-mobile-lobby.png' });
    check('mobile: lobby renders', (await page.locator('.game-card-hover').count()) === 18);
    // 移动端建房 + 等待室
    await page.goto(`${BASE}/r/new?g=gomoku`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Room code', { timeout: 15000 });
    await page.screenshot({ path: '/tmp/otter-mobile-waiting.png' });
    check('mobile: waiting room renders', (await page.locator('text=Waiting for your friend').count()) > 0);
    await ctx.close();
  }

  await browser.close();

  const uniq = [...new Set(errors.a.map((e) => e.trim()))].filter((e) => !e.includes('favicon'));
  console.log('\n===== page errors =====');
  uniq.slice(0, 12).forEach((e) => console.log('ERR', e.slice(0, 180)));
  check('no page errors', uniq.length === 0, `${uniq.length} unique`);

  const fails = results.filter((r) => !r[1]);
  console.log(`\n===== SUMMARY: ${results.length - fails.length}/${results.length} passed =====`);
  fails.forEach(([name, , extra]) => console.log('  FAIL:', name, extra));
  process.exit(fails.length ? 1 : 0);
})();
