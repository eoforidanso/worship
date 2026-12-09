import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useContent } from "../store/useContent";
import { useLive, useCue } from "../store/useLive";
import { exportBundle, importBundle } from "../lib/bundle";
import { starterSongs } from "../data/hymns";
import { DRAG_SONG } from "../lib/dragTypes";
import { TRADITIONS } from "../lib/tradition";
import {
  useSongbook,
  songbookMatches,
  clearSongbook,
  isChorus,
} from "../lib/songbook";

// A thousand rows is slow to draw and no use to read: show the first few and
// let the search do the finding.
const SHOW_MAX = 150;

const starterIds = starterSongs().map((x) => x.id);

/**
 * Services and the song library.
 *
 * One service is open at a time; the rest are kept here whole, so last week
 * is a click away and this week can start as a copy of it. The library holds
 * songs (and anything else reused week to week) so they're typed once.
 */
export default function Library() {
  return (
    <div className="library">
      <Parish />
      <Services />
      <Songs />
    </div>
  );
}

/** The parish's name and logo — set once, used on title slides and the Logo key. */
function Parish() {
  const parish = useContent((s) => s.parish);
  const tradition = useContent((s) => s.tradition);
  const setTradition = useContent((s) => s.setTradition);
  const logoUrl = useContent((s) => s.logoUrl);
  const { setParish, setLogo } = useContent();
  const fileRef = useRef(null);
  const pickLogo = async (file) => {
    if (!file?.type.startsWith("image/")) return;
    const { storePicture } = await import("../lib/importer");
    const id = await storePicture(file, file.name, ["logo"]);
    const { urlFor } = await import("../lib/mediaStore");
    setLogo(urlFor(id), id);
  };
  return (
    <section className="parish-card">
      {logoUrl ? (
        <img src={logoUrl} alt="Parish logo" />
      ) : (
        <span className="parish-logo-empty">Logo</span>
      )}
      <div className="parish-fields">
        <input
          className="notice-title"
          placeholder="Parish name — e.g. St. Peter’s Catholic Church, Kumasi"
          value={parish?.name ?? ""}
          onChange={(e) => setParish({ name: e.target.value })}
        />
        <input
          placeholder="Mass times — e.g. Sunday 8:00 and 10:30"
          value={parish?.massTimes ?? ""}
          onChange={(e) =>
            setParish({ massTimes: e.target.value, setUp: true })
          }
        />
        <label className="row">
          <span className="muted small">Church</span>
          <select
            value={tradition ?? "catholic"}
            onChange={(e) => setTradition(e.target.value)}
          >
            {Object.entries(TRADITIONS).map(([id, t]) => (
              <option key={id} value={id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <button
            className="btn btn-sm"
            onClick={() => fileRef.current?.click()}
          >
            {logoUrl ? "Change logo" : "Choose logo"}
          </button>
          {logoUrl && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setLogo(null, null)}
            >
              Remove
            </button>
          )}
          <span className="muted small">
            The name heads each Mass title slide; the logo is what <kbd>L</kbd>{" "}
            shows.
          </span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              pickLogo(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </div>
      </div>
    </section>
  );
}

function Services() {
  const plan = useContent((s) => s.plan);
  const services = useContent((s) => s.services);
  const { saveService, openService, newService, deleteService } = useContent();
  const liveItemId = useLive((s) => s.itemId);
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [note, setNote] = useState("");

  const others = services
    .filter((p) => p.id !== plan.id)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

  // Swapping services while something is on screen would leave the projector
  // showing an item the operator can no longer see. Ask first.
  const guard = () =>
    !liveItemId ||
    window.confirm(
      "Something is on screen. Switching services will clear the projector. Continue?",
    );

  const switchTo = (fn) => {
    if (!guard()) return;
    if (liveItemId) useLive.getState().push({ itemId: null, slideIndex: 0 });
    useCue.getState().cue(null);
    fn();
    navigate("/live");
  };

  const doExport = async (scope) => {
    setNote("Preparing file…");
    try {
      saveService();
      const r = await exportBundle(scope);
      setNote(
        `Exported ${r.services} service${r.services === 1 ? "" : "s"}` +
          (r.media
            ? ` with ${r.media} media file${r.media === 1 ? "" : "s"}`
            : "") +
          ".",
      );
    } catch (err) {
      setNote(`Export failed: ${err.message}`);
    }
  };

  const doImport = async (file) => {
    if (!file) return;
    setNote(`Importing ${file.name}…`);
    try {
      const r = await importBundle(file);
      setNote(
        `Imported ${r.services.length ? r.services.join(", ") : "no services"}` +
          (r.songs
            ? `, ${r.songs} library item${r.songs === 1 ? "" : "s"}`
            : "") +
          (r.media
            ? `, ${r.media} media file${r.media === 1 ? "" : "s"}`
            : "") +
          ". Open it from the list below.",
      );
    } catch (err) {
      setNote(`Import failed: ${err.message}`);
    }
  };

  return (
    <section className="lib-col">
      <div className="row between">
        <h3>Services</h3>
        <div className="row">
          <button
            className="btn btn-ghost"
            onClick={() => switchTo(() => newService(plan.id))}
          >
            New from this one
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => switchTo(() => newService())}
          >
            + Blank
          </button>
        </div>
      </div>

      <div className="svc-card open">
        <div className="svc-main">
          <span className="badge live-badge">Open</span>
          <strong>{plan.title}</strong>
          <span className="muted small">
            {formatDate(plan.date)} · {plan.items.length} item
            {plan.items.length === 1 ? "" : "s"}
          </span>
        </div>
        <button
          className="btn"
          onClick={() => {
            saveService();
            setNote("Saved.");
          }}
        >
          Save
        </button>
      </div>

      <ul className="svc-list">
        {others.map((p) => (
          <li key={p.id} className="svc-card">
            <button
              className="svc-main"
              onClick={() => switchTo(() => openService(p.id))}
              title="Open this service"
            >
              <strong>{p.title}</strong>
              <span className="muted small">
                {formatDate(p.date)} · {p.items.length} item
                {p.items.length === 1 ? "" : "s"}
              </span>
              <span className="muted small svc-items">
                {p.items.map((it) => it.title).join(" · ")}
              </span>
            </button>
            <span className="svc-actions">
              <button
                className="icon-btn"
                title="New service from this one"
                onClick={() => switchTo(() => newService(p.id))}
              >
                ⧉
              </button>
              <button
                className="icon-btn danger"
                title="Delete"
                onClick={() =>
                  window.confirm(
                    `Delete “${p.title}” (${formatDate(p.date)})?`,
                  ) && deleteService(p.id)
                }
              >
                ×
              </button>
            </span>
          </li>
        ))}
      </ul>
      {others.length === 0 && (
        <p className="empty">
          No other services yet. Save this one, then start next week's from it.
        </p>
      )}

      <div className="lib-io">
        <h3>Files</h3>
        <p className="muted small">
          The plan lives in this browser only. Export to carry a service to the
          projection laptop, or to keep a backup before Sunday. Media goes
          inside the file.
        </p>
        <div className="row">
          <button className="btn" onClick={() => doExport("service")}>
            Export this service
          </button>
          <button className="btn" onClick={() => doExport("all")}>
            Back up everything
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Import…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              doImport(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {note && <p className="muted small">{note}</p>}
      </div>
    </section>
  );
}

function Songs() {
  const songs = useContent((s) => s.songs);
  const { addFromLibrary, removeFromLibrary, restoreStarterHymns } =
    useContent();
  const missingStarters = useContent((s) => {
    const have = new Set(s.songs.map((x) => x.id));
    return starterIds.filter((id) => !have.has(id)).length;
  });
  const cue = useCue((s) => s.cue);
  const cuedId = useCue((s) => s.itemId);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const book = useSongbook((s) => s.songs);
  const bookSource = useSongbook((s) => s.source);
  const chorusAfterVerse = useContent((s) => s.chorusAfterVerse);
  const setChorusAfterVerse = useContent((s) => s.setChorusAfterVerse);

  // The parish's own library first-class; the imported songbook alongside. A
  // songbook song the parish has saved its own copy of (☆) shows once, as theirs.
  const all = useMemo(() => {
    const own = new Set(songs.map((x) => x.id));
    return [...songs, ...book.filter((x) => !own.has(x.id))].sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { numeric: true }),
    );
  }, [songs, book]);

  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return all;
    return all.filter((x) =>
      x.songbook && !x.savedAt
        ? songbookMatches(x.id, needle)
        : x.title.toLowerCase().includes(needle) ||
          (x.subtitle ?? "").toLowerCase().includes(needle) ||
          (x.notes ?? "").toLowerCase().includes(needle) || // "Christmas", "Our Lady", "Eucharist"…
          x.slides.some((sl) => sl.body.toLowerCase().includes(needle)),
    );
  }, [all, q]);
  const shown = matches.slice(0, SHOW_MAX);

  // --- bringing songs over from Worship Studio ---
  const wsRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [imported, setImported] = useState("");
  const importWs = async (file) => {
    if (!file) return;
    setImported("");
    setBusy("Opening…");
    try {
      const { importFromWorshipStudio } =
        await import("../lib/worshipStudioImport");
      const r = await importFromWorshipStudio(file, setBusy);
      const bits = [];
      if (r.songs)
        bits.push(
          r.songs.added
            ? `${r.songs.added} song${r.songs.added === 1 ? "" : "s"} added` +
                (r.songs.updated ? `, ${r.songs.updated} updated` : "")
            : `${r.songs.updated} songs already here — refreshed`,
        );
      if (r.pictures)
        bits.push(
          `${r.pictures} Day Borns picture${r.pictures === 1 ? "" : "s"} saved to Media`,
        );
      setImported(`${bits.join("; ") || "Nothing new to bring in"}.`);
    } catch (err) {
      setImported(`Import failed: ${err.message}`);
    } finally {
      setBusy("");
    }
  };

  // Say where the song went: the plan is in the rail, and a silent add looks like no add.
  const [added, setAdded] = useState(null); // { libId, message }
  const addedTimer = useRef(null);
  const add = (id) => {
    const itemId = addFromLibrary(id, cuedId);
    if (!itemId) return;
    cue(itemId);
    const items = useContent.getState().plan.items;
    const i = items.findIndex((it) => it.id === itemId);
    const it = items[i];
    const message = it.lectionary?.slot
      ? `Added as the ${it.subtitle}.`
      : i > 0
        ? `Added after “${items[i - 1].title}”.`
        : "Added at the start of the service.";
    setAdded({ libId: id, message });
    clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAdded(null), 4000);
  };

  return (
    <section className="lib-col">
      <div className="row between">
        <h3>Library</h3>
        <span className="muted small">
          {all.length} item{all.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="songbook-bar">
        <div className="row">
          <button
            className="btn btn-sm"
            disabled={!!busy}
            onClick={() => wsRef.current?.click()}
            title="Choose the Worship Studio Source zip, or its song-library.js"
          >
            {busy ? "Importing…" : "Import from Worship Studio…"}
          </button>
          {book.length > 0 && (
            <label
              className="check small"
              title="Songbook songs hold the chorus once. With this on, a song is added to the service with its chorus after every verse, so Next is all you need."
            >
              <input
                type="checkbox"
                checked={!!chorusAfterVerse}
                onChange={(e) => setChorusAfterVerse(e.target.checked)}
              />{" "}
              Chorus after each verse
            </label>
          )}
          <input
            ref={wsRef}
            type="file"
            accept=".zip,.js,.json,application/zip"
            hidden
            onChange={(e) => {
              importWs(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <p className="muted small" role="status">
          {busy ||
            imported ||
            (book.length
              ? `Songbook: ${book.length} songs from ${bookSource || "Worship Studio"}, kept on this computer only.`
              : "Bring the parish’s songs over: choose the Worship Studio Source zip. They stay on this computer.")}
          {book.length > 0 && !busy && (
            <>
              {" "}
              <button
                className="link-btn"
                onClick={() =>
                  window.confirm(
                    `Remove all ${book.length} songbook songs from this computer? Songs already in a service, and your own library, are kept.`,
                  ) && clearSongbook().then(() => setImported(""))
                }
              >
                Remove songbook
              </button>
            </>
          )}
        </p>
      </div>
      <input
        className="search"
        placeholder="Search titles, lyrics or a season — Christmas, Lent, Our Lady…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <ul className="song-list">
        {shown.map((x) => (
          <li
            key={x.id}
            className="svc-card draggable"
            draggable
            title="Drag into the service plan, or press + Add to service"
            onDragStart={(e) => {
              e.dataTransfer.setData(DRAG_SONG, x.id);
              e.dataTransfer.effectAllowed = "copy";
            }}
          >
            <button
              className="svc-main"
              onClick={() => setOpen(open === x.id ? null : x.id)}
            >
              <strong>{x.title}</strong>
              <span className="muted small">
                {[
                  x.subtitle,
                  x.songbook && !x.savedAt && "Songbook",
                  `${x.slides.length} slide${x.slides.length === 1 ? "" : "s"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {open === x.id && (
                <span className="song-preview">
                  {x.slides.map((sl) => (
                    <span key={sl.id}>
                      {sl.label && (
                        <em className={isChorus(sl) ? "chorus" : undefined}>
                          {sl.label}
                        </em>
                      )}
                      {sl.body}
                    </span>
                  ))}
                </span>
              )}
            </button>
            <span className="svc-actions">
              <button
                className={`btn btn-sm${added?.libId === x.id ? " btn-primary" : ""}`}
                onClick={() => add(x.id)}
                title={
                  cuedId
                    ? "Goes after the selected item in the plan"
                    : "Goes at the end of the plan"
                }
              >
                {added?.libId === x.id ? "✓ Added" : "+ Add to service"}
              </button>
              {(!x.songbook || x.savedAt) && (
                <button
                  className="icon-btn danger"
                  title="Remove from library"
                  onClick={() =>
                    window.confirm(`Remove “${x.title}” from the library?`) &&
                    removeFromLibrary(x.id)
                  }
                >
                  ×
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {matches.length > shown.length && (
        <p className="muted small">
          Showing the first {shown.length} of {matches.length}. Type a title, a
          hymn number or a line of the words to find the rest.
        </p>
      )}
      {missingStarters > 0 && (
        <button className="btn btn-ghost btn-sm" onClick={restoreStarterHymns}>
          Restore {missingStarters} starter hymn
          {missingStarters === 1 ? "" : "s"}
        </button>
      )}
      {added && (
        <p className="added-note small">
          {added.message} Select an item in the plan first to choose where songs
          go.
        </p>
      )}
      {all.length === 0 && (
        <p className="empty">
          Nothing saved yet. Press ☆ on any item in the service plan to keep it
          here for next time.
        </p>
      )}
      {all.length > 0 && shown.length === 0 && (
        <p className="empty">
          No hymn matches “{q}”. Try a word from the first line or the title —
          or build it in Compose and press ☆ to keep it here.
        </p>
      )}
    </section>
  );
}

function formatDate(iso) {
  if (!iso) return "No date";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
