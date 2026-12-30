/**
 * Plays the production build in real browsers. Needs `npm run build` first and Playwright available
 * (`npm i -D playwright && npx playwright install chromium`). Run one scenario with: npm run test:e2e -- touch
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';

let pw;
try { pw = await import('playwright'); } catch { pw = createRequire('/')('playwright'); }
const { chromium, devices } = pw.default ?? pw;
const OUT = 'test-results'; mkdirSync(OUT, { recursive: true });
/** Each fault once, with where it came from. */
const note = (list, e) => { const t = `${e.message} ${(e.stack ?? '').split('\n').slice(1, 5).map((l) => l.trim().replace(/https?:\S*assets\//, '')).join(' < ')}`; if (!list.includes(t)) list.push(t); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); console.log(`  ok  ${what}`); };

function startServer(port) {
  const p = spawn(process.execPath, ['dist-server/index.mjs'], { env: { ...process.env, PORT: String(port) } });
  return new Promise((ok) => p.stdout.on('data', () => ok(p)));
}

/** SLOW=1 for a computer without a graphics card that is slow as well: a coarser picture and more patience, the same checks. */
const SLOW = !!process.env.SLOW;
async function open(browser, port, { ctx = {}, path = '/', name = 'Tester', left = false, capture = false, venue = 'range' } = {}) {
  const c = await browser.newContext({ viewport: { width: 760, height: 460 }, ...(SLOW ? { deviceScaleFactor: 0.5 } : {}), ...ctx, ...(SLOW && ctx.isMobile ? { deviceScaleFactor: 0.5 } : {}) }); if (SLOW) c.setDefaultTimeout(90000);
  await c.addInitScript((v) => { localStorage.setItem('palmera.settings', JSON.stringify({ quality: 'low' })); localStorage.setItem('palmera.venue', JSON.stringify(v)); }, venue);
  // Most scenarios play as if the browser refuses to hand over the mouse; `pointer` covers the rest.
  if (!capture) await c.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); });
  const page = await c.newPage();
  page.errors = [];
  page.on('pageerror', (e) => note(page.errors, e));
  page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(`http://localhost:${port}${path}`);
  await enter(page); await step(page, 'Players'); await page.fill('input[placeholder=Golfer]', name); await step(page, 'Course'); if (venue === 'range') await page.click('[aria-label="Driving range"]');
  if (left) await page.evaluate(() => window.__game.setHand('left'));
  return page;
}
/** Past the first window, as a guest. */
const enter = async (page) => { await page.waitForSelector('.menu', { timeout: 60000 }); await page.click('text=Play as guest'); await intoClub(page); };
/** Past the pictures of the courses, into the clubhouse of the one that is on show. */
const intoClub = async (p) => { await p.waitForSelector('.choose-card, .menu-card:not(.door)'); if (await p.locator('.choose-card').count()) await p.click('.choose-card .btn.big'); await p.waitForSelector('.menu-card:not(.door)'); };
/** Two courses at once are too much to draw without a graphics card, so the picture is switched off while only the game matters. */
const blind = (p, on) => p.evaluate((on) => { const g = window.__game, r = g.renderer, t = g.studio, none = () => {}; r.real ??= r.render; t.real ??= t.work; r.render = on ? none : r.real; t.work = on ? () => { r.render = r.real; t.real(); r.render = none; } : t.real; }, on);
/** On a small screen the menu asks one thing at a time; this opens the page something is on. */
const step = async (p, name) => { const tab = p.locator(`.steps [role=tab]:has(small:text-is("${name}"))`); if (await tab.count()) await tab.click(); };
const choose = async (p, what, text) => {
  if (what === 'Course') { if (!(await p.locator('.choose').count())) { await step(p, 'Course'); await p.click('text=Change course'); } await p.click(`.choose-row >> text=${text}`); await p.click(`.choose-card >> text=Play ${text}`); await p.waitForSelector('.chosen'); return; }
  await step(p, { Course: 'Course', 'Where to play': 'Course', 'Who with': 'Players' }[what] ?? 'Conditions'); await p.click(`[aria-label="${what}"] >> text=${text}`); };
