// Browser fallback: when the app runs in a plain browser tab (no Electron bridge),
// this provides the same functions using localStorage / IndexedDB / memory.
// The API key is kept ONLY in memory (never localStorage) and cleared on reload.
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import JSZip from "jszip";
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_TEXT_CHARS = 180000;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const DEFAULTS = { openai: "gpt-4o-mini", gemini: "gemini-3.8-flash" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (v, max = 5000) => String(v || "").slice(0, max).replace(/\u0000/g, "");

// ---- in-memory API key (never persisted) ----
let memKey = "";
let providerState = { provider: "openai", model: DEFAULTS.openai };
try {
  const saved = JSON.parse(localStorage.getItem("cc-browser-provider") || "{}");
  if (saved.provider === "gemini" || saved.provider === "openai") providerState.provider = saved.provider;
  if (typeof saved.model === "string" && saved.model.trim()) providerState.model = saved.model.trim();
  if (!providerState.model || providerState.model === "undefined") providerState.model = DEFAULTS[providerState.provider];
} catch {}
function persistProvider() {
  try { localStorage.setItem("cc-browser-provider", JSON.stringify(providerState)); } catch {}
}

// ---- save (localStorage mirrors the existing in-app save) ----
async function loadGame() {
  try {
    const raw = localStorage.getItem("cc-browser-save");
    if (raw) return JSON.parse(raw);
    const legacy = localStorage.getItem("cc-newgame-save");
    return legacy ? JSON.parse(legacy) : null;
  } catch { return null; }
}
async function saveGame(data) {
  try { localStorage.setItem("cc-browser-save", JSON.stringify(data)); } catch {}
}

// ---- documents (IndexedDB, so extracted text survives reloads) ----
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("cc-browser-docs", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("docs", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function dbAll() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("docs", "readonly").objectStore("docs").getAll();
    tx.onsuccess = () => resolve(tx.result || []);
    tx.onerror = () => reject(tx.error);
  });
}
async function dbPut(doc) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("docs", "readwrite").objectStore("docs").put(doc);
    tx.onsuccess = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function dbDelete(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("docs", "readwrite").objectStore("docs").delete(id);
    tx.onsuccess = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
const publicDoc = ({ id, name, pages, chars }) => ({ id, name, pages, chars });

function pickFiles() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".pdf,.txt,.md,.docx,.pptx";
    input.multiple = true;
    input.onchange = () => resolve([...(input.files || [])]);
    input.click();
  });
}

async function extractDocx(file) {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return { text: result.value, numpages: 0 };
}

async function extractPptx(file) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)/i)?.[1] || 0), nb = Number(b.match(/slide(\d+)/i)?.[1] || 0);
      return na - nb;
    });
  const parts = [];
  for (const path of slidePaths) {
    const xml = await zip.file(path).async("string");
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const texts = [...doc.getElementsByTagName("a:t")].map((n) => n.textContent || "");
    const slideText = texts.map((t) => t.trim()).filter(Boolean).join("\n");
    if (slideText) parts.push(slideText);
  }
  return { text: parts.join("\n\n"), numpages: slidePaths.length };
}

async function extractPdf(file) {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let text = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    text += tc.items.map((it) => it.str).join(" ") + "\n";
  }
  return { text, numpages: pdf.numPages };
}

async function importPdf() {
  const files = await pickFiles();
  const added = [];
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is larger than 20 MB.`);
    const ext = file.name.split(".").pop().toLowerCase();
    let parsed;
    if (ext === "pdf") parsed = await extractPdf(file);
    else if (ext === "docx") parsed = await extractDocx(file);
    else if (ext === "pptx") parsed = await extractPptx(file);
    else if (ext === "txt" || ext === "md") parsed = { text: await file.text(), numpages: 0 };
    else throw new Error(`${file.name}: browser mode supports PDF, DOCX, PPTX, TXT and MD files.`);
    const text = clean(parsed.text, MAX_TEXT_CHARS);
    if (!text.trim()) throw new Error(`${file.name} contains no extractable text. It may be a scanned PDF; OCR is not included.`);
    const doc = { id: (crypto.randomUUID ? crypto.randomUUID() : "doc-" + Date.now() + "-" + Math.random()), name: file.name, pages: parsed.numpages || 0, chars: text.length, text };
    await dbPut(doc);
    added.push(publicDoc(doc));
  }
  return added;
}
async function listDocuments() { return (await dbAll()).map(publicDoc); }
async function removeDocument(id) { await dbDelete(clean(id, 100)); return { removed: true }; }

function getDocContext(docIds) {
  return dbAll().then((docs) => {
    const byId = new Map(docs.map((d) => [d.id, d]));
    const selected = (Array.isArray(docIds) ? docIds : []).map((id) => byId.get(id)).filter(Boolean);
    if (!selected.length) throw new Error("Import a file and select it before generating AI study material.");
    // Equal share per file so a large first file can't starve later files.
    const perFile = Math.floor(MAX_TEXT_CHARS / selected.length);
    return selected.map((d) => `SOURCE: ${d.name}\n${d.text.slice(0, perFile)}`).join("\n\n");
  });
}

// ---- AI (direct browser calls; key only in memory) ----
function parseAIJSON(raw) {
  const text = String(raw || "").trim().replace(/^```[a-zA-Z]*\s*/, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(text); } catch { throw new Error("The AI returned an unreadable response. Please try again."); }
}

