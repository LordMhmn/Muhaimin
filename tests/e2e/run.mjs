/**
 * Plays the production build in real browsers. Needs `npm run build` first and Playwright available
 * (`npm i -D playwright && npx playwright install chromium`). Run one scenario with: npm run test:e2e -- touch
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

let pw;
try { pw = await import('playwright'); } catch { pw = createRequire('/')('playwright'); }
const { chromium, devices } = pw.default ?? pw;
const OUT = 'test-results'; mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); console.log(`  ok  ${what}`); };

function startServer(port) {
  const p = spawn(process.execPath, ['dist-server/index.mjs'], { env: { ...process.env, PORT: String(port) } });
  return new Promise((ok) => p.stdout.on('data', () => ok(p)));
}

async function open(browser, port, { ctx = {}, path = '/', name = 'Tester', left = false } = {}) {
  const c = await browser.newContext({ viewport: { width: 760, height: 460 }, ...ctx });
  await c.addInitScript(() => localStorage.setItem('palmera.settings', JSON.stringify({ quality: 'low' })));
  const page = await c.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(`http://localhost:${port}${path}`);
  await page.waitForSelector('.menu', { timeout: 60000 });
  await page.fill('input[placeholder=Golfer]', name);
  if (left) await page.click('[aria-label=Left-handed]');
  return page;
}
const stats = (p) => p.evaluate(() => window.__game.stats());
const skipIntro = async (p) => { await p.waitForSelector('.hud'); await p.evaluate(() => { window.__game.rig.introT = 9; }); await until(p, (s) => s.cameraMode === 'walk', 'on foot'); };
/** Put a ball down where the player stands and step up to it. */
const toBall = async (p) => { await skipIntro(p); await p.keyboard.press('e'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98, 'over a ball'); };
async function until(p, f, what, ms = 45000) {
  const end = Date.now() + ms;
  for (;;) { const s = await stats(p); if (f(s)) return s; if (Date.now() > end) throw new Error(`timed out: ${what} ${JSON.stringify(s)}`); await sleep(60); }
}
/**
 * Real browser input: press, pull back, sweep through, release. Each event carries an explicit
 * timestamp, so the swing has human timing even when the test machine is slow to deliver it.
 */
async function gesture(p, points, touch = false, onHold = null) {
  p.cdp ??= await p.context().newCDPSession(p);
  const t0 = Date.now() / 1000;
  for (let i = 0; i < points.length; i++) {
    const [x, y, ms] = points[i], first = i === 0, last = i === points.length - 1, timestamp = t0 + ms / 1000;
    if (last && onHold) await onHold();
    if (touch) await p.cdp.send('Input.dispatchTouchEvent', { type: first ? 'touchStart' : last ? 'touchEnd' : 'touchMove', touchPoints: last ? [] : [{ x, y }], timestamp });
    else await p.cdp.send('Input.dispatchMouseEvent', { type: first ? 'mousePressed' : last ? 'mouseReleased' : 'mouseMoved', x, y, button: 'left', buttons: last ? 0 : 1, clickCount: first || last ? 1 : 0, timestamp });
  }
}
function swingPath({ x, y, dir, back, fwd, rise = 0 }) {
  const pts = [[x, y, 0]];
  if (back) for (let i = 1; i <= 8; i++) pts.push([x - (dir * back * i) / 8, y, i * 65]);
  const t = back ? 520 : 0;
  // About 210 ms from the top to the ball, whatever the size, then on through.
  const ms = back ? (210 * fwd) / back : 180;
  for (let i = 1; i <= 20; i++) pts.push([x - dir * back + (dir * fwd * i) / 20, y - (rise * i) / 20, t + (i * ms) / 20]);
  pts.push([...pts[pts.length - 1].slice(0, 2), t + ms + 2]);
  return pts;
}
const swing = (p, { dir = -1, back = 178, fwd = 330, y = 330, rise = 0 } = {}) => gesture(p, swingPath({ x: 380 + dir * 60, y, dir, back, fwd, rise }));
const TARGET_METRES = [25, 50, 100, 150, 200, 250, 300];
const lastDistance = async (p) => parseFloat(await p.textContent('.shot-head b'));

