// End-to-end tests for Lighthouse Keeper, driven through the real game in headless Chromium.
// Needs: chromium with --remote-debugging-port=9333, and a static server on :8000 serving ai-game-prototype/.
// Usage: node tests/e2e.mjs   → report/test-results.json, screenshots in report/screenshots/
import { createRequire } from "module";
import { writeFileSync, mkdirSync } from "fs";
const puppeteer = createRequire(new URL("../game/package.json", import.meta.url))("puppeteer-core");

const BASE = "http://127.0.0.1:8000/game/index.html";
const SHOTS = new URL("../report/screenshots/", import.meta.url).pathname;
const REPORT = new URL("../report/test-results.json", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail: String(detail) }); console.log(ok ? "PASS" : "FAIL", name, detail); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T = 32;

const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 60000 });
const page = await browser.newPage();
await page.setViewport({ width: 960, height: 540 });
const consoleErrors = [];
const badRequests = [];
page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", e => consoleErrors.push("pageerror: " + e.message));
page.on("response", r => { if (r.status() >= 400) badRequests.push(`${r.status()} ${r.url()}`); });
page.on("requestfailed", r => badRequests.push(`failed ${r.url()}`));

await page.goto(BASE, { waitUntil: "load" });
await page.waitForFunction(() => window.__ready === true, { timeout: 30000 });
await sleep(400);

const st = () => page.evaluate(() => {
  const s = window.game.state;
  const got = s.coins.filter(c => c.got).length;
  return { mode: s.mode, x: s.p.x, y: s.p.y, vy: s.p.vy, onGround: s.p.onGround, score: s.score, lives: s.lives,
    coinsGot: got, coins: s.coins.length, slimesAlive: s.slimes.filter(x => x.alive).length,
    cur: s.cur ? s.cur.id : null, said: Object.keys(s.said), lit: s.litAnnounced, checkpoint: s.checkpoint.x,
    queue: s.queue.slice() };
});
const tp = (x, y, extra = {}) => page.evaluate((x, y, extra) => {
  const s = window.game.state; s.p.x = x; s.p.y = y; s.p.vx = 0; s.p.vy = 0; s.p.onGround = false;
  Object.assign(s.p, extra);
}, x, y, extra);
const hold = async (keysToHold, ms) => {
  for (const k of keysToHold) await page.keyboard.down(k);
  await sleep(ms);
  for (const k of keysToHold) await page.keyboard.up(k);
};
const shot = name => page.screenshot({ path: SHOTS + name });
const standY = row => row * 32 - 32; // player top-left y when standing on the top of row

// ---------- 1. title & start ----------
let s = await st();
check("boots on title screen", s.mode === "title", s.mode);
const dlg = await page.evaluate(() => window.game.dialogue);
check("dialogue.json loaded: every NPC line has text", ["npc_01","npc_02","npc_03","npc_04"].every(k => dlg[k] && dlg[k].text.length > 20), Object.entries(dlg).map(([k,v]) => k + ":" + v.source).join(" "));
await shot("01-title.png");
await page.keyboard.press("Enter");
await sleep(200);
s = await st();
check("Enter starts the game", s.mode === "play", s.mode);
check("keeper greets the player on start", s.said.includes("npc_01") && (s.cur === "npc_01" || s.queue.includes("npc_01")), `cur=${s.cur}`);

// ---------- 2. movement & jump ----------
await sleep(900);
const x0 = (await st()).x;
await hold(["ArrowRight"], 500);
s = await st();
check("right arrow moves right", s.x > x0 + 40, `dx=${(s.x - x0).toFixed(0)}`);
const x1 = s.x;
await hold(["KeyA"], 350);
s = await st();
check("A key moves left", s.x < x1 - 25, `dx=${(s.x - x1).toFixed(0)}`);
await sleep(200);
s = await st();
const yGround = s.y;
await page.keyboard.down("Space"); await sleep(90); const air = await st(); await page.keyboard.up("Space");
check("jump leaves the ground", air.y < yGround - 10 && !air.onGround, `dy=${(air.y - yGround).toFixed(0)}`);
await sleep(900);
s = await st();
check("player lands back on ground", s.onGround, `y=${s.y.toFixed(0)}`);

