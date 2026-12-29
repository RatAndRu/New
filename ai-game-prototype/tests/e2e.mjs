// End-to-end tests for the Lighthouse Keeper prototype.
// Drives the real game in headless Chromium via puppeteer-core.
// Usage: node tests/e2e.mjs  (requires chromium with --remote-debugging-port=9333 and the static server on :8000)
import { createRequire } from "module";
const puppeteer = createRequire(new URL("../game/package.json", import.meta.url))("puppeteer-core");
import { writeFileSync, mkdirSync } from "fs";

const BASE = "http://127.0.0.1:8000/game/index.html";
const SHOTS = new URL("../report/screenshots/", import.meta.url).pathname;
const REPORT = new URL("../report/test-results.json", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(ok ? "PASS" : "FAIL", name, detail); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 60000 });
const page = await browser.newPage();
await page.setViewport({ width: 960, height: 540 });
const consoleErrors = [];
const failedRequests = [];
page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", e => consoleErrors.push("pageerror: " + e.message));
page.on("requestfailed", r => failedRequests.push(r.url()));
page.on("response", r => { if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`); });

await page.goto(BASE, { waitUntil: "load" });
await page.waitForFunction(() => window.__ready === true, { timeout: 30000 });
check("assets load (images, sfx, voice, music)", true);
check("no failed asset requests", failedRequests.length === 0, failedRequests.join(" | "));

const st = () => page.evaluate(() => {
  const s = window.game.state;
  return { mode: s.mode, x: s.p.x, y: s.p.y, vx: s.p.vx, vy: s.p.vy, onGround: s.p.onGround, score: s.score, lives: s.lives,
    coinsGot: s.coins.filter(c => c.got).length, coins: s.coins.length, slimesAlive: s.slimes.filter(x => x.alive).length,
    dialogue: s.dialogue, shown: Object.keys(s.shown), lighthouseOn: s.lighthouseOn };
});
const hold = async (key, ms) => { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); };

// 1. title screen
let s = await st();
check("starts on title screen", s.mode === "title", s.mode);
await page.screenshot({ path: SHOTS + "01-title.png" });

// 2. start + movement
await page.keyboard.press("Enter");
await sleep(150);
s = await st();
check("Enter starts play mode", s.mode === "play", s.mode);
const x0 = s.x;
await hold("ArrowRight", 600);
s = await st();
check("right arrow moves player right", s.x > x0 + 50, `dx=${(s.x - x0).toFixed(0)}px`);
const x1 = s.x;
await hold("KeyA", 400);
s = await st();
check("A key moves player left", s.x < x1 - 30, `dx=${(s.x - x1).toFixed(0)}px`);

// 3. jump
await sleep(100);
s = await st();
const yGround = s.y;
await page.keyboard.down("Space");
await sleep(120);
const air = await st();
await page.keyboard.up("Space");
check("jump leaves the ground", air.y < yGround - 10 && !air.onGround, `dy=${(air.y - yGround).toFixed(0)}px`);
await sleep(900);
s = await st();
check("player lands back on ground", s.onGround, `y=${s.y.toFixed(0)}`);

// 4. NPC dialogue (walk to the keeper at x≈64)
await page.evaluate(() => { window.game.state.p.x = 40; window.game.state.p.y = 14 * 32 - 64; });
await sleep(200);
s = await st();
check("NPC dialogue triggers near keeper", s.shown.includes("npc_01") && !!s.dialogue, s.dialogue ? s.dialogue.slice(0, 40) + "..." : "none");
await page.screenshot({ path: SHOTS + "02-npc-dialogue.png" });

// 5. coin collection
await page.evaluate(() => { const st = window.game.state; st.p.x = 6 * 32 - 4; st.p.y = 9 * 32 - 4; });
await sleep(150);
s = await st();
check("walking into a coin collects it", s.coinsGot >= 1 && s.score >= 10, `coins=${s.coinsGot}, score=${s.score}`);

// 6. damage from side-collision with slime
await page.evaluate(() => {
  const st = window.game.state; const sl = st.slimes[0];
  st.p.invul = 0; st.p.x = sl.x - 4; st.p.y = sl.y - 2; st.p.vy = 0;
});
await sleep(120);
s = await st();
check("side contact with slime costs a life", s.lives === 2, `lives=${s.lives}`);

// 7. stomp kills slime and gives score
await page.evaluate(() => {
  const st = window.game.state; const sl = st.slimes[2];
  st.p.invul = 0; st.p.x = sl.x; st.p.y = sl.y - 60; st.p.vy = 200; st.p.onGround = false;
});
await sleep(400);
s = await st();
check("stomping a slime kills it (+50)", s.slimesAlive === 2 && s.score >= 60, `alive=${s.slimesAlive}, score=${s.score}`);
await page.screenshot({ path: SHOTS + "03-gameplay.png" });

// 8. full clear: collect remaining coins, lighthouse turns on, reach lighthouse
await page.evaluate(() => {
  const st = window.game.state;
  st.coins.forEach(c => c.got = true);
  st.p.invul = 999;
});
await sleep(150);
s = await st();
check("collecting all coins lights the lighthouse", s.lighthouseOn === true, `coins=${s.coinsGot}/${s.coins}`);
await sleep(200);
await page.evaluate(() => { const st = window.game.state; st.p.x = 70 * 32 - 10; st.p.y = 14 * 32 - 4 * 32; st.p.vy = 0; });
await sleep(250);
s = await st();
check("reaching the lighthouse wins the game", s.mode === "won", `mode=${s.mode}, score=${s.score}`);
check("victory voice-over is queued", s.shown.includes("npc_03"));
await page.screenshot({ path: SHOTS + "04-victory.png" });

// 9. game over + restart
await page.keyboard.press("Enter");
await sleep(150);
await page.evaluate(() => { const st = window.game.state; st.mode = "play"; st.lives = 1; st.p.invul = 0; const sl = st.slimes[0]; st.p.x = sl.x; st.p.y = sl.y - 2; st.p.vy = 0; });
await sleep(200);
s = await st();
check("losing last life triggers game-over", s.mode === "dead", `mode=${s.mode}`);
await page.keyboard.press("Enter");
await sleep(150);
s = await st();
check("Enter restarts after game-over", s.mode === "play" && s.lives === 3, `mode=${s.mode}, lives=${s.lives}`);

// 10. runtime health
check("no uncaught errors / console errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
check("frame loop is running", await page.evaluate(() => new Promise(r => { let n = 0; const f = () => { if (++n > 10) r(true); else requestAnimationFrame(f); }; requestAnimationFrame(f); })));

const passed = results.filter(r => r.ok).length;
writeFileSync(REPORT, JSON.stringify({ date: new Date().toISOString(), passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} checks passed -> report/test-results.json`);
await page.close();
browser.disconnect();
process.exit(passed === results.length ? 0 : 1);