async function phone(b, port, device, upright) {
  const { defaultBrowserType: _, ...ctx } = device;
  const p = await open(b, port, { ctx: { ...ctx, deviceScaleFactor: 1 } }); await p.tap('text=Practise alone'); await skipIntro(p); await sleep(300);
  check((await p.locator('.app.turned').count()) === (upright ? 1 : 0), upright ? 'upright phone: the range turns sideways' : 'sideways phone: no extra turn');
  const { w, h, iw } = await p.evaluate(() => { const c = document.querySelector('.stage'); return { w: c.clientWidth, h: c.clientHeight, iw: innerWidth }; });
  check(w > h * 1.5, `played horizontally (${w} x ${h})`);
  const place = (pts) => pts.map(([x, y, t]) => (upright ? [iw - y, x, t] : [x, y, t]));
  // Thumb stick walks, a drag on the view turns the head, the button jumps.
  const stick = await p.evaluate(() => { const r = document.querySelector('.stick').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), was = await stats(p);
  const up = (n) => (upright ? [stick[0] + n, stick[1]] : [stick[0], stick[1] - n]);
  await gesture(p, [[...stick, 0], [...up(25), 60], [...up(60), 120], [...up(60), 180]], true, () => sleep(900));
  const now = await stats(p); check(was.me.z - now.me.z > 0.8 && Math.abs(now.me.x - was.me.x) < 0.3, `thumb stick walks forward (${(was.me.z - now.me.z).toFixed(1)} m)`);
  await gesture(p, place([0, 1, 2, 3, 4].map((i) => [w * 0.6 + i * 14, h * 0.3, i * 25])), true); check((await stats(p)).walkYaw > 10, 'dragging the view turns the head');
  { const up = p.waitForFunction(() => window.__game.stats().me.lift > 0.1, null, { timeout: 8000 }); await p.tap('[aria-label=Jump]'); await up; } check(true, 'jump button jumps'); await until(p, (s) => s.me.lift === 0, 'land');
  await p.tap('[aria-label="Put a ball down"]'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98, 'over a ball'); check(true, 'ball placed, view straight down');
  await p.tap('.aim-value');
  await p.tap('.club-main'); await p.tap('.bag button:has-text("8 Iron")'); check((await p.textContent('.club-name')) === '8 Iron', 'club changed by touch');
  const flew = p.waitForFunction(() => window.__game.stats().phase === 'flight', null, { timeout: 45000 }); // watched inside the page: a loaded machine can miss it from outside
  await gesture(p, place(swingPath({ x: w * 0.42, y: h * 0.66, dir: -1, back: Math.min(w * 0.27, 220) * 0.98, fwd: 400 })), true);
  await flew; check(true, 'finger swipe hits the ball');
  await p.waitForSelector('.shot-head b', { timeout: 45000 }); check((await lastDistance(p)) > 120, `touch shot measured: ${await lastDistance(p)} m`);
  await p.screenshot({ path: `${OUT}/touch-${upright ? 'upright' : 'sideways'}.png` });
  await until(p, (s) => s.phase === 'address', 'address');
  const hold = await p.evaluate(() => { const r = document.querySelector('.hold').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const drag = (n) => (upright ? [hold[0], hold[1] + n] : [hold[0] + n, hold[1]]);
  await gesture(p, [[...hold, 0], [...drag(20), 100], [...drag(60), 200], [...drag(60), 260]], true, async () => { await until(p, (x) => x.aiming && x.down < 0.02, 'looking up'); await p.screenshot({ path: `${OUT}/touch-aim-${upright ? 'upright' : 'sideways'}.png` }); });
  await until(p, (x) => !x.aiming && x.down > 0.98, 'back over the ball'); check((await stats(p)).aim > 3 && (await stats(p)).phase === 'address', `holding the aim button and dragging turns the shot (${(await stats(p)).aim}°), and hits nothing`);
  await p.tap('.shot-head'); await sleep(200); const over = await p.evaluate(() => { const a = document.querySelector('.shot').getBoundingClientRect(); return [...document.querySelectorAll('.tool')].some((t) => { const b = t.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }); });
  await p.screenshot({ path: `${OUT}/touch-panel-${upright ? 'upright' : 'sideways'}.png` }); check(!over, 'open shot panel is clear of the tool buttons'); await p.tap('.shot-head');
  await p.tap('[aria-label="Yardage book"]'); await sleep(700); check((await stats(p)).tool === 'book', 'book opens by touch');
  await gesture(p, place([[w * 0.7, h * 0.5, 0], [w * 0.7, h * 0.5, 60]]), true); check((await stats(p)).page === 1, 'tapping turns the page');
  const page = await p.evaluate(() => [scrollX, scrollY, visualViewport.scale, document.documentElement.scrollWidth <= innerWidth]);
  check(page[0] === 0 && page[1] === 0 && page[2] === 1 && page[3], 'page never scrolls, zooms or overflows');
  check(p.errors.length === 0, `no page errors ${p.errors}`);
}

const scenarios = {
  async mouse(b, port) {
    const p = await open(b, port); await p.click('text=Practise alone'); await toBall(p);
    await p.keyboard.press('ArrowUp'); check((await p.textContent('.club-name')) === '6 Iron', 'arrow key changes club');
    await p.click('.club-main'); await p.click('.bag button:has-text("Driver")');
    check((await p.textContent('.club-name')) === 'Driver', 'bag selects the driver');
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); check((await p.textContent('.aim-value')).startsWith('2.0° right'), 'aim keys turn the shot');
    await p.click('.aim-value');
    await p.mouse.move(420, 330); await p.mouse.down(); await p.mouse.move(480, 330); await p.mouse.up(); await sleep(400);
    check((await stats(p)).phase === 'address', 'pulling back and letting go does not hit');

    await swing(p);
    const seen = { fly: false, roll: false }, heights = [], eyes = [];
    let end = Date.now() + 40000;
    while (Date.now() < end) {
      const s = await stats(p); eyes.push(s.eyeHeight);
      const f = s.flightPositions[0]; if (f) { heights.push(f.y); if (f.phase === 'fly') seen.fly = true; if (f.phase === 'roll') seen.roll = true; }
      if (s.phase === 'result') break; if (Math.max(0, ...heights) > 12 && !seen.shot) { seen.shot = true; await p.screenshot({ path: `${OUT}/mouse-flight.png` }); } await sleep(60);
    }
    check(seen.fly && seen.roll, 'ball flies, then rolls'); check(Math.max(...heights) > 5, `ball climbs (peak ${Math.max(...heights).toFixed(1)} m)`);
    check(eyes.every((e) => e > 1.3 && e < 1.8), 'camera stays at the golfer\'s eye height throughout');
    await p.screenshot({ path: `${OUT}/mouse-result.png` });
    const d = await lastDistance(p); check(d > 200 && d < 300, `shot measured: ${d} m`);
    check(/km\/h/.test(await p.textContent('.shot dl')), 'ball speed shown');
    await until(p, (s) => s.phase === 'address' && s.down > 0.98, 'returns to the ball'); check((await stats(p)).overBall < 0.02, 'camera returns to straight above a fresh ball');
    await p.evaluate(() => window.__game.setClub('SW')); await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); await sleep(1000); await p.keyboard.press('n'); check((await stats(p)).phase === 'address', 'N brings the next ball early'); await until(p, (s) => s.down > 0.98, 'down'); await swing(p); await until(p, (s) => s.phase === 'result', 'second shot');
    check((await lastDistance(p)) < 110, 'sand wedge goes much shorter than the driver');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  async tools(b, port) {
    const p = await open(b, port); await p.click('text=Practise alone'); await toBall(p);
    await p.keyboard.press('y'); check((await stats(p)).tool === 'book', 'Y raises the yardage book'); await sleep(900);
    await p.keyboard.press('e'); check((await stats(p)).page === 1, 'E turns the page'); await sleep(900);
    await p.mouse.click(420, 300); check((await stats(p)).page === 2, 'tapping the book turns the page'); await sleep(900); await p.screenshot({ path: `${OUT}/yardage-book.png` });
    await swing(p); await sleep(400); check((await stats(p)).phase === 'address', 'cannot swing while holding the book');
    await p.click('[aria-label="Rangefinder"]'); await until(p, (s) => s.tool === 'scope' && s.fov < 14, 'zoomed'); check(true, 'rangefinder zooms in');
    await p.mouse.click(380, 200); await until(p, (s) => s.reading?.startsWith('flag'), 'lock');
    await p.waitForSelector('.scope[data-lock="1"]'); const m = Number(await p.textContent('.scope-value span')); check(TARGET_METRES.some((t) => Math.abs(t - m) < 4), `rangefinder locks a flag: ${m} m`);
    const from = (await stats(p)).reading; await p.mouse.move(380, 200); await p.mouse.down(); await p.mouse.move(500, 160, { steps: 4 }); await p.mouse.up(); await until(p, (s) => s.reading !== from, 'moved off'); check(true, 'dragging turns the rangefinder');
    // From an end bay every flag must be found by tapping, the nearest first.
    for (let i = 0; i < 7; i++) { await p.mouse.click(380, 200); await until(p, (s) => s.reading?.startsWith('flag'), `flag ${i}`); await sleep(120); }
    check(true, 'tapping finds all seven flags'); const flag = (await stats(p)).reading;
    await sleep(500); await p.screenshot({ path: `${OUT}/rangefinder.png` });
    await p.keyboard.press('Escape'); await until(p, (s) => s.tool === 'none' && s.down > 0.98, 'lowered'); check(/right|left/.test(await p.textContent('.aim-value')) && flag, 'Escape puts it away, aimed at that flag'); await p.click('.aim-value');
    await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); check((await stats(p)).scars === 1, 'an iron takes a divot'); await until(p, (s) => s.phase === 'result', 'result');
    await p.evaluate(() => window.__game.setClub('DR')); await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); check((await stats(p)).scars === 1, 'a teed driver does not');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  async live(b, port) {
    const p = await open(b, port); await p.click('text=Practise alone'); await toBall(p); await p.evaluate(() => window.__game.setClub('9I'));
    const path = (back) => swingPath({ x: 320, y: 330, dir: -1, back, fwd: back + 140 });
    // Pull back and hold: the camera is over the ball and the club has followed the hand.
    await gesture(p, [...path(178).slice(0, 9), [498, 330, 900]], false, async () => {
      const s = await until(p, (x) => x.down > 0.98 && x.overBall < 0.02, 'camera over the ball'); check(true, `camera is directly over the ball (${(s.overBall * 1000).toFixed(0)} mm off)`);
      check(s.swing < -0.95, `club is at the top while the hand is (${s.swing.toFixed(2)})`); check(/9\d%|100%/.test(await p.textContent('.g-power')), 'percentage shown live'); check(s.phase === 'address', 'nothing is hit yet');
      await p.screenshot({ path: `${OUT}/over-the-ball.png` });
    });
    await sleep(300); check((await stats(p)).phase === 'address', 'letting go early hits nothing');
    await gesture(p, path(178), false, async () => { await until(p, (s) => s.phase === 'flight', 'live impact', 4000); check(true, 'ball is hit while the button is still held down'); });
    await until(p, (s) => s.phase === 'result', 'full'); const full = await lastDistance(p); await until(p, (s) => s.phase === 'address', 'address');
    await gesture(p, path(90)); await until(p, (s) => s.phase === 'result', 'half'); const half = await lastDistance(p);
    check(half < full * 0.8 && half > full * 0.35, `half a pull-back goes shorter: ${half} m against ${full} m`); await until(p, (s) => s.phase === 'address', 'address');
    await p.keyboard.press('p'); check((await stats(p)).practice, 'P steps back to practise'); await sleep(900);
    const shots = await p.evaluate(() => window.__game.stats().scars);
    await gesture(p, path(135)); await p.waitForSelector('.practice'); await sleep(350); await p.screenshot({ path: `${OUT}/practice.png` });
    const pct = parseInt(await p.textContent('.practice-head b')); check(pct > 68 && pct < 82, `practice swing measured: ${pct}%`); check(/\d+ m/.test(await p.textContent('.practice-head')), 'practice shows the distance it would go');
    const s = await stats(p); check(s.phase === 'address' && s.flights === 0 && s.scars === shots, 'practice hits nothing');
    await sleep(1500); await p.click('[aria-label="Back to the ball"]'); await sleep(500); await gesture(p, path(178)); await until(p, (x) => x.phase === 'flight', 'flight'); check(true, 'stepping back in hits for real');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** On foot: moving, jumping, bumping into things, both views, putting balls down, and aiming with Space held. */
  async walk(b, port) {
    const p = await open(b, port); await p.click('[aria-label=Navy]'); await p.click('text=Female'); await p.click('text=Practise alone'); await skipIntro(p);
    const s0 = await stats(p); check(s0.mode === 'walk' && s0.out === 0, 'starts on foot in first person');
    await p.keyboard.down('w'); await sleep(1200); await p.keyboard.up('w'); const s1 = await stats(p); check(s0.me.z - s1.me.z > 1.5, `W walks forward (${(s0.me.z - s1.me.z).toFixed(1)} m)`);
    await sleep(300); { const up = p.waitForFunction(() => window.__game.stats().me.lift > 0.15, null, { timeout: 8000 }); await p.keyboard.press(' '); await up; } await until(p, (s) => s.me.lift === 0, 'land'); check((await stats(p)).mode === 'walk', 'Space jumps and lands');
    await p.keyboard.down('Shift'); await p.keyboard.down('d'); await sleep(900); await p.keyboard.up('d'); await p.keyboard.up('Shift'); const s2 = await stats(p); check(s2.me.x - s1.me.x > 2, `Shift runs (${(s2.me.x - s1.me.x).toFixed(1)} m)`);
    await swing(p); await sleep(200); check((await stats(p)).phase === 'address' && (await stats(p)).flights === 0, 'no swinging while walking');
    await p.keyboard.press('v'); await until(p, (s) => s.out > 0.95, 'third person'); check(true, 'V steps out to third person'); await p.screenshot({ path: `${OUT}/third-person.png` });
    // A click captured the mouse for looking around; Escape gives the pointer back.
    if (await p.evaluate(() => !!document.pointerLockElement)) { const y = (await stats(p)).walkYaw; await p.mouse.move(420, 330); await p.mouse.move(520, 330, { steps: 4 }); await sleep(200); check((await stats(p)).walkYaw !== y, 'with the mouse captured, moving it turns the head'); await p.evaluate(() => { window.__game.rig.walkYaw = 0; document.exitPointerLock(); }); await sleep(200); }
    await p.click('[aria-label="Put a ball down"]'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98 && s.out < 0.02, 'over the ball'); const s3 = await stats(p); check(s3.overBall < 0.02, 'the button puts a ball down; the view goes straight above it, even in third person');
    await p.keyboard.press('w'); await p.keyboard.press('d'); await sleep(300); const s4 = await stats(p); check(s4.me.x === s3.me.x && s4.aim === s3.aim && s4.club === s3.club, 'walking keys do nothing over the ball');
    await sleep(700); check((await stats(p)).down > 0.98, 'the view stays over the ball');
    await p.mouse.move(380, 250); await p.keyboard.down(' '); await until(p, (s) => s.aiming && s.down < 0.02, 'looking up'); const full = (await stats(p)).plan;
    await p.mouse.move(480, 350, { steps: 6 }); await sleep(300); const s5 = await stats(p); check(s5.aim > 3 && s5.plan.metres < full.metres * 0.95, `holding Space, the mouse moves the target (${s5.aim}° right, ${full.metres.toFixed(0)} to ${s5.plan.metres.toFixed(0)} m)`);
    await p.screenshot({ path: `${OUT}/aiming.png` });
    await swing(p); check((await stats(p)).phase === 'address', 'cannot swing while aiming'); const aim = (await stats(p)).aim;
    await p.keyboard.up(' '); await until(p, (s) => !s.aiming && s.down > 0.98, 'back over the ball'); check((await stats(p)).aim === aim, 'letting go returns overhead and keeps the aim');
    await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); await until(p, (s) => s.out > 0.9, 'behind'); await p.screenshot({ path: `${OUT}/third-person-flight.png` }); check(true, 'the shot is watched from behind the golfer');
    await p.keyboard.press('e'); await until(p, (s) => s.mode === 'walk', 'walking'); check((await stats(p)).flights === 1, 'E walks away while the ball is still flying'); await until(p, (s) => s.flights === 0 || s.mode === 'walk', 'x'); await p.waitForSelector('.shot-head b', { timeout: 45000 }); check(true, 'and it is still measured');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Two people walking about in the same room. */
  async together(b, port) {
    const [a, c] = await Promise.all([open(b, port, { name: 'Aisha' }), open(b, port, { name: 'Ben' })]);
    await a.click('text=Create private room'); await a.waitForSelector('.room'); const code = (await a.textContent('.room')).trim();
    await c.fill('.code input', code); await c.click(`text=Join range ${code}`); await Promise.all([skipIntro(a), skipIntro(c)]); await until(a, (s) => s.remotes === 1, 'A sees B');
    const near = async (what) => { const me = (await stats(c)).me; await until(a, (s) => Math.hypot(s.others[0].x - me.x, s.others[0].z - me.z) < 0.15, what, 8000); return me; };
    const m0 = await near('start'); await c.keyboard.down('w'); await sleep(500); check((await until(a, (s) => s.others[0].speed > 0.5, 'moving')).others[0].speed > 0.5, 'A sees B walking'); await sleep(600); await c.keyboard.up('w'); await sleep(300);
    const m1 = await near('B arrives'); check(m0.z - m1.z > 1, `A sees B where B really is (${(m0.z - m1.z).toFixed(1)} m on)`);
    await a.click('[aria-label="Look at Ben"]'); await sleep(1200); await a.screenshot({ path: `${OUT}/watching-walker.png` });
    { const up = a.waitForFunction(() => window.__game.stats().others[0].lift > 0.1, null, { timeout: 8000 }); await c.keyboard.press(' '); await up; } check(true, 'A sees B jump');
    await c.keyboard.press('e'); await until(c, (s) => s.mode === 'ball' && s.down > 0.98, 'ball'); const spot = (await stats(c)).spot; const o = await until(a, (s) => s.others[0].ball, 'ball seen'); check(o.others[0].ball.x === spot.x && o.others[0].ball.z === spot.z, 'A sees where B put the ball');
    await swing(c); const f = (await until(a, (s) => s.flights === 1, 'flight')).flightPositions[0]; check(Math.hypot(f.from.x - spot.x, f.from.z - spot.z) < 0.01, 'B\'s shot starts from that ball'); await c.waitForFunction(() => window.__game.mine?.official || document.querySelector('.shot-head b'), null, { timeout: 30000 });
    await sleep(500); await c.keyboard.press('e'); await until(a, (s) => !s.others[0].ball, 'picked up', 8000); check(true, 'A sees B walk off again');
    check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  async left(b, port) {
    const p = await open(b, port, { left: true }); await p.click('text=Practise alone'); await toBall(p);
    await swing(p, { dir: -1, back: 0 }); await sleep(500); check((await stats(p)).phase === 'address', 'left-hander: a right-hander\'s swipe does nothing');
    await swing(p, { dir: 1 }); await until(p, (s) => s.phase === 'flight', 'flight'); check(true, 'left-hander: mirrored swipe hits');
    await until(p, (s) => s.phase === 'result', 'result'); check((await lastDistance(p)) > 140, 'left-handed shot measured');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Phone held upright: the game is drawn a quarter turn round, so touches are given in its own sideways frame. */
  async touch(b, port) { await phone(b, port, devices['Pixel 7'], true); },
  /** The same phone already held sideways. */
  async landscape(b, port) { await phone(b, port, devices['Pixel 7 landscape'], false); },
  async multiplayer(b, port) {
    const [a, c] = await Promise.all([open(b, port, { name: 'Aisha' }), open(b, port, { name: 'Ben' })]);
    await a.click('text=Create private room'); await a.waitForSelector('.room'); const code = (await a.textContent('.room')).trim();
    await c.fill('.code input', code); await c.click(`text=Join range ${code}`);
    await Promise.all([toBall(a), toBall(c)]);
    await until(a, (s) => s.remotes === 1, 'A sees B'); await until(c, (s) => s.remotes === 1, 'B sees A');
    check((await a.textContent('.roster')).includes('Ben') && (await c.textContent('.roster')).includes('Aisha'), 'players see each other by name');
    check((await stats(a)).bay !== (await stats(c)).bay, 'each player has their own bay');
    await a.click('[aria-label="Look at Ben"]'); await sleep(1800); await a.screenshot({ path: `${OUT}/watching-other-player.png` }); check((await stats(a)).cameraMode === 'watch', 'A can turn to watch B');
    await swing(c);
    const s1 = await until(a, (s) => s.flights === 1, 'B\'s ball appears for A'); const f1 = s1.flightPositions[0];
    const s2 = await until(a, (s) => s.flightPositions[0] && f1.z - s.flightPositions[0].z > 30, 'B\'s ball travels for A'); check(s2.flightPositions[0].y > 1, 'A watches B\'s ball fly');
    check((await stats(a)).phase === 'address', 'B\'s shot does not disturb A'); check((await stats(a)).scars === 1, 'A sees B\'s divot');
    await swing(a); await until(a, (s) => s.flights === 2 || s.phase === 'flight', 'both practising at once'); check(true, 'both can play at the same time');
    await c.waitForSelector('.shot-head b', { timeout: 45000 }); /* recorded for good; the banner only shows briefly */ const own = await lastDistance(c);
    await until(a, (s) => s.phase === 'result' || s.flights === 0, 'A result'); await sleep(1500);
    check((await a.textContent('.roster')).includes(`${own.toFixed(0)} m`), `both see the same result (${own} m)`);
    await c.close(); await a.waitForSelector('li.away', { timeout: 8000 }); check(true, 'a dropped player shows as reconnecting');
    check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  async reconnect(b, port) {
    const own = port + 50; let server = await startServer(own);
    const p = await open(b, own); await p.click('text=Play on the public range'); await toBall(p); await p.waitForSelector('.room');
    server.kill(); await p.waitForFunction(() => document.querySelector('.roster-toggle')?.textContent.includes('Reconnecting'), null, { timeout: 15000 }); check(true, 'losing the server shows Reconnecting');
    await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); check(true, 'still playable while offline');
    server = await startServer(own); await p.waitForFunction(() => document.querySelector('.roster-toggle')?.textContent.includes('Public range'), null, { timeout: 25000 }); check(true, 'rejoins by itself when the server is back');
    await until(p, (s) => s.phase === 'address', 'next ball'); await swing(p); await p.waitForFunction(() => window.__game.mine?.official, null, { timeout: 15000 }); check(true, 'the ball on the ground is still ours after rejoining: the server measures the next shot');
    await until(p, (s) => s.phase !== 'flight', 'landed'); check(p.errors.length === 0, `no page errors ${p.errors}`);
    const code = (await p.textContent('.room')).trim(), bay = (await stats(p)).bay;
    await p.reload(); await p.waitForSelector('.menu', { timeout: 60000 }); await p.click(`text=Join range ${code}`); await p.waitForSelector('.room');
    check((await stats(p)).remotes === 0 && (await stats(p)).bay === bay, 'refreshing the page returns to the same bay with no ghost');
    server.kill();
  },
};

const pick = process.argv.slice(2).filter((n) => scenarios[n]);
const port = 19000 + (process.pid % 900), server = await startServer(port), browser = await chromium.launch();
let failed = 0;
for (const name of pick.length ? pick : Object.keys(scenarios)) {
  console.log(name);
  try { await scenarios[name](browser, port); } catch (e) { failed++; console.log(`  ${e.message}`); }
  for (const c of browser.contexts()) await c.close();
}
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
