// Lighthouse Keeper — small 2D platformer prototype.
// All art, sound, music and voice come from ../assets (generated offline by tools/).
(() => {
"use strict";

const A = "../assets/";
const W = 960, H = 540, T = 32;              // view size, tile size
const LEVEL_W = 2400;
const GRAVITY = 1700, MOVE = 230, JUMP = -640, MAX_FALL = 900;

// ---------- assets ----------
const img = {};
const imgList = {
  player_idle: "sprites/player_idle.png", player_walk: "sprites/player_walk.png",
  slime: "sprites/slime.png", coin: "sprites/coin.png", npc: "sprites/npc_keeper.png",
  grass: "sprites/tile_grass.png", stone: "sprites/tile_stone.png", bg: "sprites/background.png",
};
const sfxList = ["jump", "coin", "hit", "step", "click", "win", "gameover"];
const sfx = {};
const voice = {};
let music;

function loadAssets() {
  const jobs = [];
  for (const [k, p] of Object.entries(imgList)) {
    jobs.push(new Promise((res, rej) => { const i = new Image(); i.onload = res; i.onerror = () => rej(p); i.src = A + p; img[k] = i; }));
  }
  for (const n of sfxList) sfx[n] = new Audio(A + `sfx/${n}.wav`);
  for (const n of ["npc_01", "npc_02", "npc_03"]) voice[n] = new Audio(A + `voice/${n}.wav`);
  music = new Audio(A + "music/theme.wav"); music.loop = true; music.volume = 0.35;
  return Promise.all(jobs);
}
function play(name, vol = 0.6) {
  const s = sfx[name]; if (!s) return;
  const c = s.cloneNode(); c.volume = vol; c.play().catch(() => {});
}

// ---------- level ----------
// Solid platforms as rects in pixels: [x, y, w, h]; ground row at y=14*T
const GROUND_Y = 14 * T;
const solids = [
  [0, GROUND_Y, 1000, T * 3],          // ground part 1
  [1100, GROUND_Y, LEVEL_W - 1100, T * 3], // ground part 2 (pit at 1000–1100)
  [3 * T * 4, 10 * T, 4 * T, T],        // floating ledges
  [17 * T, 9 * T, 4 * T, T],
  [28 * T, 11 * T, 5 * T, T],
  [36 * T, 8 * T, 3 * T, T],
  [44 * T, 10 * T, 4 * T, T],
  [52 * T, GROUND_Y - 0 * T, 4 * T, T],  // low step before lighthouse
];
const COIN_POS = [[6, 9], [9, 9], [18, 8], [20, 8], [29, 10], [37, 7], [45, 9], [63, 13]];
const SLIME_DEFS = [
  { x: 14 * T, y: GROUND_Y - T, minX: 12 * T, maxX: 20 * T, dir: 1 },
  { x: 33 * T, y: GROUND_Y - T, minX: 27 * T, maxX: 40 * T, dir: -1 },
  { x: 58 * T, y: GROUND_Y - T, minX: 53 * T, maxX: 62 * T, dir: 1 },
];
const NPC = { x: 2 * T, y: GROUND_Y - 2 * T + 4, id: "npc_01" };
const LIGHTHOUSE = { x: 70 * T, y: GROUND_Y - 4 * T, w: 2 * T, h: 4 * T };

// ---------- state ----------
let S;
function reset() {
  S = {
    mode: "title",        // title | play | won | dead
    t: 0, score: 0, lives: 3,
    p: { x: 3 * T, y: GROUND_Y - 2 * T, vx: 0, vy: 0, onGround: false, face: 1, anim: 0, walkT: 0, invul: 0 },
    coins: COIN_POS.map(([c, r]) => ({ x: c * T + 8, y: r * T + 8, got: false, t: Math.random() * 0.4 })),
    slimes: SLIME_DEFS.map(d => ({ ...d, alive: true, squash: 0, t: 0 })),
    dialogue: null, dialogueT: 0, shown: {},
    lighthouseOn: false, seen: [],
  };
  window.game = { state: S, get score() { return S.score; } };
}
reset();

const keys = {};
addEventListener("keydown", e => {
  keys[e.code] = true;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  if (e.code === "Enter" && S.mode === "title") start();
  if (e.code === "KeyR") { reset(); start(); }
  if (e.code === "Enter" && (S.mode === "won" || S.mode === "dead")) { reset(); start(); }
  if (e.code === "Space" && (S.mode === "won" || S.mode === "dead")) { reset(); start(); }
});
addEventListener("keyup", e => { keys[e.code] = false; });

function start() {
  S.mode = "play";
  play("click");
  music.currentTime = 0;
  music.play().catch(() => {});
}

// ---------- update ----------
function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function showDialogue(id) {
  if (S.shown[id]) return;
  S.shown[id] = true;
  const text = {
    npc_01: "Welcome, traveler. The lighthouse lamp has gone dark. Gather the golden coins to restore its light.",
    npc_02: "Beware the green slimes. Jump on them to squash them, but do not touch their sides.",
    npc_03: "Well done! You restored the light. The sea is safe again. Thank you, traveler.",
  }[id];
  S.dialogue = text; S.dialogueT = 8;
  const v = voice[id]; if (v) { v.currentTime = 0; v.play().catch(() => {}); }
}

function hurt() {
  const p = S.p;
  if (p.invul > 0) return;
  S.lives--;
  p.invul = 1.5;
  play("hit", 0.7);
  p.vy = -300;
  if (S.lives <= 0) {
    S.mode = "dead";
    music.pause(); play("gameover");
  }
}

function update(dt) {
  S.t += dt;
  if (S.mode !== "play") {
    // idle animations on title/end screens
    for (const c of S.coins) c.t += dt;
    return;
  }
  const p = S.p;

  // horizontal input
  const left = keys.ArrowLeft || keys.KeyA, right = keys.ArrowRight || keys.KeyD;
  p.vx = (right ? 1 : 0) * MOVE - (left ? 1 : 0) * MOVE;
  if (p.vx) p.face = Math.sign(p.vx);

  // jump (one press = one jump)
  const jumpDown = keys.Space || keys.ArrowUp || keys.KeyW;
  if (jumpDown && !p._jumpHeld && p.onGround) { p.vy = JUMP; p.onGround = false; play("jump", 0.35); }
  p._jumpHeld = jumpDown;

  // gravity & integration
  p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
  p.x += p.vx * dt;
  let box = { x: p.x + 10, y: p.y + 6, w: 12, h: 26 };
  for (const s of solids) {
    if (aabb(box, { x: s[0], y: s[1], w: s[2], h: s[3] })) {
      if (p.vx > 0) p.x = s[0] - 22; else if (p.vx < 0) p.x = s[0] + s[2] - 10;
      box = { x: p.x + 10, y: p.y + 6, w: 12, h: 26 };
    }
  }
  p.y += p.vy * dt;
  p.onGround = false;
  box = { x: p.x + 10, y: p.y + 6, w: 12, h: 26 };
  for (const s of solids) {
    if (aabb(box, { x: s[0], y: s[1], w: s[2], h: s[3] })) {
      if (p.vy > 0) { p.y = s[1] - 32; p.vy = 0; p.onGround = true; }
      else if (p.vy < 0) { p.y = s[1] + s[3] - 6; p.vy = 0; }
      box = { x: p.x + 10, y: p.y + 6, w: 12, h: 26 };
    }
  }
  p.x = Math.max(0, Math.min(LEVEL_W - 32, p.x));
  p.invul = Math.max(0, p.invul - dt);

  // walk animation
  if (p.onGround && Math.abs(p.vx) > 1) {
    p.walkT += dt;
    if (p.walkT > 0.12) { p.walkT = 0; p.anim = (p.anim + 1) % 4; play("step", 0.15); }
  } else if (!p.onGround) { p.anim = 1; }
  else { p.anim = 0; }

  // fell into pit
  if (p.y > H + 200) { hurt(); S.lives = Math.max(S.lives, 0); p.x = 3 * T; p.y = GROUND_Y - 2 * T; p.vy = 0; if (S.mode === "play") { S.p.invul = 1.5; } }

  // coins
  for (const c of S.coins) {
    c.t += dt;
    if (!c.got && Math.abs(c.x - (p.x + 16)) < 22 && Math.abs(c.y - (p.y + 16)) < 26) {
      c.got = true; S.score += 10; play("coin");
    }
  }
  const total = S.coins.filter(c => c.got).length;
  if (total === S.coins.length && !S.lighthouseOn) { S.lighthouseOn = true; }

  // slimes
  for (const s of S.slimes) {
    s.t += dt;
    if (s.squash > 0) s.squash -= dt;
    if (!s.alive) continue;
    s.x += s.dir * 60 * dt;
    if (s.x < s.minX) { s.x = s.minX; s.dir = 1; }
    if (s.x > s.maxX) { s.x = s.maxX; s.dir = -1; }
    const sb = { x: s.x + 6, y: s.y + 12, w: 20, h: 20 };
    const pb = { x: p.x + 8, y: p.y + 4, w: 16, h: 28 };
    if (aabb(pb, sb)) {
      const stomp = p.vy > 0 && (p.y + 28) < (s.y + 18);
      if (stomp) {
        s.alive = false; s.squash = 0.2; S.score += 50; p.vy = -420; play("hit", 0.4);
      } else {
        hurt();
      }
    }
  }

  // NPC dialogue
  if (Math.abs((p.x) - NPC.x) < 90) {
    showDialogue(NPC.id);
  }
  if (S.lighthouseOn && !S.shown.npc_02) { showDialogue("npc_02"); }
  if (S.dialogueT > 0) S.dialogueT -= dt; else S.dialogue = null;

  // win
  const lh = LIGHTHOUSE;
  if (S.lighthouseOn && aabb({ x: p.x, y: p.y, w: 32, h: 32 }, lh)) {
    S.mode = "won";
    S.score += 200 + Math.max(0, Math.round(300 - S.t));
    music.pause(); play("win");
    showDialogue("npc_03");
  }
}

// ---------- render ----------
function drawBg(ctx, cam) {
  const bg = img.bg;
  const ox = -((cam * 0.3) % bg.width);
  ctx.drawImage(bg, ox, 0, bg.width, H);
  ctx.drawImage(bg, ox + bg.width, 0, bg.width, H);
}

function drawSolids(ctx, cam) {
  for (const s of solids) {
    const [x, y, w, h] = s;
    for (let tx = x; tx < x + w; tx += T) {
      for (let ty = y; ty < y + h; ty += T) {
        const src = ty === y ? img.grass : img.stone;
        ctx.drawImage(src, Math.round(tx - cam), Math.round(ty), T, T);
      }
    }
  }
}

function frame(imgEl, fw, fh, i) { return [i * fw, 0, fw, fh]; }

function drawSprite(ctx, im, sx, sy, sw, sh, dx, dy, flip) {
  ctx.save();
  if (flip) { ctx.translate(Math.round(dx) + sw, 0); ctx.scale(-1, 1); ctx.drawImage(im, sx, sy, sw, sh, 0, Math.round(dy), sw, sh); }
  else ctx.drawImage(im, sx, sy, sw, sh, Math.round(dx), Math.round(dy), sw, sh);
  ctx.restore();
}

function render(ctx) {
  const p = S.p;
  const cam = Math.max(0, Math.min(LEVEL_W - W, p.x + 16 - W / 2));
  ctx.clearRect(0, 0, W, H);
  drawBg(ctx, cam);
  drawSolids(ctx, cam);

  // lighthouse
  const lx = LIGHTHOUSE.x - cam;
  ctx.fillStyle = S.lighthouseOn ? "#ffe17a" : "#5b6172";
  ctx.fillRect(lx + 10, LIGHTHOUSE.y, 44, LIGHTHOUSE.h);
  ctx.fillStyle = "#d9d9e0"; ctx.fillRect(lx + 14, LIGHTHOUSE.y + 24, 36, 10);
  ctx.fillStyle = S.lighthouseOn ? "#fff7b0" : "#333"; ctx.fillRect(lx + 16, LIGHTHOUSE.y - 12, 32, 12);
  if (S.lighthouseOn) {
    ctx.globalAlpha = 0.25 + 0.15 * Math.sin(S.t * 4);
    ctx.fillStyle = "#fff3a0";
    ctx.beginPath(); ctx.moveTo(lx + 32, LIGHTHOUSE.y - 6); ctx.lineTo(lx - 200, LIGHTHOUSE.y - 180); ctx.lineTo(lx - 200, LIGHTHOUSE.y + 60); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // NPC
  const nFrame = Math.floor(S.t * 2) % 2;
  drawSprite(ctx, img.npc, nFrame * 32, 0, 32, 32, NPC.x - cam, NPC.y, false);

  // coins
  for (const c of S.coins) {
    if (c.got) continue;
    const f = Math.floor(c.t * 10) % 4;
    drawSprite(ctx, img.coin, f * 32, 0, 32, 32, c.x - 16 - cam, c.y - 16, false);
  }

  // slimes
  for (const s of S.slimes) {
    if (!s.alive && s.squash <= 0) continue;
    const f = !s.alive ? 1 : (Math.floor(s.t * 4) % 2);
    drawSprite(ctx, img.slime, f * 32, 0, 32, 32, s.x - cam, s.y + (s.alive ? 0 : 6), s.dir < 0);
  }

  // player (blink while invulnerable)
  if (!(p.invul > 0 && Math.floor(S.t * 20) % 2 === 0)) {
    const isIdle = p.anim === 0 && Math.abs(p.vx) < 1;
    const srcImg = isIdle ? img.player_idle : img.player_walk;
    const f = isIdle ? 0 : p.anim;
    drawSprite(ctx, srcImg, f * 32, 0, 32, 32, p.x - cam, p.y, p.face < 0);
  }

  // HUD
  ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(8, 8, 300, 34);
  ctx.fillStyle = "#fff"; ctx.font = "16px monospace";
  ctx.fillText(`SCORE ${S.score}`, 16, 30);
  ctx.fillText(`COINS ${S.coins.filter(c => c.got).length}/${S.coins.length}`, 130, 30);
  ctx.fillText(`LIVES ${"♥".repeat(Math.max(0, S.lives))}`, 250, 30);

  // dialogue box
  if (S.dialogue) {
    ctx.fillStyle = "rgba(10,12,30,.85)"; ctx.fillRect(40, H - 110, W - 80, 80);
    ctx.strokeStyle = "#ffe17a"; ctx.lineWidth = 2; ctx.strokeRect(40, H - 110, W - 80, 80);
    ctx.fillStyle = "#fff"; ctx.font = "18px monospace";
    wrap(ctx, S.dialogue, 60, H - 78, W - 120, 24);
  }

  // overlays
  if (S.mode === "title") overlay(ctx, "LIGHTHOUSE KEEPER", "Press ENTER to start");
  if (S.mode === "won") overlay(ctx, "THE LIGHT IS BACK!", `Score ${S.score} — press ENTER to replay`);
  if (S.mode === "dead") overlay(ctx, "THE SEA TOOK YOU", "Press ENTER to try again");
}

function wrap(ctx, text, x, y, maxW, lh) {
  const words = text.split(" "); let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW) { ctx.fillText(line, x, y); y += lh; line = w; }
    else line = test;
  }
  ctx.fillText(line, x, y);
}

function overlay(ctx, title, sub) {
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe17a"; ctx.font = "bold 44px monospace"; ctx.fillText(title, W / 2, H / 2 - 20);
  ctx.fillStyle = "#fff"; ctx.font = "20px monospace"; ctx.fillText(sub, W / 2, H / 2 + 24);
  ctx.textAlign = "left";
}

// ---------- loop ----------
async function main() {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  try { await loadAssets(); } catch (e) { console.error("asset failed", e); }
  window.__ready = true;
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    update(dt);
    render(ctx);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
main();
})();
