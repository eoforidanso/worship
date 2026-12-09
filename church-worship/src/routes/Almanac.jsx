import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useContent } from "../store/useContent";
import {
  useTradition,
  almanacName,
  parseReadings,
  readingsToText,
  parseAlmanac,
  buildAlmanacService,
} from "../lib/tradition";
import { BIBLES, preferredBible } from "../lib/bible";

const longDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/**
 * The church's almanac: the readings for each Sunday or day, entered once by
 * the congregation (typed, or pasted for a whole year) and kept on this computer.
 */
export default function Almanac() {
  const tradition = useTradition();
  const planDate = useContent((s) => s.plan.date);
  const almanac = useContent((s) => s.almanac);
  const setDay = useContent((s) => s.setAlmanacDay);
  const removeDay = useContent((s) => s.removeAlmanacDay);
  const merge = useContent((s) => s.mergeAlmanac);
  const navigate = useNavigate();

  const [date, setDate] = useState(planDate);
  const entry = almanac[date];
  const [name, setName] = useState(entry?.name ?? "");
  const [text, setText] = useState(readingsToText(entry?.readings));
  const [bulk, setBulk] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = (d) => {
    setDate(d);
    const e = useContent.getState().almanac[d];
    setName(e?.name ?? "");
    setText(readingsToText(e?.readings));
    setMsg("");
  };
  const readings = parseReadings(text);
  const save = () => {
    if (!readings.length) {
      setMsg("Enter at least one reading.");
      return false;
    }
    setDay(date, { name: name.trim(), colour: "", readings });
    setMsg("Saved.");
    return true;
  };
  const build = async () => {
    if (!save()) return;
    setBusy(true);
    setMsg("Fetching the readings…");
    try {
      const st = useContent.getState();
      if (st.plan.date !== date) st.setPlanDate(date);
      const out = await buildAlmanacService(date);
      setMsg(`Added ${out.items.length} readings to the service.`);
      navigate("/live");
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };
  const importBulk = () => {
    const { days, skipped } = parseAlmanac(bulk);
    merge(days);
    setMsg(
      `Imported ${Object.keys(days).length} days` +
        (skipped.length
          ? `; ${skipped.length} lines skipped (check the format)`
          : "") +
        ".",
    );
    if (Object.keys(days).length) setBulk("");
  };
  const dates = Object.keys(almanac).sort();

  return (
    <div className="page almanac">
      <h2>{almanacName(tradition)}</h2>
      <p className="muted">
        Enter the readings from your church’s almanac once; Ambo fetches the
        text in the {BIBLES[preferredBible()].label} and builds the slides. They
        are kept on this computer.
      </p>

      <section className="card">
        <div className="row">
          <label className="field">
            <span>Date</span>
            <input
              type="date"
              value={date ?? ""}
              onChange={(e) => pick(e.target.value)}
            />
          </label>
          <label className="field grow">
            <span>Sunday or occasion</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Second Sunday of Advent"
            />
          </label>
        </div>
        <label className="field">
          <span>Readings — one per line, or separated by semicolons</span>
          <textarea
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              "First Lesson: Isaiah 9:2-7\nPsalm: Psalm 96\nSecond Lesson: Titus 2:11-14\nGospel: Luke 2:1-14"
            }
          />
        </label>
        <div className="row">
          <button
            className="btn btn-gold"
            onClick={build}
            disabled={busy || !date}
          >
            Build this day’s readings
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>
            Save
          </button>
          {entry && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                removeDay(date);
                setName("");
                setText("");
              }}
            >
              Remove
            </button>
          )}
          <span className="muted small">{msg}</span>
        </div>
        {date && <p className="muted small">{longDate(date)}</p>}
      </section>

      <section className="card">
        <h3>Paste a whole year</h3>
        <p className="muted small">
          One line per day:{" "}
          <code>
            2026-12-13 | Third Sunday of Advent | Isaiah 35:1-10; Luke 1:46-55;
            James 5:7-10; Matthew 11:2-11
          </code>
        </p>
        <textarea
          rows={5}
          value={bulk}
          onChange={(e) => setBulk(e.target.value)}
        />
        <div className="row">
          <button
            className="btn btn-primary"
            onClick={importBulk}
            disabled={!bulk.trim()}
          >
            Import
          </button>
        </div>
      </section>

      <section className="card">
        <h3>Entered so far ({dates.length})</h3>
        {dates.length === 0 && <p className="muted small">Nothing yet.</p>}
        <ul className="almanac-list">
          {dates.map((d) => (
            <li key={d}>
              <button className="link" onClick={() => pick(d)}>
                {d}
              </button>{" "}
              {almanac[d].name} —{" "}
              {almanac[d].readings.map((r) => r.citation).join("; ")}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
