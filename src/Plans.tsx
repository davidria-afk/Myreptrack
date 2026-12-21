import { useEffect, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Plus,
  ChevronRight,
  Copy,
  Trash2,
} from "lucide-react";
import { api, type Translate } from "./client";

export type Exercise = {
  id: string;
  name: string;
  equipment: string;
  weight_mode: string;
  archived: boolean;
  owner_id: string | null;
};
export type Target = {
  exercise_id: string;
  target_sets: number;
  reps_min: number;
  reps_max: number;
  rest_seconds: number;
};
export type Plan = {
  id: string;
  name: string;
  description: string;
  revision: string | null;
  items: Target[];
};
type Field = Exclude<keyof Target, "exercise_id">;
type Line = { key: string; exercise_id: string } & Record<Field, string>;
const defaults = (exercise_id: string): Target => ({
  exercise_id,
  target_sets: 3,
  reps_min: 10,
  reps_max: 10,
  rest_seconds: 90,
});
function line(item: Target): Line {
  return {
    key: crypto.randomUUID(),
    exercise_id: item.exercise_id,
    target_sets: String(item.target_sets),
    reps_min: String(item.reps_min),
    reps_max: item.reps_max === item.reps_min ? "" : String(item.reps_max),
    rest_seconds: String(item.rest_seconds),
  };
}
function empty(): Plan {
  return {
    id: crypto.randomUUID(),
    revision: null,
    name: "",
    description: "",
    items: [],
  };
}
const templates = [
  ["Bench press", "Seated row", "Shoulder press", "Hammer curl"],
  ["Goblet squat", "Romanian deadlift", "Hip thrust", "Calf raise"],
  ["Leg press", "Lat pulldown", "Push-up", "Crunch"],
];

