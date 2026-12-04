// Learning Traces – lokale Transkription im Hintergrund (Web Worker, Whisper über transformers.js)
import { pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

let pipe = null, loadedKey = null, device = null;
const say = (text) => self.postMessage({ type: "status", text });

async function load(modelId, key) {
  if (pipe && loadedKey === key) return;
  pipe = null;
  let adapter = null;
  try { adapter = self.navigator?.gpu ? await self.navigator.gpu.requestAdapter() : null; } catch {}
  const f16 = !!adapter?.features?.has("shader-f16");
  const files = {};
  const progress_callback = (p) => {
    if (p.status === "progress" && p.total) {
      files[p.file] = [p.loaded, p.total];
      const l = Object.values(files).reduce((a, x) => a + x[0], 0), t = Object.values(files).reduce((a, x) => a + x[1], 0);
      say(`Lade Sprachmodell (nur beim ersten Mal): ${Math.round(l / 1048576)} / ${Math.round(t / 1048576)} MB`);
    }
  };
  const big = key === "turbo";
  const tries = [];
  if (adapter) {
    if (f16) tries.push({ device: "webgpu", dtype: { encoder_model: "fp16", decoder_model_merged: "fp16" } });
    if (big && f16) tries.push({ device: "webgpu", dtype: { encoder_model: "fp16", decoder_model_merged: "q4" } });
    tries.push({ device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: big ? "q4" : "fp32" } });
    if (big) tries.push({ device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "fp32" } });
  }
  tries.push({ device: "wasm", dtype: "q8" });
  const errors = [];
  for (const opt of tries) {
    try {
      say(`Starte Modell (${opt.device === "webgpu" ? "Grafikkarte" : "Prozessor"}) …`);
      pipe = await pipeline("automatic-speech-recognition", modelId, { ...opt, progress_callback });
      loadedKey = key; device = opt.device; self.__dtype = JSON.stringify(opt.dtype);
      if (errors.length) self.postMessage({ type: "warn", text: errors.join(" | ") });
      return;
    } catch (e) {
      errors.push(`${opt.device}/${JSON.stringify(opt.dtype)}: ${String(e?.message || e).slice(0, 300)}`);
    }
  }
  throw new Error("Modell konnte nicht gestartet werden: " + errors.join(" | "));
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    await load(m.modelId, m.key);
    say(`Transkribiere ${Math.round(m.samples.length / 16000)} s Audio (${device === "webgpu" ? "Grafikkarte" : "Prozessor, das dauert"}) …`);
    // Fortlaufende Verarbeitung in 30-Sekunden-Fenstern: weiter ab dem Ende des letzten vollständigen Abschnitts
    // (vermeidet doppelte oder abgeschnittene Passagen an den Fenstergrenzen)
    const opt = { task: "transcribe", return_timestamps: true };
    if (m.lang && m.lang !== "auto") opt.language = m.lang;
    const t0 = Date.now(), SR = 16000, WIN = 30 * SR, total = m.samples.length, chunks = [];
    let offset = 0;
    while (offset < total) {
      const win = m.samples.subarray(offset, Math.min(total, offset + WIN));
      const last = offset + WIN >= total;
      if (win.length < SR * 0.3) break;
      if (total > WIN) say(`Transkribiere … ${Math.round(offset / SR)} / ${Math.round(total / SR)} s (${device === "webgpu" ? "Grafikkarte" : "Prozessor"})`);
      const r = await pipe(win, opt);
      let cs = (r.chunks || []).filter((c) => (c.text || "").trim());
      if (!cs.length && (r.text || "").trim()) cs = [{ text: r.text, timestamp: [0, win.length / SR] }];
      let advance = win.length;
      if (!last && cs.length >= 2) {
        const cut = cs[cs.length - 1];
        const end = cs[cs.length - 2].timestamp?.[1], start = cut.timestamp?.[0];
        const at = start ?? end;
        if (at != null && at >= 5) { cs = cs.slice(0, -1); advance = Math.round(at * SR); }
      }
      const base = offset / SR;
      for (const c of cs) chunks.push({ text: c.text, timestamp: [c.timestamp?.[0] != null ? base + c.timestamp[0] : null, c.timestamp?.[1] != null ? base + c.timestamp[1] : null] });
      offset += advance;
    }
    const out = { text: chunks.map((c) => c.text.trim()).join(" "), chunks };
    self.postMessage({ type: "done", id: m.id, text: out.text || "", chunks: out.chunks || [], device, dtype: self.__dtype, ms: Date.now() - t0 });
  } catch (e) {
    self.postMessage({ type: "error", id: m.id, text: String(e?.message || e).slice(0, 600) });
  }
};
