// Offline dialogue pipeline for Lighthouse Keeper.
//   1. A small instruction-tuned LLM (Qwen2.5-1.5B-Instruct, GGUF, CPU via llama.cpp) writes each NPC line.
//   2. Kokoro-82M (ONNX, CPU) speaks each line to a WAV file.
// If the LLM output is empty or fails validation, the curated fallback line from beats.json is used and recorded as such.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const proto = path.resolve(here, "../..");          // ai-game-prototype/
const beats = JSON.parse(await readFile(path.join(here, "beats.json"), "utf8"));
const VOICE_PREFERENCE = ["bm_george", "bm_lewis", "am_adam"];
const MODEL_URI = "hf:Qwen/Qwen2.5-1.5B-Instruct-GGUF/qwen2.5-1.5b-instruct-q4_k_m.gguf";
const MAX_CHARS = 220;

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const t0 = Date.now();

const clean = s => s.replace(/^["'\s]+|["'\s]+$/g, "").replace(/\s+/g, " ").trim();
const valid = s => s.length >= 20 && s.length <= MAX_CHARS && /[.!?]$/.test(s) && !/[{}\[\]<>*#]/.test(s);

// ---- 1. LLM ----
const results = {};
const llmDebug = {};
try {
  const { getLlama, LlamaChatSession, resolveModelFile } = await import("node-llama-cpp");
  log("resolving LLM", MODEL_URI);
  const modelPath = await resolveModelFile(MODEL_URI, path.join(here, "models"));
  const llama = await getLlama();
  const model = await llama.loadModel({ modelPath });
  const context = await model.createContext({ contextSize: 1024 });
  // One sequence for the whole run (a context only has a few); a fresh chat session per line.
  const sequence = context.getSequence();
  for (const [id, beat] of Object.entries(beats)) {
    const session = new LlamaChatSession({ contextSequence: sequence });
    let text = "", error = null;
    try {
      text = clean(await session.prompt(
        beat.prompt + " Reply with only the spoken line, no quotes, no stage directions.",
        { temperature: 0.8, topP: 0.9, maxTokens: 90 }
      ));
    } catch (e) { error = String(e && e.message || e); log(id, "LLM error:", error); }
    sequence.clearHistory?.();
    llmDebug[id] = { raw: text, error };
    if (valid(text)) results[id] = { text, source: "llm" };
    else results[id] = { text: beat.fallback, source: "fallback", rejected: text };
    log(id, results[id].source, "->", results[id].text);
  }
  context.dispose();
  model.dispose();
} catch (e) {
  log("LLM stage failed, using fallbacks for all lines:", e.message);
  llmDebug.stageError = String(e && e.stack || e);
  for (const [id, beat] of Object.entries(beats)) results[id] = { text: beat.fallback, source: "fallback" };
}
const llmMs = Date.now() - t0;

// ---- 2. Kokoro TTS ----
const { KokoroTTS } = await import("kokoro-js");
log("loading Kokoro");
const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
const available = Object.keys(tts.voices ?? {});
const voice = VOICE_PREFERENCE.find(v => available.length === 0 || available.includes(v)) ?? VOICE_PREFERENCE[0];
log("voice:", voice, "available voices:", available.length);

const voiceDir = path.join(proto, "assets", "voice");
await mkdir(voiceDir, { recursive: true });
const dialogue = {};
for (const [id, r] of Object.entries(results)) {
  const audio = await tts.generate(r.text, { voice });
  const file = path.join(voiceDir, `${id}.wav`);
  await audio.save(file);
  dialogue[id] = { text: r.text, source: r.source, voice, sampleRate: audio.sampling_rate ?? 24000 };
  log("voiced", id, file);
}

await writeFile(path.join(proto, "game", "dialogue.json"), JSON.stringify(dialogue, null, 2) + "\n");
await mkdir(path.join(proto, "report"), { recursive: true });
await writeFile(path.join(proto, "report", "voice-run.json"), JSON.stringify({
  generatedAt: new Date().toISOString(), llmMs, totalMs: Date.now() - t0, model: MODEL_URI,
  tts: "onnx-community/Kokoro-82M-v1.0-ONNX (q8)", voice, lines: dialogue,
  llmLines: Object.values(dialogue).filter(d => d.source === "llm").length,
  llmDebug,
}, null, 2) + "\n");
log("done in", ((Date.now() - t0) / 1000).toFixed(0), "s");
