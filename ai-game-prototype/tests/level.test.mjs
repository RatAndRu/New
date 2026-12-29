// Static level checks: every coin and the lighthouse must be reachable with the game's jump limits.
// Runs in Node without a browser. Exit code 1 on failure.
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import vm from "vm";

const src = readFileSync(new URL("../game/level.js", import.meta.url), "utf8");
const ctx = {};
vm.runInNewContext(src, ctx);
const L = ctx.LEVEL;

const MAX_RISE = 3;   // tiles (physical limit ≈ 3.7)
const MAX_GAP = 4;    // tiles horizontal (physical limit ≈ 5)
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(ok ? "PASS" : "FAIL", name, detail); };

// Nodes = solid rectangles; a node is "standable" on its top surface.
const nodes = L.solids.map(([c, r, w, h], i) => ({ i, c, r, w, h, top: r }));

// Ground surfaces are only standable if nothing solid is directly above them (we keep this simple: we just check edges).
function edge(a, b) {
  // horizontal gap between the two surfaces
  const gap = Math.max(0, b.c - (a.c + a.w), a.c - (b.c + b.w));
  if (gap === 0) return a.top === b.top || Math.abs(a.top - b.top) <= MAX_RISE; // touching / stepped
  if (gap > MAX_GAP) return false;
  const rise = a.top - b.top; // positive = b is higher
  if (rise > MAX_RISE) return false;  // cannot jump up that high
  return true;                         // dropping is always allowed
}

// BFS from the start platform.
const startCol = L.start.col;
const startNode = nodes.find(n => startCol >= n.c && startCol < n.c + n.w);
check("start is on a solid surface", !!startNode, `col ${startCol}`);
const seen = new Set([startNode.i]);
const queue = [startNode];
while (queue.length) {
  const cur = queue.shift();
  for (const nxt of nodes) {
    if (seen.has(nxt.i)) continue;
    if (edge(cur, nxt) || edge(nxt, cur)) { seen.add(nxt.i); queue.push(nxt); }
  }
}
const reachable = nodes.filter(n => seen.has(n.i));

// Each coin must sit within 1 row above a reachable surface and within its column span.
L.coins.forEach(([c, r], k) => {
  const surf = reachable.find(n => c >= n.c && c < n.c + n.w && r === n.top - 1 || (c >= n.c && c < n.c + n.w && r === n.top - 2));
  check(`coin ${k + 1} at (${c},${r}) reachable`, !!surf);
});

check(`coins count equals coinsNeeded (${L.coinsNeeded})`, L.coins.length === L.coinsNeeded, `${L.coins.length}`);

// Lighthouse: its base must sit on a reachable ground surface.
const lh = L.lighthouse;
const lhSurf = reachable.find(n => lh.col >= n.c && lh.col < n.c + n.w && n.top === lh.row + lh.h);
check("lighthouse base is reachable", !!lhSurf);

// Slimes must stay on ground and never walk into pits or platform edges.
L.slimes.forEach((s, k) => {
  const onGround = L.solids.some(([c, r, w]) => r === L.groundRow && s.minCol >= c && s.maxCol + 1 <= c + w);
  check(`slime ${k + 1} patrols solid ground`, onGround, `${s.minCol}–${s.maxCol}`);
});

// Checkpoint must be reachable.
L.checkpoints.forEach((cp, k) => {
  const surf = reachable.find(n => cp.col >= n.c && cp.col < n.c + n.w && n.top === L.groundRow);
  check(`checkpoint ${k + 1} is on reachable ground`, !!surf);
});

const passed = results.filter(r => r.ok).length;
mkdirSync(new URL("../report/", import.meta.url).pathname, { recursive: true });
writeFileSync(new URL("../report/level-test.json", import.meta.url), JSON.stringify({ passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} level checks passed`);
process.exit(passed === results.length ? 0 : 1);
