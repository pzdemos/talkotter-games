const { chromium } = require('/root/NoteNexus/node_modules/playwright-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = 'https://duo.haoaiganfan.top';
let fail = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!cond) fail = 1; };
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ignoreHTTPSErrors: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const p = await ctx.newPage();
  const url = () => p.url();
  const waitRoom = () => p.waitForURL(/\/r\/[A-Z2-9]{4}/, { timeout: 15000 });

  // 1. 带白名单参数建房
  await p.goto(`${BASE}/?embed=1&lang=zh`, { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.setItem('otterplay:name', 'Alice'));
  await p.goto(`${BASE}/r/new?g=gomoku&embed=1&lang=zh`, { waitUntil: 'networkidle' });
  await waitRoom();
  check('create: /r/CODE + whitelist only', /^https:\/\/duo\.haoaiganfan\.top\/r\/[A-Z2-9]{4}\?embed=1&lang=zh$/.test(url()), url());

  // 2. 退出 → 大厅 URL 干净
  await p.locator('a[aria-label="lobby"]').click();
  await sleep(600);
  check('exit: lobby url clean', url() === `${BASE}/?embed=1&lang=zh`, url());

  // 3. 连续点两款游戏卡，?g= 不得叠加
  await p.locator('.game-card-hover').nth(3).click();
  await waitRoom();
  check('card1: single ?g= + code', /^.*\/r\/[A-Z2-9]{4}\?embed=1&lang=zh$/.test(url()) && (url().match(/\?/g) || []).length === 1, url());
  await p.locator('a[aria-label="lobby"]').click();
  await sleep(600);
  await p.locator('.game-card-hover').nth(6).click();
  await waitRoom();
  check('card2: no accumulation', (url().match(/g=/g) || []).length === 1, url());

  // 4. 分享链接（WaitingRoom share 按钮写入剪贴板的路径同款）
  await p.locator('button:has-text("复制邀请链接")').click();
  await sleep(400);
  const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check('share-link: /r/CODE + whitelist', /^https:\/\/duo\.haoaiganfan\.top\/r\/[A-Z2-9]{4}(\?embed=1&lang=zh)?$/.test(clip), clip);

  // 5. 无白名单参数 → URL 完全干净
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.setItem('otterplay:name', 'Alice'));
  await p.goto(`${BASE}/r/new?g=connect4`, { waitUntil: 'networkidle' });
  await waitRoom();
  check('bare create: zero query', /^https:\/\/duo\.haoaiganfan\.top\/r\/[A-Z2-9]{4}$/.test(url()), url());

  // 6. 加入链接（模拟朋友点分享链接）
  const code = url().match(/r\/([A-Z2-9]{4})/)[1];
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 }, ignoreHTTPSErrors: true });
  const p2 = await ctx2.newPage();
  await p2.goto(`${BASE}/r/${code}?embed=1&lang=zh`, { waitUntil: 'networkidle' });
  await p2.waitForSelector('header', { timeout: 15000 });
  await sleep(800);
  check('join: url stays /r/CODE', new RegExp(`^https://duo\\.haoaiganfan\\.top/r/${code}\\?embed=1&lang=zh$`).test(p2.url()), p2.url());
  await ctx2.close();

  await browser.close();
  console.log(fail ? 'URL REGRESSION: FAIL' : 'URL REGRESSION: ALL PASS');
  process.exit(fail);
})();
