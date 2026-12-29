// Offline voice lines for the NPC via espeak-ng (WASM, runs in Node).
import { writeFileSync, mkdirSync } from "fs";
const ESpeakNg = (await import("../game/node_modules/espeak-ng/dist/espeak-ng.js")).default;
const OUT = new URL("../assets/voice/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const lines = {
  npc_01: "Welcome, traveler. The lighthouse lamp has gone dark. Gather the golden coins to restore its light.",
  npc_02: "Beware the green slimes. Jump on them to squash them, but do not touch their sides.",
  npc_03: "Well done! You restored the light. The sea is safe again. Thank you, traveler.",
};
for (const [name, text] of Object.entries(lines)) {
  const esp = await ESpeakNg({ arguments: ["-v", "en-us", "-s", "150", "-p", "40", "-w", `${name}.wav`, text] });
  const wav = esp.FS.readFile(`${name}.wav`);
  writeFileSync(OUT + `${name}.wav`, wav);
  console.log("wrote", `assets/voice/${name}.wav`, wav.length, "bytes");
}