export function Plans({
  t,
  start,
  last,
}: {
  t: Translate;
  start: (library: Exercise[], plan?: Plan, repeat?: boolean) => void;
  last?: string;
}) {
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [selected, open] = useState<Plan | null>(null);
  const [editing, edit] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [query, search] = useState("");
  const [pick, choose] = useState("");
  const [message, tell] = useState("");
  const exercises = new Map(library.map((e) => [e.id, e]));
  useEffect(() => {
    let valid = true;
    async function load() {
      const all: Exercise[] = [];
      const saved: Plan[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await api()
          .from("exercises")
          .select("id,name,equipment,archived,owner_id,weight_mode")
          .order("name")
          .order("id")
          .range(offset, offset + 499);
        if (!valid) return;
        if (error) throw error;
        all.push(...data);
        if (data.length < 500) break;
      }
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await api()
          .from("workout_plans")
          .select(
            "id,name,description,revision,items:workout_plan_exercises(position,exercise_id,target_sets,reps_min,reps_max,rest_seconds)",
          )
          .order("updated_at", { ascending: false })
          .order("id")
          .range(offset, offset + 99);
        if (!valid) return;
        if (error) throw error;
        for (const p of data) {
          p.items.sort((a, b) => a.position - b.position);
          saved.push(p);
        }
        if (data.length < 100) break;
      }
      setLibrary(all);
      setPlans(saved);
    }
    load()
      .catch(() => {
        if (valid) setFailed(true);
      })
      .finally(() => {
        if (valid) setPending(false);
      });
    return () => {
      valid = false;
    };
  }, [attempt]);
  function show(plan: Plan | null, editor = false) {
    open(plan);
    edit(editor);
    setLines(plan?.items.map(line) ?? []);
    search("");
    choose("");
    tell("");
    window.scrollTo(0, 0);
  }
  function move(i: number, by: number) {
    const copy = [...lines];
    copy.splice(i + by, 0, ...copy.splice(i, 1));
    setLines(copy);
  }
  async function save() {
    if (!selected || pending) return;
    const items = lines.map((r) => ({
      exercise_id: r.exercise_id,
      target_sets: Number(r.target_sets),
      reps_min: Number(r.reps_min),
      reps_max: Number(r.reps_max || r.reps_min),
      rest_seconds: Number(r.rest_seconds),
    }));
    setPending(true);
    tell("");
    const { data, error } = await api().rpc("save_plan", {
      p_id: selected.id,
      p_revision: selected.revision,
      p_name: selected.name.trim(),
      p_description: selected.description,
      p_items: items,
    });
    setPending(false);
    if (error) {
      tell(
        error.message === "Plan changed"
          ? t(
              "Dit schema is elders gewijzigd. Sla je wijzigingen op als kopie.",
              "This plan changed elsewhere. Save your changes as a copy.",
            )
          : t(
              "Opslaan mislukt. Controleer je verbinding en de oefeningen.",
              "Save failed. Check your connection and exercises.",
            ),
      );
      return;
    }
    const result = {
      ...selected,
      items,
      name: selected.name.trim(),
      revision: data,
    };
    setPlans((old) => [result, ...old.filter((p) => p.id !== result.id)]);
    show(result);
    tell(t("Schema opgeslagen.", "Plan saved."));
  }
  if (failed)
    return (
      <button
        onClick={() => {
          setFailed(false);
          setPending(true);
          retry(attempt + 1);
        }}
      >
        {t("Laden mislukt. Opnieuw proberen", "Load failed. Retry")}
      </button>
    );
  if (pending && !selected)
    return <p role="status">{t("Schema’s laden…", "Loading plans…")}</p>;
  if (!selected)
    return (
      <section className="plans my-5 grid gap-5">
        <button className="cta" onClick={() => start(library)}>
          {t("Vrije training", "Free workout")}
        </button>
        {last && (
          <button onClick={() => start(library, undefined, true)}>
            {t("Herhaal", "Repeat")} · {last}
          </button>
        )}
        <button
          className="cta justify-self-start"
          onClick={() => show(empty(), true)}
        >
          <Plus />
          {t("Nieuw schema", "New plan")}
        </button>
        <h2>{t("Mijn schema’s", "My plans")}</h2>
        {!plans.length && (
          <p>
            {t(
              "Maak een schema of pas een voorbeeld aan.",
              "Create a plan or adapt a template.",
            )}
          </p>
        )}
        <div className="panel">
          {plans.map((p) => (
            <button key={p.id} className="row w-full" onClick={() => show(p)}>
              <span className="flex-1">
                {p.name}
                <small className="block font-normal">
                  {p.items.length} {t("oefeningen", "exercises")} ·{" "}
                  {p.items.reduce((s, i) => s + i.target_sets, 0)} sets
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
        <h2>{t("Voorbeelden", "Templates")}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {templates.map((names, i) => {
            const ids = names.map(
              (name) =>
                library.find(
                  (e) => !e.owner_id && !e.archived && e.name === name,
                )?.id,
            );
            if (ids.some((id) => !id)) return null;
            const name = [
              t("Bovenlichaam", "Upper body"),
              t("Onderlichaam", "Lower body"),
              t("Volledig lichaam", "Full body"),
            ][i];
            return (
              <button
                key={name}
                className="panel p-5 text-left flex-col items-start"
                onClick={() =>
                  show(
                    { ...empty(), name, items: ids.map((id) => defaults(id!)) },
                    true,
                  )
                }
              >
                <strong>{name}</strong>
                <small className="font-normal">{names.join(" · ")}</small>
              </button>
            );
          })}
        </div>
      </section>
    );
  const options = library.filter(
    (e) =>
      !e.archived &&
      (e.name + " " + e.equipment)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const invalid = lines.some(
    (r) => exercises.get(r.exercise_id)?.archived !== false,
  );
  const fields: [Field, string, number, number][] = [
    ["target_sets", "Sets", 1, 99],
    ["rest_seconds", t("Rust (sec.)", "Rest (sec.)"), 0, 3600],
    ["reps_min", t("Herhalingen", "Reps"), 1, 999],
    ["reps_max", t("Max. (optioneel)", "Max. (optional)"), 1, 999],
  ];
  if (editing)
    return (
      <form
        className="plans my-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={pending} className="grid min-w-0 gap-4">
          <div className="panel account">
            <label>
              {t("Schemanaam", "Plan name")}
              <input
                required
                maxLength={80}
                value={selected.name}
                onChange={(e) => open({ ...selected, name: e.target.value })}
              />
            </label>
            <label>
              {t("Beschrijving", "Description")}
              <textarea
                maxLength={500}
                value={selected.description}
                onChange={(e) =>
                  open({ ...selected, description: e.target.value })
                }
              />
            </label>
            <small>
              {t(
                "Voor 8–12 vul je 8 en 12 in. Laat het maximum leeg voor een vast aantal.",
                "For 8–12 enter 8 and 12. Leave the maximum blank for fixed reps.",
              )}
            </small>
          </div>
          {lines.map((r, i) => {
            const ex = exercises.get(r.exercise_id);
            return (
              <fieldset
                className="panel account min-w-0"
                key={r.key}
                aria-label={ex?.name}
              >
                <strong>
                  {i + 1}. {ex?.name} · {ex?.equipment}
                </strong>
                {(!ex || ex.archived) && (
                  <p role="alert">
                    {t(
                      "Niet beschikbaar. Verwijder deze oefening of herstel ze uit het archief.",
                      "Unavailable. Remove this exercise or restore it from the archive.",
                    )}
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {fields.map(([key, label, min, max]) => (
                    <label key={key}>
                      {label}
                      <input
                        type="number"
                        inputMode="numeric"
                        min={key === "reps_max" ? Number(r.reps_min) || 1 : min}
                        max={max}
                        required={key !== "reps_max"}
                        value={r[key]}
                        onChange={(e) =>
                          setLines(
                            lines.map((l) =>
                              l === r ? { ...l, [key]: e.target.value } : l,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label={t("Omhoog", "Move up")}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    type="button"
                    aria-label={t("Omlaag", "Move down")}
                    disabled={i === lines.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    type="button"
                    aria-label={t("Verwijderen", "Remove")}
                    className="ml-auto"
                    onClick={() => setLines(lines.filter((l) => l !== r))}
                  >
                    <Trash2 size={20} />
                  </button>
                </div>
              </fieldset>
            );
          })}
          <div className="account panel">
            <label>
              {t("Zoek op naam of materiaal", "Search by name or equipment")}
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  choose("");
                }}
              />
            </label>
            <label>
              {t("Oefening", "Exercise")}
              <select value={pick} onChange={(e) => choose(e.target.value)}>
                <option value="">
                  {options.length
                    ? t("Kies een oefening", "Choose exercise")
                    : t("Geen resultaten", "No results")}
                </option>
                {options.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {e.equipment}
                    {e.owner_id ? t(" (eigen)", " (personal)") : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!pick}
              onClick={() => {
                setLines([...lines, line(defaults(pick))]);
                choose("");
                search("");
              }}
            >
              <Plus size={18} />
              {t("Toevoegen", "Add")}
            </button>
          </div>
          <p role="status">{message}</p>
          {message && selected.revision && (
            <button
              type="button"
              onClick={() => {
                open({ ...selected, id: crypto.randomUUID(), revision: null });
                tell("");
              }}
            >
              {t("Verder als kopie", "Continue as copy")}
            </button>
          )}
          <button
            className="cta"
            disabled={
              invalid || !lines.length || !selected.name.trim() || !!pick
            }
          >
            {pending
              ? t("Opslaan…", "Saving…")
              : t("Schema opslaan", "Save plan")}
          </button>
          <button
            type="button"
            onClick={() =>
              show(plans.find((p) => p.id === selected.id) ?? null)
            }
          >
            {t("Annuleren", "Cancel")}
          </button>
        </fieldset>
      </form>
    );
  return (
    <section className="plans my-5 grid gap-4">
      <button className="justify-self-start" onClick={() => show(null)}>
        ← {t("Mijn schema’s", "My plans")}
      </button>
      <p role="status">{message}</p>
      <h2>{selected.name}</h2>
      <button
        className="cta"
        disabled={selected.items.some(
          (i) => exercises.get(i.exercise_id)?.archived !== false,
        )}
        onClick={() => start(library, selected)}
      >
        {t("Training starten", "Start workout")}
      </button>
      <p className="whitespace-pre-wrap">{selected.description}</p>
      <ol className="panel">
        {selected.items.map((item, i) => {
          const ex = exercises.get(item.exercise_id);
          return (
            <li key={i} className="row">
              <strong className="accent">{i + 1}</strong>
              <div>
                {ex?.name} · {ex?.equipment}{" "}
                {ex?.archived && t("(archief)", "(archived)")}
                <small className="block">
                  {item.target_sets} × {item.reps_min}
                  {item.reps_max !== item.reps_min &&
                    "–" + item.reps_max} · {item.rest_seconds} s{" "}
                  {t("rust", "rest")}
                </small>
              </div>
            </li>
          );
        })}
      </ol>
      <button className="cta" onClick={() => show(selected, true)}>
        {t("Bewerken", "Edit")}
      </button>
      <button
        onClick={() =>
          show(
            {
              ...selected,
              id: crypto.randomUUID(),
              revision: null,
              name: selected.name.slice(0, 70) + t(" (kopie)", " (copy)"),
            },
            true,
          )
        }
      >
        <Copy size={18} />
        {t("Kopiëren", "Copy")}
      </button>
    </section>
  );
}
