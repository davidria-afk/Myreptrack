import Dexie, { type Table } from "dexie";
import type { Exercise, Target } from "./Plans";

export type Entry = { kg: string; reps: string; done: boolean };
export type Movement = Target & { name: string; mode: string; sets: Entry[] };
export type Completed = Pick<Movement, "exercise_id" | "name" | "mode"> & {
  sets: { kg: number; reps: number }[];
};
export type Result = {
  owner_id: string;
  id: string;
  name: string;
  started_at: string;
  finished_at: string;
  items: Completed[];
};
export type Draft = {
  owner: string;
  id: string;
  revision: number;
  started: number;
  name: string;
  index: number;
  until: number;
  restFrom?: { index: number; set: number };
  library: Exercise[];
  items: Movement[];
};
const db = new Dexie("MyRepTrack-recording") as Dexie & {
  active: Table<Draft, string>;
  outbox: Table<Result, [string, string]>;
};
db.version(1).stores({ active: "owner", outbox: "[owner_id+id],owner_id" });
export const active = db.active;
export const pending = (owner: string) =>
  db.outbox.where("owner_id").equals(owner).toArray();
export const acknowledged = (row: Result) =>
  db.outbox.delete([row.owner_id, row.id]);
export async function persist(
  previous: Draft | undefined,
  next?: Draft,
  result?: Result,
) {
  const owner = previous?.owner ?? next!.owner;
  await db.transaction("rw", db.active, db.outbox, async () => {
    const existing = await db.active.get(owner);
    if (
      existing?.id !== previous?.id ||
      existing?.revision !== previous?.revision
    )
      throw Error("conflict");
    if (next) await db.active.put(next);
    else await db.active.delete(owner);
    if (result) await db.outbox.add(result);
  });
}
export function findPrevious(history: Result[], id: string, mode: string) {
  for (const session of history) {
    const item = session.items.find(
      (item) => item.exercise_id === id && item.mode === mode,
    );
    if (item) return item.sets;
  }
  return [];
}
export function movement(
  ex: Exercise,
  history: Result[],
  target?: Target,
): Movement {
  const previous = findPrevious(history, ex.id, ex.weight_mode);
  const goal = target ?? {
    exercise_id: ex.id,
    target_sets: previous.length || 1,
    reps_min: 0,
    reps_max: 0,
    rest_seconds: 90,
  };
  return {
    ...goal,
    name: ex.name,
    mode: ex.weight_mode,
    sets: Array.from({ length: goal.target_sets }, (_, i) => {
      const last = previous[i] ?? previous.at(-1);
      return {
        kg: ex.weight_mode === "body" ? "0" : String(last?.kg ?? ""),
        reps: String(last?.reps ?? (goal.reps_min || "")),
        done: false,
      };
    }),
  };
}
export function valid(s: Entry) {
  return (
    /^\d{1,4}([.,]\d{1,3})?$/.test(s.kg) &&
    Number(s.kg.replace(",", ".")) <= 9999 &&
    /^\d{1,3}$/.test(s.reps) &&
    +s.reps > 0
  );
}
export function completed(items: Movement[]): Completed[] {
  return items
    .map(({ exercise_id, name, mode, sets }) => ({
      exercise_id,
      name,
      mode,
      sets: sets
        .filter((s) => s.done && valid(s))
        .map((s) => ({ kg: Number(s.kg.replace(",", ".")), reps: +s.reps })),
    }))
    .filter((m) => m.sets.length);
}
export function stats(items: Completed[]) {
  let count = 0,
    volume = 0;
  for (const item of items)
    for (const set of item.sets) {
      count++;
      if (["total", "each", "added"].includes(item.mode))
        volume += set.kg * set.reps * (item.mode === "each" ? 2 : 1);
    }
  return { count, volume: Math.round(volume * 100) / 100 };
}
