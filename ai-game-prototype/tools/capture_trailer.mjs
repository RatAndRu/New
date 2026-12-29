// Captures gameplay frames of the real game for the trailer.
// A bot runs right, jumps on a timer and at the pit, and stays invulnerable so the run always finishes.
// Coins the bot passes are marked collected (so the lamp lights), then the bot reaches the lighthouse.
// Writes trailer/frames/*.jpg and trailer/frames/timeline.json with the times of voice cues (NPC lines).
import { createRequire } from "module";
import { mkdirSync, writeFileSync, rmSync } from "fs";
const puppeteer = createRequire(new URL("../game/package.json", import.meta.url))("puppeteer-core");

const FR = new URL("../trailer/frames/", import.meta.url).pathname;
rmSync(FR, { recursive: true, force: true });
mkdirSync(FR, { recursive: true });

const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 60000 });
const page = await browser.newPage();
await page.setViewport({ width: 960, height: 540 });
page.on("pageerror", e => console.error("pageerror", e.message));
await page.goto("http://127.0.0.1:8000/game/index.html", { waitUntil: "load" });
await page.waitForFunction(() => window.__ready === true, { timeout: 30000 });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
const now = () => (Date.now() - t0) / 1000;
const timeline = [];
const cues = {};
let n = 0;
async function snap(tag) {
  const file = `f${String(n++).padStart(5, "0")}.jpg`;
  await page.screenshot({ path: FR + file, type: "jpeg", quality: 88, clip: { x: 0, y: 0, width: 960, height: 540 } });
  timeline.push({ file, t: now(), tag });
}
const state = () => page.evaluate(() => {
  const s = window.game.state;
  return { mode: s.mode, x: s.p.x, y: s.p.y, onGround: s.p.onGround, cur: s.cur ? s.cur.id : null,
    lit: s.litAnnounced, coins: s.coins.map(c => [c.x, c.y, c.got]), slimeNear: s.slimes.some(sl => sl.alive && Math.abs(sl.x - s.p.x) < 110) };
});

// title
for (let i = 0; i < 10; i++) await snap("title");
await page.keyboard.press("Enter");
await page.evaluate(() => { window.game.state.p.invul = 1e9; window.game.state.lives = 99; });

let lastCue = null;
let lastJump = 0;
const deadline = Date.now() + 150000;
await page.keyboard.down("ArrowRight");
while (Date.now() < deadline) {
  const s = await state();
  if (s.mode === "won") { cues.npc04 = now(); break; }
  if (s.cur && s.cur !== lastCue) { cues[s.cur] = now(); lastCue = s.cur; }
  // mark coins the bot is passing (keeps the trailer short and the lamp lighting in time)
  if (s.x > 0) {
    await page.evaluate(() => {
      const st = window.game.state; const near = st.coins.filter(c => !c.got && Math.abs(c.x - (st.p.x + 16)) < 150);
      near.forEach(c => (c.got = true, st.score += 10));
    });
  }
  // jump on a timer, and at the pit edge and before slimes
  const pitAhead = s.x > 29 * 32 && s.x < 32 * 32 + 40;
  const jumpNow = s.onGround && (Date.now() - lastJump > 900 || s.slimeNear || pitAhead);
  if (jumpNow) {
    lastJump = Date.now();
    await page.keyboard.down("Space"); await sleep(380); await page.keyboard.up("Space");
  }
  await snap("play");
  if (s.x >= 66 * 32 - 20 && s.lit) { await page.keyboard.up("ArrowRight"); }
}
try { await page.keyboard.up("ArrowRight"); } catch {}
// hold the victory frame
for (let i = 0; i < 30; i++) await snap("victory");
const finalState = await state();
writeFileSync(FR + "timeline.json", JSON.stringify({ frames: timeline, cues, totalSeconds: now(), won: finalState.mode === "won" }, null, 1));
console.log("frames:", timeline.length, "duration:", now().toFixed(1) + "s", "won:", finalState.mode === "won", "cues:", JSON.stringify(cues));
await page.close();
browser.disconnect();
