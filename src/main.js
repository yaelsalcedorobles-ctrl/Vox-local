import { KokoroTTS } from "kokoro-js";
import lamejs from "lamejs";
import "./style.css";

const $ = (id) => document.getElementById(id);
let engine;
let mp3Url;
let audioBuffer;

$("script").addEventListener("input", () => {
  const words = $("script").value.trim().split(/\s+/).filter(Boolean).length;
  $("count").textContent = words + (words === 1 ? " palabra" : " palabras");
});

async function loadEngine() {
  if (!engine) {
    $("state").textContent = "Cargando motor de voz…";
    engine = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8",
      device: "wasm"
    });
  }
  return engine;
}

function encodeMp3(samples, sampleRate) {
  const encoder = new lamejs.Mp3Encoder(1, sampleRate, 128);
  const chunks = [];
  const blockSize = 1152;
  for (let i = 0; i < samples.length; i += blockSize) {
    const slice = samples.subarray(i, i + blockSize);
    const pcm = new Int16Array(slice.length);
    for (let j = 0; j < slice.length; j++) {
      const s = Math.max(-1, Math.min(1, slice[j]));
      pcm[j] = s < 0 ? s * 32768 : s * 32767;
    }
    const encoded = encoder.encodeBuffer(pcm);
    if (encoded.length) chunks.push(new Uint8Array(encoded));
  }
  const tail = encoder.flush();
  if (tail.length) chunks.push(new Uint8Array(tail));
  return new Blob(chunks, { type: "audio/mpeg" });
}

$("generate").addEventListener("click", async () => {
  const text = $("script").value.trim();
  if (!text) { $("state").textContent = "Escribe un texto primero."; return; }
  $("generate").disabled = true;
  $("save").disabled = true;
  $("state").textContent = "Preparando…";
  try {
    const tts = await loadEngine();
    const result = await tts.generate(text, {
      voice: $("voice").value,
      speed: Number($("speed").value)
    });
    audioBuffer = result.audio;
    const sampleRate = result.sampling_rate || result.sample_rate || 24000;
    const blob = encodeMp3(audioBuffer, sampleRate);
    if (mp3Url) URL.revokeObjectURL(mp3Url);
    mp3Url = URL.createObjectURL(blob);
    $("player").src = mp3Url;
    $("save").disabled = false;
    $("state").textContent = "Narración lista";
  } catch (error) {
    console.error(error);
    $("state").textContent = "No se pudo generar. Revisa la conexión y vuelve a intentar.";
  } finally {
    $("generate").disabled = false;
  }
});

$("save").addEventListener("click", () => {
  if (!mp3Url) return;
  const a = document.createElement("a");
  a.href = mp3Url;
  a.download = "vox-local.mp3";
  a.click();
});

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(console.warn));
}