const enterCode = async (p, code) => { await step(p, 'Players'); await p.fill('.code input', code); };
/** Out by the button, which asks once more. */
/** The buttons in the corner: on a small screen they wait behind one. */
const corner = async (p, name) => { const m = p.locator('.more > button'); if (await m.count() && !(await p.locator('.more-list').count())) await m.click(); await p.click(`[aria-label="${name}"]`); };
const leaveGame = async (p) => { await corner(p, 'Leave the game'); await p.click('[role=dialog] >> text=/^Leave$/'); };
/** Choose who to play with, then start. */
const begin = async (p, who, button) => { await intoClub(p); await choose(p, 'Who with', who); await p.click(`.btn.big >> text=${button}`); };
const stats = (p) => p.evaluate(() => window.__game.stats());
const skipIntro = async (p) => { await p.waitForSelector('.hud'); await p.evaluate(() => { window.__game.rig.introT = 9; }); await until(p, (s) => s.cameraMode === 'walk', 'on foot'); };
/** Put a ball down where the player stands and step up to it. */
const toBall = async (p) => { await skipIntro(p); await p.keyboard.press('f'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98, 'over a ball'); };
async function until(p, f, what, ms = SLOW ? 120000 : 45000) {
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

/** Two friends walk up to a clubhouse of one of the surveyed courses and sit down. `house` is its place and the way it faces, from `shared/houses.ts`. */
async function visit(b, port, course, tag, [hx, hz, faces, floor], way, watch, seat) {
  const a = await open(b, port, { name: 'Aisha', venue: 'course', ctx: { viewport: { width: 900, height: 540 } } }); await choose(a, 'Course', `${course}`); await choose(a, 'Where to play', '18 holes'); await begin(a, 'Friends', 'Create private room'); await a.waitForSelector('.room', { timeout: 120000 }); await skipIntro(a); const code = (await a.textContent('.room')).trim(); await blind(a, true);
  const c = await open(b, port, { name: 'Ben', venue: 'range', ctx: { viewport: { width: 640, height: 400 } } }); await enterCode(c, code); await c.click(`text=Join game ${code}`); await c.waitForSelector('.hud', { timeout: 120000 }); await skipIntro(c); await blind(c, true); await blind(a, false);
  const f = (faces * Math.PI) / 180, S = Math.sin(Math.PI - f), C = Math.cos(Math.PI - f), at = (u, v) => [hx + u * C + v * S, hz - u * S + v * C];
  const go = async (p, u, v, near = 0.6) => { await p.evaluate(([x, z, near]) => { const g = window.__game; window.near = false; const f = () => { const dx = x - g.me.x, dz = z - g.me.z, d = Math.hypot(dx, dz); window.near = d < near; if (!window.near) { g.rig.walkYaw = Math.atan2(dx, -dz); g.held.add('KeyW'); requestAnimationFrame(f); } else g.held.delete('KeyW'); }; f(); }, [...at(u, v), near]); await p.waitForFunction(() => window.near, null, { timeout: 90000 }).catch(async () => { await p.screenshot({ path: `${OUT}/${tag}-stuck.png` }); throw new Error(`stuck on the way to ${u},${v}`); }); };
  const start = (p, u) => p.evaluate(([x, z]) => { const g = window.__game; g.me.x = x; g.me.z = z; }, at(u, 17)); await start(a, way[0][0]); await sleep(300); for (const [u, v] of way) await go(a, u, v, 0.4); check(Math.abs(await a.evaluate(() => window.__game.rig.feet.y) - floor) < 0.05, 'the steps lead up to the floor');
  await until(a, (x) => x.chairNear !== null, 'by a chair'); check(await a.locator('[aria-label="Sit down"]').isVisible(), 'beside a chair they may sit down'); await a.keyboard.press('c'); await until(a, (x) => x.chair !== null, 'seated'); await sleep(1200); await a.screenshot({ path: `${OUT}/${tag}-seat.png` });
  const sat = await a.evaluate(() => { const g = window.__game, s = g.stats(); return { chair: s.chair, eye: g.cam.position.y, yaw: g.rig.walkYaw, x: g.cam.position.x, z: g.cam.position.z }; }), eye = sat.eye - floor, to = at(...seat); check(Math.hypot(sat.x - to[0], sat.z - to[1]) < 0.45 && eye > 1 && eye < 1.35 && Math.abs(Math.sin(sat.yaw - f)) < 0.02 && Math.cos(sat.yaw - f) > 0, `with their eyes ${eye.toFixed(2)} m up, on the first tee`); await a.keyboard.press('v'); await sleep(1400); await a.screenshot({ path: `${OUT}/${tag}-third.png` }); await a.keyboard.press('v');
  await blind(a, true); await blind(c, false); const id = await a.evaluate(() => window.__game.meId); await c.evaluate(([[x, z], [u, w]]) => { const g = window.__game; g.me.x = x; g.me.z = z; g.rig.walkYaw = Math.atan2(u - x, -(w - z)); g.rig.walkPitch = -0.12; }, [at(...watch), to]); await c.waitForFunction(([id, n]) => window.__game.remotes.get(id)?.state.chair === n, [id, sat.chair], { timeout: 60000 }); check(true, 'their friend sees them in it'); await sleep(1500); await c.screenshot({ path: `${OUT}/${tag}-friend.png` });
  await a.keyboard.down('w'); await until(a, (x) => x.chair === null, 'up'); await a.keyboard.up('w'); await c.waitForFunction((id) => window.__game.remotes.get(id).state.chair === null, id, { timeout: 60000 }); check(true, 'a step forward and they are up again, for both'); check(!a.errors.length && !c.errors.length, `no page errors ${a.errors} ${c.errors}`);
}
async function phone(b, port, device, upright) {
  const { defaultBrowserType: _, ...ctx } = device;
  const p = await open(b, port, { ctx: { ...ctx, deviceScaleFactor: 1 } }); await begin(p, 'Just me', 'Practise alone'); await skipIntro(p); await sleep(300);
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
  // An opened shot card may not take the buttons away, nor stay behind where it cannot be seen.
  await p.tap('[aria-label="Yardage book"]'); await until(p, (x) => x.tool === 'none', 'book away'); await p.tap('.shot-head'); await p.waitForSelector('.shot.open'); await sleep(200);
  const acts = () => p.evaluate(() => { const c = document.querySelector('.shot.open')?.getBoundingClientRect(); return [...document.querySelectorAll('.actions .act')].map((b) => { const r = b.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b.checkVisibility({ visibilityProperty: true }) && !!on && b.contains(on) && !(c && c.width && c.left < r.right && r.left < c.right && c.top < r.bottom && r.top < c.bottom); }); });
  const beside = await acts(); await p.screenshot({ path: `${OUT}/touch-card-${upright ? 'upright' : 'sideways'}.png` }); check(beside.length > 2 && beside.every(Boolean), `every button is still there beside the open shot card (${beside})`);
  await p.tap('[aria-label="Step away"]'); await until(p, (x) => x.mode === 'walk', 'walking'); await sleep(200); const walking = await acts(); check(walking.length > 0 && walking.every(Boolean) && (await p.locator('.shot.open').count()) === 0, 'and after walking off with the card open');
  check(p.errors.length === 0, `no page errors ${p.errors}`);
}

const scenarios = {
  async mouse(b, port) {
    const p = await open(b, port); await begin(p, 'Just me', 'Practise alone'); await toBall(p);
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
    await p.evaluate(() => window.__game.setClub('SW')); await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); await sleep(1000); await p.keyboard.press('n'); await until(p, (s) => s.phase === 'result', 'skipped to the end'); const pop = await (await p.waitForFunction(() => document.querySelector('.finished .carry') && document.querySelector('.finished').textContent)).jsonValue(); check(/^\d+m ?Carry \d+ m/.test(pop), `the finished shot pops up: ${pop}`); await p.keyboard.press('n'); check((await stats(p)).phase === 'address', 'N skips to the end, then brings the next ball'); await p.waitForSelector('.finished', { state: 'detached', timeout: 15000 }); check(true, 'and the pop-up goes by itself'); await until(p, (s) => s.down > 0.98, 'down'); await swing(p); await until(p, (s) => s.phase === 'result', 'second shot');
    check((await lastDistance(p)) < 110, 'sand wedge goes much shorter than the driver');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  async tools(b, port) {
    const p = await open(b, port); await begin(p, 'Just me', 'Practise alone'); await toBall(p);
    await p.keyboard.press('y'); check((await stats(p)).tool === 'book', 'Y raises the yardage book'); await sleep(900);
    await p.keyboard.press('e'); check((await stats(p)).page === 1, 'E turns the page'); await sleep(900);
    await p.mouse.click(420, 300); await p.waitForSelector('.book-note'); check((await stats(p)).page === 1, 'tapping a map measures a shot and keeps the page'); await p.screenshot({ path: `${OUT}/book-note-range.png` }); await p.mouse.click(720, 440); check((await stats(p)).page === 2, 'tapping beside it turns the page'); await sleep(900); await p.screenshot({ path: `${OUT}/yardage-book.png` });
    await swing(p); await sleep(400); check((await stats(p)).phase === 'address', 'cannot swing while holding the book');
    await p.click('[aria-label="Rangefinder"]'); await until(p, (s) => s.tool === 'scope' && s.fov < 14, 'zoomed'); check(true, 'rangefinder zooms in');
    check((await stats(p)).ping === null && !/\d/.test(await p.textContent('.scope-value span')), 'nothing is measured until you click');
    // Point it at a flag, a little off the middle, and click exactly on it.
    const eye = await p.evaluate(() => { const g = window.__game, f = g.world.venue.targets[3], c = g.cam.position, y = g.world.venue.height(f.x, -f.d) + 1.2; g.rig.scope(Math.atan2(f.x - c.x, f.d + c.z) + 0.02, Math.atan2(y - c.y, Math.hypot(f.x - c.x, f.d + c.z))); return f.distance; }); await sleep(900);
    const spot = await p.evaluate(() => { const g = window.__game, f = g.world.venue.targets[3], v = g.cam.position.clone().set(f.x, g.world.venue.height(f.x, -f.d) + 1.2, -f.d).project(g.cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
    await p.mouse.click(...spot); const flag = (await until(p, (s) => s.ping?.kind === 'flag', 'pin')).ping; check(Math.abs(flag.distance - eye) < 5, `clicking the flag measures it: ${flag.distance.toFixed(0)} m`);
    await p.waitForSelector('.scope[data-lock="1"]'); check(Number(await p.textContent('.scope-value span')) === Math.round(flag.distance), 'and shows the number');
    await p.mouse.move(380, 200); await p.mouse.down(); await p.mouse.move(420, 230, { steps: 4 }); await p.mouse.up(); await sleep(300); check((await stats(p)).ping.distance === flag.distance, 'looking around keeps the reading until the next click');
    await p.mouse.click(300, 380); const turf = (await until(p, (s) => s.ping?.kind === 'ground', 'ground')).ping; check(turf.distance > 5, `clicking the ground measures the ground: ${turf.distance.toFixed(0)} m`);
    await sleep(500); await p.screenshot({ path: `${OUT}/rangefinder.png` });
    await p.keyboard.press('Escape'); await until(p, (s) => s.tool === 'none' && s.down > 0.98, 'lowered'); check((await stats(p)).ping, 'Escape puts it away and the mark stays out there'); await p.click('.aim-value');
    await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); check((await stats(p)).scars === 1, 'an iron takes a divot'); await until(p, (s) => s.phase === 'result', 'result');
    await p.evaluate(() => window.__game.setClub('DR')); await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); check((await stats(p)).scars === 1, 'a teed driver does not');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  async live(b, port) {
    const p = await open(b, port); await begin(p, 'Just me', 'Practise alone'); await toBall(p); await p.evaluate(() => window.__game.setClub('9I'));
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
    const p = await open(b, port); check((await p.locator('.menu-bar nav button').count()) === 3, 'a guest chooses only male or female'); await step(p, 'Players'); await p.click('text=Female'); await begin(p, 'Just me', 'Practise alone'); await skipIntro(p);
    const s0 = await stats(p); check(s0.mode === 'walk' && s0.out === 0, 'starts on foot in first person');
    await p.keyboard.down('w'); await sleep(1200); await p.keyboard.up('w'); const s1 = await stats(p); check(s0.me.z - s1.me.z > 1.5, `W walks forward (${(s0.me.z - s1.me.z).toFixed(1)} m)`);
    await sleep(300); { const up = p.waitForFunction(() => window.__game.stats().me.lift > 0.15, null, { timeout: 8000 }); await p.keyboard.press(' '); await up; } await until(p, (s) => s.me.lift === 0, 'land'); check((await stats(p)).mode === 'walk', 'Space jumps and lands');
    await p.keyboard.down('Shift'); await p.keyboard.down('d'); await sleep(900); await p.keyboard.up('d'); await p.keyboard.up('Shift'); const s2 = await stats(p); check(s2.me.x - s1.me.x > 2, `Shift runs (${(s2.me.x - s1.me.x).toFixed(1)} m)`);
    await swing(p); await sleep(200); check((await stats(p)).phase === 'address' && (await stats(p)).flights === 0, 'no swinging while walking');
    await p.keyboard.press('v'); await until(p, (s) => s.out > 0.95, 'third person'); check(true, 'V steps out to third person'); await p.screenshot({ path: `${OUT}/third-person.png` });
    await p.click('[aria-label="Put a ball down"]'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98 && s.out < 0.02, 'over the ball'); const s3 = await stats(p); check(s3.overBall < 0.02, 'the button puts a ball down; the view goes straight above it, even in third person');
    await p.keyboard.press('w'); await p.keyboard.press('d'); await sleep(300); const s4 = await stats(p); check(s4.me.x === s3.me.x && s4.aim === s3.aim && s4.club === s3.club, 'walking keys do nothing over the ball');
    await sleep(700); check((await stats(p)).down > 0.98, 'the view stays over the ball');
    await p.mouse.move(380, 250); await p.keyboard.down(' '); await until(p, (s) => s.aiming && s.down < 0.02, 'looking up'); const full = (await stats(p)).plan;
    await p.mouse.move(480, 350, { steps: 6 }); await sleep(300); const s5 = await stats(p); check(s5.aim - s4.aim > 3 && s5.plan.metres < full.metres * 0.95, `holding Space, the mouse moves the target (${(s5.aim - s4.aim).toFixed(1)}° right, ${full.metres.toFixed(0)} to ${s5.plan.metres.toFixed(0)} m)`);
    await p.screenshot({ path: `${OUT}/aiming.png` });
    await swing(p); check((await stats(p)).phase === 'address', 'cannot swing while aiming'); const aim = (await stats(p)).aim;
    await p.keyboard.up(' '); await until(p, (s) => !s.aiming && s.down > 0.98, 'back over the ball'); check((await stats(p)).aim === aim, 'letting go returns overhead and keeps the aim');
    await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); await until(p, (s) => s.out > 0.9, 'behind'); await p.screenshot({ path: `${OUT}/third-person-flight.png` }); check(true, 'the shot is watched from behind the golfer');
    await p.keyboard.press('f'); await until(p, (s) => s.mode === 'walk', 'walking'); check((await stats(p)).flights === 1, 'F walks away while the ball is still flying'); await until(p, (s) => s.flights === 0 || s.mode === 'walk', 'x'); await p.waitForSelector('.shot-head b', { timeout: 45000 }); check(true, 'and it is still measured');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Changing clubs by wheel and by Q and E, and planning a shape. */
  async clubs(b, port) {
    const p = await open(b, port); await begin(p, 'Just me', 'Practise alone'); await skipIntro(p); const club = async () => (await stats(p)).club;
    await p.mouse.move(380, 250); await p.mouse.wheel(0, -100); await sleep(150); check((await club()) === '6I', 'wheel up takes a longer club'); await p.mouse.wheel(0, 100); await sleep(150); await p.mouse.wheel(0, 100); await sleep(150); check((await club()) === '8I', 'wheel down a shorter one');
    await p.keyboard.press('q'); check((await club()) === '7I', 'Q longer'); await p.keyboard.press('e'); await p.keyboard.press('e'); check((await club()) === '9I', 'E shorter');
    await p.keyboard.press('f'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98, 'over a ball'); await p.mouse.wheel(0, -100); await sleep(150); check((await club()) === '8I', 'and over the ball too');
    check(/140\s*m carry/.test(await p.textContent('.club-main')), 'the club card shows carry');
    await p.evaluate(() => window.__game.setClub('5I')); await p.keyboard.press('x'); check((await stats(p)).shape === 'Fade', 'X plans a fade');
    // Swing along the tilted track: down the screen on the way through.
    await swing(p, { rise: -37 }); await until(p, (s) => s.phase === 'result', 'result'); check(/fade/i.test(await p.textContent('.shot dl')), 'following the track fades it');
    const r = await p.evaluate(() => { const r = window.__game.mine.official ?? window.__game.mine.card; return { carry: r.carry, total: r.total }; }), shown = await lastDistance(p); check(Math.abs(shown - r.carry) < 0.06 && r.total > r.carry + 1, `the distance shown is carry (${shown} m), not the total (${r.total.toFixed(1)} m)`);
    await until(p, (s) => s.phase === 'address' && s.down > 0.98, 'address'); await p.click('[aria-label^="Shot shape"]'); await p.click('[aria-label^="Shot shape"]'); await p.click('[aria-label^="Shot shape"]'); await p.click('[aria-label^="Shot shape"]'); const sh = (await stats(p)).shape; check(sh !== 'Fade', `the button steps through the shapes (${sh})`);
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** The browser hands the mouse over: the game draws its own pointer and nothing depends on the system one. */
  async pointer(b, port) {
    const p = await open(b, port, { capture: true }); await begin(p, 'Just me', 'Practise alone'); await skipIntro(p);
    if (!(await stats(p)).pointer.locked) { await p.mouse.click(380, 200); await until(p, (s) => s.pointer.locked, 'captured'); } check(true, 'the mouse is captured for play');
    check(await p.evaluate(() => getComputedStyle(document.querySelector('.stage')).cursor === 'none' && document.querySelector('.pointer').hidden && !!document.querySelector('.sight')), 'system cursor hidden, a dot marks the middle of the view');
    const y = (await stats(p)).walkYaw; await p.mouse.move(420, 330); await p.mouse.move(520, 330, { steps: 4 }); await sleep(200); check((await stats(p)).walkYaw !== y, 'moving the mouse turns the head without holding a button'); await p.evaluate(() => { window.__game.rig.walkYaw = 0; });
    await p.keyboard.press('f'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98 && s.pointer.steering, 'over a ball'); check(await p.evaluate(() => !document.querySelector('.pointer').hidden), 'over the ball the game\'s own pointer appears');
    // Steer that pointer to a button by hand and press it.
    const reach = async (sel) => { const box = await p.locator(sel).boundingBox(); let m = await p.evaluate(() => window.__mouse ?? [520, 330]); for (let i = 0; i < 4; i++) { const at = (await stats(p)).pointer, dx = box.x + box.width / 2 - at.x, dy = box.y + box.height / 2 - at.y; if (Math.hypot(dx, dy) < 3) break; m = [Math.min(750, Math.max(5, m[0] + dx)), Math.min(450, Math.max(5, m[1] + dy))]; await p.mouse.move(...m); await sleep(60); } await p.evaluate((v) => { window.__mouse = v; }, m); };
    await reach('[aria-label="Next club"], .club .icon >> nth=1'); const was = (await stats(p)).club; await p.mouse.down(); await p.mouse.up(); await sleep(150); check((await stats(p)).club !== was, 'it presses buttons'); check((await stats(p)).phase === 'address', 'without swinging');
    await p.evaluate(() => { const q = window.__game.pointer; q.x = 440; q.y = 330; window.__game.setClub('7I'); }); await p.mouse.move(440, 330); await p.evaluate(() => { const q = window.__game.pointer; q.x = 440; q.y = 330; });
    await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); check(true, 'and swings the club'); await until(p, (s) => s.phase === 'result', 'result'); check((await lastDistance(p)) > 120, `hit properly: ${await lastDistance(p)} m`);
    await until(p, (s) => s.phase === 'address', 'address'); await p.keyboard.press('f'); await until(p, (s) => s.mode === 'walk' && !s.pointer.steering, 'walking'); await p.keyboard.press('Tab'); await until(p, (s) => s.pointer.steering, 'loose'); check(true, 'Tab frees the pointer while walking'); await p.keyboard.press('Tab');
    await p.keyboard.press('r'); await until(p, (s) => s.tool === 'scope', 'scope'); await sleep(600); await p.mouse.down(); await p.mouse.up(); await sleep(200); check((await stats(p)).tool === 'scope', 'clicking pings what is in the ring'); await p.keyboard.press('r');
    await p.evaluate(() => { document.querySelector('.more > button')?.click(); setTimeout(() => document.querySelector('[aria-label=Settings]').click(), 150); }); await p.waitForSelector('[role=dialog]'); await sleep(200); check(!(await stats(p)).pointer.locked, 'a dialog gives an ordinary pointer back'); await p.click('[role=dialog] [aria-label=Close]'); await sleep(300);
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** On the course: tee up, hit, go to the ball, drive the cart, read the card. */
  async course(b, port) {
    const p = await open(b, port, { venue: 'course' }); await begin(p, 'Just me', 'Play alone'); await skipIntro(p);
    let s = await stats(p); check(s.venue === 'course' && s.round.hole === 0, 'on the first tee'); check(/Hole 1 · Par 5 · 516 m/.test(await p.textContent('.tracker')), 'the tracker reads the hole');
    await p.keyboard.press('g'); await sleep(400); await p.click('[aria-label="Play your shot"]'); s = await until(p, (x) => x.mode === 'ball' && x.down > 0.98, 'over the ball'); check(s.club === 'DR' && s.spot.x === s.round.lie.x, 'teed up with the driver in hand');
    // Tap the hole in the yardage book and aim there.
    await p.keyboard.press('y'); await sleep(900); const spot = await p.evaluate(() => { const g = window.__game, f = g.book.front; g.book.updateMatrixWorld(true); const v = f.localToWorld(g.cam.position.clone().set((300 / 1024 - 0.5) * 0.15, (-(640 / 1420) * 0.15 * 1420) / 1024, 0)).project(g.cam), r = g.canvas.getBoundingClientRect(); return [r.x + ((v.x + 1) / 2) * r.width, r.y + ((1 - v.y) / 2) * r.height]; }); await p.mouse.click(...spot); await p.waitForSelector('.book-note'); const note = await p.textContent('.book-note'), was = s.aim; check(/^\d+ m/.test(note) && /swing|short/.test(note), `a tap in the book reads: ${note}`); await p.screenshot({ path: `${OUT}/book-note.png` });
    await p.click('text=Aim here'); s = await until(p, (x) => x.tool === 'none' && x.down > 0.98, 'book away'); check(s.aim !== was, `and Aim here turns the shot there (${was}° to ${s.aim}°)`); /* back to the fairway with a club no wind can blow out of bounds */ await p.evaluate((aim) => { window.__game.setAim(aim); window.__game.setClub('4I'); }, was); check((await p.textContent('.t-shots .now')) === '1' && (await p.textContent('.t-score')) === 'E', 'the tracker marks shot 1, level par');
    await swing(p); await until(p, (x) => x.phase === 'flight', 'flight'); s = await until(p, (x) => x.round.strokes === 1, 'finished'); check(Math.hypot(s.round.lie.x - s.spot.x, s.round.lie.z - s.spot.z) > 150, 'the ball lies where it finished');
    await p.screenshot({ path: `${OUT}/course-result.png` }); s = await until(p, (x) => x.mode === 'walk', 'walk'); check(true, 'back on foot after the shot'); check((await p.textContent('.t-shots .now')) === '2' && (await p.locator('.t-shots .hit').count()) === 1, 'the tracker moves on to shot 2'); await p.click('.tracker'); await p.waitForSelector('[aria-label=Scorecard][role=dialog]'); check(true, 'and opens the scorecard'); await p.keyboard.press('Escape'); await p.waitForSelector('.paper', { state: 'detached' });
    // Drive some of the way.
    for (const part of [0.5, 1]) { await p.evaluate((k) => { const g = window.__game, x = g.cart.x + Math.cos(g.cart.yaw) * -1.5, z = g.cart.z + Math.sin(g.cart.yaw) * -1.5; g.me.x += (x - g.me.x) * k; g.me.z += (z - g.me.z) * k; }, part); await sleep(2500); } /* no faster than anybody could walk */ await until(p, (x) => x.cartNear, 'near the cart'); await p.keyboard.press('c'); await until(p, (x) => x.seat === 'me', 'seated'); const c0 = (await stats(p)).cart;
    await p.keyboard.down('w'); await sleep(2500); await p.keyboard.up('w'); s = await stats(p); check(Math.hypot(s.cart.x - c0.x, s.cart.z - c0.z) > 4, `the cart drives (${Math.hypot(s.cart.x - c0.x, s.cart.z - c0.z).toFixed(0)} m)`); check(Math.hypot(s.me.x - s.cart.x, s.me.z - s.cart.z) < 1.5, 'with the player in it'); await p.screenshot({ path: `${OUT}/cart.png` });
    await p.keyboard.press('c'); await until(p, (x) => !x.seat, 'out'); check(true, 'C gets out again');
    await p.keyboard.press('g'); await sleep(400); s = await stats(p); check(Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 3.2 && Math.hypot(s.cart.x - s.round.lie.x, s.cart.z - s.round.lie.z) < 25, 'G goes to the ball and brings the cart');
    await p.keyboard.press('t'); await p.waitForSelector('[aria-label=Scorecard][role=dialog]'); check((await p.textContent('.paper')).includes('3194'), 'the scorecard opens'); await p.screenshot({ path: `${OUT}/scorecard.png` });
    await p.click('text=/Pick up on hole 1/'); s = await until(p, (x) => x.round.hole === 1, 'hole 2'); check(s.round.scores[0] === 10, 'picking up takes double par');
    // Straight to the last green, and hole a short putt.
    await p.evaluate(() => { const g = window.__game; while (g.round.hole < 8) g.pickUp(); }); await p.keyboard.press('g'); await sleep(400); await p.keyboard.press('y'); await sleep(900); s = await stats(p); check(s.page === 9, 'the book opens at the hole being played'); await p.screenshot({ path: `${OUT}/hole-page.png` }); await p.keyboard.press('y'); await sleep(300);
    await p.evaluate(() => { const g = window.__game; for (let i = 0; i < 1; i++) g.pickUp(); }); s = await until(p, (x) => x.round.done, 'done'); await p.waitForSelector('[aria-label=Scorecard][role=dialog]'); check(true, 'the card comes out when the nine is done'); await p.click('[role=dialog] >> text=Play the nine again'); s = await until(p, (x) => x.round.hole === 0 && !x.round.done, 'again'); check(s.round.scores.every((v) => v === null), 'and can be started again');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Choosing a course in the menu changes the clubhouse behind it, in every room, with nothing of the other clubs left in sight. */
  async rooms(b, port) {
    const room = (q, name) => q.click(`.menu-bar nav >> text="${name}"`), p = await open(b, port, { venue: 'course' }), seen = () => p.evaluate(() => { const l = window.__game.lounge, on = []; for (const [k, c] of Object.entries(l.clubs)) for (const [room, g] of Object.entries(c.rooms)) if (g.visible) on.push(`${k}:${room}`); return on.join(); });
    for (const [name, site] of [['Cobble Cove', 1], ['Magnolia National', 2], ['Palmera', 0]]) {
      if (!(await p.locator(`.menu-card >> text="${name}"`).first().isVisible().catch(() => false))) await room(p, 'Play'); await intoClub(p); await choose(p, 'Course', name); await p.waitForFunction((k) => { const c = window.__game.lounge.clubs[k]; return c?.rooms.lobby?.visible && c.hole?.visible; }, site); check((await seen()) === `${site}:lobby`, `${name}: its own reception, and only that`); await p.screenshot({ path: `${OUT}/rooms-${site}.png` });
      await room(p, 'Shop'); await p.waitForFunction((k) => window.__game.lounge.clubs[k]?.rooms.shop?.visible, site); check((await seen()) === `${site}:shop`, `${name}: its own shop`); await room(p, 'Play'); await intoClub(p);
    }
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** The second course: chosen in the menu, played, driven, read about, and joined by a friend. */
  async headland(b, port) {
    const small = { ctx: { viewport: { width: 640, height: 380 } } }, p = await open(b, port, { venue: 'course', name: 'Aisha', ...small }); await choose(p, 'Course', 'Cobble Cove'); await choose(p, 'Where to play', '18 holes'); await begin(p, 'Friends', 'Create private room'); await p.waitForSelector('.room', { timeout: 120000 }); await skipIntro(p);
    let s = await stats(p); check(s.venue === 'course' && s.round.hole === 18 && s.round.route === 'head', 'the first tee of the second course'); check(/Hole 1 · Par 4 · 346 m/.test(await p.textContent('.tracker')), 'which reads as hole 1'); const code = (await p.textContent('.room')).trim(); await p.screenshot({ path: `${OUT}/headland.png` });
    const c = await open(b, port, { venue: 'course', name: 'Ben', ...small }); await blind(p, true); await enterCode(c, code); await c.click(`text=Join game ${code}`); await c.waitForSelector('.hud', { timeout: 120000 }); await blind(c, true); await skipIntro(c); s = await stats(c); check(s.round.hole === 18 && s.remotes === 1, 'a friend who had Palmera chosen joins there with the room code'); await blind(p, false);
    await p.keyboard.press('g'); await until(p, (x) => Math.hypot(x.me.x - x.round.lie.x, x.me.z - x.round.lie.z) < 2.5, 'at the ball'); await sleep(1500); await p.keyboard.press('f'); await until(p, (x) => x.mode === 'ball' && x.down > 0.98, 'over the ball'); await p.evaluate(() => window.__game.setClub('5I')); await swing(p, { y: 220 }); await until(p, (x) => x.phase === 'flight', 'flight'); s = await until(p, (x) => x.round.strokes >= 1, 'finished'); await c.waitForFunction(() => [...window.__game.remotes.values()][0].state.round.strokes >= 1, null, { timeout: 60000 }); check(true, 'a shot counts on both screens'); await until(p, (x) => x.mode === 'walk', 'walk');
    await p.keyboard.press('y'); await until(p, (x) => x.page === 1, 'the book at hole 1'); await sleep(1500); await p.screenshot({ path: `${OUT}/headland-book.png` }); await p.keyboard.press('y'); await sleep(400);
    const on = async (h) => { for (let i = 0; i < 20; i++) { const r = (await stats(p)).round; if (r.done || r.hole >= h) return; await p.evaluate(() => window.__game.pickUp()); await until(p, (x) => x.round.hole > r.hole || x.round.done, 'the next hole'); } }; await on(25); await sleep(500); await p.keyboard.press('g'); await sleep(600); s = await stats(p); check(s.round.hole === 25 && Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 4 && Math.hypot(s.cart.x - s.round.lie.x, s.cart.z - s.round.lie.z) < 45, 'on to hole 8, with the cart'); check(await p.evaluate(() => [0, 1, 2, 3, 4, 5, 6, 7, 8].every((h) => window.__game.world.course.stock(h, 0) === 1)), 'the land of the whole nine was made behind the loading screen'); await p.screenshot({ path: `${OUT}/headland-8.png` });
    for (const part of [0.5, 1]) { await p.evaluate((k) => { const g = window.__game, x = g.cart.x + Math.cos(g.cart.yaw) * -1.5, z = g.cart.z + Math.sin(g.cart.yaw) * -1.5; g.me.x += (x - g.me.x) * k; g.me.z += (z - g.me.z) * k; }, part); await sleep(2500); } /* no faster than anybody could walk */ await until(p, (x) => x.cartNear, 'near the cart'); await p.keyboard.press('c'); await until(p, (x) => x.seat === 'me', 'seated'); const c0 = (await stats(p)).cart; await p.keyboard.down('w'); await until(p, (x) => Math.hypot(x.cart.x - c0.x, x.cart.z - c0.z) > 3, 'the cart drives there'); await p.keyboard.up('w'); check(true, 'the cart drives there'); await p.screenshot({ path: `${OUT}/headland-cart.png` }); await p.keyboard.press('c'); await until(p, (x) => !x.seat, 'out');
    await on(99); await p.waitForSelector('[aria-label=Scorecard][role=dialog]'); const card = await p.locator('.paper').innerText(); check(card.includes('Cobble Cove') && !card.includes('Palmera'), 'the card carries the name of the club'); await p.screenshot({ path: `${OUT}/headland-card.png` });
    check(p.errors.length + c.errors.length === 0, `no page errors ${p.errors} ${c.errors}`);
  },
  /** The third course: chosen, played over the water at the 12th, driven, its scoreboards kept up and its card. */
  async pines(b, port) {
    const p = await open(b, port, { venue: 'course', name: 'Aisha', ctx: { viewport: { width: 640, height: 380 } } }); await choose(p, 'Course', 'Magnolia National'); await choose(p, 'Where to play', '18 holes'); await begin(p, 'Just me', 'Play alone'); await p.waitForSelector('.hud', { timeout: 120000 }); await skipIntro(p);
    let s = await stats(p); check(s.venue === 'course' && s.round.hole === 36 && s.round.route === 'pines', 'the first tee of the third course'); check(/Hole 1 · Par 4 · 407 m/.test(await p.textContent('.tracker')), 'which reads as hole 1'); await p.screenshot({ path: `${OUT}/pines.png` });
    const on = async (h) => { for (let i = 0; i < 20; i++) { const r = (await stats(p)).round; if (r.done || r.hole >= h) return; await p.evaluate(() => window.__game.pickUp()); await until(p, (x) => x.round.hole > r.hole || x.round.done, 'the next hole'); } }; await on(47); await sleep(500); await p.keyboard.press('g'); await sleep(600); s = await stats(p); check(s.round.hole === 47 && Math.hypot(s.cart.x - s.round.lie.x, s.cart.z - s.round.lie.z) < 45, 'on to hole 12, with the cart');
    await p.keyboard.press('f'); await until(p, (x) => x.mode === 'ball' && x.down > 0.98, 'over the ball'); await p.evaluate(() => window.__game.setClub('8I')); await swing(p, { y: 220 }); await until(p, (x) => x.phase === 'flight', 'flight'); await until(p, (x) => x.round.strokes >= 1, 'finished'); check(true, 'a shot is played at the 12th'); await until(p, (x) => x.mode === 'walk', 'walk'); await p.screenshot({ path: `${OUT}/pines-12.png` });
    for (const part of [0.5, 1]) { await p.evaluate((k) => { const g = window.__game, x = g.cart.x + Math.cos(g.cart.yaw) * -1.5, z = g.cart.z + Math.sin(g.cart.yaw) * -1.5; g.me.x += (x - g.me.x) * k; g.me.z += (z - g.me.z) * k; }, part); await sleep(2500); } /* no faster than anybody could walk */ await until(p, (x) => x.cartNear, 'near the cart'); await p.keyboard.press('c'); await until(p, (x) => x.seat === 'me', 'seated'); const c0 = (await stats(p)).cart; await p.keyboard.down('w'); await until(p, (x) => Math.hypot(x.cart.x - c0.x, x.cart.z - c0.z) > 3, 'the cart drives there'); await p.keyboard.up('w'); check(true, 'the cart drives there'); await p.keyboard.press('c'); await until(p, (x) => !x.seat, 'out');
    const life = await p.evaluate(() => window.__game.wild.seen); check(life.turkeys.length > 0 && life.ducks > 0 && life.turtles.length > 0, 'its own animals are about');
    await on(99); await p.waitForSelector('[aria-label=Scorecard][role=dialog]'); const card = await p.locator('.paper').innerText(); check(card.includes('Magnolia National') && !card.includes('Palmera'), 'the card carries the name of the club'); await p.screenshot({ path: `${OUT}/pines-card.png` });
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Choosing a tee spot, the ball cam and its clip, putting, a conceded putt, the zoom and the card. */
  async round(b, port) {
    const p = await open(b, port, { venue: 'course' }); await begin(p, 'Just me', 'Play alone'); await skipIntro(p);
    await p.keyboard.press('g'); await sleep(400); const from = (await stats(p)).round.lie;
    await p.evaluate(() => { const g = window.__game; g.me.x += 1.1; g.me.z += 1.4; }); await sleep(300); await p.keyboard.press('f'); let s = await until(p, (x) => x.mode === 'ball' && x.down > 0.98, 'over the ball'); check(Math.hypot(s.spot.x - from.x, s.spot.z - from.z) > 0.5 && s.own.tee, `teed up where the player chose (${Math.hypot(s.spot.x - from.x, s.spot.z - from.z).toFixed(1)} m from the middle)`);
    await swing(p); s = await until(p, (x) => x.phase === 'flight', 'flight'); check(!s.own.ball && !s.own.tee && s.film === 'flight', 'no ball is left behind, and the ball cam is running'); await p.waitForSelector('.ballcam.is-live canvas', { timeout: 20000 });
    await p.keyboard.press('f'); s = await until(p, (x) => x.mode === 'walk', 'stepped away'); await sleep(300); s = await stats(p); check(!s.own.ball || !s.up, 'still none after walking off while it flies'); await p.screenshot({ path: `${OUT}/ballcam.png` });
    await p.waitForSelector('.ballcam.is-keep', { timeout: 90000 }); await p.evaluate(() => { window.__game.clipRate = 1; }); const dl = p.waitForEvent('download', { timeout: 90000 }); await p.keyboard.press('b'); const got = await dl, file = got.suggestedFilename(), size = statSync(await got.path()).size; check(size > 200000, `the clip is made (${Math.round(size / 1000)} kB)`); check(/^concede-.*\.(mp4|webm)$/.test(file), `B saves it as ${file}`); await p.waitForSelector('.ballcam', { state: 'detached' });
    const at = await p.evaluate(() => { const g = window.__game; const t = g.pinSpot(); g.setRound({ ...g.round, strokes: 2, lie: { x: t.x + 4.1234, z: t.z + 3.4567 } }); g.goToBall(); return t; });
    await sleep(300); await p.keyboard.press('f'); s = await until(p, (x) => x.mode === 'ball' && x.down > 0.98 && x.grid, 'on the green'); check(s.club === 'PT' && s.green && !s.green.given, 'the putter and the slope grid come out on the green'); check(Math.abs(s.own.at.x - at.x - 4.1234) < 0.002 && Math.abs(s.own.at.z - at.z - 3.4567) < 0.002, 'the ball is played from exactly where it lies'); await p.screenshot({ path: `${OUT}/putting.png` });
    await p.keyboard.press('f'); await until(p, (x) => x.mode === 'walk', 'walk'); await p.evaluate(() => { const g = window.__game, t = g.pinSpot(); g.setRound({ ...g.round, lie: { x: t.x + 0.6, z: t.z } }); g.goToBall(); }); await until(p, (x) => x.green?.given, 'given'); await p.keyboard.press('k'); s = await until(p, (x) => x.round.hole === 1, 'hole 2'); check(s.round.scores[0] === 3, 'a short putt can be given, for one stroke');
    await p.keyboard.press('t'); const card = await p.textContent('.paper'); check(card.includes('Slope 126') && card.includes('Rating 36.1') && card.includes('Gross') && card.includes('Nett') && (await p.locator('.paper').innerText()).includes('3'), 'the card shows the rating, slope, gross and nett'); await p.keyboard.press('t'); await p.waitForSelector('.paper', { state: 'detached' });
    await p.keyboard.press('r'); await until(p, (x) => x.tool === 'scope', 'scope'); const t0 = (await stats(p)).times; await p.keyboard.press('Equal'); await p.keyboard.press('Equal'); check((await stats(p)).times > t0, 'the rangefinder zooms in'); await p.click('[aria-label="Zoom out"]'); check((await stats(p)).times < t0 * 2, 'and out');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** How far a putt will roll: the mark at the end of the line, and the distance during the stroke. */
  async ocean(b, port) {
    const p = await open(b, port, { venue: 'course' }); await p.click('[role=radio][aria-label="Ocean Nine"]'); await begin(p, 'Just me', 'Play alone'); await skipIntro(p);
    let s = await stats(p); check(s.round.hole === 9, 'the Ocean Nine starts on the 10th tee'); check(/Hole 10 · Par 4/.test(await p.textContent('.tracker')), 'the tracker reads it');
    await p.keyboard.press('h'); await p.waitForSelector('.emote-row'); check(true, 'H opens the emotes'); await p.keyboard.press('h'); await sleep(200); check((await p.locator('.emote-row').count()) === 0, 'and closes them'); await p.keyboard.press('h'); await p.keyboard.press('1'); await sleep(200); check((await p.locator('.emote-row').count()) === 0 && await p.evaluate(() => window.__game.body?.doing?.act === 'clap'), 'and with them open 1 claps'); await sleep(3500);
    await p.evaluate(() => { const g = window.__game; while (g.round.hole < 15) g.pickUp(); }); await p.keyboard.press('g'); await sleep(900); await p.screenshot({ path: `${OUT}/ocean-16.png` }); await p.keyboard.press('y'); await sleep(900); await p.screenshot({ path: `${OUT}/ocean-page.png` }); await p.keyboard.press('y'); await sleep(300);
    await p.evaluate(() => { const g = window.__game; while (!g.round.done) g.pickUp(); }); await p.waitForSelector('[aria-label=Scorecard][role=dialog]'); check((await stats(p)).round.scores.slice(0, 9).every((v) => v === null), 'nine holes finish it'); await p.click('[role=dialog] >> text=Play the nine again'); await until(p, (x) => x.round.hole === 9 && !x.round.done, 'the 10th again');
    const q = await open(b, port, { venue: 'course' }); await p.close(); await choose(q, 'Where to play', '18 holes'); await begin(q, 'Just me', 'Play alone'); await skipIntro(q); await q.evaluate(() => { const g = window.__game; while (g.round.hole < 9) g.pickUp(); }); check((await stats(q)).round.hole === 9 && !(await stats(q)).round.done, 'eighteen goes on from the 9th to the 10th');
    await q.evaluate(() => { const g = window.__game; while (!g.round.done) g.pickUp(); }); await q.waitForSelector('[aria-label=Scorecard][role=dialog]'); check((await q.locator('.paper.long').count()) === 1, 'and the card has all eighteen'); await sleep(500); await q.screenshot({ path: `${OUT}/card-18.png` });
    check(q.errors.length === 0 && p.errors.length === 0, `no page errors ${q.errors} ${p.errors}`);
  },
  async putt(b, port) {
    const p = await open(b, port, { venue: 'course' }); await begin(p, 'Just me', 'Play alone'); await skipIntro(p);
    await p.evaluate(() => { const g = window.__game, t = g.pinSpot(); g.setRound({ ...g.round, strokes: 2, lie: { x: t.x + 4.1, z: t.z + 3.4 } }); g.goToBall(); });
    await sleep(300); await p.keyboard.press('f'); await until(p, (x) => x.mode === 'ball' && x.down > 0.98 && x.grid, 'on the green');
    await gesture(p, [[320, 330, 0], [350, 330, 100], [385, 330, 200], [385, 330, 300]], false, async () => { await sleep(500); check(/rolls [\d.]+ m/.test(await p.textContent('.g-power')), 'the stroke itself says how far it rolls: ' + await p.textContent('.g-power')); await p.screenshot({ path: `${OUT}/putt-live.png` }); }); await sleep(600);
    await p.keyboard.down('Space'); await until(p, (x) => x.aiming, 'aiming a putt'); await sleep(900); const end = () => p.evaluate(() => { const g = window.__game, m = g.guide.tag.group; return { on: m.visible && g.pinMark.group.visible, d: Math.hypot(m.position.x - g.spot.x, m.position.z - g.spot.z) }; }), e1 = await end(), said = parseFloat(await p.textContent('.plan b')); check(e1.on && Math.abs(e1.d - said) < 0.1, `a mark stands where the putt runs out (${e1.d.toFixed(1)} m)`); await p.screenshot({ path: `${OUT}/putt-end.png` });
    await p.evaluate(() => window.__game.aimBy(0, 60)); await sleep(500); const e2 = await end(); check(e2.d < e1.d - 0.3, `a softer stroke brings it nearer (${e2.d.toFixed(1)} m)`); const word = await p.textContent('.plan span'); check(/\d short$/.test(word.replace(' m ', ' ')), `and it says how that sits against the hole: ${word}`); await p.screenshot({ path: `${OUT}/putt-short.png` }); await p.evaluate(() => window.__game.aimBy(0, -60)); await p.keyboard.up('Space'); await until(p, (x) => !x.aiming, 'done aiming'); check(!(await end()).on, 'and it goes away with the line');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Two people on the course, one giving the other a lift. */
  async lift(b, port) {
    const a = await open(b, port, { name: 'Aisha', venue: 'course' }); await begin(a, 'Friends', 'Create private room'); await a.waitForSelector('.room', { timeout: 60000 }); const code = (await a.textContent('.room')).trim();
    const c = await open(b, port, { name: 'Ben', venue: 'range' }); await enterCode(c, code); await c.click(`text=Join game ${code}`); await Promise.all([skipIntro(a), skipIntro(c)]); await until(a, (s) => s.remotes === 1, 'A sees B'); check((await stats(c)).venue === 'course', 'a code brings a friend to the same place, whatever they had picked');
    const beside = (p, id, side) => p.evaluate(([who, k]) => { const g = window.__game, c = who ? g.remotes.get(who).cart.at : g.cart; g.net.send({ t: 'move', x: g.me.x, z: g.me.z, yaw: 0, lift: 0, ball: null }); return [c.x + Math.cos(c.yaw) * k, c.z + Math.sin(c.yaw) * k]; }, [id, side]);
    const stroll = async (p, [x, z]) => { for (let i = 0; i < 200; i++) { const far = await p.evaluate(([x, z]) => { const g = window.__game, dx = x - g.me.x, dz = z - g.me.z, d = Math.hypot(dx, dz); g.rig.walkYaw = Math.atan2(dx, -dz); return d; }, [x, z]); if (far < 1) break; if (i === 0) { await p.keyboard.down('Shift'); await p.keyboard.down('w'); } await sleep(60); } await p.keyboard.up('w'); await p.keyboard.up('Shift'); };
    const idA = await a.evaluate(() => window.__game.meId);
    await stroll(a, await beside(a, null, -1.6)); await until(a, (s) => s.cartNear?.id === 'me', 'A near'); await a.keyboard.press('c'); await until(a, (s) => s.seat === 'me', 'A drives');
    await stroll(c, await beside(c, idA, 1.8)); await until(c, (s) => s.cartNear?.id === idA, 'B near'); await c.keyboard.press('c'); await until(c, (s) => s.seat === idA, 'B rides'); await sleep(500); check((await stats(c)).seat === idA, 'B rides in A\'s cart');
    const bags = (p, id) => p.evaluate((id) => { const g = window.__game, k = id === g.meId ? g.cartModel : g.remotes.get(id).cart; return [k.bag.visible, k.guest.visible].join(); }, id), idB = await c.evaluate(() => window.__game.meId), bagsAre = async (a1, b1) => { for (let i = 0; i < 40; i++) { const now = [await bags(a, idA), await bags(a, idB), await bags(c, idA), await bags(c, idB)].join(' '); if (now === [a1, b1, a1, b1].join(' ')) return true; await sleep(150); } return false; };
    check(await bagsAre('true,true', 'false,false'), 'and B\'s bag has moved over to it, as both of them see');
    const w = (await stats(c)).me; await a.keyboard.down('w'); await sleep(2500); await a.keyboard.up('w'); await until(a, (s) => Math.abs(s.cart.v) < 0.02, 'cart stops'); await sleep(900); const x = (await stats(c)).me, y = (await stats(a)).cart, apart = Math.hypot(x.x - y.x, x.z - y.z); check(Math.hypot(x.x - w.x, x.z - w.z) > 4 && apart < 1.6, `and is carried along, ${apart.toFixed(2)} m from the middle of it (${Math.hypot(x.x - w.x, x.z - w.z).toFixed(0)} m)`); await c.evaluate(() => { if (!window.__game.stats().third) window.__game.toggleView(); }); await sleep(700); await c.screenshot({ path: `${OUT}/lift.png` });
    await c.keyboard.press('c'); await until(c, (s) => !s.seat, 'out'); await a.keyboard.press('c'); await until(a, (s) => !s.seat, 'out'); check(await bagsAre('true,true', 'false,false'), 'and stays on it when they get out'); await stroll(c, await beside(c, null, -1.6)); await until(c, (s) => s.cartNear?.id === 'me', 'B at their own'); await c.keyboard.press('c'); await until(c, (s) => s.seat === 'me', 'B drives'); check(await bagsAre('true,false', 'true,false'), 'until they get into their own cart'); await c.keyboard.press('c'); await until(c, (s) => !s.seat, 'out');
    for (const p of [a, c]) { await p.keyboard.press('g'); await until(p, (s) => Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 3, 'taken to the tee'); await sleep(200); } await c.keyboard.press('f'); await until(c, (s) => s.mode === 'ball' && s.down > 0.98, 'B tees up'); await swing(c); await until(c, (s) => s.round.strokes >= 1, 'B played', 60000); await a.keyboard.press('t'); await a.waitForSelector('.paper'); check((await a.textContent('.paper')).includes('Ben'), 'both are on the card'); await a.screenshot({ path: `${OUT}/two-on-card.png` });
    check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  /** Two people walking about in the same room. */
  async together(b, port) {
    const [a, c] = await Promise.all([open(b, port, { name: 'Aisha' }), open(b, port, { name: 'Ben' })]);
    await begin(a, 'Friends', 'Create private room'); await a.waitForSelector('.room'); const code = (await a.textContent('.room')).trim();
    await enterCode(c, code); await c.click(`text=Join game ${code}`); await Promise.all([skipIntro(a), skipIntro(c)]); await until(a, (s) => s.remotes === 1, 'A sees B');
    const near = async (what) => { const me = (await stats(c)).me; await until(a, (s) => Math.hypot(s.others[0].x - me.x, s.others[0].z - me.z) < 0.15, what, 8000); return me; };
    const m0 = await near('start'); await c.keyboard.down('w'); await sleep(500); check((await until(a, (s) => s.others[0].speed > 0.5, 'moving')).others[0].speed > 0.5, 'A sees B walking'); await sleep(600); await c.keyboard.up('w'); await sleep(300);
    const m1 = await near('B arrives'); check(m0.z - m1.z > 1, `A sees B where B really is (${(m0.z - m1.z).toFixed(1)} m on)`);
    await a.click('[aria-label="Look at Ben"]'); await sleep(1200); await a.screenshot({ path: `${OUT}/watching-walker.png` });
    { const up = a.waitForFunction(() => window.__game.stats().others[0].lift > 0.1, null, { timeout: 8000 }); await c.keyboard.press(' '); await up; } check(true, 'A sees B jump');
    await c.keyboard.press('f'); await until(c, (s) => s.mode === 'ball' && s.down > 0.98, 'ball'); const spot = (await stats(c)).spot; const o = await until(a, (s) => s.others[0].ball, 'ball seen'); check(o.others[0].ball.x === spot.x && o.others[0].ball.z === spot.z, 'A sees where B put the ball');
    await swing(c); const f = (await until(a, (s) => s.flights === 1, 'flight')).flightPositions[0]; check(Math.hypot(f.from.x - spot.x, f.from.z - spot.z) < 0.01, 'B\'s shot starts from that ball'); await c.waitForFunction(() => window.__game.mine?.official || document.querySelector('.shot-head b'), null, { timeout: 30000 });
    await sleep(500); await c.keyboard.press('f'); await until(a, (s) => !s.others[0].ball, 'picked up', 8000); check(true, 'A sees B walk off again');
    check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  async left(b, port) {
    const p = await open(b, port, { left: true }); await begin(p, 'Just me', 'Practise alone'); await toBall(p);
    await swing(p, { dir: -1, back: 0 }); await sleep(500); check((await stats(p)).phase === 'address', 'left-hander: a right-hander\'s swipe does nothing');
    await swing(p, { dir: 1 }); await until(p, (s) => s.phase === 'flight', 'flight'); check(true, 'left-hander: mirrored swipe hits');
    await until(p, (s) => s.phase === 'result', 'result'); check((await lastDistance(p)) > 140, 'left-handed shot measured');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Phone held upright: the game is drawn a quarter turn round, so touches are given in its own sideways frame. */
  async touch(b, port) { await phone(b, port, devices['Pixel 7'], true); },
  /** The same phone already held sideways. */
  async landscape(b, port) { await phone(b, port, devices['Pixel 7 landscape'], false); },
  /** Another graphics level during a round: at once, and without losing the round or the place. */
  async graphics(b, port) {
    const p = await open(b, port, { venue: 'course' }); await begin(p, 'Just me', 'Play alone'); await skipIntro(p); await sleep(1500); const see = () => p.evaluate(() => { const g = window.__game, c = g.renderer.domElement; return { level: g.stats().quality, wide: c.width, shade: !!g.post, shadow: g.world.sun.shadow.mapSize.x, x: Math.round(g.me.x), z: Math.round(g.me.z), hole: g.round.hole, screen: document.querySelector('.hud') !== null }; }), was = await see();
    await corner(p, 'Settings'); await p.click('.seg >> text="Medium"'); await p.waitForFunction(() => window.__game.stats().quality === 'medium' && document.querySelector('.hud'), null, { timeout: 90000 }); await sleep(1500); const now = await see();
    check(was.level === 'low' && now.level === 'medium' && now.shade && !was.shade && now.shadow > was.shadow, `the picture changes at once: ${JSON.stringify([was, now])}`); check(now.x === was.x && now.z === was.z && now.hole === was.hole && now.screen, 'and the round goes on where it was'); check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  async multiplayer(b, port) {
    const [a, c] = await Promise.all([open(b, port, { name: 'Aisha' }), open(b, port, { name: 'Ben' })]);
    await begin(a, 'Friends', 'Create private room'); await a.waitForSelector('.room'); const code = (await a.textContent('.room')).trim();
    await enterCode(c, code); await c.click(`text=Join game ${code}`);
    await Promise.all([toBall(a), toBall(c)]);
    await until(a, (s) => s.remotes === 1, 'A sees B'); await until(c, (s) => s.remotes === 1, 'B sees A');
    check((await a.textContent('.roster')).includes('Ben') && (await c.textContent('.roster')).includes('Aisha'), 'players see each other by name');
    check((await stats(a)).bay !== (await stats(c)).bay, 'each player has their own bay');
    await a.click('[aria-label="Look at Ben"]'); await sleep(1800); await a.screenshot({ path: `${OUT}/watching-other-player.png` }); check((await stats(a)).cameraMode === 'watch', 'A can turn to watch B');
    // Watched from inside the page: two games on a slow machine answer too late to be asked from outside.
    await a.evaluate(() => { const g = window.__game, w = window.watched = { path: [], ground: 0, held: [], after: null }, f = () => { const b = g.stats().flightPositions[0], r = [...g.remotes.values()][0]; if (b) w.path.push([b.y, b.z]); if (r && r.flight) w.held.push(r.avatar.anim.s); else if (r && w.held.length) w.after = r.avatar.anim.s; requestAnimationFrame(f); }; f(); });
    await swing(c); await a.waitForFunction(() => { const p = window.watched.path; return p.length > 3 && p[0][1] - p[p.length - 1][1] > 30; }, null, { timeout: 45000 });
    check(await a.evaluate(() => Math.max(...window.watched.path.map((p) => p[0])) > 1), 'A watches B\'s ball fly');
    await a.waitForFunction(() => window.watched.after === 0, null, { timeout: 45000 }); check(await a.evaluate(() => { const h = window.watched.held, up = h.findIndex((s) => s > 0.7); return up >= 0 && h.slice(up).every((s) => s > 0.7); }), 'A sees B hold the finish until the ball is down, and only then lower the club');
    check((await stats(a)).phase === 'address', 'B\'s shot does not disturb A'); check((await stats(a)).scars === 1, 'A sees B\'s divot');
    await swing(a); await until(a, (s) => s.flights === 2 || s.phase === 'flight', 'both practising at once'); check(true, 'both can play at the same time');
    await until(a, (s) => s.phase === 'flight', 'A in flight'); await a.keyboard.press('n'); await sleep(250); check((await stats(a)).phase === 'flight', 'nobody can skip a shot while others are playing');
    await c.waitForSelector('.shot-head b', { timeout: 45000 }); /* recorded for good; the banner only shows briefly */ const own = await lastDistance(c);
    await until(a, (s) => s.phase === 'result' || s.flights === 0, 'A result'); await sleep(1500);
    check((await a.textContent('.roster')).includes(`${own.toFixed(0)} m`), `both see the same result (${own} m)`);
    await until(c, (s) => s.phase === 'address', 'B ready'); await c.keyboard.press('f'); await until(c, (s) => s.mode === 'walk', 'B on foot'); const there = a.waitForFunction(() => [...window.__game.remotes.values()].some((r) => r.avatar.doing?.act === 'cheer'), null, { timeout: 20000 }); await c.keyboard.press('2'); await there; check(true, 'A sees B cheer');
    await c.close(); await a.waitForSelector('li.away', { timeout: 8000 }); check(true, 'a dropped player shows as reconnecting');
    check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  /** The first window, making an account, dressing the golfer, and coming back later. */
  async door(b, port) {
    const c = await b.newContext({ viewport: { width: 760, height: 460 } }); await c.addInitScript(() => localStorage.setItem('palmera.settings', JSON.stringify({ quality: 'low' }))); const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => note(p.errors, e)); await p.goto(`http://localhost:${port}/`); await p.waitForSelector('.door', { timeout: 60000 });
    check((await p.locator('.places').count()) === 0, 'the first window only asks guest or sign in'); await p.screenshot({ path: `${OUT}/door.png` });
    await p.click('text=Create an account'); await p.fill('[autocomplete=username]', `dress${Date.now() % 1e7}`); await p.fill('[autocomplete=new-password]', 'longpassword1'); await p.click('text=Create account >> visible=true'); await p.waitForSelector('.bar-coins'); await p.click('.menu-bar >> text=Golfer'); check((await p.locator('.ware').count()) === 1, 'a new member owns the plain white shirt they wear, and no other');
    for (const [tab, pick] of [['Hair', 'Curly'], ['Face', 'Smirk']]) { await p.click(`.rail >> text="${tab}"`); await p.click(`.choices button:has-text("${pick}")`); } await sleep(600); await p.screenshot({ path: `${OUT}/locker.png` });
    const want = { hairstyle: 'curly', face: 'smirk', top: 'tee', bottom: 'trousers', shoes: 'derby' }, wears = () => p.evaluate(() => JSON.parse(localStorage.getItem('palmera.profile')).outfit), same = (o) => Object.entries(want).every(([k, v]) => o[k] === v);
    check(same(await wears()), 'every choice is kept'); await sleep(1500); await p.evaluate(() => localStorage.removeItem('palmera.profile')); await p.reload(); await p.waitForSelector('.bar-me', { timeout: 60000 }); check(same(await wears()), 'and comes back from the account, straight past the first window'); check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** One plays, a friend comes to watch and then takes a place; and the shot height and the units on the way. */
  async gallery(b, port) {
    const [a, c] = await Promise.all([open(b, port, { venue: 'course', name: 'Aisha' }), open(b, port, { venue: 'course', name: 'Ben' })]); await begin(a, 'Friends', 'Create private room'); await a.waitForSelector('.room'); const code = (await a.textContent('.room')).trim().slice(0, 4);
    await enterCode(c, code); await c.click('text=Just watch'); await c.waitForSelector('.gallery'); check(await c.evaluate(() => window.__game.meId && !window.__game.round), 'a friend can come in just to watch');
    check((await c.locator('.club, .shot').count()) === 0, 'and has no club or shot buttons'); await a.waitForFunction(() => [...window.__game.remotes.values()].some((r) => r.state.watcher)); if (!(await a.locator('.roster ul').count())) await a.click('.roster-toggle'); check((await a.textContent('.roster')).includes('Watching'), 'the player sees who is watching'); await c.screenshot({ path: `${OUT}/gallery.png` });
    await c.click('button:has-text("Go to the golfers")'); await sleep(900); const gap = await c.evaluate(() => { const g = window.__game, o = [...g.remotes.values()][0]; return Math.hypot(g.me.x - o.state.x, g.me.z - o.state.z); }); check(gap < 60, `the watcher is taken to the golfer (${gap.toFixed(0)} m)`);
    await skipIntro(a); await a.keyboard.press('g'); await until(a, (s) => Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 3, 'taken to the tee'); await sleep(300); await a.keyboard.press('f'); await until(a, (s) => s.mode === 'ball' && s.down > 0.98, 'over the ball'); const carry = async () => parseInt(await a.textContent('.club-dist'), 10), normal = await carry(); await a.keyboard.press('j'); await a.keyboard.press('j'); await sleep(200);
    const angle = async () => parseFloat((await a.getAttribute('.act.angle', 'aria-label')).match(/[\d.]+/)[0]), two = await angle(); await a.keyboard.press('j'); await sleep(200); check(Math.abs(two - 1 - (await angle())) < 0.11 && (await carry()) < normal, `each J lowers the launch by a degree (now ${await angle()}°), and the club card says how far that goes`);
    await a.click('.act.angle'); const bar = await a.locator('.tilt-bar').boundingBox(); await a.mouse.click(bar.x + bar.width * 0.7, bar.y + bar.height / 2); await sleep(200); check((await angle()) > two + 3, `the bar takes any angle (${await angle()}°)`); await a.screenshot({ path: `${OUT}/angle.png` }); await a.mouse.click(bar.x + 3, bar.y + bar.height / 2); await sleep(200); await a.click('.tilt-close');
    const low = await carry(); await a.keyboard.press('l'); await sleep(300); check((await a.textContent('.club-dist')).includes('yd') && (await carry()) > low, `L changes to yards (${low} m is ${await carry()} yd)`); await a.keyboard.press('l');
    await a.evaluate(() => { const g = window.__game, was = g.confirm.bind(g); g.confirm = (e) => { window.__shot = e.result; was(e); }; }); await swing(a, { y: 220 }); await a.waitForFunction(() => window.__shot, null, { timeout: 40000, polling: 200 }); const hit = await a.evaluate(() => ({ apex: window.__shot.apex, carry: window.__shot.carry })); check(hit.apex > 1 && hit.apex < 14 && hit.carry > 40, `the stinger stays low: ${hit.carry.toFixed(0)} m through the air, never above ${hit.apex.toFixed(1)} m`);
    await c.click('text=Play too'); await c.waitForSelector('.gallery', { state: 'detached' }); check(await c.evaluate(() => window.__game.round?.hole === 0), 'the watcher takes a free place and gets a card'); check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  /** Four computer golfers play while the player only watches, and one of them is saved for another day. */
  async show(b, port) {
    const p = await open(b, port, { venue: 'course', name: 'Wes' }); await choose(p, 'Who with', 'Watch'); check((await p.locator('.bots li').count()) === 4, 'four computer golfers are lined up'); await p.screenshot({ path: `${OUT}/show-menu.png` });
    await p.click('.btn.big >> text=Watch them play'); await p.waitForSelector('.gallery'); await p.evaluate(() => { window.__game.rig.introT = 9; }); check(await p.evaluate(() => !window.__game.round && [...window.__game.remotes.values()].filter((r) => r.state.bot && r.state.round).length === 4), 'they play and the player watches');
    check((await p.locator('.gallery >> text=Play too').count()) === 0 && (await p.locator('.club, .shot').count()) === 0, 'no place is free and there is nothing to hit with');
    if (!(await p.locator('.roster ul').count())) await p.click('.roster-toggle'); const star = p.locator('.roster .keep').first(), name = (await star.getAttribute('aria-label')).replace('Save ', ''); await star.click(); await p.waitForSelector('.roster .keep[aria-pressed=true]'); check(true, `${name} is saved from the list of players`); await sleep(600); await p.screenshot({ path: `${OUT}/show.png` });
    await p.waitForFunction(() => [...window.__game.remotes.values()].some((r) => r.state.round?.strokes > 0), null, { timeout: 60000, polling: 200 }); check(true, 'they tee off by themselves');
    await p.keyboard.press('t'); await p.waitForSelector('.paper'); check((await p.locator('.paper .mate').count()) === 4, 'the scorecard shows all four'); await p.screenshot({ path: `${OUT}/show-card.png` }); await p.keyboard.press('t'); await p.waitForSelector('.paper', { state: 'detached' });
    await p.goto(`http://localhost:${port}/`); await enter(p); await choose(p, 'Who with', 'Just me'); while (await p.locator('.bots [aria-label^=Leave]').count()) await p.locator('.bots [aria-label^=Leave]').first().click();
    await p.click('text=Saved golfers'); await p.waitForSelector('.golfers'); check((await p.locator('.golfers').first().locator('li').count()) === 1 && (await p.locator('.golfers').nth(1).locator('li').count()) === 3, 'one saved, and the other three met lately'); await p.screenshot({ path: `${OUT}/golfers.png` });
    await p.click(`[aria-label="Bring ${name}"]`); await p.keyboard.press('Escape'); check((await p.textContent('.bots li b')) === name, `${name} is in the next game`); await p.click('.btn.big >> text=Tee off'); await p.waitForSelector('.hud'); await p.waitForFunction((n) => [...window.__game.remotes.values()].some((r) => r.state.name === n), name, { timeout: 10000 }); check(p.errors.length === 0, `and turns up on the tee (page errors: ${p.errors})`);
  },
  /** The owner gives, a member buys, and both look at who plays how. On a server of its own, because the owner is set when it starts. */
  async shop(b) {
    const port = 21000 + (process.pid % 900), DATA_FILE = `${OUT}/shop-${process.pid}.json`, boot = async (OWNER_ID = '') => { const s = spawn(process.execPath, ['dist-server/index.mjs'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_FILE, OWNER_ID }, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch { /* not yet */ } await sleep(150); } return s; };
    let server = await boot(); const join = async (n) => (await fetch(`http://localhost:${port}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: n, password: 'longpassword1', name: n }) })).headers.get('set-cookie').split(';')[0].split('=');
    try {
      const pass = { boss: await join('boss'), pat: await join('pat') }; await sleep(800); server.kill(); await sleep(900); const kept = JSON.parse(readFileSync(DATA_FILE, 'utf8')); server = await boot((Array.isArray(kept) ? kept : Object.values(kept.accounts ?? kept)).find((a) => a.username === 'boss').id);
      const come = async (n) => { const c = await b.newContext({ viewport: { width: 960, height: 600 } }); await c.addCookies([{ name: pass[n][0], value: pass[n][1], url: `http://localhost:${port}` }]); await c.addInitScript(() => { localStorage.setItem('palmera.settings', JSON.stringify({ quality: 'low' })); localStorage.setItem('palmera.venue', '"course"'); }); const p = await c.newPage(); p.setDefaultTimeout(40000); p.errors = []; p.on('pageerror', (e) => note(p.errors, e)); await p.goto(`http://localhost:${port}/`); await p.waitForSelector('.bar-coins', { timeout: 60000 }); return p; };
      const boss = await come('boss'), room = (p, t) => p.click(`.menu-bar nav >> text="${t}"`), rail = (p, t) => p.click(`.rail >> text="${t}"`);
      await room(boss, 'Owner'); await boss.click('.players button:has-text("pat")'); await boss.fill('[aria-label=Coins]', '750'); await boss.click('.room-foot .primary'); await boss.waitForSelector('text=pat now has 750 coins'); check(true, 'the owner gives coins'); await boss.screenshot({ path: `${OUT}/owner.png` });
      await rail(boss, 'Balance'); await rail(boss, 'Shop'); await boss.selectOption('[aria-label=Shelf]', 'Headwear'); await boss.fill('[aria-label=Visor]', '45'); await boss.click('text=Save for everybody'); await boss.waitForSelector('text=Saved for everybody'); await rail(boss, 'Changes'); await boss.waitForSelector('.log >> text=Headwear: Visor'); const kept2 = async () => (await (await fetch(`http://localhost:${port}/api/balance`)).json()).balance; check((await kept2())['price:hat:visor'] === 45, 'the owner sets a price for everybody'); await boss.screenshot({ path: `${OUT}/balance.png` }); check(boss.errors.length === 0, `no page errors for the owner ${boss.errors}`); await boss.close();
      const pat = await come('pat'); check((await pat.locator('.menu-bar nav button').count()) === 6, 'nobody else sees the office'); await pat.click('text=Thank you'); check((await pat.textContent('.bar-coins')) === '750', 'the gift arrives');
      await blind(pat, true); await room(pat, 'Shop'); check((await pat.locator('.ware').count()) === 24, 'two drivers from each of twelve brands'); await pat.selectOption('[aria-label=Brand]', 'pong'); check((await pat.locator('.ware').count()) === 2, 'or only one brand'); await pat.locator('.ware').nth(1).click(); await pat.click('.room-foot .primary'); await pat.click('text=Yes, buy it'); await pat.waitForSelector('.room-foot >> text=In use'); check((await pat.textContent('.bar-coins')) === '150', 'a driver is paid for and in the bag'); await blind(pat, false); await pat.waitForSelector('.ware canvas[data-ready]'); await pat.screenshot({ path: `${OUT}/shop.png` }); await blind(pat, true);
      check(await pat.locator('.ware').first().click().then(() => pat.locator('.room-foot .btn').isDisabled()), 'the next one costs more than is left');
      await rail(pat, 'Clothes'); check((await pat.inputValue('[aria-label=Brand]')) === '' && (await pat.locator('[aria-label=Brand] option:text-is("Cleavelawn")').count()) === 0, 'the clothes list their own makers, and start with all of them'); await pat.locator('.ware[aria-label^="Visor"]').click(); await pat.click('.dots [aria-label^=navy]'); await pat.click('.room-foot .primary'); await pat.click('text=Yes, buy it'); await pat.waitForSelector('.room-foot >> text=In use'); check((await pat.locator('.dots .mine').count()) === 1, 'one colour bought is one colour owned');
      await room(pat, 'Bag'); check(/My 14 clubs/.test(await pat.textContent('.room-main header')), 'the bag opens on the fourteen'); await rail(pat, 'Drivers'); check((await pat.locator('.ware').count()) === 2 && /G-Whiz/.test(await pat.textContent('.room-foot')), 'the bag holds the new driver and the club\'s own'); await pat.locator('.ware').first().click(); check(await pat.evaluate(() => !JSON.parse(localStorage.getItem('palmera.profile')).kit?.driver), 'and goes back to the club\'s own'); await pat.locator('.ware').nth(1).click();
      await pat.click('.bar-me'); await pat.waitForSelector('.facts'); check(/Handicap/.test(await pat.textContent('.facts')), 'their own profile'); await pat.keyboard.press('Escape');
      await blind(pat, false); await room(pat, 'Play'); await intoClub(pat); await pat.click('text=Mountain Nine'); await choose(pat, 'Who with', 'Just me'); if (!(await pat.locator('.bots li').count())) await pat.click('text=Add a computer golfer'); await pat.click('.bots .name-link'); await pat.waitForSelector('.golfer-page .facts'); check((await pat.locator('.golfer-page .fact-list li').count()) >= 5, 'a computer golfer has a profile too'); await pat.waitForSelector('.golfer-page .head canvas[data-ready]'); await pat.screenshot({ path: `${OUT}/profile.png` }); await pat.keyboard.press('Escape'); check((await pat.locator('.golfer-page').count()) === 0, 'and it closes');
      await pat.click('.btn.big >> text=Tee off'); await skipIntro(pat); await pat.keyboard.press('g'); await sleep(400); await toBall(pat); const press = (q) => pat.locator(q).first().evaluate((e) => e.closest('button').click()); /* what the game's own pointer does */ await press('.club-main'); await pat.waitForSelector('[role=dialog] >> text=G-Whiz'); await pat.screenshot({ path: `${OUT}/club-list.png` }); await press('[role=dialog] >> text=G-Whiz'); await until(pat, (s) => s.club === 'DR', 'the driver in hand'); check(true, 'the new driver is on the club list, and comes to hand');
      if (!(await pat.locator('.roster ul').count())) await press('.roster-toggle'); await pat.locator('.roster .name-link').nth(1).evaluate((e) => e.click()); await pat.waitForSelector('.golfer-page .facts'); await pat.waitForSelector('.golfer-page .head canvas[data-ready]'); check(true, 'and profiles open during a round'); await sleep(400); await pat.screenshot({ path: `${OUT}/profile-play.png` });
      check(pat.errors.length === 0, `no page errors ${pat.errors}`);
    } finally { server.kill(); await sleep(300); rmSync(DATA_FILE, { force: true }); }
  },
  /** Coins and the goals of the day, for a member. */
  async coins(b, port) {
    const p = await open(b, port, { venue: 'range' }); if (await p.locator('.bar-me >> text=Sign in').count()) await p.click('.bar-me'); await p.click('text=Create an account'); await p.fill('[autocomplete=username]', `coin${Date.now() % 1e7}`); await p.fill('[autocomplete=new-password]', 'longpassword1'); await p.click('text=Create account >> visible=true'); await p.waitForSelector('.bar-coins'); await intoClub(p);
    check((await p.textContent('.bar-coins')) === '0', 'a new member starts with nothing'); const clear = (q) => p.evaluate((q) => { const a = document.querySelector(q).getBoundingClientRect(), b = document.querySelector('.menu-card').getBoundingClientRect(); return a.bottom <= b.top || a.left >= b.right || a.top >= b.bottom; }, q), pill = p.locator('.menu .goal-pill');
    // A small window folds the goals into one button beside the panel; a large one always shows them.
    if (await pill.count()) { check(await clear('.goal-pill') && /0\/3/.test(await pill.textContent()), 'the goals of the day are one button on the main menu, clear of the panel'); await pill.click(); check((await p.locator('.menu .goal-board .goals li').count()) === 3, 'which opens them'); await p.click('.goal-board [aria-label=Close]'); } else check((await p.locator('.menu .goal-board .goals li').count()) === 3 && await clear('.goal-board'), 'the goals of the day are on the main menu, clear of the panel'); await p.click('.bar-coins'); check((await p.locator('.scrim .goals li').count()) === 3, 'three goals for today'); await p.screenshot({ path: `${OUT}/goals.png` }); await p.keyboard.press('Escape');
    await begin(p, 'Just me', 'Practise alone'); await toBall(p); const done = () => p.evaluate(async () => (await (await fetch('/api/me')).json()).me?.daily?.done); await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); await until(p, (s) => s.phase === 'address', 'landed'); check(Array.isArray(await done()), `the server keeps count (${await done()})`);
    await corner(p, 'Goals of the day'); check((await p.locator('.goal-sheet .goals li').count()) === 3, 'the goals are at hand while playing'); await p.keyboard.press('Escape');
    await p.evaluate(() => window.__game.onServer({ t: 'earned', items: [{ what: 'Finished nine holes', coins: 100 }, { what: '2 under par', coins: 100 }], coins: 200, daily: { day: '2020-01-01', done: [0, 0, 0] } })); await p.waitForSelector('.earned'); check((await p.textContent('.earned-sum')).includes('200'), 'a finished round shows what it paid'); await p.screenshot({ path: `${OUT}/earned.png` });
    // It goes away by itself after some seconds, which a slow computer can spend on the picture: a fresh one to tap.
    await p.waitForSelector('.earned', { state: 'detached' }); await p.evaluate(() => window.__game.onServer({ t: 'earned', items: [{ what: 'Finished nine holes', coins: 100 }], coins: 100, daily: { day: '2020-01-01', done: [0, 0, 0] } })); await p.click('.earned'); check((await p.locator('.earned').count()) === 0, 'and a tap puts it away');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** A tournament: in from the menu, a stroke, the page refreshed, round to the prize, and a second play that is left in the middle. On a server of its own, so that the player has coins. */
  async tour(b) {
    const port = 22000 + (process.pid % 900), DATA_FILE = `${OUT}/tour-${process.pid}.json`, boot = async () => { const s = spawn(process.execPath, ['dist-server/index.mjs'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_FILE, OWNER_ID: '', OVERLAP_MS: '1' }, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch { /* not yet */ } await sleep(150); } return s; };
    let server = await boot(); try {
    await fetch(`http://localhost:${port}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'touring', password: 'longpassword1', name: 'touring' }) }); await sleep(800); server.kill(); await sleep(900); const kept = JSON.parse(readFileSync(DATA_FILE, 'utf8')); (Array.isArray(kept) ? kept : Object.values(kept.accounts ?? kept)).forEach((a) => { a.coins = 130; }); writeFileSync(DATA_FILE, JSON.stringify(kept)); server = await boot();
    const guest = await open(b, port, { ctx: { viewport: { width: 960, height: 600 } } }); await guest.click('.menu-bar nav >> text=Tournaments'); await guest.waitForSelector('.tour-pool'); check((await guest.locator('.rail button').count()) === 5 && /3,000/.test(await guest.textContent('.tour-pool')), 'a guest sees the five that are on'); check((await guest.locator('.room-foot >> text=Sign in').count()) === 1, 'and is asked to sign in'); await guest.close();
    const p = await open(b, port, { ctx: { viewport: { width: 960, height: 600 } } }); await p.context().request.post(`http://localhost:${port}/api/signin`, { data: { username: 'touring', password: 'longpassword1' } }); p.on('dialog', (d) => d.accept()); await p.reload(); await p.waitForSelector('.bar-coins');
    await p.click('.menu-bar nav >> text=Tournaments'); await p.waitForSelector('.pays-list'); await p.screenshot({ path: `${OUT}/tour-menu.png` }); const mine = () => p.evaluate(async () => (await (await fetch('/api/tours')).json()).tours.map((t) => t.mine)); check((await mine()).every((m) => m === null), 'no card yet'); await p.click('.rail >> text=Daily Medal'); await p.waitForSelector('.room-foot >> text=100 coins to enter'); await p.waitForSelector('.room-foot >> text=One try only'); check(true, 'the members\' daily has a fee and one try'); await p.screenshot({ path: `${OUT}/tour-daily.png` }); await p.click('.rail >> text=Hard'); check(/10,000/.test(await p.textContent('.tour-pool')), 'the hard one pays most'); check(await p.locator('.room-foot .primary').isDisabled(), 'and costs more than this player has'); await p.click('.rail >> text=Easy');
    await p.click('.room-foot .primary'); await blind(p, true); await skipIntro(p); await p.waitForSelector('.tour-now'); await p.keyboard.press('g'); await sleep(500); await toBall(p); await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); await until(p, (s) => s.phase === 'address', 'landed'); await blind(p, false); const one = await p.evaluate(() => window.__game.round), lie = one.lie; check(one.strokes >= 1, `a stroke on the card (${one.strokes})`);
    check(await p.evaluate(() => window.__game.crowd?.people.length) === 6, 'spectators follow, six on a slow computer'); const leave = () => corner(p, 'Leave the game'); await leave(); await p.waitForSelector('text=This round will not count'); await p.screenshot({ path: `${OUT}/tour-leave.png` }); await p.click('text=Keep playing'); check((await p.locator('.tour-now').count()) === 1, 'leaving is asked about first');
    await p.reload(); await p.waitForSelector('.menu-bar'); await p.click('.menu-bar nav >> text=Tournaments'); check((await mine())[0] !== null, 'the card is kept through a refresh'); await p.waitForSelector('.room-foot >> text=Carry on'); await p.click('.room-foot .primary'); await p.waitForSelector('.tour-now'); await skipIntro(p);
    const two = await p.evaluate(() => window.__game.round); check(two.strokes === one.strokes && Math.hypot(two.lie.x - lie.x, two.lie.z - lie.z) < 0.01, 'a refresh changes nothing'); await sleep(800); const s = await stats(p); check(Math.hypot(s.me.x - lie.x, s.me.z - lie.z) < 6, 'and starts beside the ball');
    // The rest of the round is played for the test by the server's own room: three holes picked up, the others by swings would take half an hour.
    const pick = () => p.evaluate(() => window.__game.net.send({ t: 'round', do: 'pickup' })); for (let i = 0; i < 3; i++) { await pick(); await sleep(150); } await p.waitForFunction(() => /of 49/.test(document.querySelector('.tour-now').textContent)); if (!(await p.locator('.tour-now ol').count())) await p.click('.tour-now .roster-toggle'); await sleep(300); check((await p.locator('.tour-now .you').count()) === 1, 'the leaderboard shows who is around'); await p.screenshot({ path: `${OUT}/tour-play.png` });
    { await p.evaluate(() => { const n = window.__game.net; n.raw({ t: 'away' }); n.session = { room: 'ZZZZ', token: 'gone' }; n.ws.close(); }); await p.waitForFunction(() => window.__game.net.status === 'online' && window.__game.net.session?.room !== 'ZZZZ', null, { timeout: 60000 }); await sleep(600); const r = await p.evaluate(() => window.__game.round); check(r.scores.filter((v) => v !== null).length === 3, 'a lost line finds its way back to the round'); }
    await p.reload(); await p.waitForSelector('.tour, .places, .choose-card'); check((await mine())[0].thru === 3, 'a refreshed page still has the card'); await p.click('.menu-bar nav >> text=Tournaments'); await p.waitForSelector('.board .you'); await p.screenshot({ path: `${OUT}/tour-board.png` }); await p.click('.room-foot .primary'); await skipIntro(p); await p.waitForSelector('.tour-now');
    for (let i = 0; i < 6; i++) { await pick(); await sleep(150); } await p.waitForSelector('text=Back to the clubhouse'); check((await mine())[0].done, 'the round ends'); await sleep(500); await p.screenshot({ path: `${OUT}/tour-done.png` }); await p.keyboard.press('Escape'); await p.locator('text=Back to the clubhouse').first().evaluate((e) => e.closest('button').click()); await p.waitForSelector('.menu-bar'); await p.click('.menu-bar nav >> text=Tournaments'); await p.waitForSelector('.tour'); await sleep(400); await p.screenshot({ path: `${OUT}/tour-end.png` }); await p.locator('.switch input').uncheck(); await p.click('.room-foot >> text=Play again'); await p.waitForSelector('.tour-now'); await skipIntro(p); await sleep(500); check((await p.textContent('.tour-now')).includes('Club Open') && await p.evaluate(() => !window.__game.crowd), 'a second play starts afresh, and without spectators when switched off');
    await leave(); await p.click('text=Leave and lose it'); await p.waitForSelector('.room-foot >> text=Entry lost'); const end = await p.evaluate(async () => (await (await fetch('/api/tours')).json()).tours[0]); check(end.used === 2 && end.mine.void && (await p.locator('.room-foot .primary').count()) === 0, 'leaving loses the entry, and there is no third'); await p.screenshot({ path: `${OUT}/tour-void.png` });
    check(p.errors.length === 0, `no page errors ${p.errors}`);
    } finally { server.kill(); await sleep(300); rmSync(DATA_FILE, { force: true }); }
  },
  /** A match against a computer golfer, taking turns. */
  async match(b, port) {
    const p = await open(b, port, { venue: 'course' }); await choose(p, 'Who with', 'Just me'); await p.click('text=Match play'); check((await p.locator('.bots li').count()) === 1, 'a match alone brings an opponent'); await p.click('text=In turn'); await p.click('.btn.big'); await skipIntro(p);
    const bot = await p.evaluate(() => [...window.__game.remotes.values()][0].state); check(bot.bot && bot.handicap >= 0 && (await p.textContent('.roster')).includes(bot.name), `${bot.name} (handicap ${bot.handicap}) is on the tee`);
    for (let n = 0; n < 2; n++) {
      await p.waitForFunction(() => { const g = window.__game; if (g.hold()) g.hurry(); return !g.hold(); }, null, { timeout: 60000, polling: 400 }); await p.keyboard.press('g'); await sleep(400); await p.keyboard.press('f'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98, 'over the ball');
      const was = (await stats(p)).round.strokes;
      // On a slow machine the other golfer can have played before this ball lands, so the waiting is noted as it happens.
      if (!n) await p.evaluate(() => { window.__waits = []; const t = setInterval(() => { const h = window.__game.hold(), el = document.querySelector('.group-wait'); if (h && el) { window.__waits.push(el.textContent); clearInterval(t); } }, 50); });
      await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); await blind(p, true); await until(p, (s) => s.round.strokes > was, 'counted'); await until(p, (s) => s.mode === 'walk', 'walking'); if (n) await blind(p, false);
      if (!n) { await p.waitForFunction(() => window.__waits.length, null, { timeout: 20000 }); await blind(p, false); await p.screenshot({ path: `${OUT}/match-wait.png` }); check(true, `then waits: "${await p.evaluate(() => window.__waits[0])}"`); }
    }
    check((await p.evaluate(() => [...window.__game.remotes.values()][0].state.round.strokes)) > 0, 'the computer golfer has played too');
    await p.keyboard.press('t'); await p.waitForSelector('[aria-label=Scorecard][role=dialog]'); await p.screenshot({ path: `${OUT}/match-card.png` }); check(/match/i.test(await p.textContent('.paper')), 'the card keeps the match'); check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Two people in a private scramble with a computer golfer: everyone plays from the best ball. */
  async scramble(b, port) {
    const [a, c] = await Promise.all([open(b, port, { venue: 'course', name: 'Aisha', ctx: { viewport: { width: 600, height: 340 } } }), open(b, port, { venue: 'course', name: 'Ben', ctx: { viewport: { width: 600, height: 340 } } })]); await choose(a, 'Who with', 'Friends'); await a.click('text=Scramble'); await a.click('text=Add a computer golfer'); await a.click('.btn.big'); await a.waitForSelector('.room'); await blind(a, true); const code = (await a.textContent('.room')).trim();
    await enterCode(c, code); await c.click(`text=Join game ${code}`); await c.waitForSelector('.hud'); await blind(c, true); await Promise.all([skipIntro(a), skipIntro(c)]); await until(a, (s) => s.remotes === 2, 'three in the group'); check(true, 'two people and a computer golfer in one game');
    for (const p of [a, c]) { await p.keyboard.press('g'); await sleep(400); await p.keyboard.press('f'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98, 'over the ball'); }
    await swing(a, { y: 220 }); await until(a, (s) => s.phase === 'flight', 'A flies'); check(true, 'the first drive is away'); await a.waitForFunction(() => window.__game.hold(), null, { timeout: 60000 }); check(true, `the first to hit waits: "${await a.evaluate(() => window.__game.hold())}"`);
    await swing(c, { y: 220 }); await until(c, (s) => s.phase === 'flight', 'B flies'); check(true, 'and the second');
    const lies = async () => Promise.all([a, c].map((p) => p.evaluate(() => { const g = window.__game; return [g.round, ...[...g.remotes.values()].map((r) => r.state.round)].map((r) => `${r.hole}|${r.strokes}|${r.lie.x.toFixed(2)}|${r.lie.z.toFixed(2)}`); })));
    const end = Date.now() + 90000; let l; do { await sleep(500); l = (await lies()).flat(); } while ((new Set(l).size !== 1 || !/^0\|1\|/.test(l[0])) && Date.now() < end); check(new Set(l).size === 1 && /^0\|1\|/.test(l[0]), `all three play their second from the best drive (${l[0]})`); await blind(a, false); await sleep(1500); await a.screenshot({ path: `${OUT}/scramble.png` });
    check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  /** Tee times: the menu shows them live, a friend gets the same sky, and the floodlit ground is bright enough to play on. */
  async hours(b, port) {
    const p = await open(b, port, { venue: 'course', ctx: { viewport: { width: 760, height: 460 } } }), look = () => p.evaluate(() => { const g = window.__game, s = g.world.sun; return { sun: s.color.getHexString(), power: s.intensity, fog: g.world.scene.fog.color.getHexString(), env: g.world.scene.environment.uuid }; }), seen = new Set();
    const enter = async (q) => { if (await q.locator('.door').count()) await q.click('text=Play as guest'); };
    await enter(p);
    for (const h of ['Dawn', 'Dusk', 'Day', 'Night']) { await choose(p, 'Tee time', `${h}`); await sleep(400); seen.add(JSON.stringify(await look())); await p.screenshot({ path: `${OUT}/hour-${h.toLowerCase()}.png` }); }
    check(seen.size === 4, 'each tee time has its own light, shown in the menu straight away'); check(await p.evaluate(() => localStorage.getItem('palmera.hour')) === '"night"', 'and the choice is remembered');
    await begin(p, 'Friends', 'Create private room'); await p.waitForSelector('.room'); const room = (await p.textContent('.room')).trim(); await blind(p, true);
    const q = await open(b, port, { venue: 'course', ctx: { viewport: { width: 480, height: 300 } } }); await enter(q); await enterCode(q, room); await q.click(`text=Join game ${room}`); await q.waitForSelector('.hud', { timeout: 60000 });
    check(await q.evaluate(() => window.__game.world.sun.intensity < 1 && window.__game.audio.night), 'a friend who chose day joins the night room and finds it dark'); check(await q.evaluate(() => localStorage.getItem('palmera.hour') !== '"night"'), 'without losing their own choice'); await q.close();
    await blind(p, false); await skipIntro(p); await p.evaluate(() => { const g = window.__game; g.rig.walkPitch = -0.5; }); await sleep(1200); await p.screenshot({ path: `${OUT}/night-tee.png` });
    const lit = await p.evaluate(async () => { const g = window.__game, c = document.createElement('canvas'); c.width = 76; c.height = 46; const x = c.getContext('2d', { willReadFrequently: true }), blob = await new Promise((r) => { const f = () => { x.drawImage(g.renderer.domElement, 0, 0, 76, 46); const d = x.getImageData(20, 26, 36, 12).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i + 1]; s ? r(s / (d.length / 4)) : requestAnimationFrame(f); }; let n = 0; const old = g.frame; requestAnimationFrame(function again() { f2(); }); function f2() { requestAnimationFrame(() => { f(); if (n++ > 60) r(0); }); } }); return blob; });
    await blind(p, true); await leaveGame(p); await p.waitForSelector('.menu-bar'); await choose(p, 'Tee time', 'Day'); const dry = JSON.stringify(await look()); await choose(p, 'Weather', '"Rain and wind"'); await sleep(400); check(JSON.stringify(await look()) !== dry, 'the weather shows in the menu'); await begin(p, 'Friends', 'Create private room'); await p.waitForSelector('.room'); const wet = (await p.textContent('.room')).trim(), r = await open(b, port, { venue: 'course', ctx: { viewport: { width: 480, height: 300 } } }); await enter(r); await enterCode(r, wet); await r.click(`text=Join game ${wet}`); await r.waitForSelector('.hud', { timeout: 60000 });
    const sky = (q) => q.evaluate(() => { const g = window.__game, w = g.windNow(); return { sky: g.day.sky, wet: w.wet, blow: w.speed.toFixed(1), rain: g.world.rain.group.visible, heard: g.audio.rain }; }), [one, two] = [await sky(p), await sky(r)]; check(one.sky === 'storm' && one.wet === 1 && one.rain && one.heard && two.sky === 'storm' && two.rain && Math.abs(one.blow - two.blow) < 0.3, `rain and wind for everybody in the room (${JSON.stringify(two)})`); await r.close(); await p.screenshot({ path: `${OUT}/storm.png` });
    check(lit > 45, `the ground at the first tee is lit at night (${lit.toFixed(0)} of 255)`); check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Driving: grass, the boost, hands that turn with the wheel; and the clubhouse on foot. */
  async cart(b, port) {
    const p = await open(b, port, { venue: 'course', ctx: { viewport: { width: 760, height: 460 } } }); await begin(p, 'Just me', 'Play alone'); await skipIntro(p);
    await p.evaluate(() => { const g = window.__game; g.me.x = g.cart.x + Math.cos(g.cart.yaw) * -1.5; g.me.z = g.cart.z + Math.sin(g.cart.yaw) * -1.5; }); await until(p, (x) => x.cartNear, 'near the cart'); await p.keyboard.press('c'); await until(p, (x) => x.seat === 'me', 'seated');
    const run = async (keys) => { await p.evaluate(() => { Object.assign(window.__game.cart, { x: -30, z: -70, yaw: -0.3, v: 0, steer: 0 }); window.best = 0; const f = () => { window.best = Math.max(window.best, window.__game.cart.v); if (window.best >= 0) requestAnimationFrame(f); }; f(); }); for (const k of keys) await p.keyboard.down(k); await sleep(5000); for (const k of keys) await p.keyboard.up(k); return p.evaluate(() => { const t = window.best; window.best = NaN; return t; }); };
    const plain = await run(['w']), fast = await run(['w', 'Shift']); check(plain > 8.5 && fast > plain * 1.25, `the cart does ${(plain * 3.6).toFixed(0)} km/h on grass and ${(fast * 3.6).toFixed(0)} with Shift`);
    await p.keyboard.press('v'); await until(p, (x) => x.out > 0.95, 'third person');
    for (const [key, side] of [['d', 'right'], ['a', 'left']]) {
      await p.evaluate(() => Object.assign(window.__game.cart, { x: -30, z: -70, yaw: -0.3, v: 0, steer: 0 })); await sleep(500);
      const pose = () => p.evaluate(() => { const g = window.__game, m = g.cartModel, h = m.helm; m.updateWorldMatrix(true, true); g.body.updateWorldMatrix(true, true); const V = g.cam.position.constructor, hands = g.body.palms.map((o) => { const v = o.getWorldPosition(new V()); h.worldToLocal(v); return Math.atan2(v.y, v.x); }), rim = h.children[0].localToWorld(new V(0.165, 0, 0)); h.worldToLocal(rim); return { hands, rim: Math.atan2(rim.y, rim.x), yaw: g.cart.yaw }; }), d = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
      const a = await pose(); await p.keyboard.down('w'); await p.keyboard.down(key); await sleep(1300); const c = await pose(); await p.screenshot({ path: `${OUT}/steer-${side}.png` }); await p.keyboard.up(key); await p.keyboard.up('w');
      // A shorter arm runs out before full lock, and that hand lets the rim slide through it a little.
      const her = await p.evaluate(() => window.__game.body.her), least = her ? 0.3 : 0.5, rim = d(a.rim, c.rim), hands = a.hands.map((h, i) => d(h, c.hands[i])), way = side === 'right' ? -1 : 1; check(Math.sign(d(a.yaw, c.yaw)) === -way && rim * way > 0.7 && hands.every((h) => h * way > least), `turning ${side}, the cart, the wheel (${(rim * 57).toFixed(0)}°) and both hands (${hands.map((h) => (h * 57).toFixed(0)).join('°, ')}°) go the same way`);
    }
    check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Two friends walk up to the clubhouse and sit down on its veranda, looking down the first hole. */
  async house(b, port) {
    const a = await open(b, port, { name: 'Aisha', venue: 'course', ctx: { viewport: { width: 900, height: 540 } } }); await begin(a, 'Friends', 'Create private room'); await a.waitForSelector('.room', { timeout: 60000 }); const code = (await a.textContent('.room')).trim();
    const c = await open(b, port, { name: 'Ben', venue: 'range', ctx: { viewport: { width: 640, height: 400 } } }); await enterCode(c, code); await c.click(`text=Join game ${code}`); await Promise.all([skipIntro(a), skipIntro(c)]); await until(a, (s) => s.remotes === 1, 'A sees B');
    const S = Math.sin(Math.PI - 0.27), C = Math.cos(Math.PI - 0.27), at = (u, v) => [-17 + u * C + v * S, 60 - u * S + v * C];
    const go = async (p, u, v, near = 0.7) => { const to = at(u, v); await p.evaluate(([x, z, near]) => { const g = window.__game; window.near = false; const f = () => { const dx = x - g.me.x, dz = z - g.me.z, d = Math.hypot(dx, dz); window.near = d < near; if (!window.near) { g.rig.walkYaw = Math.atan2(dx, -dz); g.held.add('KeyW'); if (d > 4) g.held.add('ShiftLeft'); else g.held.delete('ShiftLeft'); requestAnimationFrame(f); } else { g.held.delete('KeyW'); g.held.delete('ShiftLeft'); } }; f(); }, [...to, near]); await p.waitForFunction(() => window.near, null, { timeout: 60000 }).catch(async () => { await p.screenshot({ path: `${OUT}/stuck.png` }); throw new Error(`stuck on the way to ${u},${v}`); }); };
    await Promise.all([[a, 0.5], [c, -0.5]].map(async ([p, x]) => { for (const v of [22, 14.4, 9, 5.8]) await go(p, x, v); })); check(Math.abs(await a.evaluate(() => window.__game.rig.feet.y) - 26.05) < 0.05, 'the steps lead up to the veranda');
    await go(a, 3.4, 5.9, 0.45); await until(a, (x) => x.chairNear !== null, 'by a chair'); check(await a.locator('[aria-label="Sit down"]').isVisible(), 'beside a chair they may sit down'); await a.keyboard.press('c'); await until(a, (x) => x.chair !== null, 'seated'); await sleep(1200); await a.screenshot({ path: `${OUT}/house-seat.png` });
    const seat = await a.evaluate(() => { const g = window.__game, s = g.stats(); return { chair: s.chair, eye: g.cam.position.y - 26.05, yaw: g.rig.walkYaw }; }); check(seat.eye > 1 && seat.eye < 1.35 && Math.abs(seat.yaw - 0.27) < 0.02, `with their eyes ${seat.eye.toFixed(2)} m up, on the first tee`); await a.keyboard.press('v'); await sleep(1400); await a.screenshot({ path: `${OUT}/house-third.png` }); await a.keyboard.press('v');
    await go(c, 1.4, 5.6, 0.45); const id = await a.evaluate(() => window.__game.meId); await c.waitForFunction(([id, n]) => window.__game.remotes.get(id)?.state.chair === n, [id, seat.chair]); check(true, 'their friend sees them in it'); await c.evaluate(([x, z]) => { const g = window.__game; g.rig.walkYaw = Math.atan2(x - g.me.x, -(z - g.me.z)); g.rig.walkPitch = -0.25; }, at(3.75, 6.95)); await sleep(900); await c.screenshot({ path: `${OUT}/house-friend.png` });
    await go(c, 3.4, 5.9, 0.45); await sleep(400); check((await stats(c)).chairNear !== seat.chair, 'and cannot sit on top of them'); await a.keyboard.down('w'); await until(a, (x) => x.chair === null, 'up'); await a.keyboard.up('w'); await c.waitForFunction((id) => window.__game.remotes.get(id).state.chair === null, id); check(true, 'a step forward and they are up again, for both'); check(!a.errors.length && !c.errors.length, `no page errors ${a.errors} ${c.errors}`);
  },
  /** The clubhouse of Cobble Cove: up on to the deck and into a chair at its edge. */
  async lodge(b, port) { await visit(b, port, 'Cobble Cove', 'lodge', [3079, -584, 138, 20.27], [[-0.6, 15], [-0.9, 8.4], [-3.5, 5.8], [-7.1, 5.85]], [-6.2, 8.6], [-7.1, 5.15]); },
  /** The clubhouse of Magnolia National: up the steps and into a rocking chair at the rail. */
  async porch(b, port) { await visit(b, port, 'Magnolia National', 'porch', [-3668, -407, 224, 58.75], [[0, 15.4], [0, 10], [0, 6], [0, 3.3], [4.15, 3.3]], [2.4, 3.1], [4.15, 4.2]); },
  /** The cart speaker: the radio, then YouTube with a stand-in for its player, since the real one cannot be reached from a test machine. */
  async music(b) {
    // On a server of its own, so that the player has the coins for a radio.
    const port = 23000 + (process.pid % 900), DATA_FILE = `${OUT}/music-${process.pid}.json`, boot = async () => { const s = spawn(process.execPath, ['dist-server/index.mjs'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_FILE, OWNER_ID: '' }, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch { /* not yet */ } await sleep(150); } return s; };
    let server = await boot(); try {
    await fetch(`http://localhost:${port}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'tuneful', password: 'longpassword1', name: 'tuneful' }) }); await sleep(800); server.kill(); await sleep(900); const kept = JSON.parse(readFileSync(DATA_FILE, 'utf8')); (Array.isArray(kept) ? kept : Object.values(kept.accounts ?? kept)).forEach((a) => { a.coins = 1000; }); writeFileSync(DATA_FILE, JSON.stringify(kept)); server = await boot();
    const p = await open(b, port, { venue: 'course', ctx: { viewport: { width: 960, height: 600 } } }); await p.context().request.post(`http://localhost:${port}/api/signin`, { data: { username: 'tuneful', password: 'longpassword1' } }); await p.reload(); await p.waitForSelector('.bar-coins'); await p.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.tube=[];window.YT={Player:class{constructor(el,o){this.o=o;this.log=[];this.vol=-1;tube.push(this);el.textContent='video';setTimeout(()=>o.events.onReady(),20)}loadVideoById(v){this.log.push(v)}loadPlaylist(v){this.log.push(v)}setVolume(v){this.vol=v}mute(){}unMute(){}playVideo(){}pauseVideo(){this.log.push('pause')}seekTo(){}getCurrentTime(){return 0}getDuration(){return 100}destroy(){this.gone=true}}};onYouTubeIframeAPIReady()` }));
    await begin(p, 'Just me', 'Play alone'); await skipIntro(p); const stand = (d) => p.evaluate((d) => { const g = window.__game; g.me.x = g.cart.x + d; g.me.z = g.cart.z; }, d);
    await stand(2); await sleep(400); check((await p.locator('[aria-label="Cart music"]').count()) === 0 && await p.evaluate(() => !window.__game.cartModel.radio), 'the standard cart has no radio'); await p.keyboard.press('m'); await p.waitForSelector('text=Your cart has no radio or TV yet'); check(true, 'and M says where to get one'); await leaveGame(p); await p.waitForSelector('.menu-bar');
    await p.click('.menu-bar nav >> text="Shop"'); await p.click('.rail >> text="Golf cart"'); await p.click('.rail >> text="Radio"'); await p.locator('.ware[aria-label^="Dash radio"]').click(); await p.click('.room-foot .primary'); await p.click('text=Yes, buy it'); await p.waitForSelector('.room-foot >> text=In use'); check(true, 'the shop fits one'); await p.click('.menu-bar nav >> text="Play"'); await begin(p, 'Just me', 'Play alone'); await skipIntro(p); check(await p.evaluate(() => window.__game.cartModel.radio?.style === 'dash'), 'and it is in the cart'); await p.setViewportSize({ width: 760, height: 460 });
    await stand(2); await sleep(300); await p.mouse.click(300, 200); await p.keyboard.press('m'); await p.waitForSelector('[aria-label="Infotainment"]'); await p.click('[aria-label=Stations] button >> nth=0'); await p.waitForFunction(() => window.__game.audio.set); check(true, 'M opens the radio and it starts');
    // From here the server is not told of the leaps to and fro: it would put the player back, as it should.
    await p.evaluate(() => { const n = window.__game.net, send = n.send.bind(n); n.send = (m) => (m.t === 'move' ? true : send(m)); });
    const gain = () => p.evaluate(() => window.__game.audio.set?.gain.gain.value ?? 0), loud = async (d) => { await stand(d); await sleep(1500); let was = await gain(); for (let i = 0; i < 12; i++) { await sleep(700); const now = await gain(); if (Math.abs(now - was) < 0.001) break; was = now; } return gain(); }; await p.screenshot({ path: `${OUT}/speaker.png` }); await p.click('[aria-label=Close]');
    const near = await loud(2), mid = await loud(18), far = await loud(60); check(near > 0.05 && mid < near * 0.7 && far < 0.002, `louder by the cart, quieter away, silent far off (${near.toFixed(3)}, ${mid.toFixed(3)}, ${far.toFixed(3)})`);
    await stand(2); await sleep(300); await p.keyboard.press('m'); await p.fill('#tube-link', 'https://example.com/x'); await p.click('.link-row button'); check((await p.textContent('.music .error')).includes('not a YouTube link'), 'other links are turned down politely');
    await p.fill('#tube-link', 'https://youtu.be/dQw4w9WgXcQ?si=abc'); await p.click('.link-row button'); await p.click('[aria-label=Close]'); await p.waitForFunction(() => window.tube?.[0]?.log.length); check((await p.evaluate(() => window.tube[0].log[0].videoId)) === 'dQw4w9WgXcQ', 'a YouTube link plays in its window'); await p.screenshot({ path: `${OUT}/tube.png` });
    const big = await p.locator('.tube').boundingBox(); await p.click('[aria-label="Minimise the video"]'); await p.waitForSelector('.tube.is-small'); const min = await p.locator('.tube-box').boundingBox(), whole = await p.locator('.tube').boundingBox(); check(min.width === 200 && min.height === 200 && whole.width * whole.height < big.width * big.height * 0.92 && await p.evaluate(() => window.tube.length === 1 && !window.tube[0].gone), 'minimised, the video is as small as YouTube allows and plays on without a break'); await p.screenshot({ path: `${OUT}/tube-small.png` }); check(await p.evaluate(() => JSON.parse(localStorage.getItem('palmera.tubeSmall')).on), 'and that is remembered');
    await p.click('[aria-label="Make the video bigger"]'); check((await p.locator('.tube.is-small').count()) === 0, 'and it opens up again');
    { const box = () => p.locator('.tube').boundingBox(), head = async () => { const b = await p.locator('.tube header span').boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, view = p.viewportSize();
      const slide = async (x, y) => { const [a, c] = await head(); await p.mouse.move(a, c); await p.mouse.down(); await p.mouse.move((a + x) / 2, (c + y) / 2, { steps: 4 }); await p.mouse.move(x, y, { steps: 4 }); await p.mouse.up(); await sleep(150); return box(); };
      const [hx, hy] = await head(), b0 = await box(), b1 = await slide(hx - 150, hy + 40); check(Math.abs(b1.x - b0.x + 150) < 3 && Math.abs(b1.y - b0.y - 40) < 3, 'the video window goes where its top bar is dragged');
      const b2 = await slide(-300, 40); check(b2.x >= 0 && b2.x < 6, 'as far as the left side, and no further'); await p.screenshot({ path: `${OUT}/tube-left.png` }); const kept = await p.evaluate(() => localStorage.getItem('palmera.tubeAt')); check(kept.includes('"x":0'), 'and stays there next time');
      const b3 = await slide(2000, 2000); check(b3.x + b3.width <= view.width + 1 && b3.y + b3.height <= view.height + 1, 'it never leaves the screen'); await p.setViewportSize({ width: 700, height: 420 }); await sleep(300); const b4 = await box(); check(b4.x + b4.width <= 701 && b4.y + b4.height <= 421, 'not even when the window shrinks'); await p.setViewportSize(view); await sleep(200);
      await slide(-300, -300); await p.locator('.tube header span').dblclick(); await sleep(150); const b5 = await box(); check(Math.abs(b5.x - b0.x) < 3 && Math.abs(b5.y - b0.y) < 3, 'a double click puts it back'); }
    const vol = async (d) => { await stand(d); await sleep(700); return p.evaluate(() => window.tube.at(-1).vol); }; const v1 = await vol(2), v2 = await vol(18); check(v1 > 30 && v2 < v1 * 0.7, `its volume follows the distance (${v1}, ${v2})`); await stand(70); await sleep(700); check((await p.locator('.tube').count()) === 0 && await p.evaluate(() => window.tube.at(-1).gone), 'out of earshot the window goes away');
    await stand(2); await p.waitForFunction(() => { const t = window.tube.at(-1); return !t.gone && t.log.length; }); await p.evaluate(() => window.tube.at(-1).o.events.onError({ data: 150 })); await sleep(300); check((await p.locator('.tube').count()) === 0 && (await p.textContent('.app')).includes('does not let that video play'), 'a video its owner has locked says so');
    check(p.errors.length === 0, `no page errors ${p.errors}`);
    } finally { server.kill(); await sleep(300); rmSync(DATA_FILE, { force: true }); }
  },
  /** Cards at the side: a request that came while away, an answer, and an invitation in the middle of a round. */
  async notes(b, port) {
    const base = `http://localhost:${port}`, tag = String(process.pid), post = async (ck, path, body) => { const r = await fetch(`${base}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: ck }, body: JSON.stringify(body) }); return { ck: r.headers.get('set-cookie')?.split(';')[0], ...(await r.json()) }; }, join = (n) => post('', 'signup', { username: `${n}${tag}`, password: 'longpassword1', name: n });
    const jon = await join('jon'), mia = await join('mia'), ola = await join('ola'); await post(mia.ck, 'friends', { do: 'ask', username: `jon${tag}` }); await post(jon.ck, 'friends', { do: 'ask', username: `ola${tag}` }); await post(ola.ck, 'friends', { do: 'accept', username: `jon${tag}` });
    const p = await open(b, port, { venue: 'course' }); await p.context().request.post(`${base}/api/signin`, { data: { username: `jon${tag}`, password: 'longpassword1' } }); await p.reload(); await p.waitForSelector('.note-card'); await sleep(600); const said = (await p.locator('.note-card').allInnerTexts()).join(' '); check(said.includes('mia added you as a friend') && said.includes('ola accepted'), 'both are told at the door'); await p.screenshot({ path: `${OUT}/notes.png` });
    await p.locator('.note-ends .primary').first().click(); await p.waitForFunction(() => window.__game && !document.querySelector('.note-card')?.textContent.includes('added you')); await begin(p, 'Just me', 'Play alone'); await skipIntro(p); await post(mia.ck, 'party', { do: 'create' }); check(/Invit/i.test((await post(mia.ck, 'party', { do: 'invite', username: `jon${tag}` })).said ?? ''), 'and they are friends now, so an invitation goes out'); await p.waitForSelector('.note-card.is-party', { timeout: SLOW ? 90000 : 20000 }); check(true, 'which arrives in the middle of a round'); check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** Carrying the same bag as somebody else: bought in one go, taken off the purse, and in the bag at once. */
  async copybag(b) {
    const port = 26000 + (process.pid % 900), DATA_FILE = `${OUT}/copy-${process.pid}.json`, boot = async () => { const s = spawn(process.execPath, ['dist-server/index.mjs'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_FILE, OWNER_ID: '' }, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch { /* not yet */ } await sleep(150); } return s; };
    let server = await boot(); try {
    await fetch(`http://localhost:${port}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'mimic', password: 'longpassword1', name: 'mimic' }) }); await sleep(800); server.kill(); await sleep(900); const kept = JSON.parse(readFileSync(DATA_FILE, 'utf8')); (Array.isArray(kept) ? kept : Object.values(kept.accounts ?? kept)).forEach((a) => { a.coins = 9000; }); writeFileSync(DATA_FILE, JSON.stringify(kept)); server = await boot();
    const p = await open(b, port, { venue: 'course', ctx: { viewport: { width: 1200, height: 680 } } }); await p.context().request.post(`http://localhost:${port}/api/signin`, { data: { username: 'mimic', password: 'longpassword1' } }); await p.reload(); await p.waitForSelector('.bar-coins'); await intoClub(p);
    const kit = () => p.evaluate(() => JSON.parse(localStorage.getItem('palmera.profile'))), purse = async () => Number((await p.textContent('.bar-coins')).replace(/\D/g, ''));
    await choose(p, 'Who with', 'Just me'); if (!(await p.locator('.bots li').count())) await p.click('text=Add a computer golfer'); await p.click('.bots .name-link'); await p.waitForSelector('.their-bag li'); const n = await p.locator('.their-bag li').count(); await p.click('text=Copy this bag');
    const prices = (await p.locator('.their-bag .cost').allTextContents()).map((t) => Number(t.replace(/\D/g, ''))), cost = prices.reduce((x, y) => x + y, 0), before = await purse(); check(prices.length > 0 && prices.length + await p.locator('.their-bag .has, .their-bag .none').count() === n, `each of the ${n} things has a price, is owned or is unavailable`); await p.screenshot({ path: `${OUT}/copybag.png` });
    await p.click('.copy-foot .btn.primary'); await p.waitForSelector('.their-bag .said >> text=It is in your bag now'); check(await purse() === before - cost, `the ${cost} coins came off the purse once`); const k = await kit(); check(Object.keys(k.kit ?? {}).length > 0, 'the clubs are in the bag');
    await p.click('text=Copy this bag'); check((await p.locator('.their-bag .cost').count()) === 0, 'nothing is left to buy'); await p.reload(); await p.waitForSelector('.bar-coins'); check(JSON.stringify((await kit()).kit) === JSON.stringify(k.kit) && await purse() === before - cost, 'and it is still so after coming back'); check(p.errors.length === 0, `no page errors ${p.errors}`);
    } finally { server.kill(); await sleep(300); rmSync(DATA_FILE, { force: true }); }
  },
  /** The television in a cart: the video window lies exactly over its glass from the seat, and is a window again anywhere else. */
  async tv(b) {
    const port = 24000 + (process.pid % 900), DATA_FILE = `${OUT}/tv-${process.pid}.json`, boot = async () => { const s = spawn(process.execPath, ['dist-server/index.mjs'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_FILE, OWNER_ID: '' }, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch { /* not yet */ } await sleep(150); } return s; };
    let server = await boot(); try {
    await fetch(`http://localhost:${port}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'telly', password: 'longpassword1', name: 'telly' }) }); await sleep(800); server.kill(); await sleep(900); const kept = JSON.parse(readFileSync(DATA_FILE, 'utf8')); (Array.isArray(kept) ? kept : Object.values(kept.accounts ?? kept)).forEach((a) => { a.coins = 4000; }); writeFileSync(DATA_FILE, JSON.stringify(kept)); server = await boot();
    const p = await open(b, port, { venue: 'course', ctx: { viewport: { width: 1200, height: 680 } } }); await p.context().request.post(`http://localhost:${port}/api/signin`, { data: { username: 'telly', password: 'longpassword1' } }); await p.evaluate(() => localStorage.setItem('palmera.tubeAt', JSON.stringify({ x: 0.3, y: 0.6 }))); await p.reload(); await p.waitForSelector('.bar-coins');
    await p.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.tube=[];window.YT={Player:class{constructor(el,o){this.o=o;this.log=[];tube.push(this);el.style.cssText='width:100%;height:100%;background:linear-gradient(135deg,#e33,#fa3 50%,#36c);font:700 60px sans-serif;color:#fff;display:grid;place-items:center';el.textContent='VIDEO';setTimeout(()=>o.events.onReady(),20)}loadVideoById(v){this.log.push(v);setTimeout(()=>this.o.events.onStateChange({data:1}),100)}loadPlaylist(){}setVolume(){}mute(){}unMute(){}playVideo(){}pauseVideo(){}destroy(){this.gone=true}}};onYouTubeIframeAPIReady()` }));
    await p.click('.menu-bar nav >> text="Shop"'); await p.click('.rail >> text="Golf cart"'); await p.click('.rail >> text="TV"'); await sleep(1500); await p.screenshot({ path: `${OUT}/tv-shop.png` }); await p.locator('.ware[aria-label^="Cart TV"]').click(); await p.click('.room-foot .primary'); await p.click('text=Yes, buy it'); await p.waitForSelector('.room-foot >> text=In use'); check(true, 'the shop fits one');
    await p.click('.menu-bar nav >> text="Play"'); await begin(p, 'Just me', 'Play alone'); await skipIntro(p); await p.evaluate(() => { const g = window.__game; g.me.x = g.cart.x + Math.cos(g.cart.yaw) * -1.5; g.me.z = g.cart.z + Math.sin(g.cart.yaw) * -1.5; }); await until(p, (x) => x.cartNear, 'near the cart'); await p.keyboard.press('c'); await until(p, (x) => x.seat === 'me', 'seated');
    await sleep(800); await p.keyboard.press('m'); await p.fill('#tube-link', 'https://youtu.be/dQw4w9WgXcQ'); await p.click('.link-row button'); await p.click('[aria-label=Close]'); await p.waitForSelector('.tube[data-tv]', { timeout: 20000 }); check(true, 'without a radio it plays, on the screen'); await sleep(700); await p.screenshot({ path: `${OUT}/tv-seat.png` });
    const off = () => p.evaluate(() => { const g = window.__game, V = g.cam.position.constructor, q = g.cartModel.tv.corners([0, 1, 2, 3].map(() => new V())).map((v) => v.project(g.cam)), c = g.canvas.getBoundingClientRect(), x = q.map((v) => c.x + (v.x + 1) / 2 * c.width), y = q.map((v) => c.y + (1 - v.y) / 2 * c.height), b = document.querySelector('.tube').getBoundingClientRect(); return Math.max(Math.abs(Math.min(...x) - b.left), Math.abs(Math.max(...x) - b.right), Math.abs(Math.min(...y) - b.top), Math.abs(Math.max(...y) - b.bottom)); });
    const still = await off(); check(still < 1.5, `it lies exactly over the glass (${still.toFixed(2)} px)`); await p.keyboard.down('w'); await sleep(2500); const moving = await p.evaluate(() => window.__game.cart.v); await p.screenshot({ path: `${OUT}/tv-drive.png` }); await p.keyboard.up('w'); await sleep(2500); check(moving > 2 && await off() < 2, 'and after a drive');
    await p.keyboard.press('v'); await p.waitForSelector('.tube:not([data-tv])'); check((await p.locator('.tube header').isVisible()) && await p.evaluate(() => window.tube.length === 1 && !window.tube[0].gone), 'in third person it is a window again, without a break'); check(await p.locator('.tube.is-small').count() === 1, 'and a small one, for as long as they are in the seat'); await sleep(900); await p.screenshot({ path: `${OUT}/tv-third.png` }); await p.keyboard.press('v'); await p.waitForSelector('.tube[data-tv]'); await p.keyboard.press('c'); await p.waitForSelector('.tube:not([data-tv]):not(.is-small)'); const place = await p.evaluate(() => { const t = document.querySelector('.tube'), r = t.offsetParent; return [t.offsetLeft / (r.clientWidth - t.offsetWidth), t.offsetTop / (r.clientHeight - t.offsetHeight)]; }); check(Math.abs(place[0] - 0.3) < 0.01 && Math.abs(place[1] - 0.6) < 0.01 && await p.evaluate(() => window.tube.length === 1 && !window.tube[0].gone), `getting out brings the window back in full, where they had put it (${place.map((v) => v.toFixed(2))}), without a break`); await p.screenshot({ path: `${OUT}/tv-out.png` });
    // On a phone it is a small window in the seat, and only a tab at the edge of the screen once they are out.
    await p.context().close(); const q = await open(b, port, { venue: 'course', ctx: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } }); await q.context().request.post(`http://localhost:${port}/api/signin`, { data: { username: 'telly', password: 'longpassword1' } }); await q.reload(); await q.waitForSelector('.menu-bar');
    await q.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.tube=[];window.YT={Player:class{constructor(el,o){this.o=o;this.paused=false;tube.push(this);el.style.cssText='width:100%;height:100%;background:#36c';setTimeout(()=>o.events.onReady(),20)}loadVideoById(){this.paused=false;setTimeout(()=>this.o.events.onStateChange({data:1}),100)}loadPlaylist(){}setVolume(){}mute(){}unMute(){}playVideo(){this.paused=false}pauseVideo(){this.paused=true}destroy(){this.gone=true}}};onYouTubeIframeAPIReady()` }));
    await begin(q, 'Just me', 'Play alone'); await skipIntro(q); await q.evaluate(() => { const g = window.__game; g.me.x = g.cart.x + Math.cos(g.cart.yaw) * -1.5; g.me.z = g.cart.z + Math.sin(g.cart.yaw) * -1.5; }); await until(q, (x) => x.cartNear, 'near the cart'); await q.keyboard.press('c'); await until(q, (x) => x.seat === 'me', 'seated');
    await sleep(800); await q.keyboard.press('m'); await q.fill('#tube-link', 'https://youtu.be/dQw4w9WgXcQ'); await q.click('.link-row button'); await q.click('[aria-label=Close]'); await q.waitForSelector('.tube.is-phone:not(.is-folded)', { timeout: 20000 }); await sleep(500); const seat = await q.locator('.tube').boundingBox(); await q.screenshot({ path: `${OUT}/tv-phone.png` }); check(seat.width * seat.height < 844 * 390 * 0.2, `on a phone the video is a small window in the seat (${Math.round(seat.width)} by ${Math.round(seat.height)})`);
    await q.keyboard.press('c'); await q.waitForSelector('.tube.is-folded'); await sleep(400); const tab = await q.locator('.tube').boundingBox(); await q.screenshot({ path: `${OUT}/tv-phone-out.png` }); check(tab.width <= 130 && tab.height <= 36 && await q.evaluate(() => window.tube.at(-1).paused), `out of the cart only a tab is left (${Math.round(tab.width)} by ${Math.round(tab.height)}) and the video waits`);
    await q.tap('[aria-label="Show the video"]'); await q.waitForSelector('.tube:not(.is-folded)'); await sleep(1500); check(await q.evaluate(() => !window.tube.at(-1).paused && window.tube.length === 1), 'a tap opens it and it plays on'); check(q.errors.length === 0, `no page errors on the phone ${q.errors}`);
    check(p.errors.length === 0, `no page errors ${p.errors}`);
    } finally { server.kill(); await sleep(300); rmSync(DATA_FILE, { force: true }); }
  },
  /** Somebody else's ball is one and the same from the strike until they play it again. */
  async balls(b, port) {
    const p = await open(b, port, { venue: 'course' }); await p.evaluate(() => localStorage.setItem('palmera.game', JSON.stringify({ who: 'alone', rules: { format: 'stroke', order: 'ready', bots: [11] } }))); await p.reload(); await enter(p); await p.click('.btn.big'); await skipIntro(p); await blind(p, true);
    await p.evaluate(() => {
      const g = window.__game, r = [...g.remotes.values()][0], ball = r.ball, log = window.log = [], start = ball.geometry; let was = null, stopped = null;
      const count = () => { let n = 0; g.stage.traverseVisible((o) => { if (o.isMesh && o.geometry === start && o !== g.ball) n++; }); return n; };
      const f = () => { const phase = r.flight ? 'air' : r.state.ball && !r.gone ? 'address' : r.lies ? 'rest' : 'none', at = ball.position.clone(), far = at.distanceTo(g.cam.position), least = (far * Math.tan(g.cam.fov * Math.PI / 360) * 2 / g.res.y) * 1.9 / 0.02135;
        if (phase === 'rest') { stopped ??= at.clone(); }
        log.push({ phase, from: was?.phase, same: r.ball === ball && ball.visible, n: count(), scale: ball.scale.x / Math.max(1, least), leap: was && was.phase !== phase ? Math.hypot(at.x - was.at.x, at.z - was.at.z) : 0, drift: phase === 'rest' && stopped ? Math.hypot(at.x - stopped.x, at.z - stopped.z) : 0, off: phase === 'rest' && r.rest ? Math.hypot(at.x - r.rest.x, at.z - r.rest.z) : 0, strokes: r.state.round.strokes });
        if (phase !== 'rest') stopped = null; was = { phase, at }; requestAnimationFrame(f); }; f();
    });
    await p.waitForFunction(() => window.log.filter((l) => l.from === 'rest' && l.phase === 'address').length >= 1, null, { timeout: 150000, polling: 500 }).catch(() => 0); const log = await p.evaluate(() => window.log), turns = log.filter((l) => l.from && l.from !== l.phase).map((l) => `${l.from}>${l.phase} ${l.leap.toFixed(2)} m`); console.log(`      ${turns.join(', ')}`);
    const live = log.filter((l) => l.phase !== 'none'), rest = log.filter((l) => l.phase === 'rest'); check(rest.length > 20 && live.every((l) => l.same && l.n === 1), `one ball all the way, never two and never none (${live.length} frames)`);
    const lost = rest[0].strokes > 1; /* out of bounds or in the water, with a penalty: the ball then waits where it is played from next */
    check(rest.every((l) => l.drift < 0.001 && (lost || l.off < 0.001)), `it stays exactly where it ${lost ? 'was dropped' : 'stopped'} until they get there`); check(live.every((l) => l.scale < 1.02), 'at its true size, or the speck that can be seen from far off');
    check(log.filter((l) => l.from === 'air' && l.phase === 'rest').every((l) => lost || l.leap < 0.3), 'and does not move as it stops'); check(p.errors.length === 0, `no page errors ${p.errors}`);
  },
  /** What somebody is reading can be seen by the others, and an adjusted launch angle is for one shot only. */
  async looks(b, port) {
    const [a, c] = await Promise.all([open(b, port, { venue: 'course', name: 'Aisha' }), open(b, port, { venue: 'course', name: 'Ben' })]); await begin(a, 'Friends', 'Create private room'); await a.waitForSelector('.room'); const code = (await a.textContent('.room')).trim().slice(0, 4);
    await enterCode(c, code); await c.click(`text=Join game ${code}`); await Promise.all([skipIntro(a), skipIntro(c)]); await until(a, (s) => s.remotes === 1, 'A sees B'); await blind(a, true); await blind(c, true);
    const sees = (what, up) => a.waitForFunction(([what, up]) => { const r = [...window.__game.remotes.values()][0], v = r.avatar; return (r.state.look ?? null) === what && (up ? v.reading === what && v.raise === 1 && v.prop.visible : v.reading === null && !v.prop?.visible); }, [what, up], { timeout: 15000, polling: 60 });
    for (const [key, what] of [['r', 'scope'], ['y', 'book'], ['t', 'card']]) { await c.keyboard.press(key); await sees(what, true); check(true, `others see the ${what} come out`); await c.keyboard.press(key); await sees(null, false); check(true, 'and go away again'); }
    await c.keyboard.press('g'); await until(c, (s) => Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 3, 'at the tee'); await sleep(400); await c.keyboard.press('f'); await until(c, (s) => s.mode === 'ball' && s.down > 0.98, 'over the ball'); await c.keyboard.press('r'); await sees('scope', true); check(await a.evaluate(() => { const r = [...window.__game.remotes.values()][0]; return !!r.state.ball && r.avatar.gait !== null; }), 'over the ball they straighten up to look'); await c.keyboard.press('r'); await sees(null, false); await a.waitForFunction(() => [...window.__game.remotes.values()][0].avatar.gait === null); check(true, 'and bend back to it');
    const angle = async () => parseFloat((await c.getAttribute('.act.angle', 'aria-label')).match(/[\d.]+/)[0]); await until(c, (s) => s.mode === 'ball' && s.down > 0.98, 'back over the ball'); const own = await angle(); for (let i = 0; i < 3; i++) await c.keyboard.press('j'); await sleep(200); const low = await angle(); check(low < own - 2, `three presses take it from ${own} to ${low} degrees`);
    await c.evaluate(() => { const g = window.__game, was = g.impact.bind(g); g.impact = (s, ...r) => { window.__up = s.launch.launchDeg; was(s, ...r); }; }); await swing(c); await c.waitForFunction(() => window.__up !== undefined, null, { timeout: 20000 }); check((await c.evaluate(() => window.__up)) < own - 1, 'the shot flies at the chosen angle');
    check((await stats(c)).loft === 1, 'and the next one starts from the club’s own');
    check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`);
  },
  /** A new version goes live in the middle of a round for two people and a computer golfer. */
  async update(b, port) {
    const own = port + 60; let server = await startServer(own); const [a, c] = await Promise.all([open(b, own, { venue: 'course', name: 'Aisha' }), open(b, own, { venue: 'course', name: 'Ben' })]);
    await choose(a, 'Who with', 'Friends'); await a.evaluate(() => 0); if (await a.locator('text=Add a computer golfer').count()) await a.click('text=Add a computer golfer'); await a.click('.btn.big'); await a.waitForSelector('.room'); const code = (await a.textContent('.room')).trim().slice(0, 4);
    await enterCode(c, code); await c.click(`text=Join game ${code}`); await Promise.all([skipIntro(a), skipIntro(c)]); await until(a, (s) => s.others.some((o) => o.name === 'Ben') || s.remotes > 0, 'together'); await blind(a, true); await blind(c, true);
    await a.keyboard.press('g'); await until(a, (s) => Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 3, 'at the tee'); await sleep(300); await a.keyboard.press('f'); await until(a, (s) => s.mode === 'ball' && s.down > 0.98, 'over the ball');
    await swing(a); await until(a, (s) => s.phase === 'flight', 'driven off'); await until(a, (s) => s.round.strokes > 0, 'one stroke on the card');
    const look = (p) => p.evaluate(() => { const g = window.__game; return { strokes: g.round.strokes, lie: [g.round.lie.x, g.round.lie.z], me: [g.me.x, g.me.z], cart: [g.cart.x, g.cart.z], who: [...g.remotes.values()].map((r) => r.state.name).sort() }; }), was = await look(a), ben = await look(c);
    // The ball lying out there carries its owner's name for the other.
    await c.waitForFunction(() => [...window.__game.remotes.values()].some((r) => r.state.name === 'Aisha' && r.ball.visible), null, { timeout: 15000 }); check(true, 'Ben sees where Aisha’s ball lies');
    await a.evaluate(() => { const g = window.__game; window.jumps = 0; let last = null; const f = () => { const r = [...g.remotes.values()][0]; if (!r || (last && r.avatar !== last)) window.jumps++; last = r?.avatar ?? last; requestAnimationFrame(f); }; f(); });
    const t0 = Date.now(); server.kill('SIGTERM'); await new Promise((r) => server.on('exit', r)); server = await startServer(own); await Promise.all([a, c].map((p) => p.waitForFunction(() => window.__game.net.ws?.readyState === 1 && !document.querySelector('.roster-toggle')?.textContent.includes('Reconnecting'), null, { timeout: 20000 }))); console.log(`      back after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const now = await look(a), then = await look(c); check(now.strokes === was.strokes && Math.hypot(now.lie[0] - was.lie[0], now.lie[1] - was.lie[1]) < 0.01, 'the score and the ball are where they were'); check(Math.hypot(now.cart[0] - was.cart[0], now.cart[1] - was.cart[1]) < 0.5 && Math.hypot(then.me[0] - ben.me[0], then.me[1] - ben.me[1]) < 0.5, 'so are the cart and the other golfer');
    check(JSON.stringify(now.who) === JSON.stringify(was.who) && (await a.evaluate(() => window.jumps)) === 0, `everybody is still there and nobody blinked (${now.who})`);
    await a.waitForFunction(() => window.__game.stats().phase === 'address'); await a.keyboard.press('g'); await until(a, (s) => Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 3, 'at the ball'); await sleep(300); await a.keyboard.press('f'); await until(a, (s) => s.mode === 'ball' && s.down > 0.98, 'over the ball again');
    // This time the swing falls into the gap.
    server.kill('SIGTERM'); await new Promise((r) => server.on('exit', r)); await swing(a); await until(a, (s) => s.phase === 'flight', 'hit while nobody is listening'); server = await startServer(own); await a.waitForFunction(() => window.__game.round.strokes === 2, null, { timeout: 40000 }); check(true, 'a shot swung during the change counts, once');
    await c.waitForFunction(() => [...window.__game.remotes.values()].find((r) => r.state.name === 'Aisha')?.state.round?.strokes === 2, null, { timeout: 20000 }); check(true, 'and the other golfer sees the same score'); check(a.errors.length + c.errors.length === 0, `no page errors ${a.errors} ${c.errors}`); server.kill();
  },
  async reconnect(b, port) {
    const own = port + 50; let server = await startServer(own);
    const p = await open(b, own); await p.click('text=Play on the public range'); await toBall(p); await p.waitForSelector('.room');
    server.kill(); await p.waitForFunction(() => document.querySelector('.roster-toggle')?.textContent.includes('Reconnecting'), null, { timeout: 15000 }); check(true, 'losing the server shows Reconnecting');
    await swing(p); await until(p, (s) => s.phase === 'flight', 'flight'); check(true, 'still playable while offline');
    server = await startServer(own); await p.waitForFunction(() => document.querySelector('.roster-toggle')?.textContent.includes('Public game'), null, { timeout: 25000 }); check(true, 'rejoins by itself when the server is back');
    await until(p, (s) => s.phase === 'address', 'next ball'); await swing(p); await p.waitForFunction(() => window.__game.mine?.official, null, { timeout: 15000 }); check(true, 'the ball on the ground is still ours after rejoining: the server measures the next shot');
    await until(p, (s) => s.phase !== 'flight', 'landed'); check(p.errors.length === 0, `no page errors ${p.errors}`);
    const code = (await p.textContent('.room')).trim(), bay = (await stats(p)).bay;
    await p.reload(); await enter(p); await p.click(`text=Join game ${code}`); await p.waitForSelector('.room');
    check((await stats(p)).remotes === 0 && (await stats(p)).bay === bay, 'refreshing the page returns to the same bay with no ghost');
    server.kill();
  },
  async extras(browser, port) {
    const c = await browser.newContext({ viewport: { width: 900, height: 520 }, ...(SLOW ? { deviceScaleFactor: 0.5 } : {}) }); if (SLOW) c.setDefaultTimeout(120000);
    await c.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); for (const [k, v] of Object.entries({ settings: { quality: 'low' }, venue: 'course', route: 'front', game: { who: 'alone', rules: { bots: [] } } })) localStorage.setItem(`palmera.${k}`, JSON.stringify(v)); });
    const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => note(p.errors, e)); await p.goto(`http://localhost:${port}/`); await enter(p); await p.locator('.menu-card .btn.big').first().click(); await skipIntro(p); await blind(p, true);
    await p.keyboard.press('o'); await p.waitForSelector('.course-map .map-who.you b'); check((await p.locator('.map-hole').count()) === 9, 'the map shows the nine being played and where you are'); await p.click('[aria-label="Look closer"]'); await p.keyboard.press('o'); await p.waitForFunction(() => !document.querySelector('.course-map'));
    await corner(p, 'Leave the game'); await p.waitForSelector('[role=dialog] >> text=Leave the game?'); await p.click('text=Keep playing'); check(await p.locator('.hud').count() === 1, 'leaving is asked twice');
    check(!(await p.evaluate(() => window.__game.tricky)), 'nobody has the trick putter by themselves');
    await p.keyboard.press('g'); await until(p, (s) => Math.hypot(s.me.x - s.round.lie.x, s.me.z - s.round.lie.z) < 3, 'taken to the tee'); await sleep(300); await p.keyboard.press('f'); await until(p, (s) => s.mode === 'ball' && s.down > 0.98, 'at the first tee'); await p.evaluate(() => window.__game.setShape('Fade')); check((await p.evaluate(() => document.querySelector('.act.shape')?.getAttribute('aria-pressed'))) === 'true', 'a fade is chosen');
    await swing(p); await p.waitForFunction(() => window.__game.round.strokes > 0 || window.__game.round.hole > 0 || window.__game.mine?.official, null, { timeout: 120000 }); check(await p.evaluate(() => document.querySelector('.act.shape')?.getAttribute('aria-pressed') !== 'true'), 'the next shot is planned straight again');
    await p.waitForFunction(() => window.__game.round.tally?.fairways[1] === 1, null, { timeout: 120000 }); check(true, 'the tee shot is in the figures'); check(p.errors.length === 0, `no page errors ${p.errors}`);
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
