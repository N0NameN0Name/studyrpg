const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("chronicles", {
  loadGame: () => ipcRenderer.invoke("game:load"),
  saveGame: (data) => ipcRenderer.invoke("game:save", data),
  setFocus: (on) => ipcRenderer.invoke("focus:set", on),
  getApiStatus: () => ipcRenderer.invoke("api:status"),
  saveApiKey: (key, provider, model) => ipcRenderer.invoke("api:save-key", key, provider, model),
  setApiModel: (provider, model) => ipcRenderer.invoke("api:set-model", provider, model),
  removeApiKey: () => ipcRenderer.invoke("api:remove-key"),
  importPdf: () => ipcRenderer.invoke("pdf:import"),
  listDocuments: () => ipcRenderer.invoke("pdf:list"),
  removeDocument: (id) => ipcRenderer.invoke("pdf:remove", id),
  generateQuest: (payload) => ipcRenderer.invoke("ai:generate-quest", payload),
  generateQuiz: (payload) => ipcRenderer.invoke("ai:generate-quiz", payload),
  gradeAnswer: (payload) => ipcRenderer.invoke("ai:grade-answer", payload),
  explainTopic: (payload) => ipcRenderer.invoke("ai:explain", payload),
  explain: (payload) => ipcRenderer.invoke("ai:explain", payload)
});