// ---------- 3. physics route tests (no teleport) ----------
// 3a. climb onto the first platform (rise 3 tiles) by running right and jumping
await tp(3 * 32, standY(14));
await sleep(150);
await page.keyboard.down("ArrowRight");
await page.keyboard.down("Space");
await sleep(420);
await page.keyboard.up("Space");
// wait for the actual landing on platform 1 (game time, not wall time), then stop before its far edge
await page.waitForFunction(() => { const p = window.game.state.p; return p.onGround && p.x > 6 * 32 && Math.abs(p.y - (11 * 32 - 32)) < 2; }, { timeout: 6000 }).catch(() => {});
await page.keyboard.up("ArrowRight");
await sleep(150);
s = await st();
check("physics: run+jump climbs onto platform 1 (rise 3 tiles)", s.x > 6 * 32 && Math.abs(s.y - standY(11)) < 4 && s.onGround, `x=${s.x.toFixed(0)} y=${s.y.toFixed(0)} (top ${standY(11)})`);

// 3b. cross the pit (cols 31–33) from the first ground
await tp(30 * 32, standY(14));
await sleep(150);
const livesBefore = (await st()).lives;
await page.keyboard.down("ArrowRight");
await page.keyboard.down("Space"); await sleep(450); await page.keyboard.up("Space");
await sleep(1400);
await page.keyboard.up("ArrowRight");
s = await st();
check("physics: running jump crosses the 3-tile pit", s.x > 34 * 32 && s.lives === livesBefore, `x=${s.x.toFixed(0)} lives=${s.lives}`);
await shot("02-dialogue-and-world.png");

// ---------- 4. dialogue ----------
await tp(12 * 32, standY(14));
await sleep(500);
s = await st();
check("slime warning (npc_02) plays near the first slime", s.said.includes("npc_02"), s.said.join(","));

// ---------- 5. coin pickup ----------
await tp(7 * 32, standY(11) - 1);
await sleep(200);
s = await st();
check("walking into a coin collects it (+10)", s.coinsGot >= 1 && s.score >= 10, `coins=${s.coinsGot} score=${s.score}`);

// ---------- 6. slime: side contact costs a life, stomp kills ----------
await tp(15 * 32 - 4, standY(14));
await sleep(20);
const sl0 = await page.evaluate(() => window.game.state.slimes[0]);
await page.evaluate(() => { const sl = window.game.state.slimes[0]; sl.x = 15 * 32; sl.dir = 1; window.game.state.p.invul = 0; window.game.state.p.x = sl.x - 6; window.game.state.p.y = sl.y - 2; window.game.state.p.vy = 0; });
await sleep(120);
s = await st();
check("side contact with slime costs a life", s.lives === 2, `lives=${s.lives}`);
check("first hurt triggers keeper's encouragement (npc_03)", s.said.includes("npc_03"), s.said.join(","));

await page.evaluate(() => { const g = window.game.state; g.p.invul = 0; const sl = g.slimes[1]; sl.x = 42 * 32; sl.dir = 1; g.p.x = sl.x; g.p.y = sl.y - 50; g.p.vy = 200; g.p.onGround = false; });
await sleep(450);
s = await st();
check("stomping a slime kills it (+50)", s.slimesAlive === 2 && s.score >= 60, `alive=${s.slimesAlive} score=${s.score}`);
await shot("03-gameplay.png");

