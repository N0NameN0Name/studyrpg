import React, { useEffect, useState } from "react";

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => dayKey(new Date());

export function streakOf(history) {
  const days = new Set(history.map((h) => h.date));
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export const achievements = (s) => [
  ["First Blood", s.history.length >= 1],
  ["On Fire: 3 day streak", streakOf(s.history) >= 3],
  ["Grinder: 10 wins", s.history.length >= 10],
  ["Level 5 Scholar", s.xp >= 400],
];

export function FocusMode({ course, onWin, onClose }) {
  const [minutes, setMinutes] = useState(15);
  const [end, setEnd] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [recall, setRecall] = useState("");
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : minutes * 60;
  const over = end > 0 && left === 0;

  useEffect(() => {
    if (!end) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [end]);

  const lock = (on) => window.chronicles?.setFocus?.(on);
  useEffect(() => () => { lock(false); }, []);

  function start() { setNow(Date.now()); setEnd(Date.now() + minutes * 60000); lock(true); }
  function claim() {
    const base = Math.round(minutes * 0.8);
    onWin(Math.random() < 0.25 ? base * 2 : base); // 1 in 4: double loot
    onClose();
  }

  return (
    <div className="focus">
      <small>{course || "STUDY"} BOSS</small>
      <b>{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</b>
      <progress max={minutes * 60} value={left} />
      {!end && (
        <>
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {[10, 15, 25].map((m) => <option key={m} value={m}>{m} minutes</option>)}
          </select>
          <button onClick={start}>Start battle</button>
        </>
      )}
      {over && (
        <>
          <p>Final blow: without looking, explain one thing you learned.</p>
          <textarea value={recall} onChange={(e) => setRecall(e.target.value)} />
          <button disabled={recall.trim().length < 20} onClick={claim}>Claim loot</button>
        </>
      )}
      <button className="secondary" onClick={onClose}>{end ? "Emergency exit (no XP)" : "Back"}</button>
    </div>
  );
}
