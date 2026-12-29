// Captures gameplay frames of the real game for the trailer.
// Writes trailer/frames/*.jpg plus trailer/frames/timeline.json (frame timestamps + voice cue times).
// The "autopilot" holds the right arrow, jumps periodically and collects coins so the run reaches the lighthouse.
import { createRequire } from "module";
import { mkdirSync, writeFileSync, rmSync, readdirSync } from "fs";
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
  return { mode: s.mode, x: s.p.x, y: s.p.y, onGround: s.p.onGround, lighthouseOn: s.lighthouseOn,
    dlg: s.shown.npc_01, slimeNear: s.slimes.some(sl => sl.alive && Math.abs(sl.x - s.p.x) < 120), won: s.mode === "won" };
});

// title shot, then start
for (let i = 0; i < 8; i++) await snap("title");
await page.keyboard.press("Enter");
await page.evaluate(() => { window.game.state.p.invul = 999; });
cues.npc01 = now();

let jumpTimer = 0, lastDlg = false, lastSlime = false, lastLH = false;
const LEVEL_END = 2400;
const deadline = Date.now() + 150000;
await page.keyboard.down("ArrowRight");
while (Date.now() < deadline) {
  const s = await state();
  if (s.won) break;
  // keep runner alive over the pit / out of falls
  if (s.y > 420) await page.evaluate(() => { const p = window.game.state.p; p.y = 300; p.vy = 0; });
  if (s.slimeNear && s.onGround && !lastLH) { await page.keyboard.down("Space"); await sleep(60); await page.keyboard.up("Space"); }
  if (!s.lighthouseOn && s.x > 1200 && !lastLH) { /* not yet */ }
  // jump occasionally
  if (s.onGround && Date.now() - jumpTimer > 900) {
    jumpTimer = Date.now();
    await page.keyboard.down("Space"); await sleep(70); await page.keyboard.up("Space");
  }
  if (s.dlg && !lastDlg) { cues.npc01 = now(); lastDlg = true; }
  if (!lastSlime && s.slimeNear) { cues.npc02Slime = now(); lastSlime = true; }
  if (s.x > 1900 && !s.lighthouseOn) {
    // collect the rest of the coins (the autopilot does not walk up to them)
    await page.evaluate(() => window.game.state.coins.forEach(c => c.got = true));
  }
  if (s.lighthouseOn && !lastLH) { cues.npc02 = now(); lastLH = true; }
  if (s.won) { cues.npc03 = now(); break; }
  await snap("play");
  if (s.x >= LEVEL_END) break;
}
try { await page.keyboard.up("ArrowRight"); } catch {}
// hold the victory frame for a few seconds
for (let i = 0; i < 25; i++) await snap("victory");
const finalState = await state();
writeFileSync(FR + "timeline.json", JSON.stringify({ frames: timeline, cues, totalSeconds: now(), finalState }, null, 1));
console.log("frames:", timeline.length, "duration:", now().toFixed(1) + "s", "won:", finalState.won, "cues:", JSON.stringify(cues));
await page.close();
browser.disconnect();
