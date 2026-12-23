const { app, BrowserWindow, ipcMain, dialog, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const OpenAI = require("openai");
const pdfParse = require("pdf-parse");
const officeParser = require("officeparser");

let mainWindow;
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_CHARS = 180000;
const documents = new Map();

function dataPath(name) { return path.join(app.getPath("userData"), name); }
function readSecret() {
  try {
    const p = dataPath("api-key.enc");
    if (!fs.existsSync(p) || !safeStorage.isEncryptionAvailable()) return "";
    return safeStorage.decryptString(fs.readFileSync(p));
  } catch { return ""; }
}
const DEFAULT_MODELS = { openai: "gpt-4o-mini", gemini: "gemini-3.8-flash" };
function readProvider() {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(dataPath("provider.json"), "utf8")) || {}; } catch {}
  const provider = raw.provider === "gemini" ? "gemini" : "openai";
  const model = typeof raw.model === "string" && raw.model.trim() && raw.model !== "undefined" ? raw.model.trim() : DEFAULT_MODELS[provider];
  return { provider, model };
}
function saveProvider(provider, model) {
  provider = provider === "gemini" ? "gemini" : "openai";
  model = typeof model === "string" && model.trim() && model !== "undefined" ? model.trim() : DEFAULT_MODELS[provider];
  fs.writeFileSync(dataPath("provider.json"), JSON.stringify({ provider, model }));
}
function cleanText(value, max = 5000) {
  return String(value || "").slice(0, max).replace(/\u0000/g, "");
}
function getDocContext(docIds) {
  const selected = Array.isArray(docIds) ? docIds : [];
  const docs = selected.map(id => documents.get(id)).filter(Boolean);
  if (!docs.length) throw new Error("Import a file and select it before generating AI study material.");
  // Give every selected file an equal share of the budget so a large first
  // file can't push later files out of the prompt entirely.
  const perFile = Math.floor(MAX_TEXT_CHARS / docs.length);
  return docs.map(d => `SOURCE: ${d.name}\n${d.text.slice(0, perFile)}`).join("\n\n");
}
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480, height: 980, minWidth: 1080, minHeight: 720,
    backgroundColor: "#111016", title: "The Comeback Chronicles",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  if (process.argv.includes("--dev")) mainWindow.loadURL("http://localhost:5173");
  else mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
}
function saveLibrary() {
  fs.writeFileSync(dataPath("library.json"), JSON.stringify([...documents.values()]));
}
function loadLibrary() {
  try {
    for (const d of JSON.parse(fs.readFileSync(dataPath("library.json"), "utf8"))) documents.set(d.id, d);
  } catch (e) {
    if (e.code !== "ENOENT") {
      try { fs.renameSync(dataPath("library.json"), dataPath("library.damaged.json")); } catch {}
    }
  }
}
ipcMain.handle("game:load", () => {
  try { return JSON.parse(fs.readFileSync(dataPath("progress.json"), "utf8")); }
  catch (e) { if (e.code === "ENOENT") return null; throw e; }
});
ipcMain.handle("game:save", (_event, data) => {
  const file = dataPath("progress.json");
  fs.writeFileSync(file + ".tmp", JSON.stringify(data));
  fs.renameSync(file + ".tmp", file);
});
ipcMain.handle("focus:set", (_event, on) => {
  mainWindow.setAlwaysOnTop(Boolean(on), "screen-saver");
  mainWindow.setFullScreen(Boolean(on));
});
app.whenReady().then(() => {
  loadLibrary();
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });

