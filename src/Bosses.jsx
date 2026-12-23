import React, { useState } from "react";

const BLANK = { course: "", boss: "", date: "", time: "", topics: "" };
const when = (e) => new Date(`${e.date}T${e.time}`);
const sorted = (exams) => [...exams].sort((a, b) => when(a) - when(b));

function countdown(e) {
  const ms = when(e) - Date.now();
  if (ms < 0) return "Exam time passed";
  const days = Math.floor(ms / 86400000);
  return days ? `${days} day${days > 1 ? "s" : ""} left` : `${Math.ceil(ms / 3600000)} h left`;
}
const nice = (e) => when(e).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function NextBoss({ exams, onOpen }) {
  const next = sorted(exams).find((e) => when(e) > Date.now());
  return (
    <section className="panel next">
      <small>YOUR NEXT TRIAL</small>
      <h3>{next ? `${next.boss} · ${next.course}` : "No exam boss yet"}</h3>
      {next && <p>{nice(next)} · {countdown(next)}</p>}
      <button className="secondary" onClick={onOpen}>{next ? "VIEW BOSS BATTLES" : "ADD AN EXAM"}</button>
    </section>
  );
}

export function Bosses({ exams, onChange }) {
  const [form, setForm] = useState(BLANK);
  const field = (key, label, type = "text") => (
    <label className="examfield">
      {label}
      <input className="topic" type={type} value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );
  function save() {
    const exam = { ...form, id: form.id || Date.now(), boss: form.boss.trim() || "Exam Boss" };
    onChange([...exams.filter((e) => e.id !== exam.id), exam]);
    setForm(BLANK);
  }
  return (
    <div className="bosses">
      <section className="panel">
        <small>{form.id ? "EDIT BOSS" : "SUMMON A BOSS"}</small>
        {field("course", "Course")}
        {field("boss", "Boss name (optional)")}
        {field("date", "Exam date", "date")}
        {field("time", "Start time", "time")}
        {field("topics", "Topics or chapters")}
        <button disabled={!form.course.trim() || !form.date || !form.time} onClick={save}>Save exam</button>
        {form.id && <button className="secondary" onClick={() => setForm(BLANK)}>Cancel</button>}
      </section>
      {sorted(exams).map((e) => (
        <section className="panel boss" key={e.id}>
          <div className="grow">
            <small>{e.course} · {countdown(e)}</small>
            <h3>{e.boss}</h3>
            <p>{nice(e)}</p>
            {e.topics && <p>{e.topics}</p>}
          </div>
          <button className="secondary" onClick={() => setForm(e)}>Edit</button>
          <button className="remove" onClick={() => {
            onChange(exams.filter((x) => x.id !== e.id));
            if (form.id === e.id) setForm(BLANK);
          }}>Delete</button>
        </section>
      ))}
    </div>
  );
}
