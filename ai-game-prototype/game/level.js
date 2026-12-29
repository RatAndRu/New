// Level data for Lighthouse Keeper. Units are tiles (32 px).
// solids: [col, row, width, height] — collision rectangles.
// Jump limits used by the reachability test (tests/level.test.mjs):
//   max rise ≈ 3.7 tiles (JUMP²/2G), max horizontal air travel ≈ 5 tiles; the test uses 3 and 4 for margin.
(function (root) {
  const LEVEL = {
    width: 78,
    height: 17,
    groundRow: 14,
    solids: [
      // ground (first stretch, pit at cols 31–33, second stretch)
      [0, 14, 31, 3],
      [34, 14, 44, 3],
      // platforms
      [6, 11, 3, 1],
      [11, 9, 3, 1],
      [17, 11, 4, 1],
      [24, 9, 3, 1],
      [37, 11, 3, 1],
      [44, 9, 3, 1],
      [49, 11, 3, 1],
    ],
    coins: [
      [7, 10], [8, 10],
      [12, 8], [13, 8],
      [25, 8],
      [38, 10],
      [45, 8],
      [50, 10],
    ],
    coinsNeeded: 8,
    slimes: [
      { minCol: 13, maxCol: 22, startCol: 15, dir: 1 },   // on ground 1, under platforms 2–3
      { minCol: 40, maxCol: 48, startCol: 42, dir: -1 },  // on ground 2
      { minCol: 54, maxCol: 62, startCol: 56, dir: 1 },   // on ground 2, before the lighthouse
    ],
    start: { col: 2 },                       // player spawn, stands on ground 1
    checkpoints: [{ col: 36 }],               // after the pit
    npc: { col: 1 },                          // keeper stands near the start
    lighthouse: { col: 66, row: 10, w: 2, h: 4 }, // sits on ground 2
    // Shown when dialogue.json is missing. Same ids as beats.json.
    fallbackLines: {
      npc_01: "Welcome, traveler. The lighthouse lamp has gone dark. Gather the golden coins to restore its light.",
      npc_02: "Beware the green slimes. Jump on them to squash them, but do not touch their sides.",
      npc_03: "Careful now. Take a breath, and keep your eyes on the path ahead.",
      npc_04: "Well done! You restored the light. The sea is safe again. Thank you, traveler.",
    },
  };
  root.LEVEL = LEVEL;
  if (typeof module !== "undefined") module.exports = LEVEL;
})(typeof globalThis !== "undefined" ? globalThis : this);