ipcMain.handle("api:status", () => { const p = readProvider(); return { configured: Boolean(readSecret()), provider: p.provider, model: p.model, encryptionAvailable: safeStorage.isEncryptionAvailable() }; });
ipcMain.handle("api:save-key", async (_event, key, provider, model) => {
  const value = cleanText(key, 300).trim();
  provider = provider === "gemini" ? "gemini" : "openai";
  model = (typeof model === "string" && model.trim() && model !== "undefined") ? model.trim() : DEFAULT_MODELS[provider];
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Secure local storage is unavailable on this system. The key was not saved.");
  if (provider === "gemini") {
    if (value.length < 20) throw new Error("That doesn't look like a valid Gemini API key.");
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(value)}`);
    if (!res.ok) throw new Error("Gemini rejected this key. Check it and try again.");
  } else {
    if (!value.startsWith("sk-") || value.length < 20) throw new Error("That doesn't look like a valid OpenAI API key.");
    const client = new OpenAI({ apiKey: value });
    await client.models.list();
  }
  fs.writeFileSync(dataPath("api-key.enc"), safeStorage.encryptString(value), { mode: 0o600 });
  saveProvider(provider, model);
  return { configured: true, provider, model };
});
ipcMain.handle("api:remove-key", () => {
  const p = dataPath("api-key.enc");
  if (fs.existsSync(p)) fs.unlinkSync(p);
  return { configured: false };
});
ipcMain.handle("api:set-model", (_event, provider, model) => {
  saveProvider(provider, model);
  return readProvider();
});

ipcMain.handle("pdf:import", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Import lecture", properties: ["openFile", "multiSelections"],
    filters: [{ name: "Lectures", extensions: ["pdf", "pptx", "docx", "txt", "md"] }]
  });
  if (result.canceled) return [];
  const added = [];
  for (const filePath of result.filePaths) {
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_PDF_BYTES) throw new Error(`${path.basename(filePath)} is larger than 20 MB.`);
    const buffer = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    let parsed;
    if (ext === ".pdf") parsed = await pdfParse(buffer);
    else if (ext === ".txt" || ext === ".md") parsed = { text: buffer.toString("utf8") };
    else parsed = { text: await officeParser.parseOfficeAsync(buffer) };
    const text = cleanText(parsed.text, MAX_TEXT_CHARS);
    if (!text.trim()) throw new Error(`${path.basename(filePath)} contains no extractable text. It may be a scanned PDF; OCR is not included in this version.`);
    const id = crypto.randomUUID();
    const doc = { id, name: path.basename(filePath), pages: parsed.numpages || 0, chars: text.length, text };
    documents.set(id, doc);
    added.push({ id, name: doc.name, pages: doc.pages, chars: doc.chars });
  }
  saveLibrary();
  return added;
});
ipcMain.handle("pdf:list", () => [...documents.values()].map(({id,name,pages,chars}) => ({id,name,pages,chars})));
ipcMain.handle("pdf:remove", (_event, id) => {
  const removed = documents.delete(cleanText(id, 100));
  saveLibrary();
  return { removed };
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function askGemini(key, system, user, maxTokens, model) {
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: { temperature: 0.35, maxOutputTokens: maxTokens, responseMimeType: "application/json" }
  });
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body
    });
    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      if (!text.trim()) throw new Error("Gemini returned an empty response. Please try again.");
      return text;
    }
    let detail = `Gemini API error ${res.status}`;
    try { const err = await res.json(); detail = err.error?.message || detail; } catch {}
    lastError = new Error(detail);
    // 503 = model overloaded / high demand, 429 = rate limited — both usually temporary on the free tier
    if ((res.status === 503 || res.status === 429) && attempt < 3) { await sleep(attempt * 2000); continue; }
    break;
  }
  throw lastError;
}
function parseAIJSON(raw) {
  const text = String(raw || "").trim().replace(/^```[a-zA-Z]*\s*/, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(text); } catch { throw new Error("The AI returned an unreadable response. Please try again."); }
}
async function askAI(system, user, maxTokens = 1200) {
  const key = readSecret();
  if (!key) throw new Error("Add your API key in Settings to use the AI Quest Master.");
  const { provider, model } = readProvider();
  if (!model || model === "undefined") throw new Error("No AI model is selected. Open Settings and pick a model, then try again.");
  if (provider === "gemini") return parseAIJSON(await askGemini(key, system, user, maxTokens, model));
  const client = new OpenAI({ apiKey: key });
  const response = await client.chat.completions.create({
    model,
    temperature: 0.35,
    max_tokens: maxTokens,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ]
  });
  return parseAIJSON(response.choices?.[0]?.message?.content || "");
}
ipcMain.handle("ai:generate-quest", async (_event, payload) => {
  const context = getDocContext(payload.docIds);
  const course = cleanText(payload.course, 30);
  const topic = cleanText(payload.topic, 300);
  return askAI(
    "You are a supportive RPG study quest master. Use ONLY the supplied course material. Do not invent facts. Return valid JSON with keys title, objective, estimatedMinutes (number), difficulty (Easy|Intermediate|Hard), steps (array of strings), successCriteria (array of strings), xp (10|15|20|25|30), sourceNote. Make a small actionable quest suitable for a beginner. Never shame the student.",
    `Course: ${course}\nTopic preference: ${topic || "Choose a foundational high-value topic from the material."}\nSource material:\n${context}`,
    1000
  );
});
ipcMain.handle("ai:generate-quiz", async (_event, payload) => {
  const context = getDocContext(payload.docIds);
  const course = cleanText(payload.course, 30);
  const topic = cleanText(payload.topic, 300);
  const count = Math.min(10, Math.max(3, Number(payload.count) || 5));
  return askAI(
    `You are an exam-preparation tutor. Create exactly ${count} questions based ONLY on the provided source. Every question is multiple choice with 4 options. Return JSON: {title, instructions, questions:[{id, question, options:[...], answer, explanation}]}. answer must be the exact text of one option. Include clear explanations. Do not add facts not in source.`,
    `Course: ${course}\nTopic: ${topic || "Mixed revision"}\nSource material:\n${context}`,
    2400
  );
});
ipcMain.handle("ai:grade-answer", async (_event, payload) => {
  const context = getDocContext(payload.docIds);
  return askAI(
    "You are a fair, encouraging university tutor. Grade the student's response using only the source material and supplied expected answer. Return JSON {score: number from 0 to 100, verdict: string, strengths: array, improvements: array, modelAnswer: string}. Be specific and do not overpraise.",
    `Source:\n${context}\nQuestion: ${cleanText(payload.question,2000)}\nExpected answer/marking guide: ${cleanText(payload.expected,2000)}\nStudent answer: ${cleanText(payload.answer,4000)}`,
    1000
  );
});
ipcMain.handle("ai:explain", async (_event, payload) => {
  const context = getDocContext(payload.docIds);
  return askAI(
    "You are a patient beginner-friendly tutor. Explain using only the supplied lecture source. Return JSON {title, simpleExplanation, analogy, keyPoints: array, workedExample, checkQuestion}. If the source lacks the answer, clearly say so.",
    `Course: ${cleanText(payload.course,30)}\nTopic/question: ${cleanText(payload.topic,1000)}\nSource:\n${context}`,
    1400
  );
});