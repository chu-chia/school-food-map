/**
 * 介紹影片用的自動操作腳本：開一個乾淨的 Chrome 視窗，照順序示範網站功能，你在旁邊錄影。
 *
 *   npm run demo                               # 操作本機版（沒開 npm run dev 會自動啟動，結束後關閉）
 *   npm run demo -- --url https://school-food-map.netlify.app  # 改操作其他網址（例如正式網站）
 *   npm run demo -- --no-captions              # 不顯示底部字幕（自己配旁白時）
 *   npm run demo -- --speed 1                  # 停頓時間倍數，預設 0.7；數字越大越慢
 *   npm run demo -- --size 1920x1080           # 視窗大小，預設 1440x900
 *   npm run demo -- --shots ./demo-shots       # 每段字幕換掉前存一張截圖（檢查畫面、當分鏡表）
 *
 * 視窗開好後先開始錄影，再回到終端機按 Enter，腳本才會開始操作。
 * 畫面上的游標與點擊漣漪是腳本畫的（自動操作不會移動真的滑鼠），錄影時真的滑鼠移到視窗外即可。
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { chromium, type Locator, type Page } from 'playwright-core';

// ---------- 參數 ----------
const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const LOCAL_URL = 'http://localhost:5173';
const URL = (arg('url') ?? LOCAL_URL).replace(/\/$/, '');
const CAPTIONS = !args.includes('--no-captions');
// 預設 0.7：整體等待時間是原本的 7 成
const SPEED = Number(arg('speed') ?? 0.7) || 0.7;
const [WIDTH, HEIGHT] = (arg('size') ?? '1440x900').split('x').map(Number);
const SHOTS = arg('shots');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let shotCount = 0;

// ---------- 畫在頁面上的游標與字幕 ----------
const overlayScript = (showCaptions: boolean) => {
  const install = () => {
    if (document.getElementById('demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #demo-cursor { position: fixed; z-index: 2147483647; left: 0; top: 0; width: 36px; height: 36px;
        margin: -5px 0 0 -5px; pointer-events: none; transition: transform .08s ease;
        filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
      #demo-cursor.down { transform: scale(.85); }
      .demo-ripple { position: fixed; z-index: 2147483646; width: 60px; height: 60px; margin: -30px 0 0 -30px;
        border-radius: 50%; border: 3px solid rgba(99,102,241,.85); pointer-events: none;
        animation: demo-ripple .55s ease-out forwards; }
      @keyframes demo-ripple { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.4); opacity: 0; } }
      #demo-caption { position: fixed; z-index: 2147483645; left: 50%; bottom: 36px; max-width: min(760px, 86vw);
        padding: 12px 22px; border-radius: 16px; transform: translate(-50%, 12px); opacity: 0;
        background: rgba(15, 18, 28, .78); color: #fff; font: 600 20px/1.5 system-ui, 'PingFang TC', sans-serif;
        text-align: center; letter-spacing: .02em; pointer-events: none;
        -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
        box-shadow: 0 10px 30px rgba(0,0,0,.3); transition: opacity .35s ease, transform .35s ease; }
      #demo-caption.show { opacity: 1; transform: translate(-50%, 0); }
      #demo-caption small { display: block; font-size: 14px; font-weight: 500; opacity: .75; }
    `;
    document.head.appendChild(style);
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML =
      '<svg width="36" height="36" viewBox="0 0 24 24"><path d="M4 2l16 10-7 1.6L9.6 21z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cursor);
    const pos = (window as unknown as { __demoPos?: [number, number] }).__demoPos ?? [innerWidth / 2, innerHeight / 2];
    cursor.style.left = `${pos[0]}px`;
    cursor.style.top = `${pos[1]}px`;
    document.addEventListener('mousemove', (e) => {
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
      (window as unknown as { __demoPos?: [number, number] }).__demoPos = [e.clientX, e.clientY];
    }, true);
    document.addEventListener('mousedown', (e) => {
      cursor.classList.add('down');
      const r = document.createElement('div');
      r.className = 'demo-ripple';
      r.style.left = `${e.clientX}px`;
      r.style.top = `${e.clientY}px`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 600);
    }, true);
    document.addEventListener('mouseup', () => cursor.classList.remove('down'), true);
    if (showCaptions) {
      // 捲到底時內容不要被字幕蓋住
      const pad = document.createElement('style');
      pad.textContent = '.wheel-page, .page { padding-bottom: 150px !important; }';
      document.head.appendChild(pad);
      const cap = document.createElement('div');
      cap.id = 'demo-caption';
      document.body.appendChild(cap);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
};

// ---------- 操作小工具 ----------
let page: Page;
let mouse = { x: WIDTH / 2, y: HEIGHT / 2 };

const wait = (ms: number) => page.waitForTimeout(ms * SPEED);

async function caption(text: string, sub?: string) {
  console.log(`▶ ${text}${sub ? `（${sub}）` : ''}`);
  // 換字幕前先截一張上一段的畫面，當作分鏡表
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${String(++shotCount).padStart(2, '0')}.png`) });
  if (!CAPTIONS) return;
  await page.evaluate(
    ([t, s]) => {
      const cap = document.getElementById('demo-caption');
      if (!cap) return;
      cap.classList.remove('show');
      setTimeout(() => {
        cap.innerHTML = '';
        cap.append(t);
        if (s) {
          const small = document.createElement('small');
          small.textContent = s;
          cap.append(small);
        }
        cap.classList.add('show');
      }, 200);
    },
    [text, sub ?? ''] as const,
  );
  await wait(400);
}

async function hideCaption() {
  if (CAPTIONS) await page.evaluate(() => document.getElementById('demo-caption')?.classList.remove('show'));
}

/** 用比較像人的速度把游標移到指定位置 */
async function moveTo(x: number, y: number) {
  const dist = Math.hypot(x - mouse.x, y - mouse.y);
  const steps = Math.max(6, Math.min(24, Math.round(dist / 30)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease-in-out
    await page.mouse.move(mouse.x + (x - mouse.x) * e, mouse.y + (y - mouse.y) * e);
    await page.waitForTimeout(10);
  }
  mouse = { x, y };
}

async function center(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error(`找不到可見的元素：${target}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function hover(target: Locator, pause = 350) {
  const { x, y } = await center(target);
  await moveTo(x, y);
  await wait(pause);
}

async function click(target: Locator, pause = 700) {
  await hover(target, 250);
  await page.mouse.down();
  await page.waitForTimeout(90);
  await page.mouse.up();
  await wait(pause);
}

async function typeSlowly(text: string) {
  for (const ch of text) {
    await page.keyboard.type(ch);
    await page.waitForTimeout(160 * SPEED);
  }
}

/** 在目前游標位置慢慢滾動（正數往下） */
async function scroll(total: number, step = 60) {
  const n = Math.ceil(Math.abs(total) / step);
  for (let i = 0; i < n; i++) {
    await page.mouse.wheel(0, Math.sign(total) * step);
    await page.waitForTimeout(40 * SPEED);
  }
  await wait(400);
}

/** 像真人一樣拖曳滑桿到指定數值 */
async function dragSlider(slider: Locator, value: number) {
  const { min, max, current } = await slider.evaluate((el: HTMLInputElement) => ({
    min: Number(el.min),
    max: Number(el.max),
    current: Number(el.value),
  }));
  const box = (await slider.boundingBox())!;
  const THUMB = 16; // 滑桿圓點寬度，圓點中心的可移動範圍要扣掉
  const xOf = (v: number) => box.x + THUMB / 2 + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (box.width - THUMB);
  const y = box.y + box.height / 2;
  await moveTo(xOf(current), y);
  await wait(200);
  await page.mouse.down();
  const target = xOf(value);
  const from = xOf(current);
  for (let i = 1; i <= 18; i++) {
    await page.mouse.move(from + ((target - from) * i) / 18, y);
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
  mouse = { x: target, y };
}

/** 按住拖曳地圖 */
async function dragMap(dx: number, dy: number) {
  await page.mouse.down();
  const steps = 22;
  const from = { ...mouse };
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  mouse = { x: from.x + dx, y: from.y + dy };
  await wait(600);
}

/** 按轉盤，等它真的停下來出現結果 */
async function spin() {
  const button = page.locator('.spin-button').first();
  // 轉動中按鈕會停用；偶爾點擊沒觸發（例如剛好在動畫中），就再點一次
  for (let attempt = 0; attempt < 3; attempt++) {
    await click(button, 100);
    const started = await button.isDisabled().then((d) => d || page.waitForFunction(
      () => (document.querySelector('.spin-button') as HTMLButtonElement | null)?.disabled,
      undefined,
      { timeout: 1500 },
    ).then(() => true, () => false));
    if (started) break;
  }
  await page.locator('.result-card').first().waitFor({ state: 'visible', timeout: 15_000 });
  await wait(900);
}

/** 結果卡片在轉盤下方，畫面不夠高會被切掉：像真人一樣用滾輪往下捲 */
async function scrollToResult() {
  const room = await page.locator('.wheel-page').first().evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
  if (room > 0) await scroll(room + 60, 40);
}

// ---------- 地圖相關 ----------
const CAMPUS = { lat: 25.04238, lng: 121.52545 }; // 與 src/config/mapStyle.ts 的 CAMPUS_CENTER 相同

interface ZoneInfo {
  id: string;
  name: string;
  description: string;
  walkText: string;
  labelLat: number;
  labelLng: number;
  count: number;
}

/** 讀網站本身的區域與店家資料，字幕的街道、步行時間、店家數都跟網站一致 */
async function loadZones(): Promise<ZoneInfo[]> {
  return page.evaluate(async () => {
    const [zones, shops] = await Promise.all([
      fetch('data/zones.geojson').then((r) => r.json()),
      fetch('data/shops.json').then((r) => r.json()),
    ]);
    const list: { zone: string; status?: string }[] = Array.isArray(shops) ? shops : shops.shops;
    return zones.features.map((f: { properties: Omit<ZoneInfo, 'count'> }) => ({
      ...f.properties,
      count: list.filter((s) => s.zone === f.properties.id && s.status !== 'closed').length,
    }));
  });
}

/**
 * 經緯度換成畫面座標，讓游標指到區域名稱上。
 * 只有開發版（npm run dev）會把地圖物件放在 window.__map；操作正式網站時回傳 null，游標就不指。
 */
async function projectOnMap(lng: number, lat: number) {
  return page.evaluate(([x, y]) => {
    const map = (window as unknown as { __map?: { project: (p: [number, number]) => { x: number; y: number } } }).__map;
    return map ? map.project([x, y]) : null;
  }, [lng, lat] as const);
}

/** 錄影前的準備（不在鏡頭裡）：切到 2D、顯示區域、縮到看得到全部五區 */
async function prepareOverview() {
  const toggle3D = page.getByRole('button', { name: /^(2D|3D)$/ });
  if ((await toggle3D.getAttribute('aria-pressed')) === 'true') {
    await toggle3D.click();
    await page.waitForTimeout(1500); // 等 3D→2D 的轉場跑完，不然下面的縮放會打斷它，停在半斜的角度
  }
  const zonesButton = page.getByRole('button', { name: /區域/ });
  if ((await zonesButton.getAttribute('aria-pressed')) !== 'true') await zonesButton.click();
  const fitted = await page.evaluate(async () => {
    const map = (window as unknown as { __map?: {
      fitBounds: (b: [[number, number], [number, number]], o: object) => void;
      jumpTo: (o: object) => void;
    } }).__map;
    if (!map) return false;
    const zones = await fetch('data/zones.geojson').then((r) => r.json());
    const pts: number[][] = zones.features.flatMap((f: { geometry: { coordinates: number[][][] } }) => f.geometry.coordinates[0]);
    const lngs = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    const panelRight = document.querySelector('.side-panel')?.getBoundingClientRect().right ?? 0;
    const topbarBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    // 先轉成正上方俯視、北方朝上（fitBounds 不會改傾斜角度），再縮放到看得到全部區域
    map.jumpTo({ pitch: 0, bearing: 0 });
    map.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      // 左邊避開清單面板、右邊避開地圖按鈕、下面留給字幕
      { padding: { left: panelRight + 20, top: topbarBottom + 20, right: 110, bottom: 100 }, bearing: 0, duration: 0 },
    );
    return true;
  });
  if (!fitted) {
    // 正式網站拿不到地圖物件：用滾輪縮到最小
    const c = await center(page.locator('.map-area').first());
    await page.mouse.move(c.x, c.y);
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 200);
  }
  await page.waitForTimeout(2500); // 等圖磚載入
}

// ---------- 示範流程 ----------
async function tour() {
  const $ = (sel: string) => page.locator(sel).first();
  const mapCenter = () => center($('.map-area'));

  // 1. 開場：2D 全覽，介紹 A–E 五個區域
  await caption('北商美食地圖', '北商周邊 900 多間店家，一張地圖找到今天要吃什麼');
  await wait(2200);
  await caption('店家依位置分成 A–E 五個區域', '地圖上的色塊就是各區範圍');
  await wait(1800);
  const zones = await loadZones();
  for (const z of zones) {
    const at = await projectOnMap(z.labelLng, z.labelLat);
    if (at) await moveTo(at.x, at.y + 18);
    await caption(`${z.id} ${z.name}・${z.count} 間`, `${z.description}｜從北商走路${z.walkText}`);
    await wait(2000);
  }

  // 切到 3D，放大到北商附近講解地圖
  await caption('切換到 3D，看看實際的街景');
  await click(page.getByRole('button', { name: /^(2D|3D)$/ }), 1500);
  const campus = (await projectOnMap(CAMPUS.lng, CAMPUS.lat)) ?? (await mapCenter());
  await moveTo(campus.x, campus.y);
  await scroll(-900, 60); // 滾輪往上＝放大
  await wait(600);
  await caption('3D 地圖可以直接拖曳、縮放', '顏色與 $ 代表價位，數字是附近的店家數');
  await dragMap(180, 40); // 往右拖，游標才不會停到左邊的清單上
  await click(page.getByRole('button', { name: /北商/ }), 1600);

  // 2. 搜尋
  await caption('用關鍵字搜尋店名、類型或標籤');
  await click($('.search-box input'), 300);
  await typeSlowly('咖啡');
  await wait(1800);
  await hover($('.shop-card'), 900);
  await caption('清單與地圖同步，游標移到店家上，地圖標記也會亮起來');
  await hover(page.locator('.shop-card').nth(1), 1200);
  await hover(page.locator('.shop-card').nth(2), 1200);
  await click($('.search-box input'), 200);
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
  await page.keyboard.press('Backspace');
  await wait(800);

  // 3. 篩選
  await caption('依價位、區域篩選，可以複選');
  await click($('details.price-dropdown summary'), 700);
  await click(page.locator('.price-option').nth(0), 500);
  await click(page.locator('.price-option').nth(1), 900);
  await click(page.locator('details.zone-dropdown summary'), 700);
  await click(page.locator('.zone-chip').nth(0), 1000);
  await click(page.locator('details.zone-dropdown summary'), 500);
  await caption('只看現在有營業的店', '營業時間支援午休、公休、跨夜營業');
  await click(page.locator('.quick-status .chip').filter({ hasText: '營業中' }), 1800);
  await caption('篩選條件都寫在網址裡，直接複製網址就能分享給朋友');
  await wait(2200);

  // 4. 店家資訊與步行路線
  await caption('點店家看詳細資訊');
  await click($('.shop-card'), 2200);
  await caption('價位、營業時間、學長姐小撇步', '還有從北商正門走過去要多久');
  await hover($('.detail-scroll'), 300);
  await scroll(420, 50);
  await wait(800);
  await click($('.detail-panel .secondary-button'), 2500);
  await caption('步行路線直接畫在地圖上');
  await wait(1500);
  await scroll(-420, 60);
  await caption('喜歡的店加入收藏，之後可以只看收藏');
  await click($('.detail-panel .fav-button'), 1400);
  await click(page.getByRole('button', { name: '關閉店家資訊' }), 1000);

  // 5. 清除條件、收合清單
  await caption('清單可以收起來，地圖整個看');
  await click($('.desktop-list-collapse'), 1600);
  const c2 = await mapCenter();
  await moveTo(c2.x, c2.y);
  await dragMap(140, -40);
  await click(page.getByRole('button', { name: /店家列表/ }), 1400);

  // 6. 深色模式
  await caption('支援深色模式，晚上找宵夜也不刺眼');
  await click(page.getByRole('button', { name: '切換成暗色' }), 2600);
  const c3 = await mapCenter();
  await moveTo(c3.x + 100, c3.y + 40);
  await dragMap(-120, 30);
  await wait(800);

  // 7. 轉盤
  await caption('不知道吃什麼？交給轉盤決定');
  await click(page.locator('.topbar .segmented a').filter({ hasText: '轉盤' }), 1600);
  await caption('可以依條件、從收藏，或匯入 Google 地圖清單當候選');
  await click(page.locator('.price-tile').nth(1), 800);
  await caption('轉盤格數可以自己決定要放幾間', '拉滑桿調整，也可以「換一批」或「全部放上」');
  await dragSlider(page.locator('#wheel-size'), 20);
  await wait(900);
  await dragSlider(page.locator('#wheel-size'), 12);
  await wait(900);
  await click(page.getByRole('button', { name: /換一批/ }), 1100);
  await click(page.getByRole('button', { name: /換一批/ }), 1100);
  await caption('轉起來！');
  await spin();
  await caption('抽過的店會記在「最近抽中」');
  await hover($('.wheel-history'), 1600);
  await scrollToResult();
  await caption('抽中了！還附上一個小任務');
  await hover($('.result-card .mission'), 2000);
  // await caption('再轉一次試試看');
  // await spin();
  // await scrollToResult();
  await caption('直接在地圖上看這間店');
  await click($('.result-actions .primary-button'), 2800);

  // 8. 學生小撇步
  await caption('還有學生小撇步', '讀書地點、宵夜、只收現金、週日公休…都幫你整理好');
  await click(page.getByRole('button', { name: '更多' }), 700);
  await click(page.getByRole('menuitem', { name: /學生小撇步/ }), 1600);
  await moveTo(WIDTH / 2, HEIGHT / 2);
  await scroll(900, 40);
  await wait(1200);

  // 9. 結尾
  await click(page.getByRole('button', { name: '切換成亮色' }), 800);
  await click(page.locator('.topbar .segmented a').filter({ hasText: '地圖' }), 2200);
  await caption('北商美食地圖', 'school-food-map.netlify.app');
  await moveTo(WIDTH - 40, HEIGHT / 2);
  await wait(3500);
  await hideCaption();
}

// ---------- 啟動 ----------
async function isUp(url: string) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
}

/** 本機網址沒有伺服器在跑時，自動啟動 vite 開發伺服器；回傳要在結束時關掉的程序 */
async function ensureLocalServer(): Promise<ChildProcess | null> {
  if (URL !== LOCAL_URL || (await isUp(URL))) return null;
  console.log('本機伺服器沒有在跑，自動啟動 npm run dev…');
  const server = spawn('npx', ['vite', '--port', '5173', '--strictPort'], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 60; i++) {
    if (await isUp(URL)) return server;
    await new Promise((r) => setTimeout(r, 500));
  }
  stopServer(server);
  throw new Error('本機伺服器 30 秒內沒有啟動，請先自己執行 npm run dev 看看有沒有錯誤');
}

function stopServer(server: ChildProcess | null) {
  // detached 讓 vite 自成一個程序群組，連同它的子程序一起結束
  if (server?.pid) {
    try {
      process.kill(-server.pid);
    } catch {
      /* 已經結束 */
    }
  }
}

async function main() {
  const server = await ensureLocalServer();
  // 中途按 Ctrl+C 時也要把自動啟動的伺服器關掉
  process.once('SIGINT', () => {
    stopServer(server);
    process.exit(130);
  });
  const profile = mkdtempSync(join(tmpdir(), 'food-map-demo-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', // 用電腦上的 Google Chrome，不需要另外下載瀏覽器
    headless: false,
    viewport: null,
    colorScheme: 'light',
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    // 隱藏「Chrome 正受到自動測試軟體控制」提示列
    ignoreDefaultArgs: ['--enable-automation'],
    args: [`--app=${URL}/`, `--window-size=${WIDTH},${HEIGHT}`, '--window-position=40,40', '--hide-scrollbars'],
  });
  try {
    page = context.pages()[0] ?? (await context.newPage());
    // tsx 編譯時會在函式裡插入 __name()；送進瀏覽器執行的函式需要這個空殼
    const nameShim = 'globalThis.__name = globalThis.__name || ((fn) => fn);';
    await context.addInitScript({ content: nameShim });
    await context.addInitScript(overlayScript, CAPTIONS);
    await page.goto(`${URL}/`);
    await page.evaluate(nameShim);
    await page.evaluate(overlayScript, CAPTIONS);
    await page.locator('.shop-card').first().waitFor({ timeout: 30_000 });
    const size = await page.evaluate(() => [innerWidth, innerHeight]);
    mouse = { x: size[0] / 2, y: size[1] / 2 };
    await page.mouse.move(mouse.x, mouse.y);

    await prepareOverview();

    const rl = createInterface({ input: process.stdin, output: process.stdout });
    await rl.question(`\n網站已開啟（${size[0]}×${size[1]}）。開始錄影後，回到這裡按 Enter 開始示範…`);
    rl.close();
    await page.bringToFront();
    await page.waitForTimeout(1200);

    const started = Date.now();
    await tour().catch(async (err) => {
      if (SHOTS) await page.screenshot({ path: join(SHOTS, 'error.png') }).catch(() => {});
      throw err;
    });
    console.log(`\n示範結束，共 ${Math.round((Date.now() - started) / 1000)} 秒。可以停止錄影了；5 秒後關閉視窗。`);
    await page.waitForTimeout(5000);
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
    stopServer(server);
  }
}

main().catch((err) => {
  console.error('\n示範中斷：', err instanceof Error ? err.message : err);
  process.exit(1);
});
