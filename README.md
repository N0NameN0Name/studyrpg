# The Comeback Chronicles — Version 2 (AI Desktop RPG)

Souls-inspired study RPG for Windows, macOS and Linux, built with Electron + React + Vite.

## Features
- Four BRAC course kingdoms: CSE320, CSE220, CSE230, BIO101
- January 2027 exam boss calendar (exact times in app)
- PDF lecture import and local text extraction
- AI-generated study quests, quizzes, grading for short answers, and explanations
- OpenAI key verified and encrypted with Electron `safeStorage`
- AI calls run in Electron main process; API key is not exposed to the renderer
- Local campaign save using localStorage

## Requirements
- Node.js 20+
- npm
- An OpenAI API key with API access and billing/credits enabled

## Run
1. Extract this ZIP.
2. Open a terminal in this folder.
3. Install dependencies:

   ```bash
   npm install
   ```
4. Start the desktop app:

   ```bash
   npm start
   ```

Do not open `index.html` directly in a browser. The secure PDF and AI bridge requires Electron.

## Configure AI
1. In the app, open **Settings**.
2. Paste your OpenAI API key.
3. Choose **Verify & Save**.
4. The key is tested against the OpenAI API and encrypted using your operating system's secure storage.
5. Import PDFs in **Lecture Library**, select the source documents, then use **AI Quest Master**.

Model: `gpt-4o-mini`. API usage is billed separately by OpenAI. Check current API pricing and account limits before use.

## Build installers
```bash
npm run dist
```
Build on each target operating system for the most reliable installer. Output is placed in `release/`.

## Important data notes
- Campaign data is stored locally. This version does not include cloud sync or built-in campaign export/import.
- Imported PDF text is held in memory during the current app session. Re-import PDFs after restarting the app.
- PDF import supports text-based PDFs. Scanned PDFs require OCR, not included in this version.
- Imported text is sent to OpenAI only when you request AI generation, grading or explanation. Do not import confidential or restricted documents unless you are comfortable sending their extracted text to the API.
- AI-generated content can be wrong. Always compare explanations and answers against your lecture slides and instructor guidance.

## Security
- Never share your API key or paste it into source code.
- Key storage requires Electron `safeStorage` encryption support. If unavailable, the app refuses to save the key.
- Keep your API key private. Remove it from Settings if you no longer use the app.

## Current limitations
- No OCR for scanned PDFs.
- No persistent document library across restarts; re-import documents.
- No AI-powered automatic mastery unlocks.
- No automatic exam countdown notification.
- No automated test suite yet.

## New in 2.1
Fixes the dev launch, saves lectures between restarts, resets quests daily, and adds a full-screen focus battle, streaks and achievements.
