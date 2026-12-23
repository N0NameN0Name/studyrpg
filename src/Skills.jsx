import React, { useState } from "react";

const TIERS = [
  [100, "Grandmaster of the Flame"],
  [90, "Lord of Knowledge"],
  [75, "Rune Knight"],
  [60, "Adept Scholar"],
  [1, "Ashen Apprentice"],
  [0, "Undiscovered"],
];
const titleFor = (score) => TIERS.find(([min]) => score >= min)[1];

export function Quiz({ quiz, onScore }) {
  const [picked, setPicked] = useState({});
  const [score, setScore] = useState(null);
  const qs = quiz.questions || [];
  function submit() {
    const right = qs.filter((q, i) => picked[i] === q.answer).length;
    const result = Math.round((right / qs.length) * 100);
    setScore(result);
    onScore(result);
  }
  return (
    <section className="panel result">
      <small>EXAM TRIAL</small>
      <h3>{quiz.title}</h3>
      {qs.map((q, i) => (
        <div className="question" key={i}>
          <b>{i + 1}. {q.question}</b>
          {(q.options || []).map((o) => (
            <label className="option" key={o}>
              <input type="radio" name={"q" + i} disabled={score !== null} checked={picked[i] === o}
                onChange={() => setPicked((p) => ({ ...p, [i]: o }))} />{o}
            </label>
          ))}
          {score !== null && (
            <div className="feedback">
              <b>{picked[i] === q.answer ? "Correct" : "Answer: " + q.answer}</b>
              <p>{q.explanation}</p>
            </div>
          )}
        </div>
      ))}
      {score === null
        ? <button disabled={!qs.length || Object.keys(picked).length < qs.length} onClick={submit}>Submit quiz</button>
        : <h3>{score}% · {titleFor(score)}</h3>}
    </section>
  );
}

export function ExplainReward({ onReward }) {
  const [text, setText] = useState("");
  const [claimed, setClaimed] = useState(false);
  if (claimed) return <p>Reward claimed.</p>;
  return (
    <div className="question">
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Answer in your own words (30+ characters)" />
      <button disabled={text.trim().length < 30} onClick={() => { setClaimed(true); onReward(); }}>Claim 10 XP</button>
    </div>
  );
}

export function SkillTree({ docs, mastery }) {
  if (!docs.length) return <p className="intro">Import a lecture to grow your first skill.</p>;
  return (
    <section className="panel">
      <small>YOUR SKILLS</small>
      {docs.map((d) => {
        const best = mastery[d.name] || 0;
        const next = [...TIERS].reverse().find(([min]) => min > best);
        return (
          <div className="skill" key={d.id}>
            <b>{d.name}</b>
            <strong>{titleFor(best)}</strong>
            <div className="progress"><i style={{ width: best + "%" }} /></div>
            <small>Best {best}%{next ? ` · ${next[1]} at ${next[0]}%` : " · mastered"}</small>
          </div>
        );
      })}
    </section>
  );
}