async function askGemini(key, system, user, maxTokens, model) {
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: { temperature: 0.35, maxOutputTokens: maxTokens, responseMimeType: "application/json" }
  });
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body
    });
    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      if (!text.trim()) throw new Error("Gemini returned an empty response. Please try again.");
      return text;
    }
    let detail = `Gemini API error ${res.status}`;
    try { const err = await res.json(); detail = err.error?.message || detail; } catch {}
    lastError = new Error(detail);
    if ((res.status === 503 || res.status === 429) && attempt < 3) { await sleep(attempt * 2000); continue; }
    break;
  }
  throw lastError;
}

async function askOpenAI(key, system, user, maxTokens, model) {
  // Browser mode calls OpenAI directly. Note: depending on your OpenAI project
  // settings, browser requests may be blocked by CORS/domain restrictions.
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model, temperature: 0.35, max_tokens: maxTokens, response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }]
    })
  });
  if (!res.ok) {
    let detail = `OpenAI API error ${res.status}`;
    try { const err = await res.json(); detail = err.error?.message || detail; } catch {}
    throw new Error(detail);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
}

async function askAI(system, user, maxTokens = 1200) {
  if (!memKey) throw new Error("Add your API key in Settings to use the AI Quest Master. (In browser mode the key is kept only in this tab's memory and clears on reload.)");
  const { provider, model } = providerState;
  if (!model || model === "undefined") throw new Error("No AI model is selected. Open Settings and pick a model, then try again.");
  if (provider === "gemini") return parseAIJSON(await askGemini(memKey, system, user, maxTokens, model));
  return parseAIJSON(await askOpenAI(memKey, system, user, maxTokens, model));
}

async function generateQuest(payload) {
  const context = await getDocContext(payload.docIds);
  return askAI(
    "You are a supportive RPG study quest master. Use ONLY the supplied course material. Do not invent facts. Return valid JSON with keys title, objective, estimatedMinutes (number), difficulty (Easy|Intermediate|Hard), steps (array of strings), successCriteria (array of strings), xp (10|15|20|25|30), sourceNote. Make a small actionable quest suitable for a beginner. Never shame the student.",
    `Course: ${clean(payload.course, 30)}\nTopic preference: ${clean(payload.topic, 300) || "Choose a foundational high-value topic from the material."}\nSource material:\n${context}`,
    1000
  );
}
async function generateQuiz(payload) {
  const context = await getDocContext(payload.docIds);
  const count = Math.min(10, Math.max(3, Number(payload.count) || 5));
  return askAI(
    `You are an exam-preparation tutor. Create exactly ${count} questions based ONLY on the provided source. Every question is multiple choice with 4 options. Return JSON: {title, instructions, questions:[{id, question, options:[...], answer, explanation}]}. answer must be the exact text of one option. Include clear explanations. Do not add facts not in source.`,
    `Course: ${clean(payload.course, 30)}\nTopic: ${clean(payload.topic, 300) || "Mixed revision"}\nSource material:\n${context}`,
    2400
  );
}
async function gradeAnswer(payload) {
  const context = await getDocContext(payload.docIds);
  return askAI(
    "You are a fair, encouraging university tutor. Grade the student's response using only the source material and supplied expected answer. Return JSON {score: number from 0 to 100, verdict: string, strengths: array, improvements: array, modelAnswer: string}. Be specific and do not overpraise.",
    `Source:\n${context}\nQuestion: ${clean(payload.question, 2000)}\nExpected answer/marking guide: ${clean(payload.expected, 2000)}\nStudent answer: ${clean(payload.answer, 4000)}`,
    1000
  );
}
async function explainTopic(payload) {
  const context = await getDocContext(payload.docIds);
  return askAI(
    "You are a patient beginner-friendly tutor. Explain using only the supplied lecture source. Return JSON {title, simpleExplanation, analogy, keyPoints: array, workedExample, checkQuestion}. If the source lacks the answer, clearly say so.",
    `Course: ${clean(payload.course, 30)}\nTopic/question: ${clean(payload.topic, 1000)}\nSource:\n${context}`,
    1400
  );
}

export const browserBridge = {
  loadGame, saveGame,
  setFocus: () => {},
  getApiStatus: async () => ({ configured: Boolean(memKey), provider: providerState.provider, model: providerState.model, encryptionAvailable: false, browserMode: true }),
  saveApiKey: async (key, provider, model) => {
    const value = clean(key, 300).trim();
    provider = provider === "gemini" ? "gemini" : "openai";
    model = (typeof model === "string" && model.trim() && model !== "undefined") ? model.trim() : DEFAULTS[provider];
    if (provider === "gemini") {
      if (value.length < 20) throw new Error("That doesn't look like a valid Gemini API key.");
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(value)}`);
      if (!res.ok) throw new Error("Gemini rejected this key. Check it and try again.");
    } else {
      if (!value.startsWith("sk-") || value.length < 20) throw new Error("That doesn't look like a valid OpenAI API key.");
      const res = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${value}` } });
      if (!res.ok) throw new Error("OpenAI rejected this key. Check it and try again.");
    }
    memKey = value; // memory only — never written to storage
    providerState = { provider, model };
    persistProvider();
    return { configured: true, provider, model, browserMode: true };
  },
  setApiModel: async (provider, model) => {
    providerState.provider = provider === "gemini" ? "gemini" : "openai";
    providerState.model = (typeof model === "string" && model.trim() && model !== "undefined") ? model.trim() : DEFAULTS[providerState.provider];
    persistProvider();
    return { ...providerState };
  },
  removeApiKey: async () => { memKey = ""; return { configured: false }; },
  importPdf, listDocuments, removeDocument,
  generateQuest, generateQuiz, gradeAnswer, explainTopic,
  // aliases matching both naming used in the UI
  explain: explainTopic
};

export const isElectron = () => Boolean(window.chronicles?.loadGame);
