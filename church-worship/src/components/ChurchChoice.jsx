import { useContent } from "../store/useContent";
import { TRADITIONS } from "../lib/tradition";

/**
 * Asked once, right after the opening screen, before anything else: which
 * church is this? Catholic keeps the Mass and the Lectionary; Methodist,
 * Presbyterian and other Protestant churches get the almanac instead.
 * Changed later from the church switch in the top bar, or under Services.
 */
export default function ChurchChoice() {
  const tradition = useContent((s) => s.tradition);
  const setTradition = useContent((s) => s.setTradition);
  if (tradition) return null;
  return (
    <div className="church-choice" role="dialog" aria-modal="true" aria-labelledby="church-choice-title">
      <div className="church-choice-inner">
        <img
          className="church-choice-mark"
          src={`${import.meta.env.BASE_URL}icon-192.png`}
          alt=""
        />
        <h1 id="church-choice-title">Which church are you?</h1>
        <p className="muted">
          Ambo sets itself up to match. You can change this any time from the
          top bar.
        </p>
        <div className="tradition-choices">
          {Object.entries(TRADITIONS).map(([id, t]) => (
            <button
              key={id}
              className="btn btn-xl tradition-choice"
              onClick={() => setTradition(id)}
            >
              <strong>{t.label}</strong>
              <span className="muted small">{t.blurb}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The current church, in the top bar: one click to change it. */
export function ChurchSwitch() {
  const tradition = useContent((s) => s.tradition) ?? "catholic";
  const setTradition = useContent((s) => s.setTradition);
  return (
    <select
      className="church-switch"
      value={tradition}
      onChange={(e) => setTradition(e.target.value)}
      aria-label="Church"
      title="Which church this is"
    >
      {Object.entries(TRADITIONS).map(([id, t]) => (
        <option key={id} value={id}>
          {t.label}
        </option>
      ))}
    </select>
  );
}
