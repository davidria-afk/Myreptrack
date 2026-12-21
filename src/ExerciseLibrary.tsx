import { ExercisePhoto, PrivateImage, usePhotos } from "./ExercisePhoto";
import { useEffect, useState } from "react";
import { Plus, Star, ChevronRight } from "lucide-react";
import { api, type Translate } from "./client";

type Preference = { favorite: boolean; notes: string };
type Exercise = {
  id: string;
  owner_id: string | null;
  revision: string;
  archived: boolean;
  name: string;
  equipment: string;
  muscle: string;
  weight_mode: string;
  instructions: string;
  exercise_preferences: Preference[];
};
const blank = {
  name: "",
  equipment: "",
  muscle: "",
  weight_mode: "total",
  instructions: "",
};
const fields = "*,exercise_preferences(favorite,notes)";
function copy({
  name,
  muscle,
  equipment,
  weight_mode,
  instructions,
}: Exercise) {
  return { name, muscle, equipment, weight_mode, instructions };
}
export function ExerciseLibrary({ t, owner }: { t: Translate; owner: string }) {
  const photos = usePhotos(owner);
  const muscles: Record<string, string> = {
    chest: t("Borst", "Chest"),
    back: t("Rug", "Back"),
    shoulders: t("Schouders", "Shoulders"),
    biceps: "Biceps",
    triceps: "Triceps",
    quads: "Quadriceps",
    hamstrings: "Hamstrings",
    glutes: t("Billen", "Glutes"),
    calves: t("Kuiten", "Calves"),
    core: "Core",
  };
  const modes: Record<string, string> = {
    total: t("Totaal of toestel", "Total or machine"),
    each: t("Per halter", "Per dumbbell"),
    body: t("Lichaamsgewicht", "Bodyweight"),
    added: t("Lichaamsgewicht + extra", "Bodyweight + load"),
    assisted: t("Ondersteuning", "Assistance"),
  };
  const [items, setItems] = useState<Exercise[]>([]);
  const [busy, setBusy] = useState(true),
    [error, fail] = useState(false),
    [retry, reload] = useState(0);
  const [search, query] = useState(""),
    [group, filter] = useState(""),
    [tab, select] = useState(0);
  const [id, open] = useState(""),
    [draft, edit] = useState<typeof blank | null>(null);
  const current = items.find((e) => e.id === id);
  const pref = current?.exercise_preferences[0];
  const reset = () => {
    query("");
    filter("");
    select(0);
  };
  useEffect(() => {
    let valid = true;
    async function load() {
      const rows: Exercise[] = [];
      for (;;) {
        const { data, error } = await api()
          .from("exercises")
          .select(fields)
          .order("id")
          .range(rows.length, rows.length + 499);
        if (!valid) return;
        if (error) {
          fail(true);
          break;
        }
        rows.push(...data);
        if (data.length < 500) {
          setItems(rows);
          break;
        }
      }
      setBusy(false);
    }
    void load();
    return () => {
      valid = false;
    };
  }, [retry]);
  async function save(values: typeof blank | { archived: boolean }) {
    const table = api().from("exercises");
    let request;
    if (current) {
      request = table
        .update({ ...values, revision: crypto.randomUUID() })
        .eq("id", current.id)
        .eq("revision", current.revision);
    } else {
      if ("archived" in values) return;
      request = table.insert(values);
    }
    setBusy(true);
    fail(false);
    const { data, error } = await request.select(fields).single();
    setBusy(false);
    if (error) {
      fail(true);
      return;
    }
    setItems((old) => [data, ...old.filter((e) => e.id !== data.id)]);
    reset();
    edit(null);
    open("archived" in values ? "" : data.id);
  }
  async function preference(value: Partial<Preference>) {
    if (!current) return;
    setBusy(true);
    fail(false);
    const { data, error } = await api()
      .from("exercise_preferences")
      .upsert(
        { exercise_id: current.id, ...value },
        { onConflict: "owner_id,exercise_id" },
      )
      .select("favorite,notes")
      .single();
    setBusy(false);
    if (error) {
      fail(true);
      return;
    }
    setItems((old) =>
      old.map((e) =>
        e.id === id ? { ...e, exercise_preferences: [data] } : e,
      ),
    );
  }
  const results = items
    .filter(
      (e) =>
        e.archived === (tab === 4) &&
        (!group || group === e.muscle) &&
        (tab !== 1 || e.owner_id) &&
        (tab !== 2 || !e.owner_id) &&
        (tab !== 3 || e.exercise_preferences[0]?.favorite) &&
        [e.name, e.equipment, muscles[e.muscle]]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const options = (values: Record<string, string>) =>
    Object.entries(values).map(([v, label]) => (
      <option key={v} value={v}>
        {label}
      </option>
    ));
  const back = (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        fail(false);
        edit(null);
        if (!draft) open("");
      }}
    >
      ← {t("Terug", "Back")}
    </button>
  );
  return (
    <section className="library my-5" aria-busy={busy}>
      {error && (
        <div role="alert" className="panel p-4">
          {t(
            "Niet gelukt. Controleer je verbinding of laad de lijst opnieuw. Niet-opgeslagen wijzigingen gaan dan verloren.",
            "Action failed. Check your connection or reload and discard unsaved changes.",
          )}{" "}
          <button
            onClick={() => {
              fail(false);
              setBusy(true);
              open("");
              edit(null);
              reload(retry + 1);
            }}
          >
            {t("Opnieuw laden", "Reload")}
          </button>
        </div>
      )}
      {busy && <p role="status">{t("Even geduld…", "Working…")}</p>}
      {draft ? (
        <form
          className="account panel"
          onSubmit={(event) => {
            event.preventDefault();
            void save(draft);
          }}
        >
          {back}
          <h2>
            {current
              ? t("Bewerken", "Edit")
              : t("Nieuwe oefening", "New exercise")}
          </h2>
          <label>
            {t("Naam", "Name")}
            <input
              required
              maxLength={80}
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            {t("Spiergroep", "Muscle group")}
            <select
              required
              value={draft.muscle}
              onChange={(e) => edit({ ...draft, muscle: e.target.value })}
            >
              <option value="">{t("Kies spiergroep", "Choose muscle")}</option>
              {options(muscles)}
            </select>
          </label>
          <label>
            {t("Materiaal", "Equipment")}
            <input
              required
              maxLength={60}
              value={draft.equipment}
              onChange={(e) => edit({ ...draft, equipment: e.target.value })}
            />
          </label>
          <label>
            {t("Gewichtsregistratie", "Weight mode")}
            <select
              value={draft.weight_mode}
              onChange={(e) => edit({ ...draft, weight_mode: e.target.value })}
            >
              {options(modes)}
            </select>
          </label>
          <label>
            {t("Uitvoering", "Instructions")}
            <textarea
              maxLength={1500}
              value={draft.instructions}
              onChange={(e) => edit({ ...draft, instructions: e.target.value })}
            />
          </label>
          <button
            className="cta"
            disabled={busy || !draft.name.trim() || !draft.equipment.trim()}
          >
            {t("Opslaan", "Save")}
          </button>
        </form>
      ) : current ? (
        <div className="account panel">
          {back}
          <h2>{current.name}</h2>
          {photos.state === "ready" ? (
            <ExercisePhoto
              key={current.id}
              t={t}
              photo={photos.forExercise(current.id)}
              busy={busy}
              setBusy={setBusy}
            />
          ) : photos.state === "failed" ? (
            <button onClick={photos.retry}>
              {t("Foto’s opnieuw laden", "Retry loading photos")}
            </button>
          ) : (
            <p>{t("Foto’s laden…", "Loading photos…")}</p>
          )}
          <p>
            {muscles[current.muscle]} · {current.equipment} ·{" "}
            {modes[current.weight_mode]}
          </p>
          <p className="whitespace-pre-wrap">{current.instructions}</p>
          <button
            disabled={busy}
            aria-pressed={!!pref?.favorite}
            onClick={() => preference({ favorite: !pref?.favorite })}
          >
            <Star size={18} />
            {t("Favoriet", "Favorite")}
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void preference({
                notes: String(new FormData(e.currentTarget).get("notes")),
              });
            }}
          >
            <label>
              {t(
                "Privénotities en toestelinstellingen",
                "Private notes and machine settings",
              )}
              <textarea
                name="notes"
                maxLength={1000}
                defaultValue={pref?.notes}
              />
            </label>
            <button className="mt-2" disabled={busy}>
              {t("Notities opslaan", "Save notes")}
            </button>
          </form>
          {current.owner_id && (
            <button disabled={busy} onClick={() => edit(copy(current))}>
              {t("Bewerken", "Edit")}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              open("");
              edit(copy(current));
            }}
          >
            {t("Persoonlijke kopie maken", "Create personal copy")}
          </button>
          {current.owner_id && (
            <button
              disabled={busy}
              onClick={() => save({ archived: !current.archived })}
            >
              {current.archived
                ? t("Herstellen", "Restore")
                : t("Archiveren", "Archive")}
            </button>
          )}
        </div>
      ) : (
        <>
          <button
            className="cta"
            disabled={busy || error}
            onClick={() => edit(blank)}
          >
            <Plus size={20} />
            {t("Nieuwe oefening", "New exercise")}
          </button>
          <div className="grid gap-2 sm:grid-cols-2 my-4">
            <input
              type="search"
              aria-label={t("Zoeken", "Search")}
              placeholder={t(
                "Zoek op naam of materiaal",
                "Search by name or equipment",
              )}
              value={search}
              onChange={(e) => query(e.target.value)}
            />
            <select
              aria-label={t("Spiergroep", "Muscle group")}
              value={group}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">{t("Alle spiergroepen", "All muscles")}</option>
              {options(muscles)}
            </select>
          </div>
          <div className="flex flex-wrap gap-2 mb-4">
            {[
              t("Alle", "All"),
              t("Persoonlijk", "Personal"),
              t("Gedeeld", "Shared"),
              t("Favorieten", "Favorites"),
              t("Archief", "Archive"),
            ].map((label, i) => (
              <button
                key={i}
                aria-pressed={i === tab}
                onClick={() => select(i)}
              >
                {label}
              </button>
            ))}
          </div>
          {!busy && !error && !results.length && (
            <p>
              {t("Geen oefeningen gevonden.", "No exercises found.")}{" "}
              <button onClick={reset}>{t("Alles tonen", "Show all")}</button>
            </p>
          )}
          <div className="panel">
            {results.map((e) => (
              <button
                key={e.id}
                className="row w-full text-left"
                onClick={() => open(e.id)}
              >
                {photos.forExercise(e.id).exists && (
                  <PrivateImage
                    path={photos.forExercise(e.id).path}
                    alt=""
                    small
                  />
                )}
                <span className="flex-1">
                  {e.name}
                  <small className="block font-normal">
                    {muscles[e.muscle]} · {e.equipment} ·{" "}
                    {e.owner_id
                      ? t("Persoonlijk", "Personal")
                      : t("Gedeeld", "Shared")}
                  </small>
                </span>
                {e.exercise_preferences[0]?.favorite && (
                  <Star
                    aria-label={t("Favoriet", "Favorite")}
                    size={18}
                    fill="currentColor"
                  />
                )}
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