// ---------- 7. pit: lose a life, respawn at checkpoint ----------
await page.evaluate(() => { const g = window.game.state; g.p.invul = 0; });
const cpBefore = (await st()).checkpoint;
await page.evaluate(() => { const g = window.game.state; g.p.x = 40 * 32; g.p.y = 700; g.p.vy = 0; });
await sleep(120);
s = await st();
check("falling into the pit costs a life and respawns at checkpoint", s.lives === 1 && Math.abs(s.x - cpBefore) < 2, `lives=${s.lives} x=${s.x.toFixed(0)} cp=${cpBefore}`);

// ---------- 8. pause & mute ----------
await page.keyboard.press("KeyP"); await sleep(100);
let t1 = (await st()).mode;
const tBefore = await page.evaluate(() => window.game.state.t); await sleep(300);
const tAfter = await page.evaluate(() => window.game.state.t);
check("P pauses the game (time stops)", t1 === "paused" && Math.abs(tAfter - tBefore) < 0.05, `mode=${t1}`);
await page.keyboard.press("KeyP"); await sleep(100);
check("P resumes the game", (await st()).mode === "play");
await page.keyboard.press("KeyM"); await sleep(50);
const m1 = await page.evaluate(() => window.game.muted);
check("M mutes all audio", m1 === true, `muted=${m1}`);
await page.keyboard.press("KeyM"); await sleep(50);
const m2 = await page.evaluate(() => window.game.muted);
check("M again unmutes", m2 === false, `muted=${m2}`);

// ---------- 9. win: collect all coins, reach lighthouse ----------
await page.evaluate(() => { const g = window.game.state; g.p.invul = 999; g.lives = 3; });
const coinPos = await page.evaluate(() => window.game.level.coins.map(([c, r]) => [c, r]));
for (const [c, r] of coinPos) {
  await tp(c * 32 + 4, standY(r + 1));
  await sleep(90);
}
s = await st();
check("collecting the 8 coins lights the lamp", s.coinsGot === 8 && s.lit, `coins=${s.coinsGot} lit=${s.lit}`);
await shot("04-lamp-lit.png");
await tp(66 * 32 - 4, standY(14));
await sleep(350);
s = await st();
check("reaching the lighthouse wins the game", s.mode === "won", `mode=${s.mode} score=${s.score}`);
check("victory line queued/played (npc_04)", s.said.includes("npc_04"));
await sleep(300);
await shot("05-victory.png");

// ---------- 10. game over & restart ----------
await page.keyboard.press("Enter"); await sleep(150);
await page.evaluate(() => { const g = window.game.state; g.mode = "play"; g.lives = 1; g.p.invul = 0; const sl = g.slimes[2]; sl.x = 56 * 32; g.p.x = sl.x; g.p.y = sl.y - 2; g.p.vy = 0; });
await sleep(180);
s = await st();
check("losing the last life triggers game over", s.mode === "dead", `mode=${s.mode}`);
await shot("06-gameover.png");
await page.keyboard.press("Enter"); await sleep(150);
s = await st();
check("Enter restarts with 3 lives", s.mode === "play" && s.lives === 3, `mode=${s.mode} lives=${s.lives}`);

// ---------- 11. touch controls exist and are wired ----------
const touchBtns = await page.evaluate(() => [...document.querySelectorAll("#touch [data-k]")].map(b => b.dataset.k));
check("touch controls present (left/right/jump)", ["left", "right", "jump"].every(k => touchBtns.includes(k)), touchBtns.join(","));

// ---------- 12. health ----------
check("no failed/4xx asset requests", badRequests.length === 0, badRequests.slice(0, 3).join(" | "));
check("no uncaught errors or console errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
check("render loop runs (frames advance)", await page.evaluate(() => new Promise(r => { let n = 0; const f = () => (++n > 10 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })));

const passed = results.filter(r => r.ok).length;
writeFileSync(REPORT, JSON.stringify({ date: new Date().toISOString(), passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} checks passed -> report/test-results.json`);
await page.close();
browser.disconnect();
process.exit(passed === results.length ? 0 : 1);
