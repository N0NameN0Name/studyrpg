# Master Build Prompt — The Comeback Chronicles V2 (API Mode)

Build a complete desktop application called **The Comeback Chronicles**, a Souls-inspired study RPG for a BRAC University student in Bangladesh.

## Platform
- Desktop app for Windows, macOS and Linux.
- Electron + React + TypeScript + Vite.
- Use Electron main process for all API calls and privileged file operations.
- Use contextBridge + preload IPC; `contextIsolation: true`, `nodeIntegration: false`.
- Never expose the OpenAI API key to renderer code.
- Store API keys using Electron `safeStorage`; refuse to store if encryption is unavailable.
- Use OpenAI API with a configurable model (default `gpt-4o-mini`).
- Include setup, development, packaging and troubleshooting instructions.

## Preserve starting save exactly
- Player: The Academic Warrior.
- Class: The Comeback Seeker.
- Level 1.
- Total XP 20.
- XP per level 100.
- Completed quest: CSE320 Focus Session, +20 XP, dated 2026-12-23.
- Do not reset or silently overwrite the starting state.
- Level formula: floor(totalXP / 100) + 1.
- Current-level XP: totalXP modulo 100.

## Courses
- CSE320: Analog Transmission, Multiplexing, Error Detection and Correction, Multiple Access.
- CSE220: user-editable theory, laboratory and problem-solving topics.
- CSE230: user-editable programming logic, tracing and coding topics.
- BIO101: user-editable concepts, definitions, diagrams and recall topics.

## Exact exam schedule (Bangladesh local time)
- 7 January 2027, Thursday: CSE320, 2:00 PM–4:00 PM.
- 8 January 2027, Friday: CSE220, 2:00 PM–4:00 PM.
- 10 January 2027, Sunday: CSE230, 8:30 AM–10:30 AM.
- 12 January 2027, Tuesday: BIO101, 11:00 AM–1:00 PM.

## PDF lecture library
- Import PDF files through Electron's native file picker.
- Extract text locally and show file name, page count and extracted character count.
- Allow selecting multiple sources per AI request.
- Clearly report scanned/image-only PDFs that need OCR.
- Limit file size and extracted text length.
- Do not upload a PDF automatically. Send extracted text only when the user explicitly triggers an AI action.
- Explain that imported source text is transmitted to the AI provider for the requested operation.

## AI Quest Master
Implement these AI features using selected source material:
1. Generate a short actionable study quest.
2. Generate a 3–10 question exam-style quiz.
3. Explain a topic in beginner-friendly language.
4. Grade short answers against a source-grounded marking guide.
5. Provide worked examples and explanations.
Use JSON structured output, validate responses, handle network/API errors, show loading and retry states, and cite the source document names in UI. Tell the student when the source does not contain enough information rather than inventing facts.

## XP system
- 25-minute focus session: 20 XP.
- Understand/explain a topic: 25 XP.
- Solve three practice questions: 25 XP.
- Closed-book recall: 15 XP.
- Revision: 15 XP.
- No XP penalties for missed days.
- Prevent duplicate daily repeatable quest claims.
- Maintain activity history and optional undo.

## Timer
- 25-minute focus and 5-minute rest.
- Pause, resume and reset.
- Timer completion must not automatically grant XP; user confirms completion.

## Visual style
Original Souls-like gothic fantasy aesthetic: charcoal, ash, muted burgundy, antique gold, ember accents, restrained ornament, legible typography. Do not copy Dark Souls trademarks, characters, exact UI or protected artwork.

## Main screens
Sanctuary, Quest Board, Lecture Library, AI Quest Master, Four Kingdoms, Boss Calendar, Chronicle, Settings, Backup/Restore.

## Persistence
- Local-first database or robust local save.
- Persist XP, history, quests, topics, notes and achievements across restarts.
- Add migration from V1 local save and validate migration.
- Provide JSON backup export/import.
- Keep API key separate from campaign save.
- Avoid losing user progress on app update.

## Security and privacy
- Never embed API keys in renderer, source control, logs or crash reports.
- Use secure storage and main-process requests.
- Explain that lecture text is sent to OpenAI only after explicit AI action.
- Add request-size limits and safe error handling.
- Do not store raw API key in localStorage or JSON save.
- Make key removal available.

## Acceptance tests
- First launch shows exactly Level 1, 20 XP, and completed CSE320 Focus Session.
- Adding a 25 XP quest gives 45 total XP.
- 100 total XP shows Level 2 and 0/100 progress.
- Restart preserves user progress.
- PDF import and text extraction work for text-based PDFs.
- AI key is not readable from renderer JavaScript or localStorage.
- Invalid key gives a clear error.
- AI quest/quiz/explanation uses only selected source text.
- The four exam dates and times match exactly.
- Timer completion never auto-awards XP.
- Reset requires confirmation.

Deliver the actual source code and desktop installers/build scripts. Mark any incomplete features honestly.
