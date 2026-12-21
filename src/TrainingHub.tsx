import { useEffect, useRef, useState } from "react";
import { api, type Translate } from "./client";
import { Plans, type Plan, type Exercise } from "./Plans";
import {
  active,
  pending,
  acknowledged,
  completed,
  findPrevious,
  movement,
  persist,
  stats,
  valid,
  type Draft,
  type Result,
  type Movement,
  type Entry,
} from "./workout";

const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
function unit(mode: string, t: Translate) {
  switch (mode) {
    case "body":
      return t("Lichaamsgewicht", "Bodyweight");
    case "each":
      return t("kg per halter", "kg per dumbbell");
    case "assisted":
      return t("kg hulp", "kg assistance");
    case "added":
      return t("kg extra", "kg added");
    default:
      return "kg";
  }
}
function summary(row: Result, t: Translate) {
  const { count, volume } = stats(row.items);
  return (
    <>
      <strong>{row.name}</strong>
      <p>
        {new Date(row.started_at).toLocaleDateString()} ·{" "}
        {clock(
          Math.floor(
            (Date.parse(row.finished_at) - Date.parse(row.started_at)) / 1000,
          ),
        )}{" "}
        min · {count} sets · {volume} kg
      </p>
      <small>
        {t(
          "Volume telt beide halters en extra gewicht. Lichaamsgewicht en hulp tellen niet mee.",
          "Volume counts both dumbbells and added load, excluding bodyweight and assistance.",
        )}
      </small>
      {row.items.map((item, i) => (
        <div key={i} className="mt-3">
          <strong>{item.name}</strong>
          <p>
            {item.sets
              .map(
                (s) =>
                  (item.mode === "body"
                    ? ""
                    : s.kg + " " + unit(item.mode, t) + " × ") + s.reps,
              )
              .join(" · ")}
          </p>
        </div>
      ))}
    </>
  );
}
type Props = { owner: string; t: Translate };
export function TrainingHub({ owner, t }: Props) {
  const [draft, setDraft] = useState<Draft>();
  const [ready, loaded] = useState(false),
    [error, fail] = useState(false);
  const [history, historySet] = useState<Result[]>([]);
  const [local, queue] = useState<Result[]>([]);
  const [status, setStatus] = useState("loading");
  const [review, view] = useState<Result>();
  const [list, browse] = useState(false);
  const [attempt, retry] = useState(0);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    active
      .get(owner)
      .then((d) => {
        if (live) {
          setDraft(d);
          loaded(true);
        }
      })
      .catch(() => fail(true));
    return () => {
      live = false;
    };
  }, [owner]);
  useEffect(() => {
    let live = true,
      busy = false;
    async function sync() {
      if (!live || busy) return;
      busy = true;
      try {
        const rows = await pending(owner);
        if (!live) return;
        queue(rows);
        if (!navigator.onLine) {
          setStatus("offline");
          return;
        }
        setStatus("loading");
        for (const row of rows) {
          const { error } = await api()
            .from("workout_sessions")
            .upsert(row, { onConflict: "owner_id,id", ignoreDuplicates: true });
          if (error) throw error;
          await acknowledged(row);
          if (!live) return;
        }
        const result: Result[] = [];
        for (let offset = 0; ; offset += 100) {
          const { data, error } = await api()
            .from("workout_sessions")
            .select("*")
            .eq("owner_id", owner)
            .order("finished_at", { ascending: false })
            .order("id")
            .range(offset, offset + 99);
          if (error) throw error;
          if (!live) return;
          result.push(...data);
          if (data.length < 100) break;
        }
        historySet(result);
        queue([]);
        setStatus("ok");
      } catch {
        if (live) setStatus("error");
      } finally {
        busy = false;
      }
    }
    void sync();
    const reconnect = () => void sync();
    const timer = setInterval(() => {
      if (navigator.onLine)
        void pending(owner)
          .then((rows) => {
            if (rows.length) reconnect();
          })
          .catch(() => {});
    }, 30000);
    window.addEventListener("online", reconnect);
    window.addEventListener("focus", reconnect);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("focus", reconnect);
    };
  }, [owner, attempt]);
  const past = [
    ...local,
    ...history.filter((h) => !local.some((l) => l.id === h.id)),
  ].sort((a, b) => b.finished_at.localeCompare(a.finished_at));
  async function start(library: Exercise[], plan?: Plan, repeat = false) {
    const available = library.filter((e) => !e.archived);
    const items: Movement[] = [];
    const source = repeat ? past[0].items : (plan?.items ?? []);
    for (const target of source) {
      const ex = available.find((e) => e.id === target.exercise_id);
      if (!ex) {
        alert(
          t(
            "Herstel eerst de gearchiveerde oefening.",
            "Restore the archived exercise first.",
          ),
        );
        return;
      }
      const m = movement(
        ex,
        past,
        "target_sets" in target ? target : undefined,
      );
      if ("sets" in target && target.mode === ex.weight_mode)
        m.sets = target.sets.map((s) => ({
          kg: String(s.kg),
          reps: String(s.reps),
          done: false,
        }));
      items.push(m);
    }
    const next: Draft = {
      revision: 0,
      owner,
      id: crypto.randomUUID(),
      started: Date.now(),
      until: 0,
      index: 0,
      library: available,
      items,
      name:
        plan?.name ??
        (repeat ? past[0].name : t("Vrije training", "Free workout")),
    };
    setSaving(true);
    try {
      await persist(undefined, next);
      setDraft(next);
      window.scrollTo(0, 0);
    } catch {
      fail(true);
    } finally {
      setSaving(false);
    }
  }
  if (error)
    return (
      <p role="alert">
        {t(
          "Lokale opslag niet beschikbaar of al een training actief. Herlaad de pagina.",
          "Local storage unavailable or workout already active. Reload the page.",
        )}
      </p>
    );
  if (!ready) return <p>…</p>;
  if (draft)
    return (
      <Recorder
        key={draft.id}
        initial={draft}
        history={past}
        t={t}
        close={(row) => {
          if (row) {
            queue((old) => [row, ...old]);
            view(row);
            retry(attempt + 1);
          }
          setDraft(undefined);
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <section className="plans my-4">
      <div role="status" className="flex items-center justify-between gap-2">
        <small>
          {status === "ok"
            ? t("Trainingen gesynchroniseerd", "Workouts synced")
            : status === "loading"
              ? t("Synchroniseren…", "Syncing…")
              : t("Synchronisatie onderbroken", "Sync interrupted")}{" "}
          {local.length > 0 && t(" · lokaal bewaard", " · saved locally")}
        </small>
        {status !== "loading" && (
          <button onClick={() => retry(attempt + 1)}>
            {t("Vernieuw", "Refresh")}
          </button>
        )}
      </div>
      {review ? (
        <div className="panel account my-4">
          <h2>{t("Training voltooid", "Workout complete")}</h2>
          {summary(review, t)}
          <button onClick={() => view(undefined)}>{t("Terug", "Back")}</button>
        </div>
      ) : list ? (
        <>
          <button onClick={() => browse(false)}>← {t("Terug", "Back")}</button>
          <h2>{t("Historiek", "History")}</h2>
          {!past.length && (
            <p>{t("Nog geen trainingen.", "No workouts yet.")}</p>
          )}
          {past.map((row) => (
            <details key={row.id} className="panel p-4 my-3">
              <summary className="cursor-pointer">
                {new Date(row.started_at).toLocaleString()} · {row.name}
              </summary>
              {summary(row, t)}
            </details>
          ))}
        </>
      ) : (
        <>
          <button className="my-3" onClick={() => browse(true)}>
            {t("Historiek", "History")} ({past.length})
          </button>
          <fieldset disabled={saving} className="min-w-0">
            <Plans t={t} start={start} last={past[0]?.name} />
          </fieldset>
        </>
      )}
    </section>
  );
}

function Recorder({
  initial,
  history,
  t,
  close,
}: {
  initial: Draft;
  history: Result[];
  t: Translate;
  close: (row?: Result) => void;
}) {
  const [draft, render] = useState(initial);
  const latest = useRef(initial);
  const [now, tick] = useState(Date.now);
  const [failed, fail] = useState(false),
    [dirty, writing] = useState(false),
    [ending, end] = useState(false);
  const [pick, choose] = useState("");
  const audio = useRef<AudioContext | null>(null);
  const [sound, switchSound] = useState(false);
  const rest = Math.max(0, Math.ceil((draft.until - now) / 1000));
  const notified = useRef(0);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 500);
    let lock: WakeLockSentinel | undefined,
      alive = true;
    async function wake() {
      if (document.visibilityState !== "visible" || !navigator.wakeLock) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (alive) lock = next;
        else await next.release();
      } catch {
        /* optional */
      }
    }
    void wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      void lock?.release();
      void audio.current?.close();
    };
  }, []);
  useEffect(() => {
    if (!draft.until || rest || notified.current === draft.until) return;
    notified.current = draft.until;
    navigator.vibrate?.(250);
    if (sound && audio.current) {
      const ctx = audio.current;
      const beep = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.12;
      beep.connect(gain).connect(ctx.destination);
      beep.start();
      beep.stop(ctx.currentTime + 0.35);
    }
  }, [draft.until, rest, sound]);
  const current = draft.items[draft.index];
  const done = completed(draft.items);
  const previous = current
    ? findPrevious(history, current.exercise_id, current.mode)
    : [];
  function update(patch: Partial<Draft>) {
    const before = latest.current;
    const next = { ...before, ...patch, revision: before.revision + 1 };
    latest.current = next;
    render(next);
    writing(true);
    void persist(before, next)
      .then(() => {
        if (latest.current === next) writing(false);
      })
      .catch(() => fail(true));
  }
  function modify(patch: Partial<Movement>, until = draft.until) {
    update({
      items: draft.items.map((m, i) =>
        i === draft.index ? { ...m, ...patch } : m,
      ),
      until,
    });
  }
  function add(replace: boolean) {
    const ex = draft.library.find((e) => e.id === pick);
    if (!ex) return;
    const items = [...draft.items];
    const index = replace ? draft.index : items.length;
    items[index] = movement(ex, history);
    update({ items, index });
    choose("");
    window.scrollTo(0, 0);
  }
  async function finish(discard: boolean) {
    if (
      !confirm(
        discard
          ? t(
              "Deze training definitief weggooien?",
              "Discard this workout permanently?",
            )
          : t(
              "Alleen afgevinkte sets opslaan en afronden?",
              "Finish and save checked sets only?",
            ),
      )
    )
      return;
    end(true);
    const row = discard
      ? undefined
      : {
          owner_id: draft.owner,
          id: draft.id,
          name: draft.name,
          started_at: new Date(draft.started).toISOString(),
          finished_at: new Date().toISOString(),
          items: done,
        };
    try {
      await persist(draft, undefined, row);
      close(row);
    } catch {
      fail(true);
    }
  }
  return (
    <section className="plans my-4">
      <strong>
        {draft.name} ·{" "}
        {clock(Math.max(0, Math.floor((now - draft.started) / 1000)))}
      </strong>
      <p role="status">
        {failed
          ? t(
              "Opslaan mislukt. Controleer andere tabbladen en herlaad. Laatste invoer mogelijk niet bewaard.",
              "Save failed. Check other tabs and reload. Latest changes may be lost.",
            )
          : dirty
            ? t("Opslaan…", "Saving…")
            : t("Bewaard op dit toestel", "Saved on this device")}
      </p>
      <fieldset className="grid gap-3 min-w-0" disabled={failed || ending}>
        {draft.until > 0 && (
          <div className="panel p-3 flex flex-wrap gap-2 items-center">
            <strong className="accent">
              {rest
                ? t("Rust", "Rest") + " " + clock(rest)
                : t("Rust voorbij", "Rest over")}
            </strong>
            <button
              onClick={() =>
                update({ until: Math.max(Date.now(), draft.until) + 15000 })
              }
            >
              +15 s
            </button>
            <button onClick={() => update({ until: 0 })}>
              {t("Stop", "Stop")}
            </button>
          </div>
        )}
        {current && (
          <>
            <h2>
              {draft.index + 1}/{draft.items.length} · {current.name}
            </h2>
            <p>
              {unit(current.mode, t)} · {current.target_sets} sets{" "}
              {current.reps_min > 0 &&
                "× " +
                  current.reps_min +
                  (current.reps_max !== current.reps_min
                    ? "–" + current.reps_max
                    : "")}
            </p>
            {previous.length > 0 && (
              <small>
                {t("Vorige keer", "Previous")} ·{" "}
                {previous
                  .map(
                    (s) =>
                      (current.mode === "body" ? "" : s.kg + " × ") + s.reps,
                  )
                  .join(" · ")}
              </small>
            )}
            {current.sets.map((s, i) => {
              function change(patch: Partial<Entry>) {
                const sets = current.sets.map((entry, j) =>
                  i === j ? { ...entry, ...patch } : entry,
                );
                modify(
                  { sets },
                  patch.done
                    ? current.rest_seconds
                      ? Date.now() + current.rest_seconds * 1000
                      : 0
                    : draft.until,
                );
              }
              return (
                <div key={i} className="panel p-3 flex items-end gap-2">
                  <strong className="pb-3">{i + 1}</strong>
                  {current.mode !== "body" && (
                    <label className="flex-1">
                      kg
                      <input
                        inputMode="decimal"
                        disabled={s.done}
                        value={s.kg}
                        onChange={(e) => change({ kg: e.target.value })}
                      />
                    </label>
                  )}
                  <label className="flex-1">
                    {t("Herhalingen", "Reps")}
                    <input
                      inputMode="numeric"
                      disabled={s.done}
                      value={s.reps}
                      onChange={(e) => change({ reps: e.target.value })}
                    />
                  </label>
                  <button
                    aria-pressed={s.done}
                    disabled={!valid(s)}
                    aria-label={t("Set ", "Set ") + (i + 1)}
                    onClick={() => change({ done: !s.done })}
                  >
                    ✓
                  </button>
                </div>
              );
            })}
            <button
              onClick={() =>
                modify({
                  sets: [
                    ...current.sets,
                    { ...current.sets.at(-1)!, done: false },
                  ],
                })
              }
            >
              + Set
            </button>
            <div className="flex flex-wrap gap-2 items-center">
              <span>
                {t("Rust", "Rest")} {current.rest_seconds} s
              </span>
              <button
                onClick={() =>
                  modify({
                    rest_seconds: Math.max(0, current.rest_seconds - 15),
                  })
                }
              >
                −15
              </button>
              <button
                onClick={() =>
                  modify({
                    rest_seconds: Math.min(3600, current.rest_seconds + 15),
                  })
                }
              >
                +15
              </button>
              {typeof AudioContext !== "undefined" && (
                <button
                  aria-pressed={sound}
                  onClick={() => {
                    audio.current ??= new AudioContext();
                    void audio.current.resume();
                    switchSound(!sound);
                  }}
                >
                  {t("Geluid", "Sound")}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={!draft.index}
                onClick={() => {
                  update({ index: draft.index - 1 });
                  window.scrollTo(0, 0);
                }}
              >
                {t("Vorige", "Previous")}
              </button>
              <button
                className="cta"
                disabled={draft.index + 1 === draft.items.length}
                onClick={() => {
                  update({ index: draft.index + 1 });
                  window.scrollTo(0, 0);
                }}
              >
                {current.sets.some((s) => s.done)
                  ? t("Volgende", "Next")
                  : t("Overslaan", "Skip")}
              </button>
            </div>
          </>
        )}
        <label>
          {t("Oefening", "Exercise")}
          <select value={pick} onChange={(e) => choose(e.target.value)}>
            <option value="">
              {t("Kies een oefening", "Choose exercise")}
            </option>
            {draft.library.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {e.equipment}
              </option>
            ))}
          </select>
        </label>
        <button disabled={!pick} onClick={() => add(false)}>
          {t("Toevoegen", "Add")}
        </button>
        {current && (
          <button
            disabled={!pick || current.sets.some((s) => s.done)}
            onClick={() => add(true)}
          >
            {t("Vervangen", "Replace")}
          </button>
        )}
        <button
          className="cta"
          disabled={dirty || !done.length}
          onClick={() => finish(false)}
        >
          {t("Afronden", "Finish")} · {stats(done).count} sets
        </button>
        <button disabled={dirty} onClick={() => finish(true)}>
          {t("Training weggooien", "Discard workout")}
        </button>
      </fieldset>
    </section>
  );
}